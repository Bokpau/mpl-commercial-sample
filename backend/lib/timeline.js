/**
 * Per-second timeline module.
 *
 * Loads internal timelines (backend/data/timelines/*.json), resolves raw aliases to
 * canonical keys (Identity Rule 0), and serves windows of the data in the PUBLIC
 * schema `timeline-v1` (docs/timeline-schema-v1.md). The internal format never
 * leaves this module.
 */
const fs = require('fs');
const path = require('path');
const { aliases, resolveTeamKey, resolvePlayerKey, teamDisplayCode } = require('./stats');

const TIMELINE_DIR = path.join(__dirname, '..', 'data', 'timelines');
const PUBLIC_SCHEMA = 'timeline-v1';
const FIELDS = ['x', 'y', 'gold', 'xp', 'level', 'hp', 'hp_max', 'alive', 'visible_to_enemy'];
const MAX_FRAMES = 1200;

// --- load + resolve once at startup -----------------------------------------
const docs = new Map();
for (const file of fs.readdirSync(TIMELINE_DIR).filter((f) => f.endsWith('.json'))) {
  const raw = JSON.parse(fs.readFileSync(path.join(TIMELINE_DIR, file), 'utf8'));
  const players = raw.players.map((p) => {
    const player_key = resolvePlayerKey(p.ign_raw);
    const team_key = resolveTeamKey(p.team_raw);
    if (!player_key || !team_key) {
      throw new Error(`Rule 0 violation in ${file}: cannot resolve "${p.ign_raw}" / "${p.team_raw}"`);
    }
    return { ...p, player_key, team_key };
  });
  const teamKeyOf = (side) => players.find((p) => p.side === side).team_key;
  docs.set(raw.meta.battle_id, {
    ...raw,
    players,
    teams: { blue: teamKeyOf('blue'), red: teamKeyOf('red') }
  });
}

function teamInfo(teamKey, regionScope) {
  const t = aliases.teams[teamKey];
  return { team_key: teamKey, code: teamDisplayCode(teamKey, regionScope), name: t.name, color: t.color };
}

function getDoc(battleId) {
  return docs.get(String(battleId)) || null;
}

function allDocs() {
  return [...docs.values()].sort((a, b) => a.meta.game_seq - b.meta.game_seq);
}

/** Finished games with per-second data in the given regions, game_seq ordered. */
function listFinishedGames(regionList, regionScope) {
  return allDocs()
    .filter((d) => d.meta.status === 'final' && regionList.includes(d.meta.region))
    .map((d) => summary(d, regionScope));
}

function summary(doc, regionScope = doc.meta.region) {
  const m = doc.meta;
  const blue = teamInfo(doc.teams.blue, regionScope);
  const red = teamInfo(doc.teams.red, regionScope);
  return {
    battle_id: m.battle_id,
    region: m.region,
    tournament: m.tournament,
    match_id: m.match_id,
    game_no: m.game_no,
    game_seq: m.game_seq,
    played_at: m.played_at,
    duration_sec: m.duration_sec,
    status: m.status,
    blue_team: blue.code,
    red_team: red.code,
    winner: m.status === 'final' ? (m.winner_side === 'blue' ? blue.code : red.code) : null,
    sample_data: Boolean(doc.sample_data)
  };
}

/** Team gold per side at second t. */
function teamGold(doc, t) {
  const out = { blue: 0, red: 0 };
  for (const p of doc.players) out[p.side] += doc.series.gold[p.slot][t];
  return out;
}

function playerList(doc) {
  return doc.players.map((p) => ({
    slot: p.slot,
    side: p.side,
    player_key: p.player_key,
    ign: aliases.players[p.player_key].ign,
    role: p.role,
    hero: p.hero,
    team_key: p.team_key
  }));
}

/** Public-schema event (slots kept; consumers join on players[].slot). */
function publicEvent(e) {
  const { t, type, team, ...rest } = e;
  return { t, type, team, ...rest };
}

