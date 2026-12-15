# PROJECT KNOWLEDGE BASE

**Generated:** 2026-12-16
**Commit:** N/A (uncommitted changes might exist)

## OVERVIEW
Stock Sector Heatmap (行業板塊) is a React-based single-page application (SPA) that visualizes US and HK market liquidity, sector rotation, and stock performance. It features a responsive hybrid layout: a high-density virtualized Turnover Ranking table, a heat-tinted multi-timeframe Sector Matrix, a squarified Sector Heatmap treemap, and interactive `lightweight-charts` v5 detail modals.

## STRUCTURE
```
./
├── GLOSSARY.md     # Canonical domain vocabulary
├── assets/         # Static assets (images, fonts, etc.)
├── docs/           # Documentation and ADRs (0001–0005)
├── screenshots/    # Application screenshots for documentation
├── src/            # Application source code
│   ├── App.jsx     # Main orchestrator (state, localStorage persistence, API & 52W prefetch)
│   ├── components/ # Modular UI components (TurnoverTable, SectorMatrix, SectorHeatmap, modals, etc.)
│   ├── hooks/      # Shared React hooks (useBottomSheetDismiss, useTableScrollLock)
│   ├── utils/      # Constants, API/CSV parsers, pure market math, touch gesture/scroll math & unit tests
│   ├── index.css   # Global Tailwind v4 styles & quote-color override (.quote-red-up)
│   └── main.jsx    # Application entry point
├── worker/         # Cloudflare Worker API reverse proxy & tests
│   ├── index.js    # Edge proxy handler (lbkrs, feargreed, static assets)
│   └── index.test.js # Worker unit tests (node:test)
├── wrangler.jsonc  # Cloudflare Workers + Static Assets configuration
├── tools/          # Utility scripts or tools
└── dist/           # Production build output
```

## WHERE TO LOOK
| Task | Location | Notes |
|------|----------|-------|
| App Orchestration | `src/App.jsx` | State management, `localStorage` persistence, race-guarded API fetches, 52W batch prefetch. |
| Constants & API Paths | `src/utils/constants.js` | `MARKETS` (US 900 / HK 300), `RANK_API_PAGE_SIZE`, `buildMarketRankPath`, semantic `TIME_RANGES` (`1D`–`YTD`), `CHART_APIS`, `FG_RANGES`, `FG_LOOKBACK_RANGES`. |
| API & Data Parsers | `src/utils/api.js` | `normalizeStock` & `fetchMarketStocks` (3-page parallel US pagination + canonical `Stock` normalization), `stockdata_v2_` cache helpers, `parseChartData`, `parseDetailData`, `parseFearGreedPrimaryPayload`, `parseFearGreedCSV`, `fetchFearGreedData`, tests in `api.test.js`. |
| Market Math & Sorting | `src/utils/marketMath.js` | `buildMarketSnapshot` (sector weighted averages, lookup map, breadth stats, turnover rank), `compute52WeekPosition`, treemap layout, semantic-key 3-state `sortStocksList`, `searchStocksList`, `formatDisplaySymbol`, tests in `marketMath.test.js`. |
| Turnover Table | `src/components/TurnoverTable.jsx` | Virtual-scrolled sortable table (900 US / 300 HK rows), 52W ring, fixed liquidity rank `#`. |
| Sector Views & Panel | `src/components/SectorMatrix.jsx`, `SectorHeatmap.jsx`, `SectorPanel.jsx` | Multi-timeframe matrix, top-24/all treemap, adaptive docked/drawer sector panel. |
| Detail & Sentiment Modals | `src/components/StockDetailModal.jsx`, `FearGreedModal.jsx`, `MarketBreadthModal.jsx` | `lightweight-charts` v5 baseline/multi-color charts, 31-field grid, 5-segment F&G gauge. |
| Mobile Bottom Sheet | `src/hooks/useBottomSheetDismiss.js`, `src/utils/bottomSheet.js` | Shared mobile pull-to-dismiss touch hook, 1.3x direction lock (protects chart scrub), tests in `bottomSheet.test.js`. |
| Split-Axis Table Scroll | `src/hooks/useTableScrollLock.js`, `src/utils/tableScrollLock.js` | `useSplitTableScroll` unidirectionally drives `headerTrackRef` via GPU `translate3d` from `bodyHorizontalRef` and enforces iOS Safari 1D boundary bounce guards for `SectorMatrix` and `TurnoverTable`, tests in `tableScrollLock.test.js`. |
| Edge Proxy | `worker/index.js` | Cloudflare Worker reverse proxy with allowlist, same-origin checks, and header sanitization. |
| Worker Config | `wrangler.jsonc` | Cloudflare Workers + Static Assets deployment configuration. |
| Styling | `src/index.css` | Global styles, Tailwind v4 directives, `.quote-red-up` quote-color flip. |

