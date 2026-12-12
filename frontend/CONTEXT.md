# frontend/CONTEXT.md

Next.js 15 regional stats portal (#1) + Producer API preview (#2) + gated Replay Studio (#3).

## Architecture Rules
- **Render only:** All stat aggregation and license checks run on `../backend/`.
- **Server-side proxy only:** `app/api/proxy/[...path]/route.js` maps the selected buyer profile to a backend `x-api-key` on the server and returns `Cache-Control: no-store`. No API key ever reaches the browser.
- **Design system:** Editorial sports almanac — flat surfaces (`#0F0F1A`, `#14141F`, `#1B1B2B`), 1px solid borders, `tabular-nums`, explicit 12-column grid, matching header/cell alignments, no clipped names.
