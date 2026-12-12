# CLAUDE.md — MLBB Stats Producer Pack (Licensed Client Edition)

This folder is a **model-agnostic AI workspace** for broadcast producers, analysts, and coaches. Open it in **Claude Code, Antigravity (Gemini), or ChatGPT/Codex** — no custom agent framework needed.

All numbers come from your licensed **MLBB Stats API** via `toolkit/pull.js`. You never need database credentials, and every stat follows official alias resolution and `game_seq` ordering.

## Setup (30 seconds)

1. Copy `.env.example` to `.env`.
2. Paste your organization's `MPL_API_KEY` and `MPL_API_URL`.
3. Verify your license:
   ```bash
   node toolkit/pull.js me
   ```

## Folder Map (open only what your task needs)

| Folder | What lives here | Read first |
|---|---|---|
| `rules/` | Broadcast accuracy, sample-size floors, on-air style | `rules/CONTEXT.md` |
| `templates/` | Blank `findings.md` (claim ledger) and `storyline.md` | `templates/CONTEXT.md` |
| `toolkit/` | Zero-install Node CLI (`pull.js`, `check-ledger.js`) | `toolkit/CONTEXT.md` |
| `work/` | One subfolder per question or match pack (`YYYY-MM-DD-<slug>/`) | `work/example-ph-pack/` |

## Workflow for Every Question or Storyline

1. Check your licensed scope with `node toolkit/pull.js me`.
2. Create a folder in `work/YYYY-MM-DD-<slug>/` with `question.md`, `findings.md`, and `outputs.md`.
3. Pull verified data via `node toolkit/pull.js ...` and record every stat as a row in `findings.md` with its exact command.
4. Run `node toolkit/check-ledger.js work/YYYY-MM-DD-<slug>` before writing final copy.
5. Draft on-air lines and social copy in `outputs.md` following `rules/output-rules.md`.
