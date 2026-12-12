require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { requireTenant, isRegionAllowed, knownRegions } = require('./lib/auth');
const {
  computeStandings,
  computePlayers,
  computeProducerMatchPack,
  listReplayGames,
  getReplayByBattleId
} = require('./lib/stats');

const app = express();
app.use(cors());
app.use(express.json());

const PORT = Number(process.env.PORT || 4100);

app.get('/health', (_req, res) => {
  res.json({ ok: true, service: 'mpl-commercial-sample-backend' });
});

// Returns current buyer's entitlements (never returns api_key)
app.get('/api/me', requireTenant(), (req, res) => {
  const { tenant_id, name, tier, regions, modules } = req.tenant;
  res.json({
    tenant_id,
    name,
    tier,
    regions,
    modules,
    known_regions: knownRegions
  });
});

// Product #1: Scoped Data Access — Standings
app.get(
  '/api/standings',
  requireTenant({ module: 'data', checkQueryRegion: true }),
  (req, res) => {
    const standings = computeStandings(req.scopedRegion);
    res.json({
      meta: {
        tenant: req.tenant.name,
        region: req.scopedRegion,
        licensed_regions: req.tenant.regions,
        order: 'game_seq',
        identity: 'alias -> team_key -> display label'
      },
      standings
    });
  }
);

// Product #1: Scoped Data Access — Players
app.get(
  '/api/players',
  requireTenant({ module: 'data', checkQueryRegion: true }),
  (req, res) => {
    const teamParam = req.query.team ? String(req.query.team).trim() : null;
    const result = computePlayers(req.scopedRegion, teamParam);
    if (result.invalidTeam) {
      return res.status(400).json({
        error: 'INVALID_TEAM',
        message: `Unknown team code or alias "${teamParam}".`
      });
    }
    return res.json({
      meta: {
        tenant: req.tenant.name,
        region: req.scopedRegion,
        team_filter: teamParam || null,
        sample_floor: 5
      },
      players: result.rows
    });
  }
);

// Product #2: Stats Producer — Verified Pre-Match Pack
app.get(
  '/api/producer/match-pack',
  requireTenant({ module: 'producer', checkQueryRegion: true }),
  (req, res) => {
    const teamA = String(req.query.teamA || '').trim();
    const teamB = String(req.query.teamB || '').trim();
    const pack = computeProducerMatchPack(req.scopedRegion, teamA, teamB);
    if (pack.error) {
      return res.status(400).json({ error: 'INVALID_MATCHUP', message: pack.error });
    }
    return res.json(pack);
  }
);

// Product #3: Replay Tool — List Gated Replay Games
app.get(
  '/api/replay/games',
  requireTenant({ module: 'replay', checkQueryRegion: true }),
  (req, res) => {
    const games = listReplayGames(req.scopedRegion);
    res.json({
      meta: {
        tenant: req.tenant.name,
        region: req.scopedRegion,
        delivery: 'web-viewer + local-desktop-helper (CV/ffmpeg runs on buyer machine)'
      },
      games
    });
  }
);

// Product #3: Replay Tool — Single Game 1s Timeline (digits-only battleId + region check)
app.get(
  '/api/replay/:battleId',
  requireTenant({ module: 'replay' }),
  (req, res) => {
    const battleId = String(req.params.battleId || '');
    if (!/^\d{6,20}$/.test(battleId)) {
      return res.status(400).json({
        error: 'INVALID_BATTLE_ID',
        message: 'battleId must be digits only.'
      });
    }

    const replay = getReplayByBattleId(battleId);
    if (!replay) {
      return res.status(404).json({
        error: 'REPLAY_NOT_FOUND',
        message: `No replay found for battleId ${battleId}.`
      });
    }

    if (!isRegionAllowed(req.tenant, replay.region)) {
      return res.status(403).json({
        error: 'REGION_NOT_LICENSED',
        requested_region: replay.region,
        licensed_regions: req.tenant.regions,
        message: `Replay ${battleId} belongs to "${replay.region}", which is outside your license.`
      });
    }

    return res.json(replay);
  }
);

app.listen(PORT, '127.0.0.1', () => {
  console.log(`mpl-commercial-sample-backend listening on http://127.0.0.1:${PORT}`);
});
