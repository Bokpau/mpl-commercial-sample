# CONTEXT.md — Workspace Map & Production Mapping

Read this file to orient yourself (human or AI) before changing any code or adapting this blueprint to BOK's live repositories.

## 1. Purpose of This Repository

`mpl-commercial-sample/` is a **standalone, runnable reference architecture** proving how BOK's existing MLBB tools combine into one B2B sellable platform without modifying any live production repo or Supabase database.

## 2. Directory Map (Progressive Disclosure)

Open only the `CONTEXT.md` for the area you are working on:

| Path | Role | Local Guide |
|---|---|---|
| `EXPLANATION.md` | Plain-English overview of the business & technical model | — |
| `SPECS.md` | Full API contract, tenant schema, security rules, and rollout specs | — |
| `COMMERCIAL-BLUEPRINT.md` | B2B tiers, IP boundary matrix, and production path | — |
| `rules/` | Shared domain invariants (identity, stats, licensing) | `rules/CONTEXT.md` |
| `backend/` | Single-source-of-truth Express API (port `4100`) | `backend/CONTEXT.md` |
| `frontend/` | Next.js 15 regional portal + gated Replay preview (port `3100`) | `frontend/CONTEXT.md` |
| `stats-producer-pack/` | Self-contained, zippable One-Folder AI pack for buyers | `stats-producer-pack/CLAUDE.md` |

## 3. Mapping: Sample Folder → BOK's Live Workspace

| Sample Component | Live Workspace Repo | What Changes When Going Live |
|---|---|---|
| `backend/` | `mpl-ph-s17-backend/` | Add Postgres `tenants` table (`key_hash`, `regions[]`, `modules[]`) + `requireTenant()` middleware alongside existing `INTERNAL_API_KEY`. |
| `frontend/` (Data Portal) | `mpl-ph-s17/` or `scoregg-analytics/` | Replace demo buyer switcher with real org login/session mapped server-side to the org's tenant key (`gatedJson()` + `no-store`). |
| `stats-producer-pack/` | `stats-producer/` | Package a client edition replacing `toolkit/lib/db.js` (direct Postgres) with `toolkit/pull.js` (scoped HTTP API calls). |
| `frontend/` (Replay Studio) | `replay_tool/` | Gate `/api/replay/*` with `requireTenant({ module: 'replay' })` and pair web UI with local Mac/Windows helper per `replay_tool/WEB-MIGRATION-PLAN.md`. |

## 4. Non-Negotiable Invariants

1. **Single source of truth:** Frontends and client packs render or format data; all aggregation, alias resolution, and access gating happen in `backend/`.
2. **Identity Rule 0:** Resolve raw aliases (`Echo`, `FNOP`, `TLPH.Sanji`) to canonical `team_key` / `player_key` *before* aggregating; attach display labels last.
3. **Game Order:** Sort every game/match by integer `game_seq` (`YYYYMMDD·100000 + match·100 + game`), never `played_at` alone.
4. **Fail closed:** Never repair or silently narrow an unauthorized request — return `401` or `403` explicitly.
5. **Zero leaked keys:** Tenant keys stay server-side in `frontend/app/api/proxy/` (never `NEXT_PUBLIC_`). Client packs hold only the buyer's own tenant key in a gitignored `.env`, never DB credentials.
