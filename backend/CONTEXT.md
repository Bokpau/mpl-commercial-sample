# backend/CONTEXT.md

Tenant-scoped Express API: the single source of truth for every product.

## Responsibilities
- Authenticate `x-api-key` (or a signed overlay token on the live stream) and attach tenant entitlements (`regions`, `modules`, `limits`).
- Enforce `Gate -> Limit -> Module -> Validate -> Scope -> Release time -> Compute -> Respond` (`lib/auth.js`, `loadGame()` in `index.js`).
- Resolve raw aliases (`data/aliases.json`) to `team_key` / `player_key` before aggregating (timelines fail to load on an unresolved alias).
- Sort all games by integer `game_seq`.
- Serve per-second data only in the public schema (`../docs/timeline-schema-v1.md`).

## Files
| Path | What it does |
|---|---|
| `lib/auth.js` | Tenant gate, daily caps, usage log, `region=licensed`, live exclusivity, overlay tokens |
| `lib/stats.js` | Season tables from box scores (`data/games.json`), Rule 0 / Rule 9 helpers |
| `lib/timeline.js` | Loads `data/timelines/*.json`, windows and CSV in schema `timeline-v1` |
| `lib/metrics.js` | Derived per-second metrics (teamfights, ganks, comebacks, objective control) |
| `lib/live.js` | Live simulator clock, live state, release-time rules (swap for real ingest) |
| `scripts/generate-timelines.js` | Deterministic SAMPLE generator (`npm run generate`) |
| `scripts/smoke.js` | End-to-end gate + data checks (`npm run smoke`) |

## Endpoints
| Route | Module |
|---|---|
| `GET /health` | public |
| `GET /api/me`, `GET /api/me/usage` | any key |
| `GET /api/standings`, `GET /api/players` (`?region=`) | `data` |
| `GET /api/producer/match-pack` | `producer` |
| `GET /api/timeline/games`, `GET /api/timeline/:battleId`, `GET /api/metrics/game/:battleId`, `GET /api/metrics/teams` | `timeline` |
| `GET /api/live/games`, `GET /api/live/:battleId/state`, `GET /api/live/:battleId/stream` (SSE), `POST /api/live/overlay-token` | `live` |
| `GET /api/export/games`, `GET /api/export/:battleId?format=json\|csv` | `export` |
| `GET /api/replay/games`, `GET /api/replay/:battleId` | `replay` |

## Env
`PORT`, `OVERLAY_SECRET` (required in production), `LIVE_SPEED`, `LIVE_START_SEC` — see `.env.example`.
