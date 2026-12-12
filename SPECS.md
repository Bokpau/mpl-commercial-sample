# SPECS.md — Technical & Product Specification

Version: `0.1.0` (Sample Reference Architecture)  
Target Buyers: Pro teams & coaches, broadcast teams & league organizers, analysts/media/agencies.

---

## 1. System Architecture

```text
┌─────────────────────────────┐      ┌──────────────────────────────────┐
│  Product #1 & #3: Web App   │      │  Product #2: One-Folder Pack     │
│  Next.js 15 (Port 3100)     │      │  stats-producer-pack/ (Local)    │
│  - Regional Data Portal     │      │  - CLAUDE.md / AGENTS.md map     │
│  - Gated Replay Studio UI   │      │  - rules/ + templates/           │
│  - Server-side Proxy Route  │      │  - toolkit/pull.js (zero-install)│
│    (holds tenant keys only) │      │  - Buyer's AI (Claude/AGY/GPT)   │
└──────────────┬──────────────┘      └────────────────┬─────────────────┘
               │ HTTP + x-api-key                     │ HTTP + x-api-key
               ▼                                      ▼
┌───────────────────────────────────────────────────────────────────────┐
│                Shared Tenant-Scoped Backend (Port 4100)               │
│  Gate (API key) -> Entitlement (module) -> Scope (region) -> Validate │
│  -> Alias Resolution (Rule 0) -> game_seq Sort -> Compute -> JSON     │
└──────────────────────────────────┬────────────────────────────────────┘
                                   │ (Private — never exposed to buyers)
                                   ▼
┌───────────────────────────────────────────────────────────────────────┐
│  Sample: backend/data/*.json   |   Prod: Supabase Postgres (xl + S17) │
└───────────────────────────────────────────────────────────────────────┘
```

---

## 2. Licensing & Tenant Schema

### 2.1 Entitlement Fields
Every tenant license has two independent capability arrays:
- `regions`: `string[]` — Allowed region slugs (`"mpl-ph"`, `"mpl-id"`, `"msc-2026"`, ...) or `["*"]` for Global All-Tournaments (including `region=all`).
- `modules`: `string[]` — Subset of `["data", "producer", "replay"]`.

### 2.2 Sample Registry (`backend/data/tenants.json`)
| `tenant_id` | Tier | Demo Key (`x-api-key`) | `regions` | `modules` |
|---|---|---|---|---|
| `org_ph_data` | Regional Data | `demo_ph_data_only` | `["mpl-ph"]` | `["data"]` |
| `org_ph_broadcast` | Regional Broadcast Pack | `demo_ph_producer` | `["mpl-ph"]` | `["data", "producer"]` |
| `org_global_pro` | Global All-Access | `demo_global_full` | `["*"]` | `["data", "producer", "replay"]` |

### 2.3 Production Postgres Schema (For `mpl-ph-s17-backend`)
When migrating to Supabase Postgres, never store plaintext API keys:

```sql
CREATE TABLE commercial_tenants (
  tenant_id     TEXT PRIMARY KEY,
  org_name      TEXT NOT NULL,
  tier          TEXT NOT NULL,
  key_prefix    TEXT NOT NULL,          -- e.g. 'mpl_live_8f2a' (for support display)
  key_hash      TEXT NOT NULL UNIQUE,   -- SHA-256 or Argon2 hash of bearer key
  regions       TEXT[] NOT NULL,        -- e.g. ARRAY['mpl-ph'] or ARRAY['*']
  modules       TEXT[] NOT NULL,        -- e.g. ARRAY['data','producer']
  expires_at    TIMESTAMPTZ,            -- NULL = active until revoked
  revoked_at    TIMESTAMPTZ,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
```

---

## 3. Request Gate & Error Contract

Every protected route MUST execute checks in this exact order (`backend/lib/auth.js`):

1. **Gate (Auth):** Read `x-api-key`. Missing or unknown → `401 UNAUTHORIZED`. (In prod, also reject if `revoked_at IS NOT NULL` or `expires_at < now()`.)
2. **Entitlement (Module):** If route requires `module` and `!tenant.modules.includes(module)` → `403 MODULE_NOT_LICENSED`.
3. **Validate (Params):** Reject missing/unknown `region`, invalid team aliases, or non-digit `battleId` → `400`. Never guess or silently repair bad input.
4. **Scope (Region):**
   - If `tenant.regions` includes `"*"` → allow any known region and `"all"`.
   - Otherwise → `"all"` and any unlisted region return `403 REGION_NOT_LICENSED`.
   - For single-entity routes (`/api/replay/:battleId`), look up the game's `region` and verify `isRegionAllowed(tenant, replay.region)` before returning any payload.
5. **Compute & Respond:** Run server-side aggregation and return JSON (never raw DB rows or tenant keys).

---

## 4. Backend API Specification

Base URL (sample): `http://127.0.0.1:4100`