## CONVENTIONS
- **State Management**: React hooks (`useState`, `useEffect`, `useMemo`, `useCallback`, `useRef`) in `App.jsx` + local component state; all user preferences persist in `localStorage`.
- **Styling**: Tailwind CSS v4 (`@tailwindcss/vite`), custom variables in `src/index.css`, `tabular-nums` / `JetBrains Mono` for aligned financial numbers.
- **Charting**: `lightweight-charts` v5 (`addSeries` with `BaselineSeries`/`LineSeries` and `createSeriesMarkers`) for `StockChart` and `FearGreedModal`.
- **Testing**: `node:test` covers `worker/index.test.js`, `src/utils/marketMath.test.js`, `src/utils/api.test.js`, `src/utils/bottomSheet.test.js`, `src/utils/tableScrollLock.test.js`, and `src/utils/uiRegressions.test.js` (41 unit tests).

## COMMANDS
```bash
# Install dependencies
npm install

# Start development server (Vite proxy handles API forwarding)
npm run dev

# Build for production (standard chunked assets in dist/)
npm run build

# Run Worker proxy & marketMath unit tests
npm test

# Preview production build locally
npm run preview

# Build and preview with local Cloudflare Worker runtime
npm run preview:worker

# Run tests and production build together
npm run check
```

## NOTES
- Upstream `lbkrs` query parameter `pb_ttm` (`LBKRS_IND_IDX.PB = 10`, encapsulated inside `src/utils/api.js` and normalized to `peTtm`) actually returns **P/E (TTM)**, so UI labels display `PE`.
- The `agentation` tool is conditionally loaded in development mode only.
- **API Proxy Architecture**: Dev uses Vite `server.proxy`, prod uses Cloudflare Workers + Static Assets (`worker/index.js`, `wrangler.jsonc`). Frontend uses relative paths (`/api/lbkrs/...`, `/api/feargreed/...`) — no CORS proxy needed. `/api/feargreed/fear-and-greed-index` proxies to `feargreedmeter.com`, with edge `__NEXT_DATA__` slim-JSON extraction + 1h caching in `worker/index.js` and client-side direct fallback to `raw.githubusercontent.com` (`whit3rabbit/fear-greed-data`).
- **Important**: Both Vite `server.proxy` and `worker/index.js` MUST omit `Accept-Language` for `/api/lbkrs/`, otherwise lbkrs.com API overrides the `locale` query parameter.
- **Mobile Viewport & Gestures**: Root `html, body` use `overscroll-behavior: none` and `100dvh` (`viewport-fit=cover` in `index.html`), and inner scrollers use `overscroll-y-contain` to disable browser Pull-to-Refresh app-wide. Mobile bottom sheets (`StockDetailModal`, `SectorPanel`) must use `dvh` + top safe-area padding (`pt-[max(env(safe-area-inset-top),16px)]`) instead of `vh` so `X` close buttons never clip behind mobile browser bars, and attach `useBottomSheetDismiss` (content drags require `scrollTop <= 1` and `1.3x` vertical-to-horizontal ratio so `lightweight-charts` horizontal scrubbing still works). `SectorMatrix` and `TurnoverTable` MUST use split-axis 1D nested scrollers (outer `overflow-y-auto overflow-x-hidden` + fixed left pane + inner right `overflow-x-auto overflow-y-hidden` with `overscroll-x-none`, never a single 2D `overflow-auto` `<table>`), and `useSplitTableScroll` MUST drive the `overflow-hidden` `headerTrackRef` unidirectionally from `bodyHorizontalRef` via clamped GPU `translate3d` (never bidirectional `scrollLeft` listeners on the header, which cause ping-pong jitter on iOS Safari).
- **iOS Safari Chart Tooltip Repaint & F&G Chart Performance**: `StockChart`'s floating tooltip box MUST NOT use `backdrop-blur-*` (`backdrop-filter`) and MUST keep `key={tooltipContent.time}` (originally fixed in v1.6.2) because WebKit's compositing layer caches and skips repainting single-text-node `tabular-nums` updates on touch scrub. Also reset `tooltipData` / `hoveredPoint` when `data`/`baseline` or `fgRange` changes so touch-pinned overlays do not linger across switches. `FearGreedHistoryChart` MUST use a single persistent `LineSeries` with per-point `LineData.color` (never per-segment `addSeries`/`removeSeries` loops, which cause $O(K^2)$ `timeScale` recomputation on multi-year ranges like `2Y`/`ALL`).
- **Split-Axis Tables & Root Font Scaling**: Keep `TurnoverTable` and `SectorMatrix` header/row cells opaque in dark mode (including hover and highlighted/selected states—never translucent `dark:hover:bg-white/[...]` on headers) and keep sticky headers directly inside the outer Y scroller so desktop scrollbar width never misaligns header and body columns. Keep `TurnoverTable`'s `#` column width synced in px with `ringSize` (`>= 40px`) and keep `SettingsPopover` sized in fixed `px` so `fontSizePercent` (`50%–200%`) never causes overlap or clipping.
- See `docs/adr/0002-cloudflare-workers-hosting.md`, `docs/adr/0003-modular-ui-architecture.md`, `docs/adr/0004-fear-greed-next-data-primary-source.md`, and `docs/adr/0005-split-axis-table-scrolling.md` for architecture decisions, and `GLOSSARY.md` for domain terminology.
