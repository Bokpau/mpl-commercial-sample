/**
 * Derived per-second metrics: what broadcasters, creators and coaches actually quote.
 * Everything is computed server-side from the per-second timelines.
 */
const { aliases, teamDisplayCode } = require('./stats');
const { getDoc, listFinishedGames, teamGold, teamInfo } = require('./timeline');

const TEAMFIGHT_GAP_SEC = 15;
const TEAMFIGHT_MIN_KILLS = 3;
const GANK_WINDOW_SEC = 420;
const GANK_RADIUS = 12;
const COMEBACK_THRESHOLD = 3000;

const other = (side) => (side === 'blue' ? 'red' : 'blue');

function ignOf(doc, slot) {
  return aliases.players[doc.players[slot].player_key].ign;
}

function goldDiffAt(doc, t) {
  const g = teamGold(doc, Math.max(0, Math.min(doc.meta.duration_sec, t)));
  return g.blue - g.red;
}

function xpDiffAt(doc, t) {
  let d = 0;
  for (const p of doc.players) d += (p.side === 'blue' ? 1 : -1) * doc.series.xp[p.slot][t];
  return d;
}

function teamfights(doc) {
  const kills = doc.events.filter((e) => e.type === 'kill');
  const clusters = [];
  let cur = [];
  for (const k of kills) {
    if (cur.length && k.t - cur[cur.length - 1].t > TEAMFIGHT_GAP_SEC) {
      clusters.push(cur);
      cur = [];
    }
    cur.push(k);
  }
  if (cur.length) clusters.push(cur);
  return clusters
    .filter((c) => c.length >= TEAMFIGHT_MIN_KILLS)
    .map((c) => {
      const start = c[0].t;
      const end = c[c.length - 1].t;
      const k = { blue: 0, red: 0 };
      c.forEach((e) => (k[e.team] += 1));
      const winner = k.blue === k.red ? null : k.blue > k.red ? 'blue' : 'red';
      const swing = goldDiffAt(doc, end + 5) - goldDiffAt(doc, start - 5);
      return {
        start,
        end,
        kills: k,
        winner,
        gold_swing_blue: swing,
        near: nearestLandmark(c[0].x, c[0].y)
      };
    });
}

function nearestLandmark(x, y) {
  const marks = [
    ['turtle pit', 37, 37],
    ['lord pit', 63, 63],
    ['mid lane', 50, 50],
    ['top lane', 12, 30],
    ['top lane', 30, 12],
    ['bottom lane', 70, 88],
    ['bottom lane', 88, 70],
    ['blue base', 11, 89],
    ['red base', 89, 11]
  ];
  return marks.reduce((best, m) => (Math.hypot(m[1] - x, m[2] - y) < Math.hypot(best[1] - x, best[2] - y) ? m : best))[0];
}

function ganks(doc) {
  const jungler = { blue: doc.players.find((p) => p.side === 'blue' && p.role === 'JGL'), red: doc.players.find((p) => p.side === 'red' && p.role === 'JGL') };
  return doc.events
    .filter((e) => e.type === 'kill' && e.t <= GANK_WINDOW_SEC)
    .filter((e) => ['EXP', 'MID', 'GOLD'].includes(doc.players[e.victim].role))
    .filter((e) => {
      const j = jungler[e.team];
      return Math.hypot(doc.series.x[j.slot][e.t] - e.x, doc.series.y[j.slot][e.t] - e.y) <= GANK_RADIUS;
    })
    .map((e) => ({ t: e.t, team: e.team, victim: ignOf(doc, e.victim), victim_role: doc.players[e.victim].role }));
}

function comeback(doc) {
  const winner = doc.meta.winner_side;
  let maxDeficit = 0;
  let at = null;
  for (let t = 0; t <= doc.meta.duration_sec; t++) {
    const d = goldDiffAt(doc, t) * (winner === 'blue' ? -1 : 1);
    if (d > maxDeficit) {
      maxDeficit = d;
      at = t;
    }
  }
  return { winner_side: winner, max_deficit_overturned: maxDeficit, at_t: at, is_comeback: maxDeficit >= COMEBACK_THRESHOLD };
}

