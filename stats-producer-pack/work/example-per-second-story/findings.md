# Findings — The ONIC comeback (per-second)

Scope: `mpl-ph` (MPL PH S17 sample dataset, per-second timelines) | Pulled: `2026-12-12`

## Claim Ledger

| # | Claim | Value | Sample | Source Command |
|---|---|---|---|---|
| 1 | ONIC's biggest gold deficit in Game 2 before winning | 8,657 gold behind at 10:51 | 1 game | `node toolkit/pull.js metrics game --battle 202604190102` |
| 2 | ONIC took both Lords in Game 2 | Lords at 09:24 and 13:41 | 1 game | `node toolkit/pull.js metrics game --battle 202604190102` |
| 3 | TLPH took 2 of 3 Turtles in Game 2 | Turtles at 05:11 and 07:57 (ONIC took 02:25) | 1 game | `node toolkit/pull.js metrics game --battle 202604190102` |
| 4 | TLPH still led by 2,872 gold at 18:00, then ONIC closed it out | -2,872 at 18:00 -> +2,837 at the 18:44 end | 1 game | `node toolkit/pull.js metrics game --battle 202604190102` |
| 5 | TLPH's per-second teamfight win rate in the series | 64.7% of 17 teamfights | 3 games (small sample) | `node toolkit/pull.js metrics teams --region mpl-ph` |
| 6 | Average gold lead at 10:00 across the series | TLPH +4,313 per game | 3 games (small sample) | `node toolkit/pull.js metrics teams --region mpl-ph` |
| 7 | Lord control in the series | ONIC 66.7% vs TLPH 33.3% | 3 games (small sample) | `node toolkit/pull.js metrics teams --region mpl-ph` |

## Notes & Caveats

- Claims 1-4 are single-game facts (no sample floor applies). Claims 5-7 cover only the 3-game Week 3 series (`small_sample_warning: true`): say "in this series", not "this season".
- Gold difference is blue side minus red side in the raw feed; ONIC was the blue side in Game 2, so negative values mean TLPH ahead.
- A teamfight is 3+ kills with no gap over 15 seconds (definition returned by the API).
- Attribution for creator plans: "Data by BOK MLBB Stats".
