'use strict';
/*
 * validate-chain.js — static validation driver for the Epix Visuals migration chain.
 *
 * Usage:
 *   node validate-chain.js                 # replay canonical migrations dir in filename order
 *   node validate-chain.js --files a.sql,b.sql   # replay an explicit ordered file list
 *   node validate-chain.js --dir <path>    # replay another directory in filename order
 *   node validate-chain.js --dump-defs <file.sql>  # dump CREATE TABLE defs found in a file
 *   node validate-chain.js --quiet         # only print summary + errors
 *
 * Exit code 0 = zero replay errors, 1 = errors found.
 */
const fs = require('fs');
const path = require('path');
const sim = require('./sqlsim.js');

const args = process.argv.slice(2);

function argValue(flag) {
  const i = args.indexOf(flag);
  return i >= 0 && args[i + 1] ? args[i + 1] : null;
}

if (argValue('--dump-defs')) {
  const f = argValue('--dump-defs');
  const sql = fs.readFileSync(f, 'utf8');
  const stmts = sim.splitStatements(sql);
  for (const st of stmts) {
    if (/^create\s+(?:temporary\s+|unlogged\s+)?table\b/i.test(st)) {
      console.log(st);
      console.log('---');
    }
  }
  process.exit(0);
}

let files;
if (argValue('--files')) {
  files = argValue('--files').split(',').map((p) => path.resolve(p));
} else {
  const dir = argValue('--dir') || __dirname;
  // plain codepoint sort == byte order for ASCII == how supabase CLI orders migrations
  files = fs.readdirSync(dir).filter((f) => f.endsWith('.sql')).sort().map((f) => path.join(dir, f));
}

const { errors, warnings, perFile } = sim.replay(files);

const quiet = args.includes('--quiet');
if (!quiet) {
  for (const w of warnings) {
    console.log(`[warn ] ${w.file} #${w.idx} [${w.kind}] ${w.msg}`);
    if (w.source) console.log(`         > ${w.source}`);
  }
}
for (const e of errors) {
  console.log(`[ERROR] ${e.file} #${e.idx} [${e.kind}] ${e.msg}`);
  if (e.source) console.log(`         > ${e.source}`);
}

const errFiles = perFile.filter((p) => p.errors > 0);
console.log(`\nReplayed ${files.length} files / ${perFile.reduce((a, b) => a + b.statements, 0)} statements.`);
console.log(`Errors: ${errors.length} (in ${errFiles.length} files) | Warnings: ${warnings.length}`);
if (errFiles.length) {
  console.log('Files with errors:');
  for (const p of errFiles) console.log(`  ${p.file}: ${p.errors}`);
}
process.exit(errors.length ? 1 : 0);
