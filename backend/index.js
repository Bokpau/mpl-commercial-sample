require('dotenv').config();
const express = require('express');
const cors = require('cors');
const {
  requireTenant,
  isRegionAllowed,
  isLiveAllowed,
  licensedRegionIds,
  getUsage,
  createOverlayToken,
  knownRegions
} = require('./lib/auth');
const { computeStandings, computePlayers, computeProducerMatchPack } = require('./lib/stats');
const timeline = require('./lib/timeline');
const metrics = require('./lib/metrics');
const live = require('./lib/live');

const app = express();
app.use(cors());
app.use(express.json({ limit: '16kb' }));

const PORT = Number(process.env.PORT || 4100);
const BATTLE_ID_RE = /^\d{6,20}$/;
const MODULES = ['data', 'timeline', 'live', 'export', 'replay', 'producer'];

app.get('/health', (_req, res) => {
  res.json({ ok: true, service: 'mpl-commercial-sample-backend' });
});

// ---------------------------------------------------------------------------
// Shared single-game gate: Validate id -> exists -> region on licence -> (post-game) release time
// ---------------------------------------------------------------------------
function loadGame(req, res, { liveOnly = false } = {}) {
  const battleId = String(req.params.battleId || '');
  if (!BATTLE_ID_RE.test(battleId)) {
    res.status(400).json({ error: 'INVALID_BATTLE_ID', message: 'battleId must be 6-20 digits.' });
    return null;
  }
  const doc = timeline.getDoc(battleId);
  if (!doc || (liveOnly && doc.meta.status !== 'live_sim')) {
    res.status(404).json({ error: liveOnly ? 'LIVE_GAME_NOT_FOUND' : 'GAME_NOT_FOUND', message: `No ${liveOnly ? 'live ' : ''}per-second game ${battleId}.` });
    return null;
  }
  if (!isRegionAllowed(req.tenant, doc.meta.region)) {
    res.status(403).json({
      error: 'REGION_NOT_LICENSED',
      requested_region: doc.meta.region,
      licensed_regions: req.tenant.regions,
      message: `Game ${battleId} belongs to "${doc.meta.region}", which is outside your license.`
    });
    return null;
  }
  if (liveOnly) {
    if (!isLiveAllowed(req.tenant, doc.meta.region)) {
      res.status(403).json({
        error: 'LIVE_EXCLUSIVE',
        region: doc.meta.region,
        message: `Live data for "${doc.meta.region}" is exclusive to the league's official partners. Post-game data is available once the game ends.`
      });
      return null;
    }
    return doc;
  }
  const avail = live.postGameAvailability(doc, req.tenant);
  if (!avail.available) {
    res.status(403).json({
      error: 'EMBARGOED',
      reason: avail.reason,
      available_at: avail.available_at,
      message:
        avail.reason === 'RELEASE_DELAY'
          ? `Your plan (${req.tenant.tier}) receives post-game data ${req.tenant.limits.release_delay_sec}s after the game ends. Available at ${avail.available_at}.`
          : 'This game is still in progress. Post-game data unlocks when it ends.'
    });
    return null;
  }
  return doc;
}

function meta(req, extra = {}) {
  return {
    tenant: req.tenant.name,
    region: req.scopedRegion,
    region_list: req.scopedRegionList,
    licensed_regions: req.tenant.regions,
    ...(req.tenant.limits?.attribution ? { attribution: req.tenant.limits.attribution } : {}),
    ...extra
  };
}

// ---------------------------------------------------------------------------
// Account
// ---------------------------------------------------------------------------
app.get('/api/me', requireTenant(), (req, res) => {
  const { tenant_id, name, tier, regions, modules, limits } = req.tenant;
  res.json({
    tenant_id,
    name,
    tier,
    regions,
    licensed_region_ids: licensedRegionIds(req.tenant),
    modules,
    all_modules: MODULES,
    limits: limits || null,
    known_regions: knownRegions.map(({ id, label, scope }) => ({ id, label, scope, live_allowed: isLiveAllowed(req.tenant, id) }))
  });
});

app.get('/api/me/usage', requireTenant(), (req, res) => {
  const usage = getUsage(req.tenant);
  const limit = req.tenant.limits?.requests_per_day || null;
  res.json({
    tenant_id: req.tenant.tenant_id,
    tier: req.tenant.tier,
    day_utc: usage.day,
    requests_today: usage.requests_today,
    requests_per_day: limit,
    remaining_today: limit ? Math.max(0, limit - usage.requests_today) : null,
    release_delay_sec: req.tenant.limits?.release_delay_sec || 0,
    attribution_required: req.tenant.limits?.attribution || null
  });
});

