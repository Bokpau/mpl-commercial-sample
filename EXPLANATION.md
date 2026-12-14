# EXPLANATION.md — How This Per-Second Data Service Works

## 1. The One-Sentence Idea

BOK captures **everything that happens every second of a pro MLBB game** (all 10 heroes: position, gold, XP, HP, vision, every kill and objective), keeps the raw data and formulas private on **one backend**, and sells it — live, after the game, or as raw files — to **leagues, broadcasters, pro teams, content creators and data companies in any region**, each with **one licence key**.

Most regions only have end-of-game numbers (KDA, who won). Per-second data is what they lack, and it is what this service sells.

---

## 2. Think of It Like a News Agency

A news agency gathers the news once and sells it to TV stations, newspapers and websites, each in the format they need. BOK gathers the game data once and sells it in different forms:

| Buyer | What they get | When | How they pay |
|---|---|---|---|
| **League organizer** | All per-second data for their league, live exclusivity for their broadcast, raw export | Live + post-game | Per season, per region |
| **Broadcast production** | Drop-in live overlays (gold graph, objective timers, net worth, minimap), Replay Studio for between-game breakdowns, Producer Pack | Live + post-game | Per event day or per season |
| **Pro teams & coaches** | Every second of every game for scouting, Replay Studio, raw export | Post-game | Per team, per season |
| **Content creators** | Ready-made per-second stats and story angles ("biggest comeback", "fastest lord"), credit line required | Post-game, after a delay | Cheap monthly plan |
| **Data companies & apps** | Raw per-second files in a documented schema | Post-game | Yearly licence |

---

## 3. One Key, Any Package

Every paying organization gets **one tenant record**:

- **`regions`** — the exact regions they paid for (e.g. `["mpl-ph"]`, or `["msl-th", "msc-2026"]`). A new region is never added for free.
- **`modules`** — any mix of:
  - `timeline` — per-second data + metrics (**in every package**)
  - `live` — live state, live stream, broadcast overlays
  - `export` — raw per-second files (CSV / JSON)
  - `replay` — Replay Studio
  - `producer` — verified pre-match packs for the AI Producer Pack
  - `data` — season standings and player tables
- **`limits`** — daily request cap, post-game delay, required credit line.

Upgrading a buyer mid-season (e.g. Creator → Team Scouting, or adding MSL TH) is a change to their record. No code change, no redeploy, no second login.

Two protections are built in:
- **Live exclusivity:** a league can hold sole live rights for its region (with its official broadcaster). Everyone else gets that region after the game.
- **Release delay:** creator plans receive post-game data 15 minutes after the game, so live value stays with the league and broadcaster.

---

## 4. Why the "One Folder" Pack Still Matters

The Stats Producer Pack (`stats-producer-pack/`) is a small folder with a `CLAUDE.md` map, rules, templates and a zero-install CLI. Buyers open it in the AI tool they already pay for (Claude Code, Antigravity, ChatGPT), put their key in `.env`, and produce verified broadcast lines and social copy from the per-second metrics. Every number must cite the command that produced it (`check-ledger.js`).

Why this works commercially: the buyer pays for their own AI; BOK pays nothing in AI tokens and never ships database credentials. The pack only calls BOK's licensed API.

---

## 5. What Stays Private

The buyer never sees: the database, the internal per-second storage format, alias tables, stat formulas, or other buyers' data. They get computed results and the documented public schema (`docs/timeline-schema-v1.md`) — and only for the regions and modules on their licence.

---

## 6. Try It

Start the backend and portal (see `CLAUDE.md`), then switch between the seven demo buyers at the top of the portal. Each one unlocks exactly what its package includes, and every locked feature shows the `403` the backend returns.
