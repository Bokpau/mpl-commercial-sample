/**
 * Live simulator: loops each `live_sim` timeline on a wall clock so the live feed,
 * overlays and embargo rules can be demonstrated without a real match in progress.
 *
 * Production swaps this file for the real ingest: the routes, payloads and gates stay the same.
 */
const { aliases } = require('./stats');
const { allDocs, teamGold, teamInfo, summary } = require('./timeline');

const SPEED = Math.max(0.1, Number(process.env.LIVE_SPEED || 1));
const START_OFFSET = Math.max(0, Number(process.env.LIVE_START_SEC || 240));
const HOLD_SEC = 30; // show the final state this long before the game restarts
const CLOCK_START = Date.now();

const TURTLE_FIRST = 120;
const TURTLE_RESPAWN = 150;
const TURTLE_LAST_SPAWN = 600;
const LORD_FIRST = 480;
const LORD_RESPAWN = 180;

function liveDocs() {
  return allDocs().filter((d) => d.meta.status === 'live_sim');
}

/** Where a looping live game is right now. */
function clock(doc, now = Date.now()) {
  const D = doc.meta.duration_sec;
  const cycle = D + HOLD_SEC;
  const elapsed = ((now - CLOCK_START) / 1000) * SPEED + START_OFFSET;
  const loop = Math.floor(elapsed / cycle);
  const inLoop = elapsed - loop * cycle;
  const finished = inLoop >= D;
  const t = finished ? D : Math.floor(inLoop);
  // wall time at which the most recent run reached its final second
  const completionGameSec = finished ? loop * cycle + D : loop >= 1 ? (loop - 1) * cycle + D : null;
  const completedAt =
    completionGameSec === null || completionGameSec < START_OFFSET
      ? null
      : CLOCK_START + ((completionGameSec - START_OFFSET) / SPEED) * 1000;
  return { t, phase: finished ? 'final' : 'live', loop, completed_at: completedAt };
}

/**
 * When can a tenant read a game's post-game data (timeline, metrics, replay, export)?
 * final games: played_at + duration + release_delay_sec
 * live_sim games: last completed run + release_delay_sec (never while the first run is in progress)
 */
function postGameAvailability(doc, tenant, now = Date.now()) {
  const delayMs = (tenant.limits?.release_delay_sec || 0) * 1000;
  let endedAt;
  if (doc.meta.status === 'live_sim') {
    endedAt = clock(doc, now).completed_at;
    if (endedAt === null) return { available: false, reason: 'IN_PROGRESS', available_at: null };
  } else {
    endedAt = Date.parse(doc.meta.played_at) + doc.meta.duration_sec * 1000;
  }
  const availableAt = endedAt + delayMs;
  if (availableAt > now) return { available: false, reason: delayMs ? 'RELEASE_DELAY' : 'IN_PROGRESS', available_at: new Date(availableAt).toISOString() };
  return { available: true };
}

function objectiveTimer(events, t, type, first, respawn, lastSpawn = Infinity) {
  let nextSpawn = first;
  let lastTaken = null;
  for (const e of events) {
    if (e.t > t) break;
    if (e.type !== type) continue;
    lastTaken = { t: e.t, team: e.team };
    nextSpawn = e.t + respawn;
  }
  if (nextSpawn > lastSpawn) return { alive: false, next_spawn_t: null, last_taken: lastTaken };
  return { alive: t >= nextSpawn, next_spawn_t: t >= nextSpawn ? null : nextSpawn, last_taken: lastTaken };
}

/** Snapshot of a live game at its current (or given) second. */
function liveState(doc, now = Date.now()) {
  const c = clock(doc, now);
  return stateAt(doc, c.t, c.phase);
}

function stateAt(doc, t, phase = 'live') {
  const scope = doc.meta.region;
  const evs = doc.events.filter((e) => e.t <= t);
  const tally = { blue: { kills: 0, towers: 0, turtles: 0, lords: 0 }, red: { kills: 0, towers: 0, turtles: 0, lords: 0 } };
  for (const e of evs) {
    if (e.type === 'kill') tally[e.team].kills += 1;
    if (e.type === 'tower') tally[e.team].towers += 1;
    if (e.type === 'turtle') tally[e.team].turtles += 1;
    if (e.type === 'lord') tally[e.team].lords += 1;
  }
  const gold = teamGold(doc, t);
  const ign = (slot) => aliases.players[doc.players[slot].player_key].ign;
  const recent = evs
    .filter((e) => ['kill', 'turtle', 'lord', 'tower', 'core'].includes(e.type))
    .slice(-6)
    .map((e) => ({
      t: e.t,
      type: e.type,
      team: e.team,
      ...(e.type === 'kill' ? { killer: ign(e.killer), victim: ign(e.victim), first_blood: Boolean(e.first_blood) } : {}),
      ...(e.type === 'tower' ? { lane: e.lane, tier: e.tier } : {})
    }));
  const blue = teamInfo(doc.teams.blue, scope);
  const red = teamInfo(doc.teams.red, scope);
  return {
    battle_id: doc.meta.battle_id,
    region: doc.meta.region,
    tournament: doc.meta.tournament,
    sample_data: Boolean(doc.sample_data),
    phase,
    t,
    duration_sec: phase === 'final' ? doc.meta.duration_sec : null,
    gold_diff: gold.blue - gold.red,
    teams: {
      blue: { ...blue, gold: gold.blue, ...tally.blue },
      red: { ...red, gold: gold.red, ...tally.red }
    },
    winner: phase === 'final' ? (doc.meta.winner_side === 'blue' ? blue.code : red.code) : null,
    objectives: {
      turtle: objectiveTimer(doc.events, t, 'turtle', TURTLE_FIRST, TURTLE_RESPAWN, TURTLE_LAST_SPAWN),
      lord: objectiveTimer(doc.events, t, 'lord', LORD_FIRST, LORD_RESPAWN)
    },
    players: doc.players.map((p) => ({
      slot: p.slot,
      side: p.side,
      ign: ign(p.slot),
      role: p.role,
      hero: p.hero,
      x: doc.series.x[p.slot][t],
      y: doc.series.y[p.slot][t],
      gold: doc.series.gold[p.slot][t],
      level: doc.series.level[p.slot][t],
      hp: doc.series.hp[p.slot][t],
      hp_max: doc.series.hp_max[p.slot][t],
      alive: doc.series.alive[p.slot][t]
    })),
    recent_events: recent
  };
}

/** Gold-diff history (every `every` seconds) up to second t, for overlay graphs. */
function goldHistory(doc, t, every = 5) {
  const out = [];
  for (let s = 0; s <= t; s += every) {
    const g = teamGold(doc, s);
    out.push({ t: s, gold_diff: g.blue - g.red });
  }
  if (out.length && out[out.length - 1].t !== t) {
    const g = teamGold(doc, t);
    out.push({ t, gold_diff: g.blue - g.red });
  }
  return out;
}

function listLive(regionList) {
  return liveDocs()
    .filter((d) => regionList.includes(d.meta.region))
    .map((d) => {
      const c = clock(d);
      return { ...summary(d), status: c.phase === 'final' ? 'final_hold' : 'live', t: c.t };
    });
}

module.exports = { SPEED, clock, liveDocs, listLive, liveState, stateAt, goldHistory, postGameAvailability };
