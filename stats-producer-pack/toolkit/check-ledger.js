#!/usr/bin/env node
/**
 * Verifies that findings.md inside a work folder has a valid Claim Ledger
 * where every claim cites a toolkit/pull.js command.
 */
const fs = require('fs');
const path = require('path');

const folder = process.argv[2];
if (!folder) {
  console.error('Usage: node toolkit/check-ledger.js <work-folder>');
  process.exit(1);
}

const findingsPath = path.resolve(folder, 'findings.md');
if (!fs.existsSync(findingsPath)) {
  console.error(`FAIL: Missing ${findingsPath}`);
  process.exit(1);
}

const text = fs.readFileSync(findingsPath, 'utf8');
const rows = text
  .split(/\r?\n/)
  .filter((line) => /^\|\s*\d+\s*\|/.test(line));

if (rows.length === 0) {
  console.error('FAIL: No numbered claim rows found in findings.md.');
  process.exit(1);
}

const errors = [];
for (const row of rows) {
  const cols = row
    .split('|')
    .slice(1, -1)
    .map((c) => c.trim());
  const [num, claim, value, sample, source] = cols;
  if (!claim || !value || !sample) {
    errors.push(`Row #${num}: missing claim, value, or sample.`);
  }
  if (!source || !source.includes('toolkit/pull.js')) {
    errors.push(`Row #${num}: Source Command must cite toolkit/pull.js.`);
  }
}

if (errors.length) {
  console.error('FAIL: Claim ledger check failed:');
  for (const e of errors) console.error('  -', e);
  process.exit(1);
}

console.log(`PASS: ${rows.length} claim(s) verified in ${path.relative(process.cwd(), findingsPath)}`);
