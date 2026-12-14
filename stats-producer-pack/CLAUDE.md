# CLAUDE.md — MLBB Stats Producer Pack (Licensed Client Edition)

This folder is a **model-agnostic AI workspace** for broadcast producers, analysts, coaches and content creators. Open it in **Claude Code, Antigravity (Gemini), or ChatGPT/Codex** — no custom agent framework needed.

All numbers come from your licensed **MLBB per-second data API** via `toolkit/pull.js`: every second of every game (10 hero positions, gold, XP, HP, vision, kills and objectives) plus metrics computed from it. You never need database credentials, and every stat follows official alias resolution and `game_seq` ordering.

## Setup (30 seconds)

1. Copy `.env.example` to `.env`.
2. Paste your organization's `MPL_API_KEY` and `MPL_API_URL`.
3. Verify your license and plan:
   ```bash
   node toolkit/pull.js me
   node toolkit/pull.js usage
   ```

## Folder Map (open only what your task needs)

| Folder | What lives here | Read first |
|---|---|---|
| `rules/` | Broadcast accuracy, sample-size floors, attribution, on-air style | `rules/CONTEXT.md` |
| `templates/` | Blank `findings.md` (claim ledger) and `storyline.md` | `templates/CONTEXT.md` |
| `toolkit/` | Zero-install Node CLI (`pull.js`, `check-ledger.js`) | `toolkit/CONTEXT.md` |
| `work/` | One subfolder per question or story (`YYYY-MM-DD-<slug>/`) | `work/example-per-second-story/` |

## Workflow for Every Question or Storyline

1. Check your licensed scope with `node toolkit/pull.js me` (regions, modules, post-game delay, attribution).
2. Create a folder in `work/YYYY-MM-DD-<slug>/` with `question.md`, `findings.md`, and `outputs.md`.
3. Find the game(s) with `node toolkit/pull.js games --region <id>`, then pull per-second metrics (`metrics game`, `metrics teams`) and season tables as needed. Record every stat as a row in `findings.md` with its exact command.
4. Run `node toolkit/check-ledger.js work/YYYY-MM-DD-<slug>` before writing final copy.
5. Draft on-air lines and social copy in `outputs.md` following `rules/output-rules.md`.