function playerSnapshots(doc, t) {
  const g = teamGold(doc, t);
  return doc.players.map((p) => ({
    slot: p.slot,
    side: p.side,
    ign: ignOf(doc, p.slot),
    role: p.role,
    hero: p.hero,
    gold: doc.series.gold[p.slot][t],
    xp: doc.series.xp[p.slot][t],
    level: doc.series.level[p.slot][t],
    gold_share_pct: g[p.side] ? Number(((doc.series.gold[p.slot][t] / g[p.side]) * 100).toFixed(1)) : 0
  }));
}

/** Full per-game metric pack. */
function gameMetrics(doc) {
  const D = doc.meta.duration_sec;
  const scope = doc.meta.region;
  const ev = doc.events;
  const fb = ev.find((e) => e.type === 'kill' && e.first_blood);
  const objectives = (type) => ev.filter((e) => e.type === type).map((e) => ({ t: e.t, team: e.team }));
  const towers = { blue: 0, red: 0 };
  ev.filter((e) => e.type === 'tower').forEach((e) => (towers[e.team] += 1));
  const firstTower = ev.find((e) => e.type === 'tower');
  const kills = { blue: 0, red: 0 };
  ev.filter((e) => e.type === 'kill').forEach((e) => (kills[e.team] += 1));
  const curve = [];
  for (let t = 0; t <= D; t += 60) curve.push({ t, gold_diff: goldDiffAt(doc, t), xp_diff: xpDiffAt(doc, t) });
  if (curve[curve.length - 1].t !== D) curve.push({ t: D, gold_diff: goldDiffAt(doc, D), xp_diff: xpDiffAt(doc, D) });
  const fights = teamfights(doc);
  const gankList = ganks(doc);
  const snap = (t) => (t <= D ? playerSnapshots(doc, t) : null);

  return {
    schema: 'metrics-v1',
    sample_data: Boolean(doc.sample_data),
    game: {
      battle_id: doc.meta.battle_id,
      region: doc.meta.region,
      tournament: doc.meta.tournament,
      game_seq: doc.meta.game_seq,
      duration_sec: D,
      winner_side: doc.meta.winner_side
    },
    teams: { blue: teamInfo(doc.teams.blue, scope), red: teamInfo(doc.teams.red, scope) },
    kills,
    first_blood: fb ? { t: fb.t, team: fb.team, killer: ignOf(doc, fb.killer), victim: ignOf(doc, fb.victim) } : null,
    turtles: objectives('turtle'),
    lords: objectives('lord'),
    towers_destroyed: towers,
    first_tower: firstTower ? { t: firstTower.t, team: firstTower.team, lane: firstTower.lane } : null,
    gold_xp_diff_per_minute: curve,
    teamfights: {
      definition: `${TEAMFIGHT_MIN_KILLS}+ kills with no gap over ${TEAMFIGHT_GAP_SEC}s`,
      count: fights.length,
      won: { blue: fights.filter((f) => f.winner === 'blue').length, red: fights.filter((f) => f.winner === 'red').length },
      list: fights
    },
    ganks: {
      definition: `kill on a laner before ${GANK_WINDOW_SEC}s with the killing team's jungler within ${GANK_RADIUS} map units`,
      count: { blue: gankList.filter((g) => g.team === 'blue').length, red: gankList.filter((g) => g.team === 'red').length },
      list: gankList
    },
    comeback: comeback(doc),
    players_at_5_min: snap(300),
    players_at_10_min: snap(600)
  };
}

