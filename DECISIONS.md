# DECISIONS.md — Calls made in the per-second rebuild (to discuss)

These are judgment calls made while rebuilding the sample around per-second data (audit findings 1–7). Each one is easy to change; none is final until we agree on it.

| # | Decision | Why | How to change it |
|---|---|---|---|
| 1 | **Second region is `mpl-th` (Thailand).** The request said "sample ph and th"; "th" was read as Thailand, a new region that shows the expansion story. | Demonstrates onboarding a region that has no data today. | Edit `GAMES` / `ROSTERS` in `backend/scripts/generate-timelines.js` and `known_regions` in `backend/data/tenants.json`, then `npm run generate`. |
| 2 | **MPL TH teams and players are fictional** (Bangkok Nagas, Lanna Phoenix, …). Fictional players were also added to fill TLPH, ONIC and SRG rosters to 5 (Vanta, Halcyon, Brask, Mirelle, Tavros, Quill, Ostra). **PH sample games still use the real PH names** the sample already had, with generated stats, labelled SAMPLE DATA. | Avoids attaching invented stats to more real people; keeps continuity with the existing PH sample. | **Discuss:** should all sample games use fictional names before this is shown to buyers? Generated numbers next to real players could be mistaken for real stats. |
| 3 | **All per-second data is generated** by a deterministic simulator, not taken from the real pipeline. | No real export was provided; the format is what a real export should write. | Replace `backend/data/timelines/*.json` with real exports in the internal format (see `backend/lib/timeline.js`), keep the public schema. |
| 4 | **Server-Sent Events, not WebSockets,** for the live feed. | One-way data, no new dependency, works through the Next.js proxy and in OBS/vMix browser sources. | If buyers need two-way control, add a WebSocket server; payloads can stay the same. |
| 5 | **Overlay token in the URL** (HMAC-signed, one tenant + one game, default 4h, max 12h; page sends `no-referrer`). | Browser sources cannot send headers. It is a secret in a URL, but short-lived and narrow. | Shorten the TTL, or add a revoke list if a URL leaks during a broadcast. |
| 6 | **In-memory daily counter** for rate limits; JSONL usage log. | Enough for the sample. Resets on restart. | Production: Postgres `commercial_usage` (`SPECS.md` §2.3) or Redis. |
| 7 | **`region=licensed` instead of rewriting `region=all`.** `all` stays internal-only (`"*"`); commercial "Global" licences list their regions explicitly. | Keeps the fail-closed rule (never silently narrow) and stops new regions leaking to existing Global buyers for free. | If you want "Global includes future regions" as a premium term, give that buyer `"*"` deliberately. |
| 8 | **Live exclusivity for MPL PH** is set to the league office and the official broadcaster (`org_ph_league`, `org_ph_broadcast`). Global All-Access therefore gets PH post-game only. | Shows how a league can sell exclusive live rights. | Edit `live_exclusive_tenants` per region in `tenants.json`. |
| 9 | **Creator plan: 200 requests/day, 1 hour post-game delay, attribution "Data by BOK MLBB Stats".** | Keeps live value with leagues/broadcasters; the credit line markets BOK. | Edit the creator tenant's `limits`. Numbers are placeholders, not pricing advice. |
| 10 | **Old sparse `replays.json` removed;** Replay Studio now reads the per-second timeline. The VOD link is `null` and the desktop-helper panel is gone. | The old file had 5 snapshots per game and contradicted the new data. | See open item A. |
| 11 | **Gold difference is always blue side minus red side** in the raw/public data; displays translate it to "<team> ahead". | Matches how live feeds are usually structured; documented in the schema and rules. | — |
| 12 | **Timeline window cap: 1,200 frames per request** (a full game at 1s step fits). Full games without the cap go through `export`. | Keeps API responses bounded while still letting Replay Studio load a full game. | `MAX_FRAMES` in `backend/lib/timeline.js`. |
| 13 | **The check-order wording was unified** across `CLAUDE.md`, `SPECS.md` and `rules/licensing-rules.md` (it was inconsistent). | Docs were being rewritten anyway. | — |

## Out of scope for this rebuild (audit findings 8–10), still open

- **A. Replay video sync and CV.** The old plan downloaded broadcasters' VODs with `yt-dlp` and ran CV hero rings on the buyer's machine. Downloading broadcasters' YouTube VODs may breach their terms, and with per-second positions the CV step looks unnecessary. Decide whether Replay Studio syncs to the buyer's own video feed instead.
- **B. Region onboarding checklist.** Alias tables, roster sync and a first-match-day spot check per new region (outline in `COMMERCIAL-BLUEPRINT.md` §5); not yet a written checklist.
- **C. Open CORS on the backend** (`app.use(cors())`). Fine locally; restrict origins before deploying.
- **D. Data rights.** Confirm the permission covers resale/sublicensing, each region, live use during official broadcasts, raw redistribution, and monetized creator content.
- **E. Public repo.** This repository is public and names internal repos. Make it private, or strip internal names before sharing with buyers.
