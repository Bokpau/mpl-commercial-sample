#!/usr/bin/env node
/**
 * Deterministic SAMPLE per-second game generator.
 *
 * Builds believable 1-second MLBB timelines (10 heroes: position, gold, XP, level,
 * HP, alive, vision) plus an event stream (kills, turtle, lord, towers, items, core)
 * and writes them to backend/data/timelines/<battle_id>.json (internal format).
 * Finished games also get a box score appended to backend/data/games.json so that
 * standings / player tables match the per-second data exactly.
 *
 * Every value here is GENERATED SAMPLE DATA, not real match data. A real pipeline
 * export only needs to write the same internal format (see docs/timeline-schema-v1.md).
 *
 * Usage: node scripts/generate-timelines.js
 */
const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, '..', 'data');
const TIMELINE_DIR = path.join(DATA_DIR, 'timelines');

// ---------------------------------------------------------------------------
// Games to generate (edit this list to add a region or a series)
// ---------------------------------------------------------------------------
const ROSTERS = {
  team_tlph: {
    aliases: ['TLPH', 'Team Liquid PH', 'Echo'],
    players: [
      ['Vanta', 'EXP', ['Vanta', 'TLPH.Vanta']],
      ['KarlTzy', 'JGL', ['KarlTzy', 'TLPH.KarlTzy', 'ECHO KarlTzy']],
      ['Sanji', 'MID', ['Sanji', 'TLPH.Sanji']],
      ['Bennyqt', 'GOLD', ['Bennyqt', 'TLPH.Bennyqt']],
      ['Halcyon', 'ROAM', ['Halcyon', 'TLPH.Halcyon']]
    ]
  },
  team_onic_ph: {
    aliases: ['ONIC', 'ONIC PH', 'Fnatic ONIC PH'],
    players: [
      ['Brask', 'EXP', ['Brask', 'ONIC.Brask']],
      ['K1NGKONG', 'JGL', ['K1NGKONG', 'FNOP.K1NGKONG']],
      ['Super Frince', 'MID', ['Super Frince', 'ONIC.SuperFrince']],
      ['Kelra', 'GOLD', ['Kelra', 'ONIC Kelra']],
      ['Mirelle', 'ROAM', ['Mirelle', 'ONIC.Mirelle']]
    ]
  },
  team_srg: {
    aliases: ['SRG', 'Selangor Red Giants'],
    players: [
      ['Tavros', 'EXP', ['Tavros', 'SRG.Tavros']],
      ['Sekys', 'JGL', ['Sekys', 'SRG.Sekys']],
      ['Quill', 'MID', ['Quill', 'SRG.Quill']],
      ['Innocent', 'GOLD', ['Innocent', 'SRG.Innocent']],
      ['Ostra', 'ROAM', ['Ostra', 'SRG.Ostra']]
    ]
  },
  team_bkn: {
    aliases: ['BKN', 'Bangkok Nagas', 'Nagas'],
    players: [
      ['Kaewta', 'EXP', ['Kaewta', 'BKN.Kaewta']],
      ['Rattan', 'JGL', ['Rattan', 'BKN.Rattan']],
      ['Suriya', 'MID', ['Suriya', 'BKN.Suriya']],
      ['Pimmy', 'GOLD', ['Pimmy', 'BKN.Pimmy']],
      ['Nakrob', 'ROAM', ['Nakrob', 'BKN.Nakrob']]
    ]
  },
  team_lnp: {
    aliases: ['LNP', 'Lanna Phoenix', 'Phoenix TH'],
    players: [
      ['Chaiyo', 'EXP', ['Chaiyo', 'LNP.Chaiyo']],
      ['Dao', 'JGL', ['Dao', 'LNP.Dao']],
      ['Manee', 'MID', ['Manee', 'LNP.Manee']],
      ['Thanwa', 'GOLD', ['Thanwa', 'LNP.Thanwa']],
      ['Boonma', 'ROAM', ['Boonma', 'LNP.Boonma']]
    ]
  }
};

