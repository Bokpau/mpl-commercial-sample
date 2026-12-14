# SPECS.md — Technical & Product Specification

Version: `0.2.0` (Per-second rebuild — sample reference architecture)
Target buyers: league organizers, broadcast production, pro teams & coaches, content creators, data companies.

---

## 1. System Architecture

```text
┌──────────────────────────────┐  ┌──────────────────────────┐  ┌─────────────────────────────┐
│ Buyer Portal (Next.js :3100) │  │ Broadcast Overlays        │  │ One-Folder Producer Pack    │
│ - Per-Second / Live / Replay │  │ /overlay/<kind> (OBS/vMix)│  │ stats-producer-pack/        │
│ - Standings / Players        │  │ SSE via short-lived token │  │ toolkit/pull.js (Node 18+)  │
│ - Export + Usage             │  │                           │  │ Buyer's own AI tool         │
│ Server-side proxy (tenant key)│ │                           │  │                             │
└──────────────┬───────────────┘  └─────────────┬─────────────┘  └──────────────┬──────────────┘
               │ HTTP + x-api-key               │ SSE + overlay_token           │ HTTP + x-api-key
               ▼                                ▼                               ▼
┌──────────────────────────────────────────────────────────────────────────────────────────────┐
│                         Shared Tenant-Scoped Backend (Express :4100)                          │
│ Gate → Limit → Module → Validate → Scope → Release time → Alias resolution (Rule 0)           │
│ → game_seq sort → Compute (tables, per-second windows, metrics, live state) → JSON / CSV / SSE│
└───────────────────────────────────────────┬──────────────────────────────────────────────────┘
                                            │ private — never exposed to buyers
                                            ▼
┌──────────────────────────────────────────────────────────────────────────────────────────────┐
│ Sample: data/games.json + data/timelines/*.json (generated)  │  Prod: Supabase Postgres + per-second store + live ingest │
└──────────────────────────────────────────────────────────────────────────────────────────────┘
```

---

## 2. Licensing & Tenant Schema

### 2.1 Entitlement Fields
- `regions`: `string[]` — explicit region ids (`"mpl-ph"`, `"mpl-id"`, `"msl-th"`, `"msc-2026"`). `["*"]` is reserved for internal keys.
- `modules`: `string[]` — subset of `["data", "timeline", "live", "export", "replay", "producer"]`.
- `limits`: `{ requests_per_day: int|null, release_delay_sec: int, attribution: string|null }`.
- Region config (`known_regions[]`): `{ id, label, scope: "regional"|"international", live_exclusive_tenants: string[] }`.

### 2.2 Sample Registry (`backend/data/tenants.json`)
| `tenant_id` | Package | Demo key | `regions` | `modules` | `limits` |
|---|---|---|---|---|---|
| `org_ph_league` | League Data Partner | `demo_ph_league` | mpl-ph (live-exclusive) | all six | none |
| `org_ph_broadcast` | Broadcast Live | `demo_ph_producer` | mpl-ph (live-exclusive) | data, timeline, live, replay, producer | none |
| `org_ph_data` | Regional Data | `demo_ph_data_only` | mpl-ph | data, timeline | 5,000/day |
| `org_team_scout` | Team Scouting | `demo_team_scout` | msl-th, msc-2026 | data, timeline, replay, export | 5,000/day |
| `org_creator` | Creator | `demo_creator` | mpl-ph, msl-th | data, timeline, producer | 500/day, 900s (15 min) delay, attribution |
| `org_raw_feed` | Raw Feed | `demo_raw_feed` | all four (explicit) | timeline, export | 20,000/day, attribution |
| `org_global_pro` | Global All-Access | `demo_global_full` | all four (explicit) | all six | none |
| `bok_internal_admin` | Internal | `demo_internal_admin` | `*` | all six | none |

### 2.3 Production Postgres Schema (For `mpl-ph-s17-backend`)
Never store plaintext API keys:

```sql
CREATE TABLE commercial_tenants (
  tenant_id          TEXT PRIMARY KEY,
  org_name           TEXT NOT NULL,
  tier               TEXT NOT NULL,
  key_prefix         TEXT NOT NULL,            -- e.g. 'mpl_live_8f2a' (support display)
  key_hash           TEXT NOT NULL UNIQUE,     -- SHA-256 or Argon2 hash of bearer key
  regions            TEXT[] NOT NULL,          -- explicit, e.g. ARRAY['msl-th']
  modules            TEXT[] NOT NULL,          -- e.g. ARRAY['timeline','live']
  requests_per_day   INTEGER,                  -- NULL = uncapped
  release_delay_sec  INTEGER NOT NULL DEFAULT 0,
  attribution        TEXT,
  expires_at         TIMESTAMPTZ,              -- NULL = active until revoked
  revoked_at         TIMESTAMPTZ,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE commercial_regions (
  region_id              TEXT PRIMARY KEY,
  label                  TEXT NOT NULL,
  scope                  TEXT NOT NULL CHECK (scope IN ('regional','international')),
  live_exclusive_tenants TEXT[] NOT NULL DEFAULT '{}'
);

CREATE TABLE commercial_usage (
  id         BIGSERIAL PRIMARY KEY,
  tenant_id  TEXT NOT NULL REFERENCES commercial_tenants(tenant_id),
  at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  method     TEXT NOT NULL,
  route      TEXT NOT NULL,
  status     SMALLINT NOT NULL,
  ms         INTEGER
);
```

---

## 3. Request Gate & Error Contract

Every protected route executes checks in this exact order (`backend/lib/auth.js` `requireTenant`, then `loadGame()` in `backend/index.js` for single-game routes):

1. **Gate (Auth):** `x-api-key`, or a signed overlay token on `/api/live/:id/stream` only. Missing/unknown/expired → `401 UNAUTHORIZED`. (Prod: also `revoked_at`, `expires_at`.)
2. **Limit:** `requests_per_day` reached → `429 RATE_LIMITED` (resets 00:00 UTC). Every authenticated request is metered.
3. **Entitlement (Module):** module not on the licence → `403 MODULE_NOT_LICENSED`.
4. **Validate (Params):** missing/unknown `region`, unknown team, non-digit `battleId`, bad window, unknown field, bad format or TTL → `400` (`MISSING_REGION`, `INVALID_REGION`, `INVALID_TEAM`, `INVALID_BATTLE_ID`, `INVALID_WINDOW`, `WINDOW_TOO_LARGE`, `INVALID_FIELDS`, `INVALID_FORMAT`, `INVALID_TTL`). Never guess or repair.
5. **Scope (Region):**
   - `region=<id>` must be on the licence; `region=licensed` = the licence's own regions; `region=all` only for `"*"` keys → otherwise `403 REGION_NOT_LICENSED`.
   - Single-game routes look up the game's region first.
   - Live routes also check `live_exclusive_tenants` → `403 LIVE_EXCLUSIVE`.
6. **Release time (post-game routes):** game still in progress, or inside the plan's `release_delay_sec` → `403 EMBARGOED` with `reason` (`IN_PROGRESS` / `RELEASE_DELAY`) and `available_at`.
7. **Compute & Respond:** server-side aggregation in the public schema; never raw DB rows, the internal format or tenant records.

Not found: `404 GAME_NOT_FOUND` / `LIVE_GAME_NOT_FOUND`. Overlay token used on another game: `403 TOKEN_GAME_MISMATCH`.

---

## 4. Backend API Specification

Base URL (sample): `http://127.0.0.1:4100`

| Method & Path | Module | Region check | Params | Response |
|---|---|---|---|---|
| `GET /health` | public | — | — | `{ ok, service }` |
| `GET /api/me` | any key | — | — | tenant, regions, modules, limits, known regions with `live_allowed` (never the key) |
| `GET /api/me/usage` | any key | — | — | requests today, cap, remaining, release delay, attribution |
| `GET /api/standings` | `data` | query | `region` | Ranked teams: match wins → game diff → game WR% |
| `GET /api/players` | `data` | query | `region`, `team?` | KDA, K/D/A, KP%, GPM, `small_sample_warning` |
| `GET /api/producer/match-pack` | `producer` | query | `region`, `teamA`, `teamB` | H2H, standings snapshot, top players, sample flags |
| `GET /api/timeline/games` | `timeline` | query | `region` | Final games with per-second data |
| `GET /api/timeline/:battleId` | `timeline` | game | `from?`, `to?`, `step?`, `fields?` | `timeline-v1` window (≤ 1,200 frames) |
| `GET /api/metrics/game/:battleId` | `timeline` | game | — | `metrics-v1`: kills, first blood, turtles, lords, towers, gold/XP diff per minute, teamfights, ganks, comeback, players at 5/10 min |
| `GET /api/metrics/teams` | `timeline` | query | `region` | Per team: avg first turtle, turtle/lord control %, teamfight W%, GD@10, first-blood %, comebacks, ganks/game |
| `GET /api/live/games` | `live` | query | `region` | Live games with `live_allowed` |
| `GET /api/live/:battleId/state` | `live` | game + exclusivity | — | Current second: scoreboard, objectives, 10 players, recent events |
| `GET /api/live/:battleId/stream` | `live` | game + exclusivity | `overlay_token?` | SSE: `init` (state + gold history), `tick` every second, `expired` |
| `POST /api/live/overlay-token` | `live` | game + exclusivity | `{ battle_id, ttl_sec? }` (60–43200) | `{ overlay_token, expires_at, overlay_kinds }` |
| `GET /api/export/games` | `export` | query | `region` | Exportable games |
| `GET /api/export/:battleId` | `export` | game | `format=json\|csv` | Full game in `timeline-v1`; `X-Schema-Version`, `X-Data-License`, `X-Attribution` |
| `GET /api/replay/games` | `replay` | query | `region` | Replay-ready games |
| `GET /api/replay/:battleId` | `replay` | game | — | Full per-second window + `macro_findings` |

