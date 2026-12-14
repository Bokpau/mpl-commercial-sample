# Public schema `timeline-v1` — per-second MLBB game data

This is the format buyers receive from `GET /api/timeline/:battleId`, `GET /api/replay/:battleId` and `GET /api/export/:battleId?format=json|csv`.
It is **separate from the internal storage format** (`backend/data/timelines/*.json`, schema `bok-internal-timeline-1`), so the internal pipeline can change without breaking buyer tools. Breaking changes ship as `timeline-v2`; responses carry `X-Schema-Version` (export) or a top-level `schema` field.

## JSON

```jsonc
{
  "schema": "timeline-v1",
  "sample_data": true,                      // true for generated demo games
  "game": {
    "battle_id": "202604190102", "region": "mpl-ph", "tournament": "MPL PH S17",
    "match_id": "PH-W3-M1", "game_no": 2, "game_seq": 2026041900102,
    "played_at": "2026-04-19T09:40:00Z", "duration_sec": 1124, "status": "final",
    "blue_team": "ONIC", "red_team": "TLPH", "winner": "ONIC"
  },
  "teams": {
    "blue": { "team_key": "team_onic_ph", "code": "ONIC", "name": "ONIC Philippines", "color": "#FFD700" },
    "red":  { "team_key": "team_tlph",    "code": "TLPH", "name": "Team Liquid PH",   "color": "#3B82F6" }
  },
  "players": [                               // slot 0-4 = blue side, 5-9 = red side
    { "slot": 0, "side": "blue", "player_key": "player_brask", "ign": "Brask", "role": "EXP", "hero": "Arlott", "team_key": "team_onic_ph" }
  ],
  "window": { "from": 0, "to": 1124, "step": 1, "columns": ["x","y","gold","xp","level","hp","hp_max","alive","visible_to_enemy"], "frame_count": 1125 },
  "frames": [
    { "t": 0, "gold_diff": 0, "team_gold": { "blue": 0, "red": 0 },
      "players": [[11, 89, 0, 0, 1, 2920, 2920, 1, 0]] }   // one array per slot, values in `window.columns` order
  ],
  "events": [ /* see below */ ]
}
```

### Per-second columns

| Column | Type | Meaning |
|---|---|---|
| `x`, `y` | number (0–100, 1 decimal) | Map position. Blue base is bottom-left (≈11, 89), red base top-right (≈89, 11). Turtle pit ≈ (37, 37), Lord pit ≈ (63, 63). |
| `gold` | integer | Player's total gold earned so far. |
| `xp`, `level` | integer | Total XP and current level (1–15). |
| `hp`, `hp_max` | integer | Current and maximum HP. `hp = 0` while dead. |
| `alive` | 0/1 | 0 between death and respawn. |
| `visible_to_enemy` | 0/1 | 1 if the enemy team can see this hero this second. |

`gold_diff` on every frame is **blue team gold minus red team gold**.

### Events

Every event has `t` (second), `type` and `team` (`blue`/`red`, the side that did it). Player references are **slots** (join on `players[].slot`).

| `type` | Extra fields |
|---|---|
| `kill` | `killer`, `victim`, `assists[]`, `x`, `y`, `first_blood` (only on the first kill) |
| `turtle`, `lord` | `x`, `y` |
| `tower` | `lane` (`top`/`mid`/`bot`), `tier` (1 = outer), `x`, `y` |
| `item_complete` | `player`, `item` |
| `core` | `x`, `y` (the game-ending base kill; `team` = winner) |

## CSV (`format=csv`)

One row per player per second: `(duration_sec + 1) × 10` rows plus a header.

```
battle_id,t,slot,side,player_key,ign,team_key,team_code,role,hero,x,y,gold,xp,level,hp,hp_max,alive,visible_to_enemy
```

## Window parameters (`/api/timeline/:battleId`)

| Param | Default | Rule |
|---|---|---|
| `from`, `to` | `0`, `duration_sec` | integers, `0 <= from <= to <= duration_sec` |
| `step` | `1` | 1–60 seconds |
| `fields` | all columns | comma list from the table above |

A window may hold at most 1,200 frames; otherwise `400 WINDOW_TOO_LARGE`. Bad input is rejected with `400`, never repaired.

## Licence headers (export)

- `X-Schema-Version: timeline-v1`
- `X-Data-License: Licensed to <tenant_id>; redistribution only as your contract allows.`
- `X-Attribution: <credit line>` when the plan requires attribution.
