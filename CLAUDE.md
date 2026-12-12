# CLAUDE.md — mpl-commercial-sample (Sellable MLBB Platform Blueprint)

Sample workspace showing how BOK's three products run from **one tenant-scoped backend** using the **One-Folder (progressive disclosure)** layout.

- **Single source of truth:** All raw data, alias resolution, `game_seq` ordering, and stat/replay computation live in `backend/`. Buyers never receive DB credentials.
- **One key, any bundle:** Every buyer gets one tenant API key carrying `regions` (e.g. `["mpl-ph"]` or `["*"]`) and `modules` (`["data", "producer", "replay"]`).

## Folder Map (open only the folder you need)

| Folder | What lives here | Start with |
|---|---|---|
| `rules/` | Identity, stat math, and licensing rules | `rules/CONTEXT.md` |
| `backend/` | Tenant-scoped Express API + mock multi-region data | `backend/CONTEXT.md` |
| `frontend/` | Regional web portal (#1) + gated Replay Studio preview (#3) | `frontend/CONTEXT.md` |
| `stats-producer-pack/` | Standalone sellable "One Folder" AI pack (#2) for buyers | `stats-producer-pack/CLAUDE.md` |

## Start Here (Docs)

- [EXPLANATION.md](./EXPLANATION.md) — Plain-English explanation of the 3 sellable products and One-Folder model.
- [CONTEXT.md](./CONTEXT.md) — Workspace map, invariants, and how each part maps to your live repos.
- [SPECS.md](./SPECS.md) — Full API contract, Postgres tenant schema, security gates, and verification checklist.
- [COMMERCIAL-BLUEPRINT.md](./COMMERCIAL-BLUEPRINT.md) — Packaging tiers, IP boundaries, and rollout order.

## Quick Start

```bash
# 1. Start tenant-scoped backend (port 4100)
cd backend && npm install && npm start

# 2. Start regional portal + Replay preview (port 3100)
cd frontend && npm install && npm run dev

# 3. Test the sellable One-Folder Stats Producer CLI
cd stats-producer-pack
MPL_API_URL=http://127.0.0.1:4100 MPL_API_KEY=demo_ph_producer node toolkit/pull.js standings --region mpl-ph
```

## Always-On Rules

1. **Gate → Validate → Scope → Respond.** Never reorder middleware; reject unknown regions or unlicensed modules with `403`.
2. **Identity Rule 0.** Always resolve raw aliases to `team_key` / `player_key` before aggregating.
3. **Game Order.** Always sort games by `game_seq`, never `played_at` alone.
4. **No secrets in browser or client pack.** `frontend/` proxies requests server-side; `stats-producer-pack/` talks only to HTTP endpoints with a tenant key.