const GAMES = [
  // MPL PH — finished Bo3 (TLPH vs ONIC)
  { battle_id: '202604190101', region: 'mpl-ph', tournament: 'MPL PH S17', match_id: 'PH-W3-M1', game_no: 1, played_at: '2026-04-19T09:00:00Z', blue: 'team_tlph', red: 'team_onic_ph', winner: 'blue', story: 'stomp', duration: 842 },
  { battle_id: '202604190102', region: 'mpl-ph', tournament: 'MPL PH S17', match_id: 'PH-W3-M1', game_no: 2, played_at: '2026-04-19T09:40:00Z', blue: 'team_onic_ph', red: 'team_tlph', winner: 'blue', story: 'comeback', duration: 1124 },
  { battle_id: '202604190103', region: 'mpl-ph', tournament: 'MPL PH S17', match_id: 'PH-W3-M1', game_no: 3, played_at: '2026-04-19T10:30:00Z', blue: 'team_tlph', red: 'team_onic_ph', winner: 'blue', story: 'close', duration: 1036 },
  // MSL TH (new region, fictional teams) — finished Bo3 (2-0)
  { battle_id: '202604180601', region: 'msl-th', tournament: 'MSL Thailand (sample)', match_id: 'TH-W1-M1', game_no: 1, played_at: '2026-04-18T11:00:00Z', blue: 'team_bkn', red: 'team_lnp', winner: 'blue', story: 'close', duration: 968 },
  { battle_id: '202604180602', region: 'msl-th', tournament: 'MSL Thailand (sample)', match_id: 'TH-W1-M1', game_no: 2, played_at: '2026-04-18T11:45:00Z', blue: 'team_lnp', red: 'team_bkn', winner: 'red', story: 'comeback', duration: 1088 },
  // MSC 2026 — game 2 of the existing TLPH vs SRG quarterfinal
  { battle_id: '202607180102', region: 'msc-2026', tournament: 'MSC 2026', match_id: 'MSC-QF-M1', game_no: 2, played_at: '2026-07-18T14:45:00Z', blue: 'team_srg', red: 'team_tlph', winner: 'blue', story: 'comeback', duration: 1152 },
  // Live-simulation games (looped by backend/lib/live.js; NOT in games.json box scores)
  { battle_id: '202604260101', region: 'mpl-ph', tournament: 'MPL PH S17 Playoffs', match_id: 'PH-PO-M1', game_no: 1, played_at: null, blue: 'team_onic_ph', red: 'team_tlph', winner: 'red', story: 'close', duration: 996, live_sim: true },
  { battle_id: '202604250601', region: 'msl-th', tournament: 'MSL Thailand (sample)', match_id: 'TH-W2-M1', game_no: 1, played_at: null, blue: 'team_lnp', red: 'team_bkn', winner: 'blue', story: 'stomp', duration: 878, live_sim: true }
];

const HEROES = {
  EXP: ['Yu Zhong', 'Terizla', 'Edith', 'Paquito', 'Cici', 'Lapu-Lapu', 'Arlott', 'Phoveus'],
  JGL: ['Joy', 'Suyou', 'Fredrinn', 'Hayabusa', 'Lancelot', 'Baxia', 'Alpha', 'Fanny'],
  MID: ['Pharsa', 'Yve', 'Valentina', 'Zhuxin', 'Luo Yi', 'Vexana', 'Novaria', 'Kagura'],
  GOLD: ['Harith', 'Granger', 'Beatrix', 'Claude', 'Moskov', 'Karrie', 'Bruno', 'Brody'],
  ROAM: ['Khufra', 'Tigreal', 'Chou', 'Hylos', 'Mathilda', 'Kaja', 'Franco', 'Gatotkaca']
};

const ITEMS = {
  EXP: ['Warrior Boots', 'War Axe', 'Hunter Strike', 'Brute Force Breastplate', 'Oracle', 'Immortality'],
  JGL: ['Ice Retribution', 'Tough Boots', 'Blade of Despair', 'Hunter Strike', 'Malefic Roar', 'Immortality'],
  MID: ['Arcane Boots', 'Clock of Destiny', 'Lightning Truncheon', 'Genius Wand', 'Holy Crystal', 'Blood Wings'],
  GOLD: ['Swift Boots', 'Golden Staff', 'Scarlet Phantom', 'Windtalker', 'Malefic Roar', 'Wind of Nature'],
  ROAM: ['Tough Boots', 'Antique Cuirass', 'Dominance Ice', 'Athena\'s Shield', 'Guardian Helmet', 'Immortality']
};
const ITEM_GOLD = [1500, 3400, 5600, 8000, 10600, 13400];

