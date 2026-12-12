# Identity Rules (Sample Subset)

1. **Rule 0 (Mandatory):** Resolve raw team and player strings through `backend/data/aliases.json` into `team_key` and `player_key` **before** aggregating. Never group or join by raw display name.
2. **Rule 9 (Team Codes):** Match rows by resolved `team_key`. Regional views drop country suffixes where applicable (e.g. `ONIC` in MPL PH vs `ONIC PH` internationally when needed).
3. **Display labels last:** Attach current display code and current IGN only after aggregation completes.
