const fs = require('fs');
const path = require('path');

const aliases = JSON.parse(
  fs.readFileSync(path.join(__dirname, '..', 'data', 'aliases.json'), 'utf8')
);
const rawGames = JSON.parse(
  fs.readFileSync(path.join(__dirname, '..', 'data', 'games.json'), 'utf8')
);
const rawReplays = JSON.parse(
  fs.readFileSync(path.join(__dirname, '..', 'data', 'replays.json'), 'utf8')
);

// Build normalized lookup maps (Identity Rule 0)
const teamAliasMap = new Map();
for (const team of Object.values(aliases.teams)) {
  teamAliasMap.set(team.team_key.toLowerCase(), team.team_key);
  for (const a of team.aliases) {
    teamAliasMap.set(a.toLowerCase(), team.team_key);
  }
}

const playerAliasMap = new Map();
for (const p of Object.values(aliases.players)) {
  playerAliasMap.set(p.player_key.toLowerCase(), p.player_key);
  for (const a of p.aliases) {
    playerAliasMap.set(a.toLowerCase(), p.player_key);
  }
}

function resolveTeamKey(raw) {
  if (!raw) return null;
  return teamAliasMap.get(String(raw).trim().toLowerCase()) || null;
}

function resolvePlayerKey(raw) {
  if (!raw) return null;
  return playerAliasMap.get(String(raw).trim().toLowerCase()) || null;
}

function teamDisplayCode(teamKey, regionScope) {
  const info = aliases.teams[teamKey];
  if (!info) return teamKey;
  return regionScope === 'all' || regionScope === 'msc-2026'
    ? info.intl_code
    : info.regional_code;
}

function getScopedGames(regionScope) {
  const filtered =
    regionScope === 'all'
      ? rawGames
      : rawGames.filter((g) => g.region === regionScope);
  // Always sort by game_seq (Stats Rules §1)
  return [...filtered].sort((a, b) => a.game_seq - b.game_seq);
}

function computeStandings(regionScope) {
  const games = getScopedGames(regionScope);
  const byTeam = new Map();
  const byMatch = new Map();

  function ensureTeam(teamKey) {
    if (!byTeam.has(teamKey)) {
      byTeam.set(teamKey, {
        team_key: teamKey,
        match_wins: 0,
        match_losses: 0,
        game_wins: 0,
        game_losses: 0,
        total_duration_sec: 0,
        regions_seen: new Set()
      });
    }
    return byTeam.get(teamKey);
  }

  for (const g of games) {
    const blueKey = resolveTeamKey(g.blue_team_raw);
    const redKey = resolveTeamKey(g.red_team_raw);
    const winKey = resolveTeamKey(g.winner_raw);
    if (!blueKey || !redKey || !winKey) continue;

    const blue = ensureTeam(blueKey);
    const red = ensureTeam(redKey);
    blue.total_duration_sec += g.duration_sec;
    red.total_duration_sec += g.duration_sec;
    blue.regions_seen.add(g.region);
    red.regions_seen.add(g.region);

    if (winKey === blueKey) {
      blue.game_wins += 1;
      red.game_losses += 1;
    } else {
      red.game_wins += 1;
      blue.game_losses += 1;
    }

    if (!byMatch.has(g.match_id)) {
      byMatch.set(g.match_id, { teams: [blueKey, redKey], wins: { [blueKey]: 0, [redKey]: 0 } });
    }
    const m = byMatch.get(g.match_id);
    m.wins[winKey] = (m.wins[winKey] || 0) + 1;
  }

  for (const m of byMatch.values()) {
    const [t1, t2] = m.teams;
    const w1 = m.wins[t1] || 0;
    const w2 = m.wins[t2] || 0;
    if (w1 === w2) continue;
    const winner = w1 > w2 ? t1 : t2;
    const loser = w1 > w2 ? t2 : t1;
    ensureTeam(winner).match_wins += 1;
    ensureTeam(loser).match_losses += 1;
  }

  // Attach display labels LAST (Rule 0)
  const rows = Array.from(byTeam.values()).map((row) => {
    const info = aliases.teams[row.team_key];
    const totalGames = row.game_wins + row.game_losses;
    const totalMatches = row.match_wins + row.match_losses;
    return {
      team_key: row.team_key,
      team_code: teamDisplayCode(row.team_key, regionScope),
      team_name: info.name,
      color: info.color,
      home_region: info.region,
      match_wins: row.match_wins,
      match_losses: row.match_losses,
      match_wr: totalMatches ? Number(((row.match_wins / totalMatches) * 100).toFixed(1)) : 0,
      game_wins: row.game_wins,
      game_losses: row.game_losses,
      game_diff: row.game_wins - row.game_losses,
      game_wr: totalGames ? Number(((row.game_wins / totalGames) * 100).toFixed(1)) : 0,
      avg_duration_sec: totalGames ? Math.round(row.total_duration_sec / totalGames) : 0
    };
  });

  rows.sort(
    (a, b) =>
      b.match_wins - a.match_wins ||
      b.game_diff - a.game_diff ||
      b.game_wr - a.game_wr ||
      a.team_code.localeCompare(b.team_code)
  );

  return rows.map((r, idx) => ({ rank: idx + 1, ...r }));
}

