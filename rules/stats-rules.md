# Stats Rules (Sample Subset)

1. **Game Order:** Sort every match and game by integer `game_seq` (`YYYYMMDD * 100000 + match_no * 100 + game_no`), never by timestamp string alone.
2. **KDA Formula:** `(kills + assists) / Math.max(deaths, 1)`, rounded to 2 decimal places for display.
3. **Win Rate:** Specify game win rate vs match (series) win rate explicitly.
4. **Sample Floor (Producer):** Never publish a standalone player/hero stat with fewer than 5 games without flagging small sample size.
