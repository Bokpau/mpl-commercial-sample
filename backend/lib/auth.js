const fs = require('fs');
const path = require('path');

const tenantConfig = JSON.parse(
  fs.readFileSync(path.join(__dirname, '..', 'data', 'tenants.json'), 'utf8')
);

const KNOWN_REGION_IDS = new Set(tenantConfig.known_regions.map((r) => r.id));

function findTenantByKey(apiKey) {
  if (!apiKey || typeof apiKey !== 'string') return null;
  return tenantConfig.tenants.find((t) => t.api_key === apiKey.trim()) || null;
}

function isRegionAllowed(tenant, requestedRegion) {
  if (tenant.regions.includes('*')) return true;
  if (requestedRegion === 'all') return false;
  return tenant.regions.includes(requestedRegion);
}

/**
 * Enforces: Gate (API key) -> Entitlement (module) -> Scope (region) -> Validate.
 * Rejects bad or unlicensed input; never silently repairs it.
 */
function requireTenant({ module: requiredModule = null, checkQueryRegion = false } = {}) {
  return (req, res, next) => {
    // 1. Gate: verify x-api-key
    const apiKey = req.header('x-api-key');
    const tenant = findTenantByKey(apiKey);
    if (!tenant) {
      return res.status(401).json({
        error: 'UNAUTHORIZED',
        message: 'Missing or invalid x-api-key.'
      });
    }

    // 2. Entitlement: verify licensed module
    if (requiredModule && !tenant.modules.includes(requiredModule)) {
      return res.status(403).json({
        error: 'MODULE_NOT_LICENSED',
        module: requiredModule,
        licensed_modules: tenant.modules,
        message: `Your license (${tenant.tier}) does not include the "${requiredModule}" module.`
      });
    }

    // 3. Validate & Scope query region when applicable
    if (checkQueryRegion) {
      const requested = (req.query.region || '').trim().toLowerCase();
      if (!requested) {
        return res.status(400).json({
          error: 'MISSING_REGION',
          message: 'Query parameter "region" is required (e.g. mpl-ph, mpl-id, msc-2026, or all).'
        });
      }
      if (requested !== 'all' && !KNOWN_REGION_IDS.has(requested)) {
        return res.status(400).json({
          error: 'INVALID_REGION',
          message: `Unknown region "${requested}".`
        });
      }
      if (!isRegionAllowed(tenant, requested)) {
        return res.status(403).json({
          error: 'REGION_NOT_LICENSED',
          requested_region: requested,
          licensed_regions: tenant.regions,
          message: `Your license (${tenant.tier}) only covers: ${tenant.regions.join(', ')}. Upgrade to Global for "${requested}".`
        });
      }
      req.scopedRegion = requested;
    }

    req.tenant = tenant;
    return next();
  };
}

module.exports = {
  requireTenant,
  isRegionAllowed,
  knownRegions: tenantConfig.known_regions
};
