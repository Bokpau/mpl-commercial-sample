# Findings — TLPH vs ONIC Broadcast Prep

Scope: `mpl-ph` (MPL PH S17 sample dataset) | Pulled: `2026-12-12`

## Claim Ledger

| # | Claim | Value | Sample | Source Command |
|---|---|---|---|---|
| 1 | TLPH leads MPL PH S17 standings by match record and game diff | 3-0 matches (6-2 games, +4 diff) | 8 games | `node toolkit/pull.js standings --region mpl-ph` |
| 2 | ONIC sits second in MPL PH S17 standings | 1-2 matches (4-4 games, +0 diff) | 8 games | `node toolkit/pull.js standings --region mpl-ph` |
| 3 | TLPH leads the head-to-head against ONIC | 4-2 games in favor of TLPH | 6 games | `node toolkit/pull.js match-pack --region mpl-ph --teamA TLPH --teamB ONIC` |
| 4 | KarlTzy leads TLPH's full-season players in KDA | 5.33 KDA (75.8% avg KP) | 8 games | `node toolkit/pull.js players --region mpl-ph --team TLPH` |
| 5 | Kelra leads ONIC's full-season players in KDA | 3.50 KDA (59.2% avg KP) | 8 games | `node toolkit/pull.js players --region mpl-ph --team ONIC` |

## Notes & Caveats

- Halcyon (TLPH, 11.33 KDA) and Mirelle (ONIC, 13.00 KDA) top the raw KDA lists but have only 3 games (`small_sample_warning: true`), so they are left out of on-air KDA claims.
- Alias resolution merged raw tags (`Echo`, `Liquid PH`, `Team Liquid PH` -> `TLPH`; `FNOP`, `ONIC PH`, `Fnatic ONIC PH` -> `ONIC`) server-side.
- Game win rate vs match win rate: claims 1-2 state both explicitly.