/**
 * Validate window params. Returns { error } or { from, to, step, fields }.
 * Never silently repairs input (fail closed).
 */
function parseWindow(doc, query, { maxFrames = MAX_FRAMES } = {}) {
  const D = doc.meta.duration_sec;
  const intParam = (name, def) => {
    if (query[name] === undefined || query[name] === '') return def;
    const s = String(query[name]);
    if (!/^\d{1,5}$/.test(s)) return NaN;
    return Number(s);
  };
  const from = intParam('from', 0);
  const to = intParam('to', D);
  const step = intParam('step', 1);
  if ([from, to, step].some(Number.isNaN)) {
    return { error: 'INVALID_WINDOW', message: 'from, to and step must be non-negative integers (seconds).' };
  }
  if (from > to || to > D) {
    return { error: 'INVALID_WINDOW', message: `Window must satisfy 0 <= from <= to <= ${D} (game duration).` };
  }
  if (step < 1 || step > 60) {
    return { error: 'INVALID_WINDOW', message: 'step must be between 1 and 60 seconds.' };
  }
  let fields = FIELDS;
  if (query.fields !== undefined && query.fields !== '') {
    fields = String(query.fields).split(',').map((f) => f.trim());
    const bad = fields.filter((f) => !FIELDS.includes(f));
    if (bad.length || !fields.length) {
      return { error: 'INVALID_FIELDS', message: `Unknown field(s): ${bad.join(', ')}. Allowed: ${FIELDS.join(', ')}.` };
    }
  }
  const frames = Math.floor((to - from) / step) + 1;
  if (maxFrames && frames > maxFrames) {
    return { error: 'WINDOW_TOO_LARGE', message: `Window has ${frames} frames; the limit is ${maxFrames}. Raise step or narrow from/to.` };
  }
  return { from, to, step, fields };
}

/** Build a public `timeline-v1` payload for a validated window. */
function buildWindow(doc, { from, to, step, fields }) {
  const scope = doc.meta.region;
  const frames = [];
  for (let t = from; t <= to; t += step) {
    const gold = teamGold(doc, t);
    frames.push({
      t,
      gold_diff: gold.blue - gold.red,
      team_gold: gold,
      players: doc.players.map((p) => fields.map((f) => doc.series[f][p.slot][t]))
    });
  }
  return {
    schema: PUBLIC_SCHEMA,
    sample_data: Boolean(doc.sample_data),
    game: summary(doc, scope),
    teams: { blue: teamInfo(doc.teams.blue, scope), red: teamInfo(doc.teams.red, scope) },
    players: playerList(doc),
    window: { from, to, step, columns: fields, frame_count: frames.length },
    frames,
    events: doc.events.filter((e) => e.t >= from && e.t <= to).map(publicEvent)
  };
}

/** CSV rows (one per player per second) in the public schema. */
function* csvRows(doc) {
  const scope = doc.meta.region;
  const players = playerList(doc).map((p) => ({ ...p, team_code: teamDisplayCode(p.team_key, scope) }));
  yield ['battle_id', 't', 'slot', 'side', 'player_key', 'ign', 'team_key', 'team_code', 'role', 'hero', ...FIELDS].join(',') + '\n';
  const esc = (v) => (/[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
  for (let t = 0; t <= doc.meta.duration_sec; t++) {
    let chunk = '';
    for (const p of players) {
      const vals = FIELDS.map((f) => doc.series[f][p.slot][t]);
      chunk += [doc.meta.battle_id, t, p.slot, p.side, p.player_key, p.ign, p.team_key, p.team_code, p.role, p.hero, ...vals].map(esc).join(',') + '\n';
    }
    yield chunk;
  }
}

module.exports = {
  PUBLIC_SCHEMA,
  FIELDS,
  getDoc,
  allDocs,
  listFinishedGames,
  summary,
  teamGold,
  teamInfo,
  playerList,
  parseWindow,
  buildWindow,
  csvRows
};