// ---------------------------------------------------------------------------
// Deterministic RNG
// ---------------------------------------------------------------------------
function mulberry32(seed) {
  let a = seed >>> 0;
  return function rand() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function seedFrom(str) {
  let h = 2166136261;
  for (const ch of str) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return h >>> 0;
}

// ---------------------------------------------------------------------------
// Map geometry (0-100 schematic; blue base bottom-left, red base top-right)
// ---------------------------------------------------------------------------
const BASE = { blue: [11, 89], red: [89, 11] };
const LANES = {
  top: [[12, 88], [12, 12], [88, 12]],
  mid: [[12, 88], [88, 12]],
  bot: [[12, 88], [88, 88], [88, 12]]
};
const TURTLE_PIT = [37, 37];
const LORD_PIT = [63, 63];
// Tower positions as lane progress (0 = blue base, 1 = red base); index 0 = outer
const TOWER_P = { blue: [0.42, 0.31, 0.2], red: [0.58, 0.69, 0.8] };
const LANE_OF = {
  blue: { EXP: 'top', MID: 'mid', GOLD: 'bot' },
  red: { EXP: 'bot', MID: 'mid', GOLD: 'top' }
};
const CAMPS_BLUE = [[24, 62], [30, 76], [44, 78], [22, 46], [40, 63]];
const mirror = ([x, y]) => [100 - x, 100 - y];
const CAMPS = { blue: CAMPS_BLUE, red: CAMPS_BLUE.map(mirror) };

function lanePoint(lane, p) {
  const pts = LANES[lane];
  const segs = [];
  let total = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const len = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
    segs.push(len);
    total += len;
  }
  let d = Math.max(0, Math.min(1, p)) * total;
  for (let i = 0; i < segs.length; i++) {
    if (d <= segs[i] || i === segs.length - 1) {
      const f = segs[i] ? Math.min(1, d / segs[i]) : 0;
      return [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * f, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * f];
    }
    d -= segs[i];
  }
  return pts[pts.length - 1];
}

const round1 = (v) => Math.round(v * 10) / 10;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const respawnSec = (t) => Math.round(clamp(8 + t / 28, 8, 50));
const levelFromXp = (xp) => Math.min(15, 1 + Math.floor(Math.sqrt(xp / 55)));
const HP_BASE = { EXP: [2700, 220], ROAM: [2900, 240], JGL: [2500, 190], MID: [2300, 150], GOLD: [2350, 150] };

