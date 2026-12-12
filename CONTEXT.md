# CONTEXT.md — Workspace Map & Production Mapping

Read this file to orient yourself (human or AI) before changing any code or adapting this blueprint to BOK's live repositories.

## 1. Purpose of This Repository

`mpl-commercial-sample/` is a **standalone, runnable reference architecture** for selling BOK's per-second MLBB data as a service to other regions, without modifying any live production repo or Supabase database. Every game in it is generated sample data.

## 2. Directory Map (Progressive Disclosure)

Open only the `CONTEXT.md` for the area you are working on:

| Path | Role | Local Guide |
|---|---|---|
| `EXPLANATION.md` | Plain-English overview of the business & technical model | — |
| `COMMERCIAL-BLUEPRINT.md` | Packages by buyer type, IP boundary matrix, production path | — |
| `SPECS.md` | API contract, tenant schema, security rules, verification | — |
| `DECISIONS.md` | Open judgment calls from the per-second rebuild | — |
| `docs/timeline-schema-v1.md` | Public per-second schema (what buyers integrate against) | — |
| `rules/` | Shared domain invariants (identity, stats, metrics, licensing) | `rules/CONTEXT.md` |
| `backend/` | Single-source-of-truth Express API (port `4100`) | `backend/CONTEXT.md` |
| `frontend/` | Next.js 15 buyer portal + broadcast overlays (port `3100`) | `frontend/CONTEXT.md` |
| `stats-producer-pack/` | Self-contained, zippable One-Folder AI pack for buyers | `stats-producer-pack/CLAUDE.md` |

## 3. Mapping: Sample Folder → BOK's Live Workspace

| Sample Component | Live Workspace Repo | What Changes When Going Live |
|---|---|---|
| `backend/lib/auth.js`, `data/tenants.json` | `mpl-ph-s17-backend/` | Postgres `commercial_tenants` table (hashed keys, `regions[]`, `modules[]`, `limits`), usage table instead of the JSONL log, `OVERLAY_SECRET` in secrets. |
| `backend/lib/timeline.js`, `data/timelines/` | `mpl-ph-s17-backend/` + the per-second pipeline (`xl` 1-second storage) | Read the real per-second store; keep emitting the public `timeline-v1` schema. |
| `backend/lib/live.js` | per-second pipeline (live ingest) | Replace the simulator clock with the real in-game feed; routes, payloads and gates stay the same. |
| `frontend/` (portal) | `mpl-ph-s17/` or `scoregg-analytics/` | Replace the demo buyer switcher with real org login mapped server-side to the org's tenant key (`gatedJson()` + `no-store`). |
| `frontend/app/overlay/` | new broadcast-graphics deliverable | Brand per league; keep token-based browser sources. |
| `stats-producer-pack/` | `stats-producer/` | Client edition uses `toolkit/pull.js` (scoped HTTP) instead of `toolkit/lib/db.js` (direct Postgres). |
| `frontend/` (Replay Studio) | `replay_tool/` | Gate `/api/replay/*` with `requireTenant({ module: 'replay' })`; see DECISIONS.md on VOD/CV. |

## 4. Non-Negotiable Invariants

1. **Single source of truth:** Frontends, overlays and client packs render or format data; all aggregation, metrics, alias resolution and access gating happen in `backend/`.
2. **Identity Rule 0:** Resolve raw aliases (`Echo`, `FNOP`, `TLPH.Sanji`) to canonical `team_key` / `player_key` *before* aggregating; attach display labels last.
3. **Game Order:** Sort every game/match by integer `game_seq` (`YYYYMMDD·100000 + match·100 + game`), never `played_at` alone.
4. **Fail closed:** Never repair or silently narrow an unauthorized request — return `401`, `403` or `429` explicitly.
5. **Public schema boundary:** Per-second data leaves the backend only as `timeline-v1`, never in the internal storage format.
6. **Zero leaked keys:** Tenant keys stay server-side in `frontend/app/api/proxy/` (never `NEXT_PUBLIC_`). Overlays carry only short-lived single-game tokens. Client packs hold only the buyer's own tenant key in a gitignored `.env`, never DB credentials.