function computePlayers(regionScope, teamFilterRaw = null) {
  const games = getScopedGames(regionScope);
  const filterTeamKey = teamFilterRaw ? resolveTeamKey(teamFilterRaw) : null;
  if (teamFilterRaw && !filterTeamKey) {
    return { invalidTeam: true, rows: [] };
  }

  const byPlayer = new Map();

  for (const g of games) {
    const winKey = resolveTeamKey(g.winner_raw);
    for (const p of g.players) {
      const playerKey = resolvePlayerKey(p.ign_raw);
      const teamKey = resolveTeamKey(p.team_raw);
      if (!playerKey || !teamKey) continue;
      if (filterTeamKey && teamKey !== filterTeamKey) continue;

      if (!byPlayer.has(playerKey)) {
        byPlayer.set(playerKey, {
          player_key: playerKey,
          team_key: teamKey,
          games: 0,
          wins: 0,
          kills: 0,
          deaths: 0,
          assists: 0,
          gold: 0,
          duration_sec: 0,
          kp_sum: 0,
          heroes: new Set()
        });
      }
      const agg = byPlayer.get(playerKey);
      agg.team_key = teamKey; // latest team by game_seq order
      agg.games += 1;
      if (winKey === teamKey) agg.wins += 1;
      agg.kills += p.kills;
      agg.deaths += p.deaths;
      agg.assists += p.assists;
      agg.gold += p.gold;
      agg.duration_sec += g.duration_sec;
      agg.kp_sum += p.kp_pct;
      agg.heroes.add(p.hero);
    }
  }

  const rows = Array.from(byPlayer.values()).map((agg) => {
    const pInfo = aliases.players[agg.player_key];
    const tInfo = aliases.teams[agg.team_key];
    const kda = Number(((agg.kills + agg.assists) / Math.max(agg.deaths, 1)).toFixed(2));
    const gpm = agg.duration_sec ? Math.round((agg.gold / agg.duration_sec) * 60) : 0;
    return {
      player_key: agg.player_key,
      ign: pInfo.ign,
      role: pInfo.role,
      team_key: agg.team_key,
      team_code: teamDisplayCode(agg.team_key, regionScope),
      team_color: tInfo.color,
      games: agg.games,
      wins: agg.wins,
      losses: agg.games - agg.wins,
      win_rate: Number(((agg.wins / agg.games) * 100).toFixed(1)),
      kda,
      avg_kills: Number((agg.kills / agg.games).toFixed(1)),
      avg_deaths: Number((agg.deaths / agg.games).toFixed(1)),
      avg_assists: Number((agg.assists / agg.games).toFixed(1)),
      kp_pct: Number((agg.kp_sum / agg.games).toFixed(1)),
      gpm,
      unique_heroes: agg.heroes.size,
      small_sample_warning: agg.games < 5
    };
  });

  rows.sort((a, b) => b.kda - a.kda || b.win_rate - a.win_rate || a.ign.localeCompare(b.ign));
  return { invalidTeam: false, rows: rows.map((r, i) => ({ rank: i + 1, ...r })) };
}

