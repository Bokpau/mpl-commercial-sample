# Licensing & Security Rules

1. **Order of checks:** `Gate (API key or overlay token) -> Limit (daily cap) -> Module -> Validate (params) -> Scope (region) -> Release time (post-game) -> Compute -> Respond`. Never reorder. Implemented in `backend/lib/auth.js` (`requireTenant`) and `backend/index.js` (`loadGame`).
2. **Reject, never repair:** If a buyer licensed for `["mpl-ph"]` requests `region=mpl-th`, return `403 REGION_NOT_LICENSED`. `region=all` is reserved for internal `"*"` keys; buyers use `region=licensed` (the union of their own regions, labelled as such). Never silently narrow a request.
3. **Explicit regions:** Commercial licences list their regions. A new region is never added to an existing licence automatically; adding it is a sale (or a deliberate contract term).
4. **No internal dumps:** Never return database rows, internal tables, the internal timeline format or tenant records. Raw per-second data leaves the backend **only** through the licensed `export` module (and `timeline`/`replay` windows), in the documented public schema `docs/timeline-schema-v1.md`.
5. **Live exclusivity:** A region can list `live_exclusive_tenants` (the league and its official broadcaster). Everyone else gets `403 LIVE_EXCLUSIVE` on live routes for that region and receives the game post-game.
6. **Release delay:** `limits.release_delay_sec` holds post-game data back (`403 EMBARGOED` with `available_at`). Creator plans use it so live rights stay with the league and broadcaster.
7. **Daily caps and metering:** `limits.requests_per_day` returns `429 RATE_LIMITED`; every authenticated request is logged per tenant (`backend/logs/usage.jsonl`) for billing.
8. **Attribution:** When `limits.attribution` is set, it is returned in `/api/me`, `/api/me/usage`, response `meta` and the `X-Attribution` export header, and the buyer must display it.
9. **No browser secrets:** The Next.js frontend maps a user session (or demo profile selector) to the tenant key strictly inside server-side API routes. Never prefix a tenant key with `NEXT_PUBLIC_`. Broadcast overlays use short-lived, single-game overlay tokens (`POST /api/live/overlay-token`), never the tenant key.