// ---------------------------------------------------------------------------
// Event script
// ---------------------------------------------------------------------------
function buildScript(game, rand, players) {
  const D = game.duration;
  const winnerSide = game.winner;
  const loserSide = winnerSide === 'blue' ? 'red' : 'blue';

  // Advantage of the eventual winner over time (-1..1)
  function winnerAdv(t) {
    const f = t / D;
    if (game.story === 'stomp') return 0.55;
    if (game.story === 'comeback') return f < 0.58 ? -0.55 : 0.6;
    return 0.12 + 0.25 * Math.sin(f * Math.PI * 3);
  }
  const blueAdv = (t) => (winnerSide === 'blue' ? winnerAdv(t) : -winnerAdv(t));
  const fightWinner = (t) => (rand() < clamp(0.5 + 0.42 * blueAdv(t), 0.08, 0.92) ? 'blue' : 'red');

  const deadUntil = new Map(); // slot -> second they respawn
  const isAvailable = (slot, t) => (deadUntil.get(slot) || -1) < t;
  const bySide = (side) => players.filter((p) => p.side === side);
  const roleSlot = (side, role) => players.find((p) => p.side === side && p.role === role);

  const events = [];
  const towers = {
    blue: { top: 0, mid: 0, bot: 0 }, // number destroyed per lane
    red: { top: 0, mid: 0, bot: 0 }
  };
  let firstBloodDone = false;

  function pushTower(side, t, laneHint) {
    // side = team that DESTROYS an enemy tower
    const enemy = side === 'blue' ? 'red' : 'blue';
    const lanes = laneHint ? [laneHint, 'mid', 'top', 'bot'] : ['top', 'mid', 'bot'];
    const lane = lanes.find((l) => towers[enemy][l] < 3);
    if (!lane || t >= D) return null;
    const idx = towers[enemy][lane];
    towers[enemy][lane] += 1;
    const pos = lanePoint(lane, TOWER_P[enemy][idx]);
    events.push({ t: Math.round(t), type: 'tower', team: side, lane, tier: idx + 1, x: round1(pos[0]), y: round1(pos[1]) });
    return lane;
  }

  function fight(t0, loc, attackers, defenders, kills, forceWinner = null) {
    const att = [...new Set(attackers)].filter((p) => p && isAvailable(p.slot, t0 - 1));
    const def = [...new Set(defenders)].filter((p) => p && isAvailable(p.slot, t0 - 1));
    if (!att.length || !def.length) return null;
    const winSide = forceWinner || fightWinner(t0);
    const winners = att[0].side === winSide ? att : def;
    const losers = att[0].side === winSide ? def : att;
    let t = t0;
    let count = 0;
    const killsDone = [];
    const want = Math.min(kills, losers.length);
    // occasional trade: losing side picks up one kill first
    if (want >= 2 && rand() < 0.35) {
      const v = winners[Math.floor(rand() * winners.length)];
      const k = losers[Math.floor(rand() * losers.length)];
      killsDone.push(addKill(t, k, v, losers.filter((p) => p !== k), loc));
      t += 1 + Math.floor(rand() * 3);
    }
    const victims = [...losers].sort(() => rand() - 0.5);
    for (const v of victims) {
      if (count >= want) break;
      if (!isAvailable(v.slot, t)) continue;
      const aliveWinners = winners.filter((w) => isAvailable(w.slot, t));
      if (!aliveWinners.length) break;
      const k = aliveWinners[Math.floor(rand() * aliveWinners.length)];
      killsDone.push(addKill(t, k, v, aliveWinners.filter((w) => w !== k), loc));
      count += 1;
      t += 1 + Math.floor(rand() * 4);
    }
    return { winSide, end: t, participants: [...att, ...def].map((p) => p.slot), kills: killsDone };
  }

  function addKill(t, killer, victim, others, loc) {
    const assists = others.filter((o) => isAvailable(o.slot, t)).slice(0, 4).map((o) => o.slot);
    const jitter = () => (rand() - 0.5) * 4;
    const ev = {
      t: Math.round(t),
      type: 'kill',
      team: killer.side,
      killer: killer.slot,
      victim: victim.slot,
      assists,
      x: round1(clamp(loc[0] + jitter(), 3, 97)),
      y: round1(clamp(loc[1] + jitter(), 3, 97))
    };
    if (!firstBloodDone) {
      ev.first_blood = true;
      firstBloodDone = true;
    }
    events.push(ev);
    deadUntil.set(victim.slot, Math.round(t) + respawnSec(t));
    return ev;
  }

  const fights = [];
  const addFight = (f, kind) => f && fights.push({ ...f, kind });

  // Early ganks (70s - 380s)
  const gankTimes = Array.from({ length: 5 + Math.floor(rand() * 3) }, () => 70 + Math.floor(rand() * 310)).sort((a, b) => a - b);
  for (const t of gankTimes) {
    const attSide = rand() < clamp(0.5 + 0.35 * blueAdv(t), 0.15, 0.85) ? 'blue' : 'red';
    const defSide = attSide === 'blue' ? 'red' : 'blue';
    const lane = ['top', 'mid', 'bot'][Math.floor(rand() * 3)];
    const p = attSide === 'blue' ? 0.5 + rand() * 0.08 : 0.5 - rand() * 0.08;
    const loc = lanePoint(lane, p);
    const laneRole = (side) => Object.keys(LANE_OF[side]).find((r) => LANE_OF[side][r] === lane);
    const attackers = [roleSlot(attSide, 'JGL'), roleSlot(attSide, laneRole(attSide))];
    if (rand() < 0.6) attackers.push(roleSlot(attSide, 'ROAM'));
    const defenders = [roleSlot(defSide, laneRole(defSide))];
    if (rand() < 0.3) defenders.push(roleSlot(defSide, 'JGL'));
    addFight(fight(t, loc, attackers, defenders, 1 + (rand() < 0.3 ? 1 : 0), rand() < 0.8 ? attSide : null), 'gank');
  }

  // Turtles: spawn 120s, respawn 150s after kill, none after 600s
  let spawn = 120;
  while (spawn < Math.min(600, D - 60)) {
    const t = spawn + 8 + Math.floor(rand() * 35);
    const f = fight(t - 6, TURTLE_PIT, bySide('blue').slice(0, 2 + Math.floor(rand() * 3)).concat(roleSlot('blue', 'JGL')), bySide('red').slice(0, 2 + Math.floor(rand() * 3)).concat(roleSlot('red', 'JGL')), 1 + Math.floor(rand() * 3));
    const takeSide = f ? f.winSide : fightWinner(t);
    events.push({ t, type: 'turtle', team: takeSide, x: TURTLE_PIT[0], y: TURTLE_PIT[1] });
    addFight(f, 'turtle');
    spawn = t + 150;
  }

  // Mid-game skirmishes
  for (let i = 0; i < 3 + Math.floor(rand() * 3); i++) {
    const t = 400 + Math.floor(rand() * Math.max(60, D * 0.7 - 400));
    const lane = ['top', 'mid', 'bot'][Math.floor(rand() * 3)];
    const loc = lanePoint(lane, 0.4 + rand() * 0.2);
    const f = fight(t, loc, bySide('blue').filter(() => rand() < 0.8), bySide('red').filter(() => rand() < 0.8), 1 + Math.floor(rand() * 3));
    addFight(f, 'skirmish');
    if (f && rand() < 0.6) pushTower(f.winSide, f.end + 15 + Math.floor(rand() * 20), lane);
  }

  // Lord: spawn 480s, respawn 180s after kill; last chance before final push
  spawn = 480;
  while (spawn < D - 120) {
    const t = spawn + 20 + Math.floor(rand() * 70);
    if (t >= D - 90) break;
    const f = fight(t - 8, LORD_PIT, bySide('blue'), bySide('red'), 2 + Math.floor(rand() * 3));
    const takeSide = f ? f.winSide : fightWinner(t);
    events.push({ t, type: 'lord', team: takeSide, x: LORD_PIT[0], y: LORD_PIT[1] });
    addFight(f, 'lord');
    const lane = ['top', 'mid', 'bot'][Math.floor(rand() * 3)];
    pushTower(takeSide, t + 25 + Math.floor(rand() * 15), lane);
    if (rand() < 0.6) pushTower(takeSide, t + 50 + Math.floor(rand() * 15), lane);
    spawn = t + 180;
  }

  // Final teamfight + push, winner breaks a full lane then the core
  const finalT = D - 40;
  const ff = fight(finalT, lanePoint('mid', winnerSide === 'blue' ? 0.62 : 0.38), bySide('blue'), bySide('red'), 3 + Math.floor(rand() * 3), winnerSide);
  addFight(ff, 'final');
  const pushLane = ['top', 'mid', 'bot'].sort((a, b) => towers[loserSide][b] - towers[loserSide][a])[0];
  let tt = finalT + 8;
  while (towers[loserSide][pushLane] < 3) {
    pushTower(winnerSide, tt, pushLane);
    tt += 6;
  }
  const core = BASE[loserSide];
  events.push({ t: D, type: 'core', team: winnerSide, x: core[0], y: core[1] });

  events.sort((a, b) => a.t - b.t || (a.type === 'kill' ? -1 : 1));
  return { events, fights, blueAdv, deadUntil, pushLane };
}

