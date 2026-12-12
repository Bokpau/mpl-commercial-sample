# toolkit/CONTEXT.md

Zero-dependency Node 18+ CLI scripts. They talk ONLY to your licensed HTTP API (`MPL_API_URL` + `MPL_API_KEY`).
Run `node toolkit/pull.js --help` for every command. A `403` means your licence does not cover that module or region; a `403 EMBARGOED` means your plan's post-game delay has not passed yet.

## Commands

```bash
# Licence + plan usage
node toolkit/pull.js me
node toolkit/pull.js usage

# Per-second data (module: timeline) — the core product
node toolkit/pull.js games --region mpl-ph
node toolkit/pull.js metrics game --battle 202604190102     # first blood, turtles, lords, teamfights, comeback, 5/10-min gold
node toolkit/pull.js metrics teams --region mpl-ph          # turtle/lord control, teamfight W%, GD@10, comebacks
node toolkit/pull.js timeline --battle 202604190102 --from 600 --to 720 --step 10 --fields gold,level

# Season tables (module: data) and verified pre-match pack (module: producer)
node toolkit/pull.js standings --region mpl-ph
node toolkit/pull.js players --region mpl-ph --team TLPH
node toolkit/pull.js match-pack --region mpl-ph --teamA TLPH --teamB ONIC

# Live (module: live) and raw export (module: export)
node toolkit/pull.js live --region mpl-ph
node toolkit/pull.js live-state --battle 202604260101
node toolkit/pull.js export --battle 202604190102 --format csv --out g2.csv

# Verify every claim in a work folder cites a source command
node toolkit/check-ledger.js work/example-per-second-story
```

Use `--region licensed` to cover every region on your licence at once.
