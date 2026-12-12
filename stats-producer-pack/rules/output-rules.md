# Output Rules — Broadcast & Analyst Desk

1. **Every number must have a receipt.** Before a stat goes into `outputs.md`, add it to the claim table in `findings.md` with the exact `node toolkit/pull.js ...` command that produced it. Run `node toolkit/check-ledger.js <folder>` until it exits `0`.
2. **State the scope.** Always name the tournament/region and sample size (e.g., *"MPL PH S17, 5 games"*).
3. **5-game floor.** If a player or head-to-head stat has `small_sample_warning: true` (< 5 games), label it explicitly as a small sample or pair it with match context.
4. **Match WR vs Game WR.** Never say "75% win rate" without stating whether it is match (series) win rate or game win rate.
5. **Short on-air lines.** Keep lower-thirds and host bullets under 18 words, active voice, one idea per line.
