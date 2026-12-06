'use strict';
/*
 * sqlsim.js — static SQL replay simulator for the Epix Visuals Supabase migration chain.
 *
 * Parses SQL migration files (Postgres dialect), splits them into statements while
 * respecting strings / dollar-quoted bodies / comments, then simulates a replay in
 * file order, tracking:
 *   - tables + columns (CREATE TABLE / ADD COLUMN / DROP COLUMN / RENAME)
 *   - indexes, policies, triggers, functions, types (enums), sequences, views
 *   - foreign keys (for DROP TABLE dependency errors)
 * and validating:
 *   (a) every ALTER / DML / policy / index / trigger target table exists at that point
 *   (b) every column expectation (ALTER COLUMN, UPDATE SET, INSERT col list, index key,
 *       FK columns) exists at that point
 *   (c) every REFERENCES / FK target table exists at that point
 *   (d) no duplicate CREATE TABLE (without IF NOT EXISTS), duplicate index/policy/trigger/
 *       function/type/sequence/view creation
 *   (e) no destructive DROP against tables with dependents (missing CASCADE)
 *   (f) FROM/JOIN targets in executable statements exist (CTEs and functions filtered)
 *
 * Guard handling: statements inside DO $$ ... $$ blocks are executed only when the
 * block's information_schema / to_regclass existence guards are satisfied (a common
 * defensive pattern in this codebase). Statements inside plpgsql function bodies are
 * NOT executed at migration time (they run when the function fires), so they are only
 * scanned for LANGUAGE sql bodies (validated by Postgres at CREATE time) as advisories.
 */

// ---------------------------------------------------------------------------
// tokenizer / statement splitter
// ---------------------------------------------------------------------------

function splitStatements(sql) {
  const stmts = [];
  let cur = '';
  let depth = 0;
  let i = 0;
  const n = sql.length;
  while (i < n) {
    const c = sql[i];
    if (c === '-' && sql[i + 1] === '-') {
      while (i < n && sql[i] !== '\n') i++;
      continue;
    }
    if (c === '/' && sql[i + 1] === '*') {
      i += 2;
      while (i < n && !(sql[i] === '*' && sql[i + 1] === '/')) i++;
      i += 2;
      continue;
    }
    if (c === "'") {
      let j = i + 1;
      while (j < n) {
        if (sql[j] === '\\') { j += 2; continue; }
        if (sql[j] === "'") {
          if (sql[j + 1] === "'") { j += 2; continue; }
          break;
        }
        j++;
      }
      cur += sql.slice(i, Math.min(j + 1, n));
      i = j + 1;
      continue;
    }
    if (c === '"') {
      let j = i + 1;
      while (j < n) {
        if (sql[j] === '"') {
          if (sql[j + 1] === '"') { j += 2; continue; }
          break;
        }
        j++;
      }
      cur += sql.slice(i, Math.min(j + 1, n));
      i = j + 1;
      continue;
    }
    if (c === '$') {
      const m = /^\$\$|^\$[A-Za-z_][A-Za-z0-9_]*\$/.exec(sql.slice(i));
      if (m) {
        const tag = m[0];
        const end = sql.indexOf(tag, i + tag.length);
        if (end === -1) { cur += sql.slice(i); i = n; break; }
        cur += sql.slice(i, end + tag.length);
        i = end + tag.length;
        continue;
      }
    }
    if (c === '(') depth++;
    else if (c === ')') depth = Math.max(0, depth - 1);
    else if (c === ';' && depth === 0) {
      stmts.push(cur);
      cur = '';
      i++;
      continue;
    }
    cur += c;
    i++;
  }
  if (cur.trim()) stmts.push(cur);
  return stmts.map((s) => s.replace(/\s+/g, ' ').trim()).filter((s) => s.length > 0);
}

