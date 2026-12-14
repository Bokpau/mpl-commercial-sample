# CLAUDE.md — mpl-commercial-sample (Per-Second MLBB Data Service Blueprint)

Sample workspace showing how BOK sells **per-second MLBB game data** to leagues, broadcasters, pro teams, creators and data companies in any region, from **one tenant-scoped backend**, using the **One-Folder (progressive disclosure)** layout.

- **Single source of truth:** All raw data, per-second timelines, alias resolution, `game_seq` ordering and metric computation live in `backend/`. Buyers never receive DB credentials or the internal format.
- **One key, any package:** Every buyer gets one tenant API key carrying `regions` (explicit list), `modules` (`data`, `timeline`, `live`, `export`, `replay`, `producer`) and `limits` (daily cap, post-game delay, attribution).
- **All game data is generated SAMPLE data** (`backend/scripts/generate-timelines.js`). Real pipeline exports drop into the same format.

## Folder Map (open only the folder you need)

| Folder | What lives here | Start with |
|---|---|---|
| `rules/` | Identity, stat + per-second metric math, licensing rules | `rules/CONTEXT.md` |
| `backend/` | Tenant-scoped Express API, per-second data, live simulator | `backend/CONTEXT.md` |
| `frontend/` | Buyer portal + OBS/vMix broadcast overlays | `frontend/CONTEXT.md` |
| `stats-producer-pack/` | Standalone sellable "One Folder" AI pack for buyers | `stats-producer-pack/CLAUDE.md` |
| `docs/` | Public per-second schema buyers integrate against | `docs/timeline-schema-v1.md` |

## Start Here (Docs)

- [EXPLANATION.md](./EXPLANATION.md) — Plain-English explanation of what is sold, to whom, and how.
- [COMMERCIAL-BLUEPRINT.md](./COMMERCIAL-BLUEPRINT.md) — Packages by buyer type, IP boundaries, rollout order.
- [SPECS.md](./SPECS.md) — API contract, tenant schema, gate order, error codes, verification checklist.
- [CONTEXT.md](./CONTEXT.md) — Workspace map, invariants, and how each part maps to the live repos.
- [DECISIONS.md](./DECISIONS.md) — Judgment calls made in the per-second rebuild, to review.

## Quick Start

```bash
# 1. Start tenant-scoped backend (port 4100)
cd backend && npm install && npm start

# 2. Start the buyer portal + overlays (port 3100)
cd frontend && npm install && npm run dev

# 3. Test the sellable One-Folder Stats Producer CLI
cd stats-producer-pack
MPL_API_URL=http://127.0.0.1:4100 MPL_API_KEY=demo_ph_producer node toolkit/pull.js metrics teams --region mpl-ph

# 4. Run the end-to-end gate + data checks
cd backend && npm run smoke
```

## Always-On Rules

1. **Gate → Limit → Module → Validate → Scope → Release time → Respond.** Never reorder; reject with `401`/`429`/`403`/`400`, never repair.
2. **Identity Rule 0.** Always resolve raw aliases to `team_key` / `player_key` before aggregating.
3. **Game Order.** Always sort games by `game_seq`, never `played_at` alone.
4. **Public schema only.** Per-second data leaves the backend only in `timeline-v1` (`docs/timeline-schema-v1.md`).
5. **No secrets in browser or client pack.** `frontend/` proxies requests server-side; overlays use short-lived overlay tokens; `stats-producer-pack/` talks only to HTTP endpoints with a tenant key.
