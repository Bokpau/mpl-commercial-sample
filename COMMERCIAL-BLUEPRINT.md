# Commercial Blueprint — Selling Data, Stats Producer & Replay Tool

This sample proves how to sell all three of BOK's MLBB products to **pro teams, broadcast desks, and media/analysts** without exposing your Supabase database, stat formulas, or raw pipelines.

## 1. The One-Key Licensing Model

Every paying organization gets **one tenant record** on your backend:

```json
{
  "tenant_id": "org_mpl_ph_broadcast",
  "name": "MPL PH Broadcast Desk",
  "api_key": "<hashed in prod>",
  "regions": ["mpl-ph"],
  "modules": ["data", "producer"]
}
```

- **`regions`**: `["mpl-ph"]` (Single Region), `["mpl-ph", "mpl-id"]` (Multi-Region), or `["*"]` (Global All-Tournaments).
- **`modules`**: Any combination of `data`, `producer`, and `replay`.
- **Why one key wins:** Upselling a team from MPL PH to Global, or adding the Replay Tool mid-season, is a single database update. No code deploy and no second login.

## 2. How Each Product Ships & Protects Your IP

| # | Product | What the buyer gets | What stays private on your backend |
|---|---|---|---|
| **1** | **Scoped Data Access** | Regional web portal (like `mpl-ph-s17`) + optional API/CSV locked to their paid `regions`. | Supabase DB, raw tables, alias tables, stat formulas, `game_seq` aggregation. |
| **2** | **Stats Producer** | The `stats-producer-pack/` **One Folder** (zip or private repo). Buyer opens it in Claude Code, Antigravity, or ChatGPT with their own AI subscription and drops their tenant API key into `.env`. | All SQL, DB creds, and backend stat logic. The buyer's `toolkit/pull.js` only calls your `/api/producer/*` and `/api/*` endpoints. |
| **3** | **Replay Tool** | Web app (2D 1s map + VOD sync + drawings) + lightweight Mac/Windows desktop helper for heavy local `yt-dlp`/`ffmpeg`/CV jobs (`replay_tool/WEB-MIGRATION-PLAN.md`). | `xl` 1-second storage, unpack logic, macro findings detection, and region gating (`/api/replay/*`). |

## 3. Suggested B2B Packaging Tiers

| Tier | Regions | Modules | Ideal Buyer |
|---|---|---|---|
| **Regional Data** | 1 region (e.g. `mpl-ph`) | `data` | Media, analysts, regional teams |
| **Regional Broadcast Pack** | 1 region | `data` + `producer` | Regional league broadcast desks & casters |
| **Team Scouting Suite** | 1 region or Global (`*`) | `data` + `replay` | Pro coaches & analysts |
| **Global All-Access** | Global (`*`) | `data` + `producer` + `replay` | International broadcast desks, Tier-1 orgs |

## 4. Path to Production (Wiring to Your Live Repos)

1. **`mpl-ph-s17-backend`**: Add a `tenants` table (`tenant_id`, `key_hash`, `regions text[]`, `modules text[]`, `expires_at`) and replace the single `INTERNAL_API_KEY` check on commercial routes with `requireTenant({ module, regionParam })`.
2. **`mpl-ph-s17` / `scoregg-analytics`**: Keep your server-side proxy pattern (`gatedJson()`), passing the logged-in org's tenant key server-to-server.
3. **`stats-producer/`**: Export a clean client edition (like `stats-producer-pack/` here) that replaces `toolkit/lib/db.js` (direct Postgres) with `toolkit/pull.js` (HTTP calls to your scoped API).
4. **`replay_tool/`**: Follow your existing `WEB-MIGRATION-PLAN.md` — authenticate users against the same tenant table so `/api/replay/*` enforces both `modules: ["replay"]` and their licensed `regions`.
