const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const tenantConfig = JSON.parse(
  fs.readFileSync(path.join(__dirname, '..', 'data', 'tenants.json'), 'utf8')
);

const KNOWN_REGIONS = tenantConfig.known_regions;
const KNOWN_REGION_IDS = new Set(KNOWN_REGIONS.map((r) => r.id));
const LOG_DIR = path.join(__dirname, '..', 'logs');
const USAGE_LOG = path.join(LOG_DIR, 'usage.jsonl');

const OVERLAY_SECRET = process.env.OVERLAY_SECRET || 'dev-only-overlay-secret-change-me';
if (!process.env.OVERLAY_SECRET) {
  console.warn('[auth] OVERLAY_SECRET not set; using the dev-only default. Set it in backend/.env before going live.');
}

function findTenantByKey(apiKey) {
  if (!apiKey || typeof apiKey !== 'string') return null;
  return tenantConfig.tenants.find((t) => t.api_key === apiKey.trim()) || null;
}

function findTenantById(tenantId) {
  return tenantConfig.tenants.find((t) => t.tenant_id === tenantId) || null;
}

function isGlobalAdmin(tenant) {
  return tenant.regions.includes('*');
}

/**
 * 'all'      -> only internal '*' keys (every region, including future ones)
 * 'licensed' -> any tenant: the union of the regions on its own licence
 * <region>   -> that region must be listed on the licence
 */
function isRegionAllowed(tenant, requestedRegion) {
  if (isGlobalAdmin(tenant)) return true;
  if (requestedRegion === 'all') return false;
  if (requestedRegion === 'licensed') return true;
  return tenant.regions.includes(requestedRegion);
}

function licensedRegionIds(tenant) {
  return isGlobalAdmin(tenant) ? [...KNOWN_REGION_IDS] : tenant.regions.filter((r) => KNOWN_REGION_IDS.has(r));
}

function regionInfo(regionId) {
  return KNOWN_REGIONS.find((r) => r.id === regionId) || null;
}

/** Live exclusivity: a league partner (and its official broadcaster) can hold sole live rights. */
function isLiveAllowed(tenant, regionId) {
  if (isGlobalAdmin(tenant)) return true;
  const info = regionInfo(regionId);
  const exclusive = info?.live_exclusive_tenants || [];
  return exclusive.length === 0 || exclusive.includes(tenant.tenant_id);
}

// ---------------------------------------------------------------------------
// Usage metering + daily request caps (in-memory counter; production: Postgres/Redis)
// ---------------------------------------------------------------------------
const usageCounters = new Map(); // tenant_id -> { day, count }

function utcDay() {
  return new Date().toISOString().slice(0, 10);
}

function getUsage(tenant) {
  const day = utcDay();
  const c = usageCounters.get(tenant.tenant_id);
  return { day, requests_today: c && c.day === day ? c.count : 0 };
}

function countRequest(tenant) {
  const day = utcDay();
  const c = usageCounters.get(tenant.tenant_id);
  if (!c || c.day !== day) usageCounters.set(tenant.tenant_id, { day, count: 1 });
  else c.count += 1;
}

function logUsage(entry) {
  try {
    fs.mkdirSync(LOG_DIR, { recursive: true });
    fs.appendFile(USAGE_LOG, JSON.stringify(entry) + '\n', () => {});
  } catch {
    // usage logging must never break a request
  }
}

// ---------------------------------------------------------------------------
// Overlay tokens: short-lived, one tenant + one game, for browser sources (OBS / vMix)
// that cannot send an x-api-key header.
// ---------------------------------------------------------------------------
function b64url(buf) {
  return Buffer.from(buf).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
}

function createOverlayToken(tenant, battleId, ttlSec) {
  const payload = { t: tenant.tenant_id, b: battleId, exp: Math.floor(Date.now() / 1000) + ttlSec };
  const body = b64url(JSON.stringify(payload));
  const sig = b64url(crypto.createHmac('sha256', OVERLAY_SECRET).update(body).digest());
  return { token: `${body}.${sig}`, expires_at: new Date(payload.exp * 1000).toISOString() };
}