// ---------------------------------------------------------------------------
// Per-second simulation
// ---------------------------------------------------------------------------
function simulate(game) {
  const rand = mulberry32(seedFrom(game.battle_id));
  const D = game.duration;
  const usedHeroes = new Set();
  const pickHero = (role) => {
    const pool = HEROES[role].filter((h) => !usedHeroes.has(h));
    const h = pool[Math.floor(rand() * pool.length)];
    usedHeroes.add(h);
    return h;
  };

  const players = [];
  for (const side of ['blue', 'red']) {
    const teamKey = game[side];
    const roster = ROSTERS[teamKey];
    const teamRaw = roster.aliases[Math.floor(rand() * roster.aliases.length)];
    roster.players.forEach(([ign, role, aliases]) => {
      players.push({
        slot: players.length,
        side,
        role,
        hero: pickHero(role),
        ign_raw: aliases[Math.floor(rand() * aliases.length)],
        team_raw: teamRaw,
        _ign: ign
      });
    });
  }

  const script = buildScript(game, rand, players);
  const { events, fights, blueAdv } = script;

  // Death windows per slot
  const deaths = players.map(() => []);
  for (const e of events) {
    if (e.type === 'kill') deaths[e.victim].push([e.t, e.t + respawnSec(e.t)]);
  }
  const deadAt = (slot, t) => deaths[slot].some(([a, b]) => t >= a && t < b);

  // Fight windows -> target overrides
  const fightWindows = fights.map((f) => {
    const locs = f.kills.length ? f.kills : [{ x: 50, y: 50 }];
    const cx = locs.reduce((s, k) => s + k.x, 0) / locs.length;
    const cy = locs.reduce((s, k) => s + k.y, 0) / locs.length;
    const start = Math.min(...f.kills.map((k) => k.t), f.end) - 14;
    return { start, end: f.end + 2, slots: new Set(f.participants), loc: [cx, cy] };
  });
  const killAt = new Map(); // `${t}:${slot}` -> kill event (victim position pin)
  for (const e of events) if (e.type === 'kill') killAt.set(`${e.t}:${e.victim}`, e);

  // Tower state over time (for lane fronts)
  const towerEvents = events.filter((e) => e.type === 'tower');

  const series = { x: [], y: [], gold: [], xp: [], level: [], hp: [], hp_max: [], alive: [], visible_to_enemy: [] };
  for (const k of Object.keys(series)) for (let i = 0; i < 10; i++) series[k].push([]);

  const state = players.map((p) => ({
    pos: [...BASE[p.side]],
    gold: 0,
    xp: 0,
    hp: 1,
    campIdx: Math.floor(rand() * 5),
    itemsDone: 0
  }));
  const PASSIVE_GOLD = { GOLD: 12.4, JGL: 11.6, MID: 11.0, EXP: 10.4, ROAM: 7.0 };
  const PASSIVE_XP = { GOLD: 10.5, JGL: 12, MID: 11, EXP: 11.5, ROAM: 8.5 };
  const itemEvents = [];
  const eventsByT = new Map();
  for (const e of events) {
    if (!eventsByT.has(e.t)) eventsByT.set(e.t, []);
    eventsByT.get(e.t).push(e);
  }
  let groupTarget = { blue: null, red: null };

  for (let t = 0; t <= D; t++) {
    // event rewards
    for (const e of eventsByT.get(t) || []) {
      if (e.type === 'kill') {
        state[e.killer].gold += 260;
        state[e.killer].xp += 180;
        for (const a of e.assists) {
          state[a].gold += 105;
          state[a].xp += 90;
        }
      } else if (e.type === 'turtle') {
        players.filter((p) => p.side === e.team).forEach((p) => { state[p.slot].gold += 120; state[p.slot].xp += 60; });
      } else if (e.type === 'tower') {
        players.filter((p) => p.side === e.team).forEach((p) => { state[p.slot].gold += 80; });
      } else if (e.type === 'lord') {
        players.filter((p) => p.side === e.team).forEach((p) => { state[p.slot].xp += 120; });
      }
    }

    const destroyed = { blue: { top: 0, mid: 0, bot: 0 }, red: { top: 0, mid: 0, bot: 0 } };
    for (const te of towerEvents) if (te.t <= t) destroyed[te.team === 'blue' ? 'red' : 'blue'][te.lane] += 1;

    if (t % 45 === 0 && t >= 600) {
      for (const side of ['blue', 'red']) {
        const enemy = side === 'blue' ? 'red' : 'blue';
        const lane = ['top', 'mid', 'bot'][Math.floor(rand() * 3)];
        const idx = Math.min(destroyed[enemy][lane], 2);
        const p = TOWER_P[enemy][idx] + (side === 'blue' ? -0.07 : 0.07);
        groupTarget[side] = lanePoint(lane, p);
      }
    }

    players.forEach((p, slot) => {
      const st = state[slot];
      const enemy = p.side === 'blue' ? 'red' : 'blue';
      const dead = deadAt(slot, t);
      const lvl = levelFromXp(st.xp);
      const [hb, hl] = HP_BASE[p.role];
      const hpMax = hb + hl * lvl;

      if (dead) {
        st.pos = [...BASE[p.side]];
        st.hp = 0;
      } else {
        // passive income, scaled mildly by team advantage
        const adv = p.side === 'blue' ? blueAdv(t) : -blueAdv(t);
        if (t >= 15) {
          st.gold += PASSIVE_GOLD[p.role] * (1 + 0.07 * adv);
          st.xp += PASSIVE_XP[p.role] * (1 + 0.05 * adv);
        }

        // target selection
        let target;
        const fw = fightWindows.find((w) => t >= w.start && t <= w.end && w.slots.has(slot));
        const pinned = killAt.get(`${t}:${slot}`);
        if (pinned) target = [pinned.x, pinned.y];
        else if (fw) target = [fw.loc[0] + (rand() - 0.5) * 6, fw.loc[1] + (rand() - 0.5) * 6];
        else if (t < 15) target = BASE[p.side];
        else if (t >= 600 && groupTarget[p.side]) {
          target = [groupTarget[p.side][0] + (rand() - 0.5) * 8, groupTarget[p.side][1] + (rand() - 0.5) * 8];
        } else if (p.role === 'JGL' || (p.role === 'ROAM' && t < 240)) {
          const camps = CAMPS[p.side];
          if (t % 32 === 0) st.campIdx = (st.campIdx + 1) % camps.length;
          const c = camps[st.campIdx];
          target = p.role === 'ROAM' ? [c[0] + 4, c[1] - 4] : c;
        } else if (p.role === 'ROAM') {
          target = lanePoint(t % 120 < 60 ? 'mid' : LANE_OF[p.side].GOLD, p.side === 'blue' ? 0.45 : 0.55);
        } else {
          const lane = LANE_OF[p.side][p.role];
          const ownLost = destroyed[p.side][lane];
          const enemyLost = destroyed[enemy][lane];
          const front = p.side === 'blue'
            ? clamp(0.47 + enemyLost * 0.08 - ownLost * 0.08, 0.15, 0.85)
            : clamp(0.53 + ownLost * 0.08 - enemyLost * 0.08, 0.15, 0.85);
          const wobble = Math.sin((t + slot * 17) / 9) * 0.035;
          target = lanePoint(lane, front + wobble);
        }

        const speed = 2.3;
        const dx = target[0] - st.pos[0];
        const dy = target[1] - st.pos[1];
        const dist = Math.hypot(dx, dy);
        if (pinned || dist <= speed) st.pos = [target[0], target[1]];
        else st.pos = [st.pos[0] + (dx / dist) * speed, st.pos[1] + (dy / dist) * speed];
        st.pos = [clamp(st.pos[0], 2, 98), clamp(st.pos[1], 2, 98)];

        // HP model
        const dyingSoon = deaths[slot].find(([a]) => a > t && a - t <= 3);
        if (dyingSoon) st.hp = Math.max(0.03, st.hp - 0.3);
        else if (fw && t >= fw.end - 6) st.hp = Math.max(0.12, st.hp - (0.04 + rand() * 0.1));
        else if (t > 20 && rand() < 0.05) st.hp = Math.max(0.35, st.hp - rand() * 0.12);
        else st.hp = Math.min(1, st.hp + 0.03);
        if (deaths[slot].some(([, b]) => b === t)) st.hp = 1; // respawn full
      }

      // items
      while (st.itemsDone < ITEM_GOLD.length && st.gold >= ITEM_GOLD[st.itemsDone]) {
        itemEvents.push({ t, type: 'item_complete', team: p.side, player: slot, item: ITEMS[p.role][st.itemsDone] });
        st.itemsDone += 1;
      }

      series.x[slot].push(round1(st.pos[0]));
      series.y[slot].push(round1(st.pos[1]));
      series.gold[slot].push(Math.round(st.gold));
      series.xp[slot].push(Math.round(st.xp));
      series.level[slot].push(levelFromXp(st.xp));
      series.hp_max[slot].push(hpMax);
      series.hp[slot].push(dead ? 0 : Math.round(hpMax * st.hp));
      series.alive[slot].push(dead ? 0 : 1);
    });

    // vision: visible if an alive enemy is within 22 units, or standing in the enemy half
    players.forEach((p, slot) => {
      const x = series.x[slot][t];
      const y = series.y[slot][t];
      const alive = series.alive[slot][t];
      let vis = 0;
      if (alive) {
        const inEnemyHalf = p.side === 'blue' ? y < x - 4 : y > x + 4;
        vis = inEnemyHalf ? 1 : 0;
        if (!vis) {
          for (const q of players) {
            if (q.side === p.side || !series.alive[q.slot][t]) continue;
            if (Math.hypot(series.x[q.slot][t] - x, series.y[q.slot][t] - y) <= 22) { vis = 1; break; }
          }
        }
      }
      series.visible_to_enemy[slot].push(vis);
    });
  }

  const allEvents = [...events, ...itemEvents].sort((a, b) => a.t - b.t);
  return { players, series, events: allEvents };
}

