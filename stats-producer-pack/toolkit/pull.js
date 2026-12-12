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

  const [sub] = rest.filter((a) => !a.startsWith('--') && !Object.values(flags).includes(a));

  if (!cmd || cmd === '--help' || cmd === '-h') {
    console.log(`Usage:
  node toolkit/pull.js me                                   # your licence: regions, modules, limits
  node toolkit/pull.js usage                                # requests today, daily cap, release delay, attribution
  node toolkit/pull.js standings --region <id|licensed>     # module: data
  node toolkit/pull.js players --region <id|licensed> [--team <code>]
  node toolkit/pull.js match-pack --region <id> --teamA <code> --teamB <code>   # module: producer
  node toolkit/pull.js games --region <id|licensed>         # per-second games (module: timeline)
  node toolkit/pull.js timeline --battle <id> [--from 0 --to 600 --step 10 --fields x,y,gold]
  node toolkit/pull.js metrics game --battle <id>           # first blood, turtles, lords, teamfights, comeback, 10-min gold
  node toolkit/pull.js metrics teams --region <id|licensed> # turtle/lord control, teamfight W%, GD@10, comebacks
  node toolkit/pull.js live --region <id|licensed>          # module: live
  node toolkit/pull.js live-state --battle <id>
  node toolkit/pull.js export --battle <id> --format csv|json --out <file>      # module: export

Region ids: mpl-ph, mpl-id, mpl-th, msc-2026, or "licensed" for every region on your licence.`);
    process.exit(0);
  }

  if (!apiKey) {
    console.error('Error: MPL_API_KEY is missing. Copy .env.example to .env and add your tenant key.');
    process.exit(1);
  }

  const q = (obj) => {
    const clean = Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined && v !== ''));
    return new URLSearchParams(clean).toString();
  };
  const battle = encodeURIComponent(flags.battle || '');
  let endpoint = '';
  let outFile = null;
  if (cmd === 'me') endpoint = '/api/me';
  else if (cmd === 'usage') endpoint = '/api/me/usage';
  else if (cmd === 'standings') endpoint = `/api/standings?${q({ region: flags.region || '' })}`;
  else if (cmd === 'players') endpoint = `/api/players?${q({ region: flags.region || '', team: flags.team })}`;
  else if (cmd === 'match-pack') endpoint = `/api/producer/match-pack?${q({ region: flags.region || '', teamA: flags.teamA || '', teamB: flags.teamB || '' })}`;
  else if (cmd === 'games') endpoint = `/api/timeline/games?${q({ region: flags.region || '' })}`;
  else if (cmd === 'timeline') endpoint = `/api/timeline/${battle}?${q({ from: flags.from, to: flags.to, step: flags.step, fields: flags.fields })}`;
  else if (cmd === 'metrics' && sub === 'game') endpoint = `/api/metrics/game/${battle}`;
  else if (cmd === 'metrics' && sub === 'teams') endpoint = `/api/metrics/teams?${q({ region: flags.region || '' })}`;
  else if (cmd === 'live') endpoint = `/api/live/games?${q({ region: flags.region || '' })}`;
  else if (cmd === 'live-state') endpoint = `/api/live/${battle}/state`;
  else if (cmd === 'export') {
    const format = flags.format || 'csv';
    endpoint = `/api/export/${battle}?${q({ format })}`;
    outFile = flags.out || `${flags.battle}.timeline-v1.${format}`;
  } else {
    console.error(`Unknown command: ${cmd}${sub ? ` ${sub}` : ''}. Run with --help.`);
    process.exit(1);
  }

  const res = await fetch(`${apiUrl}${endpoint}`, { headers: { 'x-api-key': apiKey } });
  const type = res.headers.get('content-type') || '';
  if (!res.ok) {
    const body = type.includes('json') ? await res.json() : { message: await res.text() };
    console.error(`API ${res.status} (${body.error || 'ERROR'}): ${body.message || 'Request failed'}`);
    process.exit(1);
  }

  if (outFile) {
    const text = type.includes('json') ? JSON.stringify(await res.json()) : await res.text();
    fs.writeFileSync(outFile, text);
    const attribution = res.headers.get('x-attribution');
    console.log(`Saved ${outFile} (${(text.length / 1024).toFixed(0)} KB, schema ${res.headers.get('x-schema-version')})${attribution ? `. Credit required: "${attribution}"` : ''}`);
    return;
  }
  console.log(JSON.stringify(await res.json(), null, 2));
}

main().catch((err) => {
  console.error('Request failed:', err.message);
  process.exit(1);
});
