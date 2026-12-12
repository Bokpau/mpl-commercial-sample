# Stats Rules (Sample Subset)

1. **Game Order:** Sort every match and game by integer `game_seq` (`YYYYMMDD * 100000 + match_no * 100 + game_no`), never by timestamp string alone.
2. **KDA Formula:** `(kills + assists) / Math.max(deaths, 1)`, rounded to 2 decimal places for display.
3. **Win Rate:** Specify game win rate vs match (series) win rate explicitly.
4. **Sample Floor (Producer):** Never publish a standalone player/hero stat with fewer than 5 games without flagging small sample size.

## Per-second metrics (computed in `backend/lib/metrics.js`)

5. **Gold difference** is always blue side minus red side in raw data; translate it to "<team> ahead by N" for display.
6. **Teamfight:** 3+ kills with no gap over 15 seconds. Winner = side with more kills in the fight; gold swing = gold diff 5s after the last kill minus 5s before the first.
7. **Gank:** a kill on a laner (EXP/MID/GOLD) before 7:00 with the killing team's jungler within 12 map units.
8. **Comeback:** the winner's largest gold deficit during the game; a comeback is a deficit of 3,000+ gold.
9. **Team aggregates** (turtle/lord control %, teamfight win %, average gold diff at 10:00, first-blood %, comeback wins) use final games only and carry `small_sample_warning` below 5 games.
