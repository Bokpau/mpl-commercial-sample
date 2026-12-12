# Licensing & Security Rules

1. **Order of checks:** `Gate (API key) -> Entitlement (module) -> Scope (region) -> Validate (params) -> Query -> Respond`. Never reorder.
2. **Reject, never repair:** If a buyer licensed for `["mpl-ph"]` requests `region=mpl-id` or `region=all`, return `403 Forbidden` with a clear upgrade message. Never silently rewrite `all` to `mpl-ph` unless explicitly requested via an allowed `/api/standings` default, and always return `licensed_regions` in metadata.
3. **No raw dumps:** Return computed standings, player tables, match packs, and replay payloads — never raw database rows or tenant tables.
4. **No browser secrets:** The Next.js frontend maps a user session (or demo profile selector) to the tenant key strictly inside server-side API routes. Never prefix a tenant key with `NEXT_PUBLIC_`.
