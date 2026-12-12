#!/usr/bin/env node
/**
 * Thin, zero-dependency CLI for licensed Stats Producer buyers.
 * Calls ONLY the scoped HTTP API using MPL_API_KEY — never touches Postgres directly.
 */
const fs = require('fs');
const path = require('path');

function loadLocalEnv() {
  const envPath = path.join(__dirname, '..', '.env');
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    const val = trimmed.slice(eq + 1).trim();
    if (!process.env[key]) process.env[key] = val;
  }
}

function parseFlags(argv) {
  const flags = {};
  for (let i = 0; i < argv.length; i++) {
    if (argv[i].startsWith('--')) {
      const k = argv[i].slice(2);
      const v = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : 'true';
      flags[k] = v;
    }
  }
  return flags;
}

async function main() {
  loadLocalEnv();
  const [cmd, ...rest] = process.argv.slice(2);
  const flags = parseFlags(rest);
  const apiUrl = (process.env.MPL_API_URL || 'http://127.0.0.1:4100').replace(/\/+$/, '');
  const apiKey = process.env.MPL_API_KEY || '';

  if (!cmd || cmd === '--help' || cmd === '-h') {
    console.log(`Usage:
  node toolkit/pull.js me
  node toolkit/pull.js standings --region <mpl-ph|mpl-id|msc-2026|all>
  node toolkit/pull.js players --region <region> [--team <code>]
  node toolkit/pull.js match-pack --region <region> --teamA <code> --teamB <code>`);
    process.exit(0);
  }

  if (!apiKey) {
    console.error('Error: MPL_API_KEY is missing. Copy .env.example to .env and add your tenant key.');
    process.exit(1);
  }

  let endpoint = '';
  if (cmd === 'me') {
    endpoint = '/api/me';
  } else if (cmd === 'standings') {
    const q = new URLSearchParams({ region: flags.region || '' });
    endpoint = `/api/standings?${q}`;
  } else if (cmd === 'players') {
    const params = { region: flags.region || '' };
    if (flags.team) params.team = flags.team;
    endpoint = `/api/players?${new URLSearchParams(params)}`;
  } else if (cmd === 'match-pack') {
    const q = new URLSearchParams({
      region: flags.region || '',
      teamA: flags.teamA || '',
      teamB: flags.teamB || ''
    });
    endpoint = `/api/producer/match-pack?${q}`;
  } else {
    console.error(`Unknown command: ${cmd}`);
    process.exit(1);
  }

  const res = await fetch(`${apiUrl}${endpoint}`, {
    headers: { 'x-api-key': apiKey }
  });
  const body = await res.json();

  if (!res.ok) {
    console.error(`API ${res.status} (${body.error || 'ERROR'}): ${body.message || 'Request failed'}`);
    process.exit(1);
  }

  console.log(JSON.stringify(body, null, 2));
}

main().catch((err) => {
  console.error('Request failed:', err.message);
  process.exit(1);
});
