# EXPLANATION.md — How This Sellable MLBB Platform Works

## 1. The One-Sentence Idea

Keep all your raw data, identity rules, and stat formulas private on **one backend**, issue **one license key** per paying organization, and unlock any mix of **three products** (Scoped Data, Stats Producer, Replay Studio) across either **one region** or **all tournaments**.

---

## 2. Where the "One Folder" Idea Fits

Jake Van Clief's video (*"Stop Building AI Agents. One Folder Helped Me Make $753,000 in 3 Months"*) proves a simple point:
- You do **not** need a fragile custom AI agent framework.
- You need a **clean folder layout** with a short `AGENTS.md` map at the root and small `CONTEXT.md` files inside each subfolder.
- Any modern AI model (Claude Code, Antigravity, ChatGPT) can open that folder, read only the rules it needs (**progressive disclosure**), and do real work.

### Why You Should NOT Sell Raw Folders Alone
If you hand a buyer your internal database folder, you expose your Supabase credentials, SQL logic, and entire multi-region database.

**The commercial fix (this sample):**
- **Your server holds the secret sauce:** raw tables, alias resolution (`team_key` / `player_key`), `game_seq` ordering, stat formulas, and replay timelines.
- **The buyer gets a clean interface locked to their license:**
  1. A **Regional Web Portal** (for coaches, casters, and analysts who want tables and filters in a browser).
  2. A **Sellable "One Folder" Stats Producer Pack** (`stats-producer-pack/`) whose scripts call **only** your licensed HTTP API — zero database access, zero AI token cost to you (buyers use their own Claude / Antigravity / ChatGPT seat).
  3. A **Gated Replay Studio** (web viewer + optional local desktop helper for heavy video/CV jobs on the buyer's own computer).

---

## 3. The Three Sellable Products

### Product 1 — Scoped Data Access
- **What the buyer gets:** Access to standings, player stats, and optional API/CSV feeds for either **their region only** (e.g. `mpl-ph`) or **all tournaments** (`*`).
- **How access is enforced:** Every request passes through your backend's `x-api-key` check. If a buyer licensed for `mpl-ph` asks for `mpl-id` or `all`, the backend rejects it with `HTTP 403 REGION_NOT_LICENSED`.

### Product 2 — Stats Producer ("One Folder" AI Pack)
- **What the buyer gets:** A lightweight zip/folder (`stats-producer-pack/`) containing:
  - `CLAUDE.md` + `AGENTS.md` symlink (table of contents for any AI tool)
  - `rules/` (broadcast voice, 5-game sample floor, game WR vs match WR clarity)
  - `templates/` (blank claim ledger and storyline card)
  - `toolkit/pull.js` (zero-install Node CLI that calls your API with their key)
  - `toolkit/check-ledger.js` (blocks unverified numbers before anything goes on air)
- **Why buyers love it:** They drop their API key into `.env`, open the folder in whatever AI tool they already pay for, and generate verified broadcast prep in minutes.
- **Why you love it:** Zero AI token bill for you, zero DB credentials shared, and cancelling or upgrading their license takes one database edit on your backend.

### Product 3 — Replay Tool (Web Viewer + Local Desktop Helper)
- **What the buyer gets:** Access to official tournament replays scoped to their licensed region(s), using the exact same tenant key.
- **How heavy work stays cheap for you:** The **web app** handles auth, region gating, 2D 1-second minimap playback, macro findings, and telestrator drawings. Heavy video/CV tasks (`yt-dlp`, `ffmpeg`, Python hero rings) run in a lightweight **Mac/Windows desktop helper** on the buyer's own machine — so you pay zero cloud GPU or video-processing bills.

---

## 4. One Key, Any Bundle

Instead of maintaining three separate login systems, every paying organization gets **one tenant record** with two arrays:
- **`regions`**: `["mpl-ph"]` (Single Region), `["mpl-ph", "mpl-id"]` (Multi-Region), or `["*"]` (Global).
- **`modules`**: any combination of `["data", "producer", "replay"]`.

| Demo Buyer in Sample | Regions | Modules | What Happens in the Portal |
|---|---|---|---|
| **Buyer 1: PH Data Only** | `mpl-ph` | `data` | Sees MPL PH Standings & Players; blocked (`403`) on other regions, Producer, and Replay. |
| **Buyer 2: PH Broadcast Desk** | `mpl-ph` | `data`, `producer` | Sees MPL PH Data + unlocks Producer Pack CLI & API; still blocked (`403`) on other regions and Replay. |
| **Buyer 3: Global Pro Org** | `*` (All) | `data`, `producer`, `replay` | Full access to every region, combined All-Tournaments views, Producer Pack, and interactive Replay Studio. |

Upgrading a client mid-season (e.g. PH Data → Global All-Access) requires **zero code changes and zero redeploys** — just update their row in the tenant table.
