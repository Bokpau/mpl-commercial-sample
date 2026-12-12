# Output Rules — Broadcast, Analyst Desk & Creators

1. **Every number must have a receipt.** Before a stat goes into `outputs.md`, add it to the claim table in `findings.md` with the exact `node toolkit/pull.js ...` command that produced it. Run `node toolkit/check-ledger.js <folder>` until it exits `0`.
2. **State the scope.** Always name the tournament/region and sample size (e.g., *"MPL PH S17, 8 games"*). Per-second metrics for one game are single-game facts: say which game.
3. **5-game floor.** If a player, team or head-to-head stat has `small_sample_warning: true` (< 5 games), label it explicitly as a small sample ("in this series") or pair it with match context.
4. **Match WR vs Game WR.** Never say "75% win rate" without stating whether it is match (series) win rate or game win rate.
5. **Quote per-second metrics with their definition when it matters.** Teamfights, ganks and comebacks have definitions in the API response (`definition` fields). Use them; do not invent your own thresholds.
6. **Gold difference has a side.** In raw data, gold diff is blue side minus red side. Always translate it to "<team> ahead by N" before it goes on air.
7. **Short on-air lines.** Keep lower-thirds and host bullets under 18 words, active voice, one idea per line.
8. **Attribution.** If `node toolkit/pull.js usage` shows `attribution_required`, every published graphic, video description or social post must carry that exact credit line.
