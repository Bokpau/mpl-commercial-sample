#!/usr/bin/env node
/**
 * End-to-end smoke test for the tenant gates, per-second data, live feed and export.
 * Starts its own backend on a test port with a fast live clock, runs the checks, stops it.
 *
 * Usage: node scripts/smoke.js
 */
const { spawn } = require('child_process');
const path = require('path');
const crypto = require('crypto');
const fs = require('fs');

const PORT = 4199;
const BASE = `http://127.0.0.1:${PORT}`;
const SECRET = 'smoke-test-secret';
const LIVE_SPEED = 60;
const ROOT = path.join(__dirname, '..');

let passed = 0;
const failures = [];
function check(name, cond, detail = '') {
  if (cond) passed += 1;
  else failures.push(`${name}${detail ? ` — ${detail}` : ''}`);
}

async function get(p, key, extraHeaders = {}) {
  const res = await fetch(`${BASE}${p}`, { headers: { ...(key ? { 'x-api-key': key } : {}), ...extraHeaders } });
  const type = res.headers.get('content-type') || '';
  const body = type.includes('json') ? await res.json() : await res.text();
  return { status: res.status, body, headers: res.headers };
}
async function post(p, key, body) {
  const res = await fetch(`${BASE}${p}`, { method: 'POST', headers: { 'x-api-key': key, 'content-type': 'application/json' }, body: JSON.stringify(body) });
  return { status: res.status, body: await res.json() };
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function b64url(buf) {
  return Buffer.from(buf).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
}
function forgeToken(payload) {
  const body = b64url(JSON.stringify(payload));
  return `${body}.${b64url(crypto.createHmac('sha256', SECRET).update(body).digest())}`;
}

async function readFirstSseEvent(url) {
  const ctrl = new AbortController();
  const res = await fetch(url, { signal: ctrl.signal });
  if (res.status !== 200) {
    ctrl.abort();
    return { status: res.status };
  }
  const reader = res.body.getReader();
  let buf = '';
  const events = [];
  const deadline = Date.now() + 4000;
  while (Date.now() < deadline && events.length < 3) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += Buffer.from(value).toString('utf8');
    let idx;
    while ((idx = buf.indexOf('\n\n')) !== -1) {
      const block = buf.slice(0, idx);
      buf = buf.slice(idx + 2);
      const ev = /event: (\S+)/.exec(block)?.[1];
      const data = /data: (.*)/.exec(block)?.[1];
      events.push({ event: ev, data: data ? JSON.parse(data) : null });
    }
  }
  ctrl.abort();
  return { status: 200, type: res.headers.get('content-type'), events };
}

function dataConsistency() {
  const games = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'games.json'), 'utf8'));
  const dir = path.join(ROOT, 'data', 'timelines');
  for (const f of fs.readdirSync(dir)) {
    const d = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
    const D = d.meta.duration_sec;
    check(`${f}: 10 players`, d.players.length === 10);
    for (const k of Object.keys(d.series)) {
      check(`${f}: series.${k} has 10 x ${D + 1} seconds`, d.series[k].length === 10 && d.series[k].every((a) => a.length === D + 1));
    }
    if (d.meta.status !== 'final') continue;
    const box = games.find((g) => g.battle_id === d.meta.battle_id);
    check(`${f}: box score exists in games.json`, Boolean(box));
    if (!box) continue;
    d.players.forEach((p, slot) => {
      const kills = d.events.filter((e) => e.type === 'kill' && e.killer === slot).length;
      const row = box.players.find((r) => r.ign_raw === p.ign_raw);
      check(`${f}: ${p.ign_raw} kills match box score`, row && row.kills === kills, `${row?.kills} vs ${kills}`);
      check(`${f}: ${p.ign_raw} final gold matches box score`, row && row.gold === d.series.gold[slot][D]);
    });
  }
}