function splitTopLevel(s) {
  const out = [];
  let cur = '';
  let depth = 0;
  let i = 0;
  const n = s.length;
  while (i < n) {
    const c = s[i];
    if (c === "'") {
      let j = i + 1;
      while (j < n) {
        if (s[j] === '\\') { j += 2; continue; }
        if (s[j] === "'") { if (s[j + 1] === "'") { j += 2; continue; } break; }
        j++;
      }
      cur += s.slice(i, Math.min(j + 1, n)); i = j + 1; continue;
    }
    if (c === '"') {
      let j = i + 1;
      while (j < n) { if (s[j] === '"') { if (s[j + 1] === '"') { j += 2; continue; } break; } j++; }
      cur += s.slice(i, Math.min(j + 1, n)); i = j + 1; continue;
    }
    if (c === '(') depth++;
    else if (c === ')') depth--;
    else if (c === ',' && depth === 0) { out.push(cur.trim()); cur = ''; i++; continue; }
    cur += c; i++;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

function extractParen(s, start) {
  // start = index of '(' ; returns [inner, endIndexAfterClose]
  let depth = 0;
  let i = start;
  const n = s.length;
  while (i < n) {
    const c = s[i];
    if (c === "'") {
      let j = i + 1;
      while (j < n) { if (s[j] === '\\') { j += 2; continue; } if (s[j] === "'") { if (s[j + 1] === "'") { j += 2; continue; } break; } j++; }
      i = j + 1; continue;
    }
    if (c === '"') { let j = i + 1; while (j < n) { if (s[j] === '"') { if (s[j + 1] === '"') { j += 2; continue; } break; } j++; } i = j + 1; continue; }
    if (c === '(') depth++;
    else if (c === ')') { depth--; if (depth === 0) return [s.slice(start + 1, i), i + 1]; }
    i++;
  }
  return [s.slice(start + 1), n];
}

// ---------------------------------------------------------------------------
// identifiers
// ---------------------------------------------------------------------------

const IDENT = String.raw`(?:"[^"]+"|[A-Za-z_][\w$]*)`;
const QUAL = new RegExp(String.raw`(?:${IDENT}\s*\.\s*)?${IDENT}`);

function normIdent(raw) {
  if (!raw) return null;
  let s = raw.trim().replace(/\s*\.\s*/g, '.').replace(/"/g, '');
  s = s.replace(/^public\./, '');
  return s.toLowerCase();
}

function normQualifiedTable(raw) {
  // returns {schema, name} with public folded away
  if (!raw) return null;
  const parts = raw.trim().replace(/\s*\.\s*/g, '.').replace(/"/g, '').split('.');
  if (parts.length === 2) return { schema: parts[0].toLowerCase(), name: parts[1].toLowerCase() };
  return { schema: 'public', name: parts[0].toLowerCase() };
}

const PREEXISTING_TABLES = new Set([
  'auth.users',
  'storage.objects',
  'storage.buckets',
  'storage.schemas',
]);

const SCHEMA_WHITELIST = new Set([
  'auth', 'storage', 'extensions', 'pg_catalog', 'information_schema',
  'pg_net', 'realtime', 'vault', 'supabase_functions', 'graphql', 'cron',
]);

function isWhitelistedTable(q) {
  if (PREEXISTING_TABLES.has(`${q.schema}.${q.name}`)) return true;
  if (q.schema !== 'public') return SCHEMA_WHITELIST.has(q.schema);
  return false;
}

const BARE_KNOWN_RELATIONS = new Set([
  'pg_roles', 'pg_class', 'pg_namespace', 'pg_policies', 'pg_trigger', 'pg_proc',
  'pg_type', 'pg_attribute', 'pg_index', 'pg_constraint', 'pg_stat_activity',
  'pg_available_extensions', 'pg_tables', 'pg_settings', 'pg_views', 'pg_matviews',
  'pg_authid', 'pg_roles', 'pg_user', 'pg_shadow', 'pg_database', 'pg_locks',
  'pg_stat_user_tables', 'pg_sequences', 'pg_default_acl', 'pg_event_trigger',
  'current_schema', 'dual',
]);

// ---------------------------------------------------------------------------
// Db state
// ---------------------------------------------------------------------------

class Db {
  constructor(log) {
    this.log = log; // (severity, kind, msg, ctx) => void
    this.tables = new Map(); // name -> { cols: Map(col -> info), fks: [{col, refTable, refCol}], createdBy, droppedBy }
    this.indexes = new Map(); // name -> table
    this.policies = new Map(); // "table::policy" -> true
    this.triggers = new Map(); // "table::trigger" -> true
    this.functions = new Map(); // "name(args)" -> true
    this.types = new Map(); // name -> {values: Set}
    this.sequences = new Map();
    this.views = new Map(); // name -> {mat: bool, orReplaceSeen: bool}
    this.publicPolicies = new Map(); // storage.objects::name etc (non-public schema tables not tracked in tables)
  }

  tableKey(q) {
    if (q.schema === 'public') return q.name;
    return `${q.schema}.${q.name}`;
  }

  hasTable(q) {
    if (isWhitelistedTable(q)) return true;
    return this.tables.has(this.tableKey(q));
  }

  getTable(q) {
    if (isWhitelistedTable(q)) return null; // no column tracking for system tables
    return this.tables.get(this.tableKey(q)) || null;
  }
}

// ---------------------------------------------------------------------------
// core statement processing
// ---------------------------------------------------------------------------

function makeContext(file, idx, source, guard) {
  return { file, idx, source, guard: guard || null };
}

function err(db, ctx, kind, msg) {
  db.log('error', kind, msg, ctx);
}
function warn(db, ctx, kind, msg) {
  db.log('warn', kind, msg, ctx);
}

// guard = { tables: Map(table -> column|null) } or null
function guardAllows(db, guard, targetTable) {
  if (!guard) return { ok: true };
  for (const [t, col] of guard.tables) {
    const q = normQualifiedTable(t);
    if (!db.hasTable(q)) return { ok: false, missing: t };
    if (col) {
      const tbl = db.getTable(q);
      if (tbl && !tbl.cols.has(col)) return { ok: false, missing: `${t}.${col}` };
    }
  }
  return { ok: true };
}

function parseCreateTableBody(db, ctx, tableName, body) {
  const tbl = { cols: new Map(), fks: [], createdBy: ctx.file };
  const parts = splitTopLevel(body);
  for (const part of parts) {
    const p = part.trim();
    if (!p) continue;
    const tableConstraint = /^(constraint|primary\s+key|unique\s*\(|check\s*\(|foreign\s+key|exclude\b|like\s+)/i.test(p);
    if (tableConstraint) {
      // foreign key at table level
      const fk = /foreign\s+key\s*\(([^)]*)\)\s*references\s+((?:"[^"]+"|[A-Za-z_][\w$]*\s*\.\s*)?(?:"[^"]+"|[A-Za-z_][\w$]*]))\s*(?:\(([^)]*)\))?/i.exec(p);
      if (fk) {
        const cols = fk[1].split(',').map((c) => normIdent(c)).filter(Boolean);
        const refQ = normQualifiedTable(fk[2]);
        const refCols = fk[3] ? fk[3].split(',').map((c) => normIdent(c)).filter(Boolean) : [];
        registerFk(db, ctx, tableName, tbl, cols, refQ, refCols);
      }
      continue;
    }
    // column definition
    const m = /^((?:"[^"]+"|[A-Za-z_][\w$]*))\s+([\s\S]*)$/.exec(p);
    if (!m) continue;
    const colName = normIdent(m[1]);
    const def = m[2];
    if (!colName) continue;
    tbl.cols.set(colName, { notnull: /\bnot\s+null\b/i.test(def), def: true });
    const ref = new RegExp(String.raw`\breferences\s+((?:${IDENT}\s*\.\s*)?${IDENT})\s*(?:\(([^)]*)\))?`, 'i').exec(def);
    if (ref) {
      const refQ = normQualifiedTable(ref[1]);
      const refCols = ref[2] ? ref[2].split(',').map((c) => normIdent(c)).filter(Boolean) : [];
      registerFk(db, ctx, tableName, tbl, [colName], refQ, refCols);
    }
  }
  return tbl;
}

function registerFk(db, ctx, tableName, tbl, cols, refQ, refCols) {
  for (const c of cols) {
    tbl.fks.push({ col: c, refTable: db.tableKey(refQ), refCol: refCols[0] || null });
  }
  // validate FK target exists NOW (Postgres validates FK targets at ALTER/CREATE time)
  if (!db.hasTable(refQ)) {
    if (isWhitelistedTable(refQ)) return;
    err(db, ctx, 'FK', `REFERENCES ${refQ.schema}.${refQ.name} — table not created yet (from ${tableName})`);
  } else if (refCols.length && refQ.schema === 'public') {
    const rt = db.getTable(refQ);
    if (rt) {
      for (const rc of refCols) {
        if (!rt.cols.has(rc)) {
          warn(db, ctx, 'FK-COL', `REFERENCES ${refQ.name}(${rc}) — referenced column not found (from ${tableName})`);
        }
      }
    }
  }
}

function processStatement(db, stmt, ctx, opts) {
  opts = opts || {};
  const s = stmt.trim();
  if (!s) return;
  const low = s.toLowerCase();

  // ---------- DO block ----------
  if (/^do\b/i.test(s)) {
    const body = extractDollarBody(s);
    if (body == null) { warn(db, ctx, 'DO', 'DO block without recognizable body'); return; }
    const guard = analyzeGuards(body);
    processDoBody(db, body, ctx, guard);
    return;
  }

  // ---------- CREATE FUNCTION ----------
  if (/^create\s+(or\s+replace\s+)?(aggregate\s+|window\s+|procedure\s+|function\s+)/i.test(s)) {
    const orReplace = /\bor\s+replace\b/i.test(s);
    const m = new RegExp(String.raw`^create\s+(?:or\s+replace\s+)?(?:aggregate\s+|window\s+|procedure\s+|function\s+)(${IDENT}(?:\s*\.\s*${IDENT})?)`, 'i').exec(s);
    if (!m) return;
    const fname = normIdent(m[1]);
    // signature = text from first '(' after name, balanced
    const nameEnd = s.indexOf(m[1]) + m[1].length;
    let sig = '';
    const parenAt = s.indexOf('(', nameEnd);
    if (parenAt >= 0) { const [inner] = extractParen(s, parenAt); sig = inner.replace(/\s+/g, ' ').trim().toLowerCase(); }
    const key = `${fname}(${sig})`;
    if (db.functions.has(key) && !orReplace) {
      err(db, ctx, 'DUP-FUNCTION', `CREATE FUNCTION ${fname} — already exists (no OR REPLACE)`);
    }
    db.functions.set(key, true);
    // LANGUAGE sql bodies are validated by Postgres at create time → advisory scan
    const langSql = /\blanguage\s+(sql|plpgsql)\b/i.test(s) && /\blanguage\s+sql\b/i.test(s);
    if (langSql) {
      const body = extractDollarBody(s, s.toLowerCase().indexOf(' as '));
      if (body) advisoryScanBody(db, body, ctx, fname);
    }
    return;
  }

  // ---------- CREATE TABLE ----------
  if (/^create\s+(?:temporary\s+|unlogged\s+)?table\b/i.test(s)) {
    const ifNotExists = /create\s+table\s+(?:temporary\s+|unlogged\s+)?if\s+not\s+exists\b/i.test(s);
    const m = new RegExp(String.raw`^create\s+(?:temporary\s+|unlogged\s+)?table\s+(?:if\s+not\s+exists\s+)?((?:${IDENT}\s*\.\s*)?${IDENT})`, 'i').exec(s);
    if (!m) { warn(db, ctx, 'PARSE', `unparsed CREATE TABLE: ${s.slice(0, 100)}`); return; }
    const q = normQualifiedTable(m[1]);
    if (q.schema !== 'public') { return; } // e.g. temp tables / other schemas: ignore
    if (db.tables.has(q.name) && !ifNotExists) {
      err(db, ctx, 'DUP-TABLE', `CREATE TABLE ${q.name} — already exists (no IF NOT EXISTS)`);
      // still refresh? no — keep original definition
      return;
    }
    const parenAt = s.indexOf('(', m.index + m[0].length - 1);
    let tbl;
    if (parenAt >= 0) {
      const [inner] = extractParen(s, parenAt);
      tbl = parseCreateTableBody(db, ctx, q.name, inner);
    } else {
      // CTAS / no body
      tbl = { cols: new Map(), fks: [], createdBy: ctx.file };
      // CTAS columns unknown — capture FROM targets via generic scan below
    }
    if (!db.tables.has(q.name)) db.tables.set(q.name, tbl);
    else {
      // IF NOT EXISTS and exists: merge missing cols (cheap idempotency)
      const existing = db.tables.get(q.name);
      for (const [c, info] of tbl.cols) if (!existing.cols.has(c)) existing.cols.set(c, info);
    }
    // scan CTAS body for FROM targets (only when no paren body)
    if (parenAt < 0) scanFromTargets(db, s, ctx, null);
    return;
  }

  // ---------- DROP TABLE ----------
  if (/^drop\s+table\b/i.test(s)) {
    const m = new RegExp(String.raw`^drop\s+table\s+(?:if\s+exists\s+)?((?:${IDENT}\s*\.\s*)?${IDENT})`, 'i').exec(s);
    if (!m) return;
    const q = normQualifiedTable(m[1]);
    if (q.schema !== 'public') return;
    const cascade = /\bcascade\b/i.test(s);
    const key = q.name;
    if (!db.tables.has(key)) return; // IF EXISTS / absent
    // dependents?
    const dependents = [];
    for (const [tname, tbl] of db.tables) {
      if (tname === key) continue;
      for (const fk of tbl.fks) if (fk.refTable === key) { dependents.push(tname); break; }
    }
    if (dependents.length && !cascade) {
      err(db, ctx, 'DROP-DEPS', `DROP TABLE ${key} — fails, dependent table(s) exist: ${[...new Set(dependents)].join(', ')} (needs CASCADE)`);
      // postgres aborts the transaction — do not remove
      return;
    }
    if (cascade) {
      // remove dependents recursively
      const stack = [key];
      const removed = new Set();
      while (stack.length) {
        const t = stack.pop();
        if (removed.has(t)) continue;
        removed.add(t);
        for (const [tname, tbl] of db.tables) {
          if (removed.has(tname)) continue;
          for (const fk of tbl.fks) if (fk.refTable === t) { stack.push(tname); break; }
        }
      }
      for (const t of removed) db.tables.delete(t);
    } else {
      db.tables.delete(key);
    }
    return;
  }

  // ---------- CREATE INDEX ----------
  if (/^create\s+(unique\s+)?index\b/i.test(s)) {
    const ifNotExists = /\bif\s+not\s+exists\b/i.test(s);
    const m = new RegExp(String.raw`^create\s+(?:unique\s+)?index\s+(?:concurrently\s+)?(?:if\s+not\s+exists\s+)?(${IDENT})\s+on\s+(?:only\s+)?((?:${IDENT}\s*\.\s*)?${IDENT})`, 'i').exec(s);
    if (!m) { warn(db, ctx, 'PARSE', `unparsed CREATE INDEX: ${s.slice(0, 100)}`); return; }
    const iname = normIdent(m[1]);
    const q = normQualifiedTable(m[2]);
    const tbl = db.getTable(q);
    if (!db.hasTable(q)) {
      const g = guardAllows(db, ctx.guard, q.name);
      if (g.ok) err(db, ctx, 'INDEX-TABLE', `CREATE INDEX ${iname} ON ${q.name} — table does not exist`);
      return;
    }
    if (db.indexes.has(iname) && !ifNotExists) {
      err(db, ctx, 'DUP-INDEX', `CREATE INDEX ${iname} — already exists (no IF NOT EXISTS)`);
    }
    db.indexes.set(iname, db.tableKey(q));
    // column keys
    const parenAt = s.indexOf('(', m.index + m[0].length);
    if (parenAt >= 0 && tbl) {
      const [inner] = extractParen(s, parenAt);
      for (const part of splitTopLevel(inner)) {
        const p = part.trim();
        if (/^(?:[A-Za-z_"][\w$"]*)(?:\s+(?:asc|desc))?(?:\s+nulls\s+(?:first|last))?$/i.test(p) && !/[()]/.test(p)) {
          const c = normIdent(p.split(/\s+/)[0]);
          if (c && !tbl.cols.has(c)) {
            if (!guardAllows(db, ctx.guard, q.name).ok) return;
            err(db, ctx, 'INDEX-COL', `CREATE INDEX ${iname} ON ${q.name}(${c}) — column does not exist`);
          }
        }
      }
    }
    return;
  }

  // ---------- DROP INDEX ----------
  if (/^drop\s+(?:unique\s+)?index\b/i.test(s)) {
    const m = new RegExp(String.raw`^drop\s+(?:unique\s+)?index\s+(?:if\s+exists\s+)?(${IDENT})`, 'i').exec(s);
    if (m) db.indexes.delete(normIdent(m[1]));
    return;
  }

  // ---------- CREATE / DROP POLICY ----------
  if (/^create\s+policy\b/i.test(s)) {
    const m = new RegExp(String.raw`^create\s+policy\s+(.+?)\s+on\s+(?:only\s+)?((?:${IDENT}\s*\.\s*)?${IDENT})`, 'i').exec(s);
    if (!m) { warn(db, ctx, 'PARSE', `unparsed CREATE POLICY: ${s.slice(0, 100)}`); return; }
    const pname = m[1].trim().replace(/^"|"$/g, '');
    const q = normQualifiedTable(m[2]);
    if (!db.hasTable(q)) {
      if (guardAllows(db, ctx.guard, q.name).ok) err(db, ctx, 'POLICY-TABLE', `CREATE POLICY "${pname}" ON ${q.name} — table does not exist`);
      return;
    }
    const key = `${db.tableKey(q)}::${pname}`;
    if (db.policies.has(key)) err(db, ctx, 'DUP-POLICY', `CREATE POLICY "${pname}" ON ${q.name} — already exists (no prior DROP)`);
    db.policies.set(key, true);
    scanFromTargets(db, s, ctx, null);
    return;
  }
  if (/^drop\s+policy\b/i.test(s)) {
    const m = new RegExp(String.raw`^drop\s+policy\s+(?:if\s+exists\s+)?(.+?)\s+on\s+(?:only\s+)?((?:${IDENT}\s*\.\s*)?${IDENT})`, 'i').exec(s);
    if (!m) return;
    const pname = m[1].trim().replace(/^"|"$/g, '');
    const q = normQualifiedTable(m[2]);
    if (!db.hasTable(q)) {
      if (guardAllows(db, ctx.guard, q.name).ok) err(db, ctx, 'POLICY-TABLE', `DROP POLICY "${pname}" ON ${q.name} — table does not exist`);
      return;
    }
    db.policies.delete(`${db.tableKey(q)}::${pname}`);
    return;
  }

  // ---------- CREATE / DROP TRIGGER ----------
  if (/^create\s+(?:constraint\s+)?trigger\b/i.test(s)) {
    const orReplace = /\bor\s+replace\b/i.test(s);
    const m = new RegExp(String.raw`^create\s+(?:or\s+replace\s+)?(?:constraint\s+)?trigger\s+(${IDENT})\b.*?\son\s+(?:only\s+)?((?:${IDENT}\s*\.\s*)?${IDENT})\b`, 'i').exec(s);
    if (!m) { warn(db, ctx, 'PARSE', `unparsed CREATE TRIGGER: ${s.slice(0, 120)}`); return; }
    const tname = normIdent(m[1]);
    const q = normQualifiedTable(m[2]);
    if (!db.hasTable(q)) {
      if (guardAllows(db, ctx.guard, q.name).ok) err(db, ctx, 'TRIGGER-TABLE', `CREATE TRIGGER ${tname} ON ${q.name} — table does not exist`);
      return;
    }
    const key = `${db.tableKey(q)}::${tname}`;
    if (db.triggers.has(key) && !orReplace) err(db, ctx, 'DUP-TRIGGER', `CREATE TRIGGER ${tname} ON ${q.name} — already exists (no DROP first)`);
    db.triggers.set(key, true);
    return;
  }
  if (/^drop\s+(?:constraint\s+)?trigger\b/i.test(s)) {
    const m = new RegExp(String.raw`^drop\s+(?:constraint\s+)?trigger\s+(?:if\s+exists\s+)?(${IDENT})\s+on\s+(?:only\s+)?((?:${IDENT}\s*\.\s*)?${IDENT})`, 'i').exec(s);
    if (!m) return;
    const tname = normIdent(m[1]);
    const q = normQualifiedTable(m[2]);
    if (!db.hasTable(q)) {
      if (guardAllows(db, ctx.guard, q.name).ok) err(db, ctx, 'TRIGGER-TABLE', `DROP TRIGGER ${tname} ON ${q.name} — table does not exist`);
      return;
    }
    db.triggers.delete(`${db.tableKey(q)}::${tname}`);
    return;
  }

  // ---------- types ----------
  if (/^create\s+(?:or\s+replace\s+)?type\b/i.test(s)) {
    const m = new RegExp(String.raw`^create\s+(?:or\s+replace\s+)?type\s+((?:${IDENT}\s*\.\s*)?${IDENT})\s+as\s+enum\s*\(`, 'i').exec(s);
    if (!m) { warn(db, ctx, 'PARSE', `CREATE TYPE (non-enum or unparsed): ${s.slice(0, 100)}`); return; }
    const q = normQualifiedTable(m[1]);
    const key = q.schema === 'public' ? q.name : `${q.schema}.${q.name}`;
    if (db.types.has(key)) { err(db, ctx, 'DUP-TYPE', `CREATE TYPE ${key} — already exists`); return; }
    const parenAt = s.indexOf('(', m.index + m[0].length - 1);
    const [inner] = extractParen(s, parenAt);
    const values = new Set(splitTopLevel(inner).map((v) => v.trim().replace(/^'|'$/g, '')).filter(Boolean));
    db.types.set(key, { values });
    return;
  }
  if (/^alter\s+type\b/i.test(s)) {
    const m = new RegExp(String.raw`^alter\s+type\s+((?:${IDENT}\s*\.\s*)?${IDENT})\s+`, 'i').exec(s);
    if (!m) return;
    const q = normQualifiedTable(m[1]);
    const key = q.schema === 'public' ? q.name : `${q.schema}.${q.name}`;
    if (/^alter\s+type\b[\s\S]*\badd\s+value\b/i.test(s)) {
      if (!db.types.has(key) && !isWhitelistedTable(q)) {
        err(db, ctx, 'TYPE', `ALTER TYPE ${key} ADD VALUE — type does not exist`);
        return;
      }
      const ifNotExists = /\bif\s+not\s+exists\b/i.test(s);
      const vm = /\badd\s+value\s+(?:if\s+not\s+exists\s+)?(?:before\s+|after\s+)?'([^']*)'/i.exec(s);
      if (vm && db.types.has(key)) {
        if (db.types.get(key).values.has(vm[1]) && !ifNotExists) {
          err(db, ctx, 'DUP-ENUM-VALUE', `ALTER TYPE ${key} ADD VALUE '${vm[1]}' — value already exists`);
        } else db.types.get(key).values.add(vm[1]);
      }
    }
    // other ALTER TYPE actions: ignore
    return;
  }
  if (/^drop\s+type\b/i.test(s)) {
    const m = new RegExp(String.raw`^drop\s+type\s+(?:if\s+exists\s+)?((?:${IDENT}\s*\.\s*)?${IDENT})`, 'i').exec(s);
    if (m) { const q = normQualifiedTable(m[1]); db.types.delete(q.schema === 'public' ? q.name : `${q.schema}.${q.name}`); }
    return;
  }

  // ---------- sequences ----------
  if (/^create\s+(?:or\s+replace\s+)?sequence\b/i.test(s)) {
    const ifNotExists = /\bif\s+not\s+exists\b/i.test(s);
    const m = new RegExp(String.raw`^create\s+(?:or\s+replace\s+)?sequence\s+(?:if\s+not\s+exists\s+)?((?:${IDENT}\s*\.\s*)?${IDENT})`, 'i').exec(s);
    if (!m) return;
    const q = normQualifiedTable(m[1]);
    const key = q.schema === 'public' ? q.name : `${q.schema}.${q.name}`;
    if (db.sequences.has(key) && !ifNotExists) err(db, ctx, 'DUP-SEQUENCE', `CREATE SEQUENCE ${key} — already exists`);
    db.sequences.set(key, true);
    return;
  }
  if (/^alter\s+sequence\b/i.test(s)) {
    const m = new RegExp(String.raw`^alter\s+sequence\s+(?:if\s+exists\s+)?((?:${IDENT}\s*\.\s*)?${IDENT})`, 'i').exec(s);
    if (m) {
      const q = normQualifiedTable(m[1]);
      const key = q.schema === 'public' ? q.name : `${q.schema}.${q.name}`;
      if (!db.sequences.has(key) && !isWhitelistedTable(q)) err(db, ctx, 'SEQ', `ALTER SEQUENCE ${key} — does not exist`);
    }
    return;
  }

  // ---------- views ----------
  if (/^create\s+(or\s+replace\s+)?(materialized\s+)?view\b/i.test(s)) {
    const orReplace = /\bor\s+replace\b/i.test(s);
    const ifNotExists = /\bif\s+not\s+exists\b/i.test(s);
    const mat = /\bmaterialized\b/i.test(s);
    const m = new RegExp(String.raw`^create\s+(?:or\s+replace\s+)?(?:materialized\s+)?view\s+(?:if\s+not\s+exists\s+)?((?:${IDENT}\s*\.\s*)?${IDENT})`, 'i').exec(s);
    if (!m) return;
    const q = normQualifiedTable(m[1]);
    const key = q.schema === 'public' ? q.name : `${q.schema}.${q.name}`;
    if (db.views.has(key) && !orReplace && !ifNotExists) err(db, ctx, 'DUP-VIEW', `CREATE${mat ? ' MATERIALIZED' : ''} VIEW ${key} — already exists (no OR REPLACE)`);
    db.views.set(key, { mat });
    scanFromTargets(db, s, ctx, null);
    return;
  }
  if (/^drop\s+(?:materialized\s+)?view\b/i.test(s)) {
    const m = new RegExp(String.raw`^drop\s+(?:materialized\s+)?view\s+(?:if\s+exists\s+)?((?:${IDENT}\s*\.\s*)?${IDENT})`, 'i').exec(s);
    if (m) { const q = normQualifiedTable(m[1]); db.views.delete(q.schema === 'public' ? q.name : `${q.schema}.${q.name}`); }
    return;
  }

  // ---------- ALTER TABLE ----------
  if (/^alter\s+table\b/i.test(s)) {
    processAlterTable(db, s, ctx);
    return;
  }

  // ---------- DML ----------
  if (/^insert\s+into\b/i.test(s)) { processInsert(db, s, ctx); return; }
  if (/^update\b/i.test(s)) { processUpdate(db, s, ctx); return; }
  if (/^delete\s+from\b/i.test(s)) { processDelete(db, s, ctx); return; }
  if (/^merge\s+into\b/i.test(s)) {
    const m = new RegExp(String.raw`^merge\s+into\s+(?:only\s+)?((?:${IDENT}\s*\.\s*)?${IDENT})`, 'i').exec(s);
    if (m) checkTableTarget(db, normQualifiedTable(m[1]), ctx, 'MERGE');
    scanFromTargets(db, s, ctx, null);
    return;
  }

  // ---------- SELECT / WITH ----------
  if (/^(select|with)\b/i.test(s)) {
    scanFromTargets(db, s, ctx, null);
    return;
  }

  // ---------- GRANT / REVOKE (advisory) ----------
  if (/^(grant|revoke)\b/i.test(s)) {
    const m = new RegExp(String.raw`\bon\s+(?:table\s+|all\s+tables\s+in\s+schema\s+)?((?:${IDENT}\s*\.\s*)?${IDENT})`, 'i').exec(s);
    if (m && !/\ball\s+tables\b/i.test(s) && !/\bschema\b/i.test(m[0])) {
      const q = normQualifiedTable(m[1]);
      if (q.schema === 'public' && !db.hasTable(q) && !db.views.has(q.name)) {
        if (guardAllows(db, ctx.guard, q.name).ok) warn(db, ctx, 'GRANT', `GRANT/REVOKE on ${q.name} — table does not exist yet`);
      }
    }
    return;
  }

  // ---------- COMMENT ON ----------
  if (/^comment\s+on\s+table\b/i.test(s)) {
    const m = new RegExp(String.raw`^comment\s+on\s+table\s+(?:if\s+exists\s+)?((?:${IDENT}\s*\.\s*)?${IDENT})`, 'i').exec(s);
    if (m) {
      const q = normQualifiedTable(m[1]);
      if (q.schema === 'public' && !db.hasTable(q)) {
        if (guardAllows(db, ctx.guard, q.name).ok) err(db, ctx, 'COMMENT', `COMMENT ON TABLE ${q.name} — table does not exist`);
      }
    }
    return;
  }
  if (/^comment\s+on\s+column\b/i.test(s)) {
    const m = new RegExp(String.raw`^comment\s+on\s+column\s+((?:${IDENT}\s*\.\s*)?${IDENT})\s*\.\s*(${IDENT})`, 'i').exec(s);
    if (m) {
      const q = normQualifiedTable(m[1]);
      const col = normIdent(m[2]);
      if (q.schema === 'public') {
        const tbl = db.getTable(q);
        if (!tbl) { if (guardAllows(db, ctx.guard, q.name).ok) err(db, ctx, 'COMMENT', `COMMENT ON COLUMN ${q.name}.${col} — table does not exist`); }
        else if (!tbl.cols.has(col) && !guardAllows(db, ctx.guard, q.name).ok === false) {
          if (guardAllows(db, ctx.guard, q.name).ok) err(db, ctx, 'COMMENT-COL', `COMMENT ON COLUMN ${q.name}.${col} — column does not exist`);
        }
      }
    }
    return;
  }

  // ---------- misc: ignore ----------
  if (/^(set\s|reset\s|select\s+pg_|notify\s|listen\s|unlisten\s|discard\s|lock\s|truncate\b|create\s+extension|create\s+(or\s+replace\s+)?rule|alter\s+default\s+privileges|create\s+(or\s+replace\s+)?trigger\s|create\s+publication|create\s+subscription|vacuum|analyze\b|reindex\b|cluster\b|comment\s+on\s+(?!table|column)|do\s+nothing)/i.test(s)) {
    if (/^truncate\b/i.test(s)) {
      const m = new RegExp(String.raw`^truncate\s+(?:table\s+)?(?:only\s+)?((?:${IDENT}\s*\.\s*)?${IDENT})`, 'i').exec(s);
      if (m) {
        const q = normQualifiedTable(m[1]);
        if (q.schema === 'public' && !db.hasTable(q)) err(db, ctx, 'TRUNCATE', `TRUNCATE ${q.name} — table does not exist`);
        else warn(db, ctx, 'TRUNCATE', `TRUNCATE ${q.name} (destructive DML)`);
      }
    }
    return;
  }

  // fallback: try FROM scan for anything not recognized (could be a bare SELECT etc.)
  if (/\bfrom\s+/i.test(s)) scanFromTargets(db, s, ctx, null);
}

function checkTableTarget(db, q, ctx, what) {
  if (!db.hasTable(q)) {
    if (guardAllows(db, ctx.guard, q.name).ok) err(db, ctx, 'TABLE', `${what} on ${q.schema}.${q.name} — table does not exist`);
    return null;
  }
  return db.getTable(q);
}

function processInsert(db, s, ctx) {
  const m = new RegExp(String.raw`^insert\s+into\s+(?:only\s+)?((?:${IDENT}\s*\.\s*)?${IDENT})`, 'i').exec(s);
  if (!m) return;
  const q = normQualifiedTable(m[1]);
  const tbl = checkTableTarget(db, q, ctx, 'INSERT');
  // column list
  const after = s.slice(m.index + m[0].length);
  const listMatch = /^\s*\(/.exec(after);
  if (listMatch && tbl) {
    const [inner] = extractParen(after, 0);
    for (const c of splitTopLevel(inner)) {
      const cn = normIdent(c);
      if (cn && !tbl.cols.has(cn)) {
        if (!guardAllows(db, ctx.guard, q.name).ok) return;
        err(db, ctx, 'COL', `INSERT INTO ${q.name} (${cn}) — column does not exist`);
      }
    }
  }
  // ON CONFLICT DO UPDATE SET cols
  const cm = /\bon\s+conflict\s*(?:\(([^)]*)\))?\s*do\s+update\s+set\s+([\s\S]*)$/i.exec(s);
  if (cm && tbl && cm[2]) {
    const setClause = cm[2].replace(/\bwhere\b[\s\S]*$/i, '');
    for (const part of splitTopLevel(setClause)) {
      const sm = /^\s*((?:"[^"]+"|[A-Za-z_][\w$]*))\s*=/i.exec(part);
      if (sm) {
        const cn = normIdent(sm[1]);
        if (cn && !tbl.cols.has(cn)) {
          if (!guardAllows(db, ctx.guard, q.name).ok) return;
          err(db, ctx, 'COL', `INSERT ... ON CONFLICT DO UPDATE SET ${cn} — column does not exist on ${q.name}`);
        }
      }
    }
  }
  scanFromTargets(db, s, ctx, null);
}

function processUpdate(db, s, ctx) {
  const m = new RegExp(String.raw`^update\s+(?:only\s+)?((?:${IDENT}\s*\.\s*)?${IDENT})\s+set\s+([\s\S]*)$`, 'i').exec(s);
  if (!m) return;
  const q = normQualifiedTable(m[1]);
  const tbl = checkTableTarget(db, q, ctx, 'UPDATE');
  if (!tbl) { scanFromTargets(db, s, ctx, null); return; }
  // strip FROM / WHERE parts for SET parsing
  let setClause = m[2];
  const fromAt = /\s+from\s+/i.exec(setClause);
  if (fromAt) setClause = setClause.slice(0, fromAt.index);
  const whereAt = /\s+where\s+/i.exec(setClause);
  if (whereAt) setClause = setClause.slice(0, whereAt.index);
  const returningAt = /\s+returning\s+/i.exec(setClause);
  if (returningAt) setClause = setClause.slice(0, returningAt.index);
  // row assignment: (a, b) = ...
  const rowAssign = /^\s*\(([^)]*)\)\s*=/i.exec(setClause);
  const targets = [];
  if (rowAssign) {
    for (const c of splitTopLevel(rowAssign[1])) targets.push(c);
  } else {
    for (const part of splitTopLevel(setClause)) {
      const sm = /^\s*((?:"[^"]+"|[A-Za-z_][\w$]*))\s*=/i.exec(part);
      if (sm) targets.push(sm[1]);
    }
  }
  for (const t of targets) {
    const cn = normIdent(t);
    if (cn && !tbl.cols.has(cn)) {
      if (!guardAllows(db, ctx.guard, q.name).ok) { scanFromTargets(db, s, ctx, null); return; }
      err(db, ctx, 'COL', `UPDATE ${q.name} SET ${cn} — column does not exist`);
    }
  }
  scanFromTargets(db, s, ctx, null);
}

function processDelete(db, s, ctx) {
  const m = new RegExp(String.raw`^delete\s+from\s+(?:only\s+)?((?:${IDENT}\s*\.\s*)?${IDENT})`, 'i').exec(s);
  if (!m) return;
  const q = normQualifiedTable(m[1]);
  checkTableTarget(db, q, ctx, 'DELETE');
  scanFromTargets(db, s, ctx, null);
}

function processAlterTable(db, s, ctx) {
  const m = new RegExp(String.raw`^alter\s+table\s+(?:if\s+exists\s+)?(?:only\s+)?((?:${IDENT}\s*\.\s*)?${IDENT})\s*\.?\s*([\s\S]*)$`, 'i').exec(s);
  if (!m) { warn(db, ctx, 'PARSE', `unparsed ALTER TABLE: ${s.slice(0, 120)}`); return; }
  const q = normQualifiedTable(m[1]);
  let action = m[2].trim();
  if (!db.hasTable(q)) {
    if (guardAllows(db, ctx.guard, q.name).ok) err(db, ctx, 'TABLE', `ALTER TABLE ${q.name} — table does not exist (action: ${action.slice(0, 60)})`);
    return;
  }
  const tbl = db.getTable(q);
  if (!tbl) return; // system table — ignore column-level checks

  // RENAME TO
  const renameTo = /^rename\s+to\s+((?:${IDENT}\s*\.\s*)?${IDENT})/i.exec(action);
  if (renameTo) {
    const nq = normQualifiedTable(renameTo[1]);
    if (nq.schema === 'public') {
      db.tables.delete(q.name);
      if (db.tables.has(nq.name)) err(db, ctx, 'DUP-TABLE', `ALTER TABLE RENAME TO ${nq.name} — target name already exists`);
      db.tables.set(nq.name, tbl);
    }
    return;
  }

  // RENAME COLUMN
  const renameCol = /^rename\s+(?:column\s+)?((?:"[^"]+"|[A-Za-z_][\w$]*))\s+to\s+((?:"[^"]+"|[A-Za-z_][\w$]*))/i.exec(action);
  if (renameCol) {
    const from = normIdent(renameCol[1]);
    const to = normIdent(renameCol[2]);
    if (!tbl.cols.has(from)) {
      if (guardAllows(db, ctx.guard, q.name).ok) err(db, ctx, 'COL', `ALTER TABLE ${q.name} RENAME COLUMN ${from} — column does not exist`);
      return;
    }
    tbl.cols.delete(from);
    tbl.cols.set(to, { notnull: false, def: true });
    return;
  }

  // ADD COLUMN
  const addCol = /^add\s+(?:column\s+)?(if\s+not\s+exists\s+)?((?:"[^"]+"|[A-Za-z_][\w$]*))\s+([\s\S]*)$/i.exec(action);
  const isConstraint = /^add\s+(constraint|foreign\s+key|primary\s+key|unique\s*\(|check\s*\(|exclude\b|like\s+)/i.test(action);
  if (addCol && !isConstraint) {
    const colName = normIdent(addCol[2]);
    const def = addCol[3];
    if (!tbl.cols.has(colName)) {
      tbl.cols.set(colName, { notnull: /\bnot\s+null\b/i.test(def), def: true });
    }
    const ref = new RegExp(String.raw`\breferences\s+((?:${IDENT}\s*\.\s*)?${IDENT})\s*(?:\(([^)]*)\))?`, 'i').exec(def);
    if (ref) {
      const refQ = normQualifiedTable(ref[1]);
      if (!db.hasTable(refQ)) {
        if (!isWhitelistedTable(refQ)) err(db, ctx, 'FK', `ALTER TABLE ${q.name} ADD COLUMN ${colName} REFERENCES ${refQ.name} — table not created yet`);
      } else if (ref[2] && refQ.schema === 'public') {
        const rt = db.getTable(refQ);
        if (rt) for (const rc of ref[2].split(',').map((c) => normIdent(c)).filter(Boolean)) {
          if (!rt.cols.has(rc)) warn(db, ctx, 'FK-COL', `ALTER TABLE ${q.name} ADD COLUMN ${colName} REFERENCES ${refQ.name}(${rc}) — column not found`);
        }
      }
    }
    return;
  }

  // ADD CONSTRAINT (incl. FOREIGN KEY / PRIMARY KEY / UNIQUE / CHECK)
  const addCon = /^add\s+(?:constraint\s+)?((?:"[^"]+"|[A-Za-z_][\w$]*))\s+(foreign\s+key|primary\s+key|unique|check|exclude)/i.exec(action);
  if (addCon) {
    const ctype = addCon[2].toLowerCase();
    if (ctype.startsWith('foreign key')) {
      const fk = /foreign\s+key\s*\(([^)]*)\)\s*references\s+((?:${IDENT}\s*\.\s*)?${IDENT})\s*(?:\(([^)]*)\))?/i.exec(action);
      if (fk) {
        const cols = fk[1].split(',').map((c) => normIdent(c)).filter(Boolean);
        for (const c of cols) if (!tbl.cols.has(c)) {
          if (guardAllows(db, ctx.guard, q.name).ok) err(db, ctx, 'COL', `ALTER TABLE ${q.name} ADD FOREIGN KEY (${c}) — column does not exist`);
        }
        const refQ = normQualifiedTable(fk[2]);
        if (!db.hasTable(refQ) && !isWhitelistedTable(refQ)) {
          if (guardAllows(db, ctx.guard, refQ.name).ok) err(db, ctx, 'FK', `ALTER TABLE ${q.name} ADD FOREIGN KEY ... REFERENCES ${refQ.name} — table not created yet`);
        } else {
          tbl.fks.push({ col: cols[0], refTable: db.tableKey(refQ), refCol: fk[3] ? fk[3].split(',')[0].trim() : null });
        }
      }
    } else if (ctype.startsWith('primary key') || ctype.startsWith('unique')) {
      const pk = new RegExp(String.raw`${ctype.startsWith('primary') ? 'primary\\s+key' : 'unique'}\s*\(([^)]*)\)`, 'i').exec(action);
      if (pk) for (const c of pk[1].split(',').map((x) => normIdent(x)).filter(Boolean)) {
        if (!tbl.cols.has(c) && guardAllows(db, ctx.guard, q.name).ok) err(db, ctx, 'COL', `ALTER TABLE ${q.name} ADD ${ctype} (${c}) — column does not exist`);
      }
    }
    return;
  }

  // ALTER COLUMN
  const altCol = /^alter\s+(?:column\s+)?((?:"[^"]+"|[A-Za-z_][\w$]*))\s+([\s\S]*)$/i.exec(action);
  if (altCol) {
    const colName = normIdent(altCol[1]);
    if (!tbl.cols.has(colName)) {
      if (guardAllows(db, ctx.guard, q.name).ok) err(db, ctx, 'COL', `ALTER TABLE ${q.name} ALTER COLUMN ${colName} — column does not exist (${altCol[2].slice(0, 50)})`);
      return;
    }
    const sub = altCol[2].toLowerCase();
    if (sub.startsWith('set not null')) tbl.cols.get(colName).notnull = true;
    else if (sub.startsWith('drop not null')) tbl.cols.get(colName).notnull = false;
    return;
  }

  // DROP COLUMN
  const dropCol = /^drop\s+(?:column\s+)?(if\s+exists\s+)?((?:"[^"]+"|[A-Za-z_][\w$]*))/i.exec(action);
  if (dropCol && !/^drop\s+constraint/i.test(action)) {
    const colName = normIdent(dropCol[2]);
    if (!tbl.cols.has(colName) && !dropCol[1]) {
      if (guardAllows(db, ctx.guard, q.name).ok) err(db, ctx, 'COL', `ALTER TABLE ${q.name} DROP COLUMN ${colName} — column does not exist (no IF EXISTS)`);
    }
    tbl.cols.delete(colName);
    return;
  }

  // ENABLE / FORCE / DISABLE ROW LEVEL SECURITY — target already validated
  // other actions (drop constraint, owner to, etc.) — accepted
}

// ---------------------------------------------------------------------------
// DO blocks & guards
// ---------------------------------------------------------------------------

function extractDollarBody(s, fromIdx) {
  const idx = fromIdx != null ? fromIdx : 0;
  const rest = s.slice(idx);
  const m = /\$\$|\$[A-Za-z_][A-Za-z0-9_]*\$/.exec(rest);
  if (!m) return null;
  const tag = m[0];
  const start = idx + m.index + tag.length;
  const end = s.indexOf(tag, start);
  if (end === -1) return s.slice(start);
  return s.slice(start, end);
}

function analyzeGuards(body) {
  // Detect existence guards: information_schema.tables / columns, pg_tables, pg_class, to_regclass
  const tables = new Map(); // table -> column | null
  const re = /(table_name|tablename|relname)\s*=\s*'([A-Za-z_][\w$]*)'/gi;
  let mm;
  let lastTable = null;
  while ((mm = re.exec(body)) !== null) {
    const key = mm[1].toLowerCase();
    const val = mm[2];
    // only treat as table guard if an information_schema / pg_tables / pg_class query is nearby
    const windowStart = Math.max(0, mm.index - 300);
    const ctxWindow = body.slice(windowStart, mm.index);
    const isTableGuardCtx = /(information_schema\s*\.\s*tables|pg_catalog\s*\.\s*pg_tables|pg_tables|pg_class|pg_catalog\s*\.\s*pg_class)/i.test(ctxWindow);
    if (!isTableGuardCtx) continue;
    tables.set(val.toLowerCase(), null);
    lastTable = val.toLowerCase();
    // look ahead for column_name = 'x' belonging to this guard
    const ahead = body.slice(mm.index, mm.index + 300);
    const cm = /column_name\s*=\s*'([A-Za-z_][\w$]*)'/i.exec(ahead);
    if (cm && /(information_schema\s*\.\s*columns|pg_attribute)/i.test(ahead)) {
      tables.set(val.toLowerCase(), cm[1].toLowerCase());
    }
  }
  // to_regclass('public.x')
  const re2 = /to_regclass\s*\(\s*'((?:public\.)?[A-Za-z_][\w$]*)'\s*\)/gi;
  while ((mm = re2.exec(body)) !== null) {
    tables.set(mm[1].replace(/^public\./, '').toLowerCase(), null);
  }
  if (tables.size === 0) return null;
  return { tables };
}

function processDoBody(db, body, ctx, guard) {
  const subCtx = makeContext(ctx.file, ctx.idx, ctx.source, guard);
  const stmts = splitStatements(body);
  for (const st of stmts) {
    const g = guardAllows(db, guard, null);
    if (!g.ok) continue; // whole block skipped (guard unsatisfied)
    processStatement(db, st, subCtx, {});
  }
}

function advisoryScanBody(db, body, ctx, fname) {
  const stmts = splitStatements(body);
  for (const st of stmts) {
    const m = new RegExp(String.raw`\bfrom\s+(?:only\s+)?((?:${IDENT}\s*\.\s*)?${IDENT})`, 'i').exec(st);
    if (m) {
      const q = normQualifiedTable(m[1]);
      if (q.schema === 'public' && !db.hasTable(q) && !BARE_KNOWN_RELATIONS.has(q.name)) {
        warn(db, ctx, 'SQL-FN', `LANGUAGE sql function ${fname} references ${q.name} which does not exist yet (validated at CREATE time)`);
      }
    }
  }
}

// ---------------------------------------------------------------------------
// FROM / JOIN target scanning
// ---------------------------------------------------------------------------

function scanFromTargets(db, s, ctx, guard) {
  // collect CTE names
  const cteNames = new Set();
  const cteRe = new RegExp(String.raw`\bwith\s+(?:recursive\s+)?((?:${IDENT}\s*\.\s*)?${IDENT})\s+as\s*\(`, 'gi');
  let m;
  while ((m = cteRe.exec(s)) !== null) cteNames.add(normIdent(m[1]));
  // ", name as (" continuation inside WITH clause
  const withIdx = /\bwith\s+(?:recursive\s+)?/i.exec(s);
  if (withIdx) {
    const contRe = new RegExp(String.raw`,\s*(${IDENT})\s+as\s*\(`, 'gi');
    const tail = s.slice(withIdx.index);
    while ((m = contRe.exec(tail)) !== null) cteNames.add(normIdent(m[1]));
  }
  const refRe = new RegExp(String.raw`\b(?:from|join)\s+(?:only\s+|lateral\s+)?((?:${IDENT}\s*\.\s*)?${IDENT})\s*(?:as\s+)?((?:"[^"]+"|[A-Za-z_][\w$]*))?`, 'gi');
  while ((m = refRe.exec(s)) !== null) {
    const raw = m[1];
    const after = s.slice(m.index + m[0].length, m.index + m[0].length + 1);
    // skip function calls: "from unnest(" — the regex stops before '(', check next non-space char
    const nextChar = s[m.index + m[0].length];
    if (nextChar === '(') continue;
    if (/^(select|where|on|using|group|order|limit|offset|union|except|intersect|for|returning|when|set|values|do|and|or|left|right|inner|cross|full|join|lateral)$/i.test(raw)) continue;
    const q = normQualifiedTable(raw);
    if (!q) continue;
    if (cteNames.has(q.name)) continue;
    if (q.schema !== 'public') {
      if (SCHEMA_WHITELIST.has(q.schema)) continue;
      // unknown schema — advisory
      continue;
    }
    if (BARE_KNOWN_RELATIONS.has(q.name)) continue;
    if (db.hasTable(q)) continue;
    if (db.views.has(q.name)) continue;
    if (guardAllows(db, guard || ctx.guard, q.name).ok === false) continue; // guarded
    err(db, ctx, 'FROM', `FROM/JOIN ${q.name} — table does not exist`);
  }
}

// ---------------------------------------------------------------------------
// file-level replay
// ---------------------------------------------------------------------------

function replay(fileList, opts) {
  opts = opts || {};
  const errors = [];
  const warnings = [];
  const db = new Db((severity, kind, msg, ctx) => {
    const rec = { severity, kind, file: ctx.file, idx: ctx.idx, msg, source: (ctx.source || '').slice(0, 220) };
    if (severity === 'error') errors.push(rec);
    else warnings.push(rec);
  });
  const perFile = [];
  for (const f of fileList) {
    const before = errors.length;
    let sql;
    try {
      sql = require('fs').readFileSync(f, 'utf8');
    } catch (e) {
      errors.push({ severity: 'error', kind: 'IO', file: f, idx: -1, msg: String(e), source: '' });
      continue;
    }
    const stmts = splitStatements(sql);
    stmts.forEach((st, i) => {
      processStatement(db, st, makeContext(require('path').basename(f), i, st, null), {});
    });
    perFile.push({ file: require('path').basename(f), errors: errors.length - before, statements: stmts.length });
  }
  return { db, errors, warnings, perFile };
}

module.exports = {
  splitStatements, splitTopLevel, extractParen, normIdent, normQualifiedTable,
  processStatement, makeContext, replay, Db, analyzeGuards, extractDollarBody,
  scanFromTargets, guardAllows,
};
