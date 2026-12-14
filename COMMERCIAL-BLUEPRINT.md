# Commercial Blueprint — Selling Per-Second MLBB Data to Every Region

BOK's advantage is **per-second data for any region**, available **during and after** each game. This blueprint packages it for five buyer types without exposing the database, the internal format, or the formulas.

## 1. The One-Key Licensing Model

Every paying organization gets **one tenant record** on the backend:

```json
{
  "tenant_id": "org_th_league",
  "name": "MSL Thailand League Office",
  "tier": "League Data Partner",
  "api_key": "<hashed in prod>",
  "regions": ["msl-th"],
  "modules": ["data", "timeline", "live", "export", "replay", "producer"],
  "limits": { "requests_per_day": null, "release_delay_sec": 0, "attribution": null }
}
```

- **`regions`**: an explicit list. `"*"` exists only for BOK's internal keys, so a "Global" buyer does not get every future region for free.
- **`modules`**: `timeline` (per-second data + metrics) is in **every** package; packages differ by delivery (`live`, `export`, `replay`, `producer`, `data`) and region count.
- **`limits`**: daily request cap, post-game release delay, required attribution.
- **Per-region live exclusivity** (`known_regions[].live_exclusive_tenants`): a league partner and its official broadcaster can hold sole live rights.

## 2. Packages by Buyer Type

Prices are deliberately left blank for BOK to set.

| Package | Buyer | Regions | Delivery | Modules / limits | Pricing model | Price |
|---|---|---|---|---|---|---|
| **League Data Partner** | League organizer | Their region (live-exclusive option) | Live + post-game + export | `data`, `timeline`, `live`, `export`, `replay`, `producer` | Per season, per region | _TBD_ |
| **Broadcast Live** | Production company / broadcast desk | Per event or season | Live overlays + SSE feed, Replay Studio, Producer Pack | `data`, `timeline`, `live`, `replay`, `producer` | Per event day or per season, + match-day support | _TBD_ |
| **Team Scouting** | Pro teams and coaches | Own region + international events | Post-game per-second data, Replay Studio, export | `data`, `timeline`, `replay`, `export` | Per team per season (seats) | _TBD_ |
| **Creator** | YouTubers, TikTok, stats pages, media | Chosen regions | Post-game only, 15 min delay, 500 req/day, attribution | `data`, `timeline`, `producer` | Monthly self-serve subscription | _TBD_ |
| **Raw Feed** | Data companies, apps | Per region | Bulk export + API | `timeline`, `export`, attribution | Annual licence, redistribution terms in contract | _TBD_ |
| **Regional Data** (entry) | Analysts, media | 1 region | Season tables + per-second metrics | `data`, `timeline` | Per season | _TBD_ |

Each package has a demo key in `backend/data/tenants.json` and a demo buyer in the portal.

## 3. How Each Delivery Ships & Protects Your IP

| Delivery | What the buyer gets | What stays private |
|---|---|---|
| **Per-second data + metrics** (`timeline`) | Windows of the timeline in the public `timeline-v1` schema; game and team metrics (teamfights, ganks, comebacks, objective control, 10-minute gold) | Internal storage format, pipeline, alias tables, metric code |
| **Live** (`live`) | Live state, SSE stream, four transparent 1920×1080 overlays for OBS/vMix via short-lived single-game tokens | Ingest, the tenant key (never in an overlay URL) |
| **Raw export** (`export`) | Full-game CSV/JSON in the documented public schema, with licence + attribution headers | Internal tables; redistribution governed by contract |
| **Replay Studio** (`replay`) | Per-second minimap, scrubber, macro findings, telestrator | Findings logic |
| **Producer Pack** (`producer`) | The One-Folder AI pack (`stats-producer-pack/`) on the buyer's own AI subscription | SQL, DB credentials, formulas; BOK pays no AI tokens |

## 4. Selling Order

1. **PH — the showcase.** Already live. Use it as the reference customer: broadcasts that used the overlays, viewers reached, creator posts made from the data.
2. **The next region.** Pick one with an active broadcast and creator scene but no per-second data. Sell the **League Data Partner** or **Broadcast Live** package first: one large customer pays for the region's onboarding and puts the data on air.
3. **That region's smaller buyers.** Once viewers see the graphics, sell Creator and Team Scouting plans there.
4. **International events (MSC, M-series).** One-off, high-visibility Broadcast Live deals; team codes switch to international display (Rule 9).

## 5. Before Selling a Region

- Confirm the data rights cover: resale and sublicensing, that region, live use during official broadcasts, raw redistribution, monetized creator content.
- Onboard the region's identity data: alias table for teams and players (Rule 0), `regional_code` / `intl_code` (Rule 9), roster sync, then spot-check the first match day before any buyer sees it.
- Decide live exclusivity with the league before signing any other live buyer in that region.

## 6. Path to Production (Wiring to Your Live Repos)

1. **`mpl-ph-s17-backend`**: add the `commercial_tenants` table (`SPECS.md` §2.3) and a usage table; replace the single `INTERNAL_API_KEY` check on commercial routes with `requireTenant({ module, checkQueryRegion })`; point `lib/timeline.js` at the real per-second store; replace `lib/live.js`'s simulator with the live ingest.
2. **`mpl-ph-s17` / `scoregg-analytics`**: keep the server-side proxy pattern (`gatedJson()`), passing the logged-in org's tenant key server-to-server; ship the overlay pages.
3. **`stats-producer/`**: export a client edition (like `stats-producer-pack/`) that replaces `toolkit/lib/db.js` with `toolkit/pull.js`.
4. **`replay_tool/`**: authenticate against the same tenant table so `/api/replay/*` enforces `modules: ["replay"]` and licensed regions (see `DECISIONS.md` on VOD sync and CV).