// ---------------------------------------------------------------------------
// Module: data — season tables (box scores)
// ---------------------------------------------------------------------------
app.get('/api/standings', requireTenant({ module: 'data', checkQueryRegion: true }), (req, res) => {
  res.json({
    meta: meta(req, { order: 'game_seq', identity: 'alias -> team_key -> display label' }),
    standings: computeStandings(req.scopedRegion, req.scopedRegionList)
  });
});

app.get('/api/players', requireTenant({ module: 'data', checkQueryRegion: true }), (req, res) => {
  const teamParam = req.query.team ? String(req.query.team).trim() : null;
  const result = computePlayers(req.scopedRegion, teamParam, req.scopedRegionList);
  if (result.invalidTeam) {
    return res.status(400).json({ error: 'INVALID_TEAM', message: `Unknown team code or alias "${teamParam}".` });
  }
  return res.json({ meta: meta(req, { team_filter: teamParam || null, sample_floor: 5 }), players: result.rows });
});

// ---------------------------------------------------------------------------
// Module: producer — verified pre-match pack
// ---------------------------------------------------------------------------
app.get('/api/producer/match-pack', requireTenant({ module: 'producer', checkQueryRegion: true }), (req, res) => {
  const teamA = String(req.query.teamA || '').trim();
  const teamB = String(req.query.teamB || '').trim();
  const pack = computeProducerMatchPack(req.scopedRegion, teamA, teamB, req.scopedRegionList);
  if (pack.error) return res.status(400).json({ error: 'INVALID_MATCHUP', message: pack.error });
  return res.json(pack);
});

// ---------------------------------------------------------------------------
// Module: timeline — per-second data + derived metrics (in every tier)
// ---------------------------------------------------------------------------
app.get('/api/timeline/games', requireTenant({ module: 'timeline', checkQueryRegion: true }), (req, res) => {
  res.json({ meta: meta(req, { schema: timeline.PUBLIC_SCHEMA }), games: timeline.listFinishedGames(req.scopedRegionList, req.scopedRegion) });
});

app.get('/api/timeline/:battleId', requireTenant({ module: 'timeline' }), (req, res) => {
  const doc = loadGame(req, res);
  if (!doc) return;
  const win = timeline.parseWindow(doc, req.query);
  if (win.error) return res.status(400).json(win);
  return res.json(timeline.buildWindow(doc, win));
});

app.get('/api/metrics/game/:battleId', requireTenant({ module: 'timeline' }), (req, res) => {
  const doc = loadGame(req, res);
  if (!doc) return;
  return res.json(metrics.gameMetrics(doc));
});

app.get('/api/metrics/teams', requireTenant({ module: 'timeline', checkQueryRegion: true }), (req, res) => {
  const teams = metrics.teamMetrics(req.scopedRegionList, req.scopedRegion);
  res.json({ meta: meta(req, { sample_floor: 5, source: 'per-second timelines (final games only)' }), teams });
});

// ---------------------------------------------------------------------------
// Module: live — live state, SSE stream, overlay tokens
// ---------------------------------------------------------------------------
app.get('/api/live/games', requireTenant({ module: 'live', checkQueryRegion: true }), (req, res) => {
  const games = live.listLive(req.scopedRegionList).map((g) => ({ ...g, live_allowed: isLiveAllowed(req.tenant, g.region) }));
  res.json({ meta: meta(req, { simulated: true, speed: live.SPEED }), games });
});

app.get('/api/live/:battleId/state', requireTenant({ module: 'live' }), (req, res) => {
  const doc = loadGame(req, res, { liveOnly: true });
  if (!doc) return;
  res.set('Cache-Control', 'no-store');
  return res.json(live.liveState(doc));
});

