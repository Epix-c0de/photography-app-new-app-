#!/usr/bin/env node
/**
 * sync-env.js — regenerate every app's env file from the MASTER .env.
 *
 * Usage:  node scripts/sync-env.js
 *
 * Why this exists: Next.js, Expo and dotenv each only read `.env` from their
 * OWN project root, and some apps need different values for the same concept
 * (user-app points at the mobile Supabase project, admin-app at the web one).
 * So the master file holds one canonical namespace and this script maps it
 * into each app's native file.
 *
 * Master file:  .env  (repo root, gitignored — never committed)
 * Generated files carry a "GENERATED" header — edit the master, not them.
 */
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const MASTER = path.join(ROOT, '.env');

if (!fs.existsSync(MASTER)) {
  console.error('Missing master env file:', MASTER);
  process.exit(1);
}

// ── parse master ────────────────────────────────────────────────────
const vars = {};
for (const raw of fs.readFileSync(MASTER, 'utf8').split(/\r?\n/)) {
  const line = raw.trim();
  if (!line || line.startsWith('#')) continue;
  const eq = line.indexOf('=');
  if (eq === -1) continue;
  vars[line.slice(0, eq).trim()] = line.slice(eq + 1);
}

const HEADER =
  '# GENERATED from the master .env — do not edit by hand.\n' +
  '# Edit .env at the repo root, then run:  node scripts/sync-env.js\n';

function pick(mapping) {
  // mapping: { targetKey: masterKey }
  const out = [];
  for (const [target, source] of Object.entries(mapping)) {
    if (!(source in vars)) {
      console.warn(`  ! master missing ${source} (needed for ${target})`);
      continue;
    }
    out.push(`${target}=${vars[source]}`);
  }
  return out;
}

function pickPrefix(prefix) {
  const out = [];
  for (const [k, v] of Object.entries(vars)) {
    if (k.startsWith(prefix)) out.push(`${k.slice(prefix.length)}=${v}`);
  }
  return out;
}

function pickOnly(keys) {
  return keys.filter((k) => k in vars).map((k) => `${k}=${vars[k]}`);
}

// ── targets ─────────────────────────────────────────────────────────
const targets = [
  {
    file: 'super-admin-dashboard/.env.local',
    lines: pick({
      NEXT_PUBLIC_SUPABASE_URL: 'SUPABASE_URL_WEB',
      NEXT_PUBLIC_SUPABASE_ANON_KEY: 'SUPABASE_ANON_KEY_WEB',
      SUPABASE_SERVICE_ROLE_KEY: 'SUPABASE_SERVICE_ROLE_KEY',
    }),
  },
  {
    file: 'split-apps/user-app/.env',
    lines: pick({
      EXPO_PUBLIC_SUPABASE_URL: 'SUPABASE_URL_MOBILE',
      EXPO_PUBLIC_SUPABASE_ANON_KEY: 'SUPABASE_ANON_KEY_MOBILE',
      EXPO_PUBLIC_GOOGLE_CLIENT_ID: 'GOOGLE_CLIENT_ID',
    }),
  },
  {
    file: 'split-apps/admin-app/.env',
    lines: pick({
      EXPO_PUBLIC_SUPABASE_URL: 'SUPABASE_URL_WEB',
      EXPO_PUBLIC_SUPABASE_ANON_KEY: 'SUPABASE_ANON_KEY_WEB',
      EXPO_PUBLIC_GOOGLE_CLIENT_ID: 'GOOGLE_CLIENT_ID',
    }),
  },
  {
    file: 'picpeak/backend/.env',
    lines: pickPrefix('PICPEAK_'),
  },
  {
    file: 'picpeak/frontend/.env',
    lines: pickOnly(['VITE_API_URL']),
  },
  {
    file: 'picpeak/.env',
    lines: [...pickPrefix('COMPOSE_'), ...pickOnly(['VITE_API_URL'])],
  },
];

// ── write ───────────────────────────────────────────────────────────
let wrote = 0;
for (const t of targets) {
  const dest = path.join(ROOT, t.file);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  const content = `${HEADER}${t.lines.join('\n')}\n`;
  fs.writeFileSync(dest, content, 'utf8');
  console.log(`wrote ${t.file} (${t.lines.length} vars)`);
  wrote++;
}
console.log(`\n${wrote} env files regenerated from master .env`);