The public per-second schema is specified in [`docs/timeline-schema-v1.md`](./docs/timeline-schema-v1.md).

---

## 5. Data Integrity Specifications

1. **Identity Rule 0:** raw `ign_raw` / `team_raw` in box scores and timelines resolve through `aliases.json` before any aggregation; an unresolvable alias in a timeline stops the backend from starting.
2. **Rule 9:** regional scopes show `regional_code`; international regions and combined scopes (`licensed`, `all`) show `intl_code`.
3. **Ordering:** all games sort by `game_seq = YYYYMMDD * 100000 + match_no * 100 + game_no`.
4. **Box scores match timelines:** generated games write their box score from the same simulation (kills, deaths, assists, final gold), and `npm run smoke` asserts it.
5. **Stat formulas:** `kda = (K + A) / max(D, 1)`; `gpm = round(gold / duration_sec * 60)`; `small_sample_warning = games < 5`. Per-second metric definitions: `rules/stats-rules.md` §5-9.

---

## 6. Product Specifications

### 6.1 Buyer Portal (`frontend/`)
- Proxy allowlists every backend path, maps the demo profile to a tenant key server-side, passes CSV and licence headers through, and sets `Cache-Control: no-store, private`.
- Tabs: Per-Second Data (headline), Live + Overlays, Replay Studio, Standings, Players, Producer Pack, Export + Usage. Every locked feature renders the backend's `403`.
- Gold-difference chart follows the dataviz rules (one axis, diverging sides, 2px line, recessive grid, crosshair tooltip with keyboard support, legend, table view; side colors validated).

### 6.2 Broadcast Overlays (`frontend/app/overlay/[kind]`)
- `gold-graph`, `objective-timers`, `networth`, `minimap`; transparent 1920×1080; fed by SSE through `app/api/overlay/stream`.
- URL carries only a short-lived, single-game overlay token (default 4h); page sends `no-referrer`.

### 6.3 One-Folder Stats Producer (`stats-producer-pack/`)
- `CLAUDE.md` + `AGENTS.md` symlink; rules include attribution and per-second metric wording.
- `toolkit/pull.js` (zero-install) covers every module, including `metrics game|teams`, `timeline`, `live`, `export --out`.
- `toolkit/check-ledger.js` blocks unverified numbers; examples: `work/example-ph-pack`, `work/example-per-second-story`.

### 6.4 Live simulator (`backend/lib/live.js`)
- Loops each `live_sim` game on a wall clock (`LIVE_SPEED`, `LIVE_START_SEC`), holds the final state 30s, restarts.
- Post-game access to a live game opens after its last completed run plus the plan's release delay.

---

## 7. Verification Checklist (Definition of Done)

- [x] `AGENTS.md` symlinks valid at root and inside `stats-producer-pack/`.
- [x] `npm run generate` is deterministic (byte-identical output on re-run).
- [x] `npm run smoke` passes: every timeline has 10 players × (duration + 1) seconds; box scores match timelines; `401`, `429`, `403 MODULE_NOT_LICENSED`, `403 REGION_NOT_LICENSED`, `403 LIVE_EXCLUSIVE`, `403 EMBARGOED`, `403 TOKEN_GAME_MISMATCH`, `400` validation codes; downsampling sizes; CSV row count; SSE `init` + `tick`; expired/tampered overlay tokens rejected.
- [x] `stats-producer-pack/toolkit/pull.js` works with zero `npm install` and respects `403` scopes.
- [x] `check-ledger.js` passes on both example work folders with exact backend numbers.
- [x] `cd frontend && npm run build` passes with zero errors and zero warnings.