app.get('/api/live/:battleId/stream', requireTenant({ module: 'live', allowOverlayToken: true }), (req, res) => {
  const doc = loadGame(req, res, { liveOnly: true });
  if (!doc) return;
  if (req.overlay && req.overlay.battle_id !== doc.meta.battle_id) {
    return res.status(403).json({ error: 'TOKEN_GAME_MISMATCH', message: 'This overlay token was issued for a different game.' });
  }
  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-store, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no'
  });
  const send = (event, data) => res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  const first = live.liveState(doc);
  send('init', { state: first, gold_history: live.goldHistory(doc, first.t) });
  const timer = setInterval(() => {
    if (req.overlay && req.overlay.exp * 1000 < Date.now()) {
      send('expired', { message: 'Overlay token expired. Generate a new overlay URL.' });
      clearInterval(timer);
      return res.end();
    }
    return send('tick', live.liveState(doc));
  }, 1000);
  req.on('close', () => clearInterval(timer));
  return undefined;
});

app.post('/api/live/overlay-token', requireTenant({ module: 'live' }), (req, res) => {
  const battleId = String(req.body?.battle_id || '');
  req.params.battleId = battleId;
  const ttlRaw = req.body?.ttl_sec ?? 14400;
  if (!Number.isInteger(ttlRaw) || ttlRaw < 60 || ttlRaw > 43200) {
    return res.status(400).json({ error: 'INVALID_TTL', message: 'ttl_sec must be an integer between 60 and 43200 (12h).' });
  }
  const doc = loadGame(req, res, { liveOnly: true });
  if (!doc) return undefined;
  const { token, expires_at } = createOverlayToken(req.tenant, doc.meta.battle_id, ttlRaw);
  return res.json({
    battle_id: doc.meta.battle_id,
    overlay_token: token,
    expires_at,
    overlay_kinds: ['gold-graph', 'objective-timers', 'networth', 'minimap'],
    note: 'Paste the overlay URL into an OBS/vMix browser source (1920x1080, transparent). Treat it like a password until it expires.'
  });
});

// ---------------------------------------------------------------------------
// Module: export — licensed raw per-second data in the public schema
// ---------------------------------------------------------------------------
app.get('/api/export/games', requireTenant({ module: 'export', checkQueryRegion: true }), (req, res) => {
  res.json({ meta: meta(req, { schema: timeline.PUBLIC_SCHEMA, formats: ['json', 'csv'] }), games: timeline.listFinishedGames(req.scopedRegionList, req.scopedRegion) });
});

app.get('/api/export/:battleId', requireTenant({ module: 'export' }), (req, res) => {
  const format = String(req.query.format || 'json').toLowerCase();
  if (!['json', 'csv'].includes(format)) {
    return res.status(400).json({ error: 'INVALID_FORMAT', message: 'format must be json or csv.' });
  }
  const doc = loadGame(req, res);
  if (!doc) return undefined;
  const id = doc.meta.battle_id;
  res.set({
    'X-Schema-Version': timeline.PUBLIC_SCHEMA,
    'X-Data-License': `Licensed to ${req.tenant.tenant_id}; redistribution only as your contract allows.`,
    ...(req.tenant.limits?.attribution ? { 'X-Attribution': req.tenant.limits.attribution } : {}),
    'Cache-Control': 'no-store, private'
  });
  if (format === 'json') {
    res.set('Content-Disposition', `attachment; filename="${id}.timeline-v1.json"`);
    return res.json(timeline.buildWindow(doc, { from: 0, to: doc.meta.duration_sec, step: 1, fields: timeline.FIELDS }));
  }
  res.set({ 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="${id}.timeline-v1.csv"` });
  for (const chunk of timeline.csvRows(doc)) res.write(chunk);
  return res.end();
});

// ---------------------------------------------------------------------------
// Module: replay — Replay Studio (per-second minimap + macro findings)
// ---------------------------------------------------------------------------
app.get('/api/replay/games', requireTenant({ module: 'replay', checkQueryRegion: true }), (req, res) => {
  res.json({ meta: meta(req), games: timeline.listFinishedGames(req.scopedRegionList, req.scopedRegion) });
});

app.get('/api/replay/:battleId', requireTenant({ module: 'replay' }), (req, res) => {
  const doc = loadGame(req, res);
  if (!doc) return undefined;
  const payload = timeline.buildWindow(doc, {
    from: 0,
    to: doc.meta.duration_sec,
    step: 1,
    fields: ['x', 'y', 'hp', 'hp_max', 'alive', 'gold', 'level']
  });
  return res.json({ ...payload, macro_findings: metrics.macroFindings(doc), vod_url: null });
});

app.listen(PORT, '127.0.0.1', () => {
  console.log(`mpl-commercial-sample-backend listening on http://127.0.0.1:${PORT} (live speed x${live.SPEED})`);
});
