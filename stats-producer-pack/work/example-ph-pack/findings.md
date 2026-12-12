# Findings — TLPH vs ONIC Broadcast Prep

Scope: `mpl-ph` (MPL PH S17 sample dataset) | Pulled: `2026-12-12`

## Claim Ledger

| # | Claim | Value | Sample | Source Command |
|---|---|---|---|---|
| 1 | TLPH leads MPL PH S17 standings by match record and game diff | 2-0 matches (4-1 games, +3 diff) | 5 games | `node toolkit/pull.js standings --region mpl-ph` |
| 2 | ONIC sits second in MPL PH S17 standings | 1-1 matches (3-2 games, +1 diff) | 5 games | `node toolkit/pull.js standings --region mpl-ph` |
| 3 | TLPH holds the H2H edge over ONIC (small sample) | 2-1 games in favor of TLPH | 3 games (small sample) | `node toolkit/pull.js match-pack --region mpl-ph --teamA TLPH --teamB ONIC` |
| 4 | Sanji leads TLPH in KDA across MPL PH S17 | 7.00 KDA (83.6% avg KP) | 5 games | `node toolkit/pull.js players --region mpl-ph --team TLPH` |
| 5 | Kelra leads ONIC in KDA across MPL PH S17 | 6.25 KDA (75.1% avg KP) | 5 games | `node toolkit/pull.js players --region mpl-ph --team ONIC` |

## Notes & Caveats

- Claim #3 (`H2H`) has only 3 games (`small_sample_warning: true`), so label it explicitly as a 3-game Week 1 series rather than a season-long trend.
- Alias resolution merged raw tags (`Echo`, `Liquid PH`, `Team Liquid PH` -> `TLPH`; `FNOP`, `ONIC PH`, `Fnatic ONIC PH` -> `ONIC`) server-side.
