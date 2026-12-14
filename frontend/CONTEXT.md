# frontend/CONTEXT.md

Next.js 15 portal for the per-second data service, plus browser-source broadcast overlays.

## Pages
- `/` — `components/PortalApp.jsx`: demo buyer switcher (one profile per package), region scope, and tabs: Per-Second Data, Live + Overlays, Replay Studio, Standings, Players, Producer Pack, Export + Usage.
- `/overlay/<kind>?battle=<id>&token=<overlay token>` — transparent 1920×1080 overlays for OBS/vMix: `gold-graph`, `objective-timers`, `networth`, `minimap`.

## Architecture Rules
- **Render only:** All stat aggregation, metrics and license checks run on `../backend/`.
- **Server-side proxy only:** `app/api/proxy/[...path]/route.js` maps the selected buyer profile to a backend `x-api-key` on the server, allowlists every path (GET + `POST live/overlay-token`), and returns `Cache-Control: no-store, private`. No API key ever reaches the browser.
- **Overlay stream:** `app/api/overlay/stream/route.js` passes the backend SSE stream through using only the short-lived overlay token in the overlay URL. Overlay pages send `Referrer-Policy: no-referrer`.
- **Charts:** `components/GoldChart.jsx` follows the dataviz rules — one axis, diverging blue/red sides around a neutral zero line, 2px line, 10%-opacity wash, recessive grid, crosshair tooltip with keyboard support, legend and a table view. Side colors `--side-blue` / `--side-red` are validated (CVD ΔE 20.7, ≥ 3:1 on `--surface`).
- **Design system:** Editorial sports almanac — flat surfaces (`#0F0F1A`, `#14141F`, `#1B1B2B`), 1px solid borders, `tabular-nums`, explicit 12-column grid, matching header/cell alignments, no clipped names.