function boxScore(game, sim) {
  const kills = sim.players.map(() => 0);
  const deathsC = sim.players.map(() => 0);
  const assists = sim.players.map(() => 0);
  const teamKills = { blue: 0, red: 0 };
  for (const e of sim.events) {
    if (e.type !== 'kill') continue;
    kills[e.killer] += 1;
    deathsC[e.victim] += 1;
    e.assists.forEach((a) => (assists[a] += 1));
    teamKills[e.team] += 1;
  }
  const D = game.duration;
  // MVP = best (k + a) / max(d,1) on the winning side
  const winners = sim.players.filter((p) => p.side === game.winner);
  const mvp = winners.sort((a, b) => (kills[b.slot] + assists[b.slot]) / Math.max(deathsC[b.slot], 1) - (kills[a.slot] + assists[a.slot]) / Math.max(deathsC[a.slot], 1))[0];
  const teamRaw = (side) => sim.players.find((p) => p.side === side).team_raw;
  return {
    battle_id: game.battle_id,
    region: game.region,
    tournament: game.tournament,
    match_id: game.match_id,
    game_no: game.game_no,
    game_seq: gameSeq(game),
    played_at: game.played_at,
    blue_team_raw: teamRaw('blue'),
    red_team_raw: teamRaw('red'),
    winner_raw: teamRaw(game.winner),
    duration_sec: D,
    mvp_raw: mvp.ign_raw,
    has_timeline: true,
    generated_sample: true,
    players: sim.players.map((p) => ({
      ign_raw: p.ign_raw,
      team_raw: p.team_raw,
      role: p.role,
      hero: p.hero,
      kills: kills[p.slot],
      deaths: deathsC[p.slot],
      assists: assists[p.slot],
      gold: sim.series.gold[p.slot][D],
      kp_pct: teamKills[p.side] ? Number((((kills[p.slot] + assists[p.slot]) / teamKills[p.side]) * 100).toFixed(1)) : 0
    }))
  };
}