async function run() {
  dataConsistency();

  // --- 1. Gate ---
  check('401 without key', (await get('/api/me')).status === 401);
  check('401 bad key', (await get('/api/me', 'nope')).status === 401);

  // --- 2. Module ---
  const r1 = await get('/api/live/games?region=mpl-ph', 'demo_ph_data_only');
  check('403 MODULE_NOT_LICENSED (data-only -> live)', r1.status === 403 && r1.body.error === 'MODULE_NOT_LICENSED');
  const r2 = await get('/api/export/games?region=mpl-ph', 'demo_ph_producer');
  check('403 MODULE_NOT_LICENSED (broadcast -> export)', r2.status === 403 && r2.body.error === 'MODULE_NOT_LICENSED');

  // --- 3. Validate ---
  check('400 MISSING_REGION', (await get('/api/standings', 'demo_global_full')).body.error === 'MISSING_REGION');
  check('400 INVALID_REGION', (await get('/api/standings?region=mars', 'demo_global_full')).body.error === 'INVALID_REGION');
  check('400 INVALID_BATTLE_ID', (await get('/api/timeline/12ab', 'demo_global_full')).body.error === 'INVALID_BATTLE_ID');
  check('400 INVALID_WINDOW (step=0)', (await get('/api/timeline/202604190101?step=0', 'demo_global_full')).body.error === 'INVALID_WINDOW');
  check('400 INVALID_WINDOW (to > duration)', (await get('/api/timeline/202604190101?to=99999', 'demo_global_full')).body.error === 'INVALID_WINDOW');
  check('400 INVALID_FIELDS', (await get('/api/timeline/202604190101?fields=x,password', 'demo_global_full')).body.error === 'INVALID_FIELDS');
  check('400 INVALID_FORMAT', (await get('/api/export/202604190101?format=xml', 'demo_global_full')).body.error === 'INVALID_FORMAT');
  check('404 GAME_NOT_FOUND', (await get('/api/timeline/999999999', 'demo_global_full')).status === 404);

  // --- 4. Scope ---
  const r3 = await get('/api/standings?region=msl-th', 'demo_ph_data_only');
  check('403 REGION_NOT_LICENSED (PH key -> TH)', r3.status === 403 && r3.body.error === 'REGION_NOT_LICENSED');
  const r4 = await get('/api/standings?region=all', 'demo_global_full');
  check('403 region=all reserved for internal keys', r4.status === 403 && r4.body.error === 'REGION_NOT_LICENSED');
  check('200 region=all for internal admin', (await get('/api/standings?region=all', 'demo_internal_admin')).status === 200);
  const r5 = await get('/api/timeline/202604180601', 'demo_ph_league');
  check('403 REGION_NOT_LICENSED on single game (PH key -> TH game)', r5.status === 403 && r5.body.error === 'REGION_NOT_LICENSED');
  const lic = await get('/api/standings?region=licensed', 'demo_creator');
  check('region=licensed returns union of licence', lic.status === 200 && lic.body.meta.region_list.join() === 'mpl-ph,msl-th');
  check('Rule 9: combined scope shows intl codes', lic.body.standings.some((s) => s.team_code === 'ONIC PH'));
  const reg = await get('/api/standings?region=mpl-ph', 'demo_ph_data_only');
  check('Rule 9: regional scope shows regional codes', reg.body.standings.some((s) => s.team_code === 'ONIC'));

  // --- 5. Per-second data ---
  const w = await get('/api/timeline/202604190102?from=0&to=600&step=60&fields=x,y,gold', 'demo_ph_data_only');
  check('timeline downsample: 11 frames', w.status === 200 && w.body.frames.length === 11, String(w.body.frames?.length));
  check('timeline downsample: 10 players x 3 columns', w.body.frames?.every((f) => f.players.length === 10 && f.players.every((p) => p.length === 3)));
  check('timeline public schema tag', w.body.schema === 'timeline-v1');
  check('timeline players resolved to canonical keys', w.body.players?.every((p) => p.player_key.startsWith('player_')));
  const m = await get('/api/metrics/game/202604190102', 'demo_ph_data_only');
  check('game metrics: comeback detected in comeback game', m.status === 200 && m.body.comeback.is_comeback === true);
  check('game metrics: teamfights + first blood present', m.body.teamfights?.count > 0 && Boolean(m.body.first_blood));
  const tm = await get('/api/metrics/teams?region=msl-th', 'demo_team_scout');
  check('team metrics: TH teams with small-sample flag', tm.status === 200 && tm.body.teams.length === 2 && tm.body.teams.every((t) => t.small_sample_warning));

  // --- 6. Export ---
  const csv = await get('/api/export/202604180601?format=csv', 'demo_raw_feed');
  const lines = typeof csv.body === 'string' ? csv.body.trim().split('\n') : [];
  check('export CSV: header + (duration+1) x 10 rows', csv.status === 200 && lines.length === 1 + (968 + 1) * 10, String(lines.length));
  check('export CSV: schema + license headers', csv.headers.get('x-schema-version') === 'timeline-v1' && Boolean(csv.headers.get('x-data-license')));
  check('export CSV: attribution header for raw feed', csv.headers.get('x-attribution') === 'Data by BOK MLBB Stats');
  const ej = await get('/api/export/202604180601?format=json', 'demo_team_scout');
  check('export JSON: full game frames', ej.status === 200 && ej.body.frames.length === 969);

  // --- 7. Live ---
  const lg = await get('/api/live/games?region=licensed', 'demo_global_full');
  check('live games listed', lg.status === 200 && lg.body.games.length === 2);
  const ex = await get('/api/live/202604260101/state', 'demo_global_full');
  check('403 LIVE_EXCLUSIVE (global key -> PH live)', ex.status === 403 && ex.body.error === 'LIVE_EXCLUSIVE');
  const st = await get('/api/live/202604260101/state', 'demo_ph_producer');
  check('live state for official broadcaster', st.status === 200 && st.body.players.length === 10 && typeof st.body.gold_diff === 'number');
  check('404 LIVE_GAME_NOT_FOUND for a final game', (await get('/api/live/202604190101/state', 'demo_ph_producer')).status === 404);

  // overlay tokens
  const tok = await post('/api/live/overlay-token', 'demo_ph_producer', { battle_id: '202604260101', ttl_sec: 600 });
  check('overlay token issued', tok.status === 200 && typeof tok.body.overlay_token === 'string');
  check('400 INVALID_TTL', (await post('/api/live/overlay-token', 'demo_ph_producer', { battle_id: '202604260101', ttl_sec: 5 })).body.error === 'INVALID_TTL');
  const sse = await readFirstSseEvent(`${BASE}/api/live/202604260101/stream?overlay_token=${encodeURIComponent(tok.body.overlay_token)}`);
  check('SSE stream with overlay token: 200 event-stream', sse.status === 200 && /text\/event-stream/.test(sse.type));
  check('SSE stream: init then ticks', sse.events?.[0]?.event === 'init' && sse.events.slice(1).every((e) => e.event === 'tick') && sse.events.length >= 2, JSON.stringify(sse.events?.map((e) => e.event)));
  const adminTok = await post('/api/live/overlay-token', 'demo_internal_admin', { battle_id: '202604250601', ttl_sec: 600 });
  const mismatch = await get(`/api/live/202604260101/stream?overlay_token=${encodeURIComponent(adminTok.body.overlay_token)}`);
  check('403 TOKEN_GAME_MISMATCH', mismatch.status === 403 && mismatch.body.error === 'TOKEN_GAME_MISMATCH');
  const expired = forgeToken({ t: 'org_ph_broadcast', b: '202604260101', exp: Math.floor(Date.now() / 1000) - 5 });
  check('401 expired overlay token', (await get(`/api/live/202604260101/stream?overlay_token=${expired}`)).status === 401);
  check('401 tampered overlay token', (await get(`/api/live/202604260101/stream?overlay_token=${tok.body.overlay_token}x`)).status === 401);
  check('overlay token not accepted on non-stream routes', (await get(`/api/live/202604260101/state?overlay_token=${encodeURIComponent(tok.body.overlay_token)}`)).status === 401);

  // --- 8. Embargo / release delay (live TH game, 878s at x60 => completes ~14.6s after start) ---
  const e1 = await get('/api/timeline/202604250601', 'demo_global_full');
  check('403 EMBARGOED while live game in progress', e1.status === 403 && e1.body.error === 'EMBARGOED' && e1.body.reason === 'IN_PROGRESS', JSON.stringify(e1.body));
  await sleep(16000);
  const e2 = await get('/api/timeline/202604250601?step=10', 'demo_global_full');
  check('200 post-game after live game ends (no delay plan)', e2.status === 200, JSON.stringify(e2.body).slice(0, 200));
  const e3 = await get('/api/timeline/202604250601', 'demo_creator');
  check('403 EMBARGOED RELEASE_DELAY for creator plan', e3.status === 403 && e3.body.reason === 'RELEASE_DELAY' && Boolean(e3.body.available_at));

  // --- 9. Usage + daily cap (creator: 500/day) ---
  const u = await get('/api/me/usage', 'demo_creator');
  check('usage endpoint shows cap + attribution', u.status === 200 && u.body.requests_per_day === 500 && u.body.attribution_required === 'Data by BOK MLBB Stats');
  let hit429 = null;
  for (let i = 0; i < 510; i++) {
    const r = await get('/api/me', 'demo_creator');
    if (r.status === 429) {
      hit429 = r;
      break;
    }
  }
  check('429 RATE_LIMITED after daily cap', hit429 && hit429.body.error === 'RATE_LIMITED');
  check('usage log written', fs.existsSync(path.join(ROOT, 'logs', 'usage.jsonl')));
}

(async () => {
  const child = spawn(process.execPath, ['index.js'], {
    cwd: ROOT,
    env: { ...process.env, PORT: String(PORT), OVERLAY_SECRET: SECRET, LIVE_SPEED: String(LIVE_SPEED), LIVE_START_SEC: '0' },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  let ready = false;
  child.stdout.on('data', (d) => {
    if (String(d).includes('listening')) ready = true;
  });
  child.stderr.on('data', (d) => process.stderr.write(d));
  for (let i = 0; i < 50 && !ready; i++) await sleep(100);
  try {
    if (!ready) throw new Error('backend did not start');
    await run();
  } catch (err) {
    failures.push(`crashed: ${err.stack || err.message}`);
  } finally {
    child.kill();
  }
  if (failures.length) {
    console.error(`FAIL: ${failures.length} check(s) failed, ${passed} passed`);
    failures.forEach((f) => console.error('  -', f));
    process.exit(1);
  }
  console.log(`PASS: ${passed} checks`);
})();