| Method & Path | Module | Region Check | Query / Params | Response Summary |
|---|---|---|---|---|
| `GET /health` | Public | None | — | `{ ok: true, service }` |
| `GET /api/me` | Any valid key | None | — | `{ tenant_id, name, tier, regions, modules, known_regions }` (never returns key) |
| `GET /api/standings` | `data` | Query `region` | `region=<slug\|all>` | Ranked teams sorted by match wins → game diff → game WR% |
| `GET /api/players` | `data` | Query `region` | `region=<slug\|all>`, optional `team=<code\|alias>` | Ranked players with KDA, K/D/A, KP%, GPM, `small_sample_warning` (`games < 5`) |
| `GET /api/producer/match-pack` | `producer` | Query `region` | `region`, `teamA`, `teamB` | Verified H2H summary, standings snapshot, top 3 players per team, sample-size flags |
| `GET /api/replay/games` | `replay` | Query `region` | `region=<slug\|all>` | List of licensed games with available 1-second replay timelines |
| `GET /api/replay/:battleId` | `replay` | Entity `replay.region` | `battleId` (`/^\d{6,20}$/`) | Full 1s keyframes, `gold_diff`, unit coordinates, `macro_findings`, `vod_url` |

---

## 5. Data Integrity Specifications

1. **Identity Rule 0 (`backend/lib/stats.js`):**
   - Build normalized maps from `aliases.json` (`alias.toLowerCase() -> team_key / player_key`).
   - Resolve raw game fields (`blue_team_raw`, `red_team_raw`, `winner_raw`, `ign_raw`) **before** aggregating.
   - Attach display codes and current IGNs **after** aggregation.
2. **Regional vs. International Team Codes (Rule 9):**
   - Regional scopes (`mpl-ph`, `mpl-id`) display `regional_code` (e.g. `ONIC`).
   - International / combined scopes (`msc-2026`, `all`) display `intl_code` (e.g. `ONIC PH`).
3. **Chronological Ordering:**
   - Sort all games by ascending integer `game_seq = YYYYMMDD * 100000 + match_no * 100 + game_no`.
4. **Stat Formulas:**
   - `kda = (kills + assists) / Math.max(deaths, 1)` (2 decimal places).
   - `gpm = Math.round((total_gold / total_duration_sec) * 60)`.
   - `small_sample_warning = games < 5`.

---

## 6. Product Specifications

### 6.1 Product #1 — Regional Web Portal (`frontend/`)
- **Proxy security (`app/api/proxy/[...path]/route.js`):**
  - Strictly allowlists only `me`, `standings`, `players`, `producer/match-pack`, `replay/games`, `replay/<digits>`.
  - Resolves tenant API key server-side only (zero `NEXT_PUBLIC_` secrets).
  - Sets `Cache-Control: no-store, private` on every response so edge caches never leak one tenant's data to another.
- **UI & Accessibility (`app/globals.css`, `PortalApp.jsx`):**
  - Editorial sports almanac surfaces (`#0F0F1A`, `#14141F`, `#1B1B2B`), 1px solid borders, no blur/glow/gradient chrome.
  - Gold `#FFD700` reserved strictly for active state, `#1` leader, and active sort arrow.
  - `tabular-nums` on every numeric cell; paired alignment classes (`align-r` for numbers, `align-l` for labels) on both `<th>` and `<td>`.
  - Sticky headers + frozen `#` and entity columns inside keyboard-scrollable `tabIndex={0}` `role="region"` wrappers; team/player names never clipped (`no text-overflow: ellipsis`).
  - Semantic `role="tablist"` with `::after` `border-block-end` active indicator (works in forced-colors mode).

### 6.2 Product #2 — Sellable One-Folder Stats Producer (`stats-producer-pack/`)
- **Delivery format:** Standalone zip/folder with `CLAUDE.md` + `AGENTS.md` symlink so Claude Code, Antigravity, and ChatGPT work cold.
- **Zero-install CLI (`toolkit/pull.js`):** Uses Node 18+ built-in `fetch`; reads `MPL_API_URL` and `MPL_API_KEY` from buyer's local `.env`.
- **Verification gate (`toolkit/check-ledger.js`):** Exits non-zero if `findings.md` is missing numbered claim rows or any row omits a `toolkit/pull.js` source command.
- **AI token economics:** Buyers bring their own AI tool subscription; BOK pays $0 in LLM token costs.

### 6.3 Product #3 — Gated Replay Studio (`ReplayCanvas.jsx`)
- **Web layer:** Authenticated via the same tenant key + `modules: ["replay"]` + game-level region check. Renders 2D 1-second minimap coordinates, timeline scrubber, server-computed macro findings, and freehand telestrator drawing canvas.
- **Local desktop helper layer (production, per `replay_tool/WEB-MIGRATION-PLAN.md`):** Runs heavy `yt-dlp`, `ffmpeg`, and Python CV hero-ring jobs on the buyer's own Mac/Windows device via validated start → status → result local jobs.

---

## 7. Verification Checklist (Definition of Done)

- [x] `AGENTS.md` symlinks valid at root and inside `stats-producer-pack/`.
- [x] Backend rejects missing/invalid keys with `401`.
- [x] Backend rejects unlicensed regions (`mpl-id`, `all` for PH tenant) with `403 REGION_NOT_LICENSED`.
- [x] Backend rejects unlicensed modules (`producer`, `replay`) with `403 MODULE_NOT_LICENSED`.
- [x] Backend rejects malformed `battleId` with `400 INVALID_BATTLE_ID`.
- [x] Raw aliases (`Echo`, `Fnatic ONIC PH`, `ECHO KarlTzy`) merge cleanly into canonical keys.
- [x] `stats-producer-pack/toolkit/pull.js` works with zero `npm install` and respects `403` scopes.
- [x] `stats-producer-pack/toolkit/check-ledger.js work/example-ph-pack` passes with exact backend numbers.
- [x] `cd frontend && npm run build` passes with zero errors and zero warnings.