function gameSeq(game) {
  const ymd = Number(game.battle_id.slice(0, 8));
  const matchNo = Number(game.battle_id.slice(8, 10));
  return ymd * 100000 + matchNo * 100 + game.game_no;
}

function main() {
  fs.mkdirSync(TIMELINE_DIR, { recursive: true });
  const gamesPath = path.join(DATA_DIR, 'games.json');
  const existing = JSON.parse(fs.readFileSync(gamesPath, 'utf8')).filter((g) => !g.generated_sample);
  const generatedIds = new Set(GAMES.map((g) => g.battle_id));
  const kept = existing.filter((g) => !generatedIds.has(g.battle_id));
  const box = [];

  for (const game of GAMES) {
    const sim = simulate(game);
    const doc = {
      schema: 'bok-internal-timeline-1',
      sample_data: true,
      meta: {
        battle_id: game.battle_id,
        region: game.region,
        tournament: game.tournament,
        match_id: game.match_id,
        game_no: game.game_no,
        game_seq: gameSeq(game),
        played_at: game.played_at,
        duration_sec: game.duration,
        status: game.live_sim ? 'live_sim' : 'final',
        winner_side: game.winner
      },
      players: sim.players.map(({ _ign, ...p }) => p),
      series: sim.series,
      events: sim.events
    };
    fs.writeFileSync(path.join(TIMELINE_DIR, `${game.battle_id}.json`), JSON.stringify(doc) + '\n');
    if (!game.live_sim) box.push(boxScore(game, sim));
    const k = sim.events.filter((e) => e.type === 'kill').length;
    console.log(`${game.battle_id} ${game.region.padEnd(9)} ${game.live_sim ? 'LIVE ' : 'FINAL'} ${game.duration}s kills=${k} events=${sim.events.length}`);
  }

  const all = [...kept, ...box].sort((a, b) => a.game_seq - b.game_seq);
  fs.writeFileSync(gamesPath, JSON.stringify(all, null, 2) + '\n');
  console.log(`games.json: ${all.length} games (${box.length} generated with per-second timelines)`);
}

main();
