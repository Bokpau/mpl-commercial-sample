# toolkit/CONTEXT.md

Zero-dependency Node 18+ CLI scripts. They talk ONLY to your licensed HTTP API (`MPL_API_URL` + `MPL_API_KEY`).

## Commands

```bash
# Check your license (regions + modules)
node toolkit/pull.js me

# Pull regional standings (module: data)
node toolkit/pull.js standings --region mpl-ph

# Pull player stats (module: data)
node toolkit/pull.js players --region mpl-ph --team TLPH

# Pull verified pre-match producer pack (module: producer)
node toolkit/pull.js match-pack --region mpl-ph --teamA TLPH --teamB ONIC

# Verify every claim in a work folder cites a source command
node toolkit/check-ledger.js work/example-ph-pack
```
