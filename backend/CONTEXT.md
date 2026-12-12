# backend/CONTEXT.md

Tenant-scoped Express API (single source of truth for all 3 products).

## Responsibilities
- Authenticate `x-api-key` and attach tenant entitlements (`regions`, `modules`).
- Enforce `Gate -> Module -> Region -> Validate -> Compute -> Respond`.
- Resolve raw aliases (`data/aliases.json`) to `team_key` / `player_key` before aggregation.
- Sort all games by integer `game_seq`.

## Endpoints
- `GET /health` — Public health check.
- `GET /api/me` — Returns authenticated tenant profile (no secrets).
- `GET /api/standings?region=...` — Module `data`.
- `GET /api/players?region=...&team=...` — Module `data`.
- `GET /api/producer/match-pack?region=...&teamA=...&teamB=...` — Module `producer`.
- `GET /api/replay/games?region=...` — Module `replay`.
- `GET /api/replay/:battleId` — Module `replay` (digits-only `battleId`, region-checked per game).