function computeProducerMatchPack(regionScope, teamARaw, teamBRaw) {
  const keyA = resolveTeamKey(teamARaw);
  const keyB = resolveTeamKey(teamBRaw);
  if (!keyA || !keyB || keyA === keyB) {
    return { error: 'Provide two distinct valid team codes or aliases (e.g. teamA=TLPH&teamB=ONIC).' };
  }

  const games = getScopedGames(regionScope);
  const h2hGames = games.filter((g) => {
    const b = resolveTeamKey(g.blue_team_raw);
    const r = resolveTeamKey(g.red_team_raw);
    return (b === keyA && r === keyB) || (b === keyB && r === keyA);
  });

  let winsA = 0;
  let winsB = 0;
  for (const g of h2hGames) {
    const w = resolveTeamKey(g.winner_raw);
    if (w === keyA) winsA += 1;
    if (w === keyB) winsB += 1;
  }

  const standings = computeStandings(regionScope);
  const standingA = standings.find((s) => s.team_key === keyA) || null;
  const standingB = standings.find((s) => s.team_key === keyB) || null;
  const playersA = computePlayers(regionScope, keyA).rows.slice(0, 3);
  const playersB = computePlayers(regionScope, keyB).rows.slice(0, 3);

  const codeA = teamDisplayCode(keyA, regionScope);
  const codeB = teamDisplayCode(keyB, regionScope);

  return {
    meta: {
      region: regionScope,
      generated_at: new Date().toISOString(),
      source: 'mpl-commercial-sample-backend (computed server-side; alias-resolved; game_seq ordered)'
    },
    matchup: {
      team_a: { team_key: keyA, code: codeA, name: aliases.teams[keyA].name, standing: standingA, top_players: playersA },
      team_b: { team_key: keyB, code: codeB, name: aliases.teams[keyB].name, standing: standingB, top_players: playersB }
    },
    head_to_head: {
      games_played: h2hGames.length,
      small_sample_warning: h2hGames.length < 5,
      [codeA]: winsA,
      [codeB]: winsB,
      games: h2hGames.map((g) => ({
        battle_id: g.battle_id,
        game_seq: g.game_seq,
        tournament: g.tournament,
        winner: teamDisplayCode(resolveTeamKey(g.winner_raw), regionScope),
        duration_sec: g.duration_sec,
        mvp: aliases.players[resolvePlayerKey(g.mvp_raw)]?.ign || g.mvp_raw
      }))
    }
  };
}

function listReplayGames(regionScope) {
  const games = getScopedGames(regionScope);
  return games
    .filter((g) => Boolean(rawReplays[g.battle_id]))
    .map((g) => ({
      battle_id: g.battle_id,
      region: g.region,
      tournament: g.tournament,
      game_seq: g.game_seq,
      played_at: g.played_at,
      blue_team: teamDisplayCode(resolveTeamKey(g.blue_team_raw), regionScope),
      red_team: teamDisplayCode(resolveTeamKey(g.red_team_raw), regionScope),
      winner: teamDisplayCode(resolveTeamKey(g.winner_raw), regionScope),
      duration_sec: g.duration_sec,
      findings_count: rawReplays[g.battle_id].macro_findings.length
    }));
}

function getReplayByBattleId(battleId) {
  const replay = rawReplays[battleId];
  if (!replay) return null;
  const blue = aliases.teams[replay.blue_team_key];
  const red = aliases.teams[replay.red_team_key];
  return {
    ...replay,
    blue_team: { team_key: blue.team_key, code: blue.regional_code, name: blue.name, color: '#3B82F6' },
    red_team: { team_key: red.team_key, code: red.regional_code, name: red.name, color: '#EF4444' }
  };
}

module.exports = {
  computeStandings,
  computePlayers,
  computeProducerMatchPack,
  listReplayGames,
  getReplayByBattleId
};