function verifyOverlayToken(token) {
  if (typeof token !== 'string' || !/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(token)) return null;
  const [body, sig] = token.split('.');
  const expected = b64url(crypto.createHmac('sha256', OVERLAY_SECRET).update(body).digest());
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  let payload;
  try {
    payload = JSON.parse(Buffer.from(body.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8'));
  } catch {
    return null;
  }
  if (!payload || typeof payload.exp !== 'number' || payload.exp * 1000 < Date.now()) return null;
  const tenant = findTenantById(payload.t);
  if (!tenant) return null;
  return { tenant, battle_id: String(payload.b), exp: payload.exp };
}

/**
 * Enforces, in this order:
 *   1. Gate      — x-api-key (or, where allowed, a signed overlay token) -> 401
 *   2. Limit     — daily request cap -> 429 RATE_LIMITED
 *   3. Module    — licensed module -> 403 MODULE_NOT_LICENSED
 *   4. Validate  — region param present and known -> 400
 *   5. Scope     — region on the licence -> 403 REGION_NOT_LICENSED
 * Rejects bad or unlicensed input; never silently repairs it.
 */
function requireTenant({ module: requiredModule = null, checkQueryRegion = false, allowOverlayToken = false } = {}) {
  return (req, res, next) => {
    // 1. Gate
    let tenant = findTenantByKey(req.header('x-api-key'));
    if (!tenant && allowOverlayToken && req.query.overlay_token) {
      const verified = verifyOverlayToken(String(req.query.overlay_token));
      if (verified) {
        tenant = verified.tenant;
        req.overlay = verified;
      }
    }
    if (!tenant) {
      return res.status(401).json({
        error: 'UNAUTHORIZED',
        message: allowOverlayToken
          ? 'Missing or invalid x-api-key, or overlay token is invalid or expired.'
          : 'Missing or invalid x-api-key.'
      });
    }

    // 2. Limit
    const limit = tenant.limits?.requests_per_day;
    if (limit && getUsage(tenant).requests_today >= limit) {
      return res.status(429).json({
        error: 'RATE_LIMITED',
        limit_per_day: limit,
        message: `Your plan (${tenant.tier}) allows ${limit} requests per day. Resets at 00:00 UTC.`
      });
    }
    countRequest(tenant);
    const started = Date.now();
    res.on('finish', () => {
      logUsage({
        at: new Date(started).toISOString(),
        tenant_id: tenant.tenant_id,
        method: req.method,
        route: req.path,
        status: res.statusCode,
        ms: Date.now() - started
      });
    });

    // 3. Module
    if (requiredModule && !tenant.modules.includes(requiredModule)) {
      return res.status(403).json({
        error: 'MODULE_NOT_LICENSED',
        module: requiredModule,
        licensed_modules: tenant.modules,
        message: `Your license (${tenant.tier}) does not include the "${requiredModule}" module.`
      });
    }

    // 4 + 5. Validate & scope the query region
    if (checkQueryRegion) {
      const requested = String(req.query.region || '').trim().toLowerCase();
      if (!requested) {
        return res.status(400).json({
          error: 'MISSING_REGION',
          message: 'Query parameter "region" is required (a region id such as mpl-ph, or "licensed" for every region on your licence).'
        });
      }
      if (requested !== 'all' && requested !== 'licensed' && !KNOWN_REGION_IDS.has(requested)) {
        return res.status(400).json({ error: 'INVALID_REGION', message: `Unknown region "${requested}".` });
      }
      if (!isRegionAllowed(tenant, requested)) {
        return res.status(403).json({
          error: 'REGION_NOT_LICENSED',
          requested_region: requested,
          licensed_regions: tenant.regions,
          message:
            requested === 'all'
              ? 'region=all is reserved for internal keys. Use region=licensed for every region on your licence.'
              : `Your license (${tenant.tier}) only covers: ${tenant.regions.join(', ')}. Add "${requested}" to your licence to unlock it.`
        });
      }
      req.scopedRegion = requested;
      req.scopedRegionList =
        requested === 'all' ? [...KNOWN_REGION_IDS] : requested === 'licensed' ? licensedRegionIds(tenant) : [requested];
    }

    req.tenant = tenant;
    return next();
  };
}

module.exports = {
  requireTenant,
  isRegionAllowed,
  isLiveAllowed,
  licensedRegionIds,
  regionInfo,
  getUsage,
  createOverlayToken,
  knownRegions: KNOWN_REGIONS
};