/** Macro findings for Replay Studio, derived from the metric pack. */
function macroFindings(doc) {
  const m = gameMetrics(doc);
  const code = (side) => m.teams[side].code;
  const out = [];
  if (m.first_blood) out.push({ sec: m.first_blood.t, type: 'first_blood', team: m.first_blood.team, label: `First blood — ${m.first_blood.killer} on ${m.first_blood.victim}` });
  m.turtles.forEach((o, i) => out.push({ sec: o.t, type: 'turtle', team: o.team, label: `Turtle #${i + 1} — ${code(o.team)}` }));
  m.lords.forEach((o, i) => out.push({ sec: o.t, type: 'lord', team: o.team, label: `Lord #${i + 1} — ${code(o.team)}` }));
  m.teamfights.list.forEach((f) => {
    const swing = Math.abs(f.gold_swing_blue);
    const who = f.winner ? code(f.winner) : 'Even';
    out.push({ sec: f.start, type: 'teamfight', team: f.winner, label: `Teamfight near ${f.near} — ${who} wins ${f.kills.blue}-${f.kills.red}${f.winner ? ` (${swing.toLocaleString('en-US')} gold swing)` : ''}` });
  });
  if (m.comeback.is_comeback) {
    out.push({ sec: m.comeback.at_t, type: 'comeback', team: m.comeback.winner_side, label: `Low point for ${code(m.comeback.winner_side)}: down ${m.comeback.max_deficit_overturned.toLocaleString('en-US')} gold, then won` });
  }
  return out.sort((a, b) => a.sec - b.sec);
}

/** Team aggregates across every finished per-second game in the scope. */
function teamMetrics(regionList, regionScope) {
  const games = listFinishedGames(regionList, regionScope).map((g) => getDoc(g.battle_id));
  const byTeam = new Map();
  const ensure = (key) => {
    if (!byTeam.has(key)) {
      byTeam.set(key, { team_key: key, games: 0, wins: 0, turtles_taken: 0, turtles_total: 0, lords_taken: 0, lords_total: 0, first_turtle_secs: [], fights_won: 0, fights_total: 0, comeback_wins: 0, gd10_sum: 0, gd10_games: 0, first_bloods: 0, gank_kills: 0 });
    }
    return byTeam.get(key);
  };

  for (const doc of games) {
    const m = gameMetrics(doc);
    for (const side of ['blue', 'red']) {
      const row = ensure(doc.teams[side]);
      row.games += 1;
      if (doc.meta.winner_side === side) row.wins += 1;
      row.turtles_taken += m.turtles.filter((o) => o.team === side).length;
      row.turtles_total += m.turtles.length;
      row.lords_taken += m.lords.filter((o) => o.team === side).length;
      row.lords_total += m.lords.length;
      const ft = m.turtles.find((o) => o.team === side);
      if (ft) row.first_turtle_secs.push(ft.t);
      row.fights_won += m.teamfights.won[side];
      row.fights_total += m.teamfights.count;
      if (m.comeback.is_comeback && m.comeback.winner_side === side) row.comeback_wins += 1;
      if (doc.meta.duration_sec >= 600) {
        row.gd10_sum += goldDiffAt(doc, 600) * (side === 'blue' ? 1 : -1);
        row.gd10_games += 1;
      }
      if (m.first_blood?.team === side) row.first_bloods += 1;
      row.gank_kills += m.ganks.count[side];
    }
  }

  const pct = (a, b) => (b ? Number(((a / b) * 100).toFixed(1)) : null);
  return [...byTeam.values()]
    .map((r) => {
      const info = aliases.teams[r.team_key];
      return {
        team_key: r.team_key,
        team_code: teamDisplayCode(r.team_key, regionScope),
        team_name: info.name,
        color: info.color,
        games: r.games,
        wins: r.wins,
        avg_first_turtle_sec: r.first_turtle_secs.length ? Math.round(r.first_turtle_secs.reduce((a, b) => a + b, 0) / r.first_turtle_secs.length) : null,
        turtle_control_pct: pct(r.turtles_taken, r.turtles_total),
        lord_control_pct: pct(r.lords_taken, r.lords_total),
        teamfight_win_pct: pct(r.fights_won, r.fights_total),
        teamfights: r.fights_total,
        comeback_wins: r.comeback_wins,
        avg_gold_diff_at_10: r.gd10_games ? Math.round(r.gd10_sum / r.gd10_games) : null,
        first_blood_pct: pct(r.first_bloods, r.games),
        gank_kills_per_game: Number((r.gank_kills / r.games).toFixed(2)),
        small_sample_warning: r.games < 5
      };
    })
    .sort((a, b) => b.wins - a.wins || (b.teamfight_win_pct || 0) - (a.teamfight_win_pct || 0) || a.team_code.localeCompare(b.team_code));
}

module.exports = { gameMetrics, teamMetrics, macroFindings, goldDiffAt, COMEBACK_THRESHOLD };
