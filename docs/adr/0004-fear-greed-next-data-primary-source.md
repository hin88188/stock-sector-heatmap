# Use SSR `__NEXT_DATA__` from feargreedmeter.com as Primary Fear & Greed Source

The `whit3rabbit/fear-greed-data` GitHub CSV adopted in ADR-0001 can lag multiple trading days behind the live CNN Fear & Greed Index, whereas `feargreedmeter.com/fear-and-greed-index` publishes daily updated index values alongside official `previous_close`, `one_week_ago`, and `one_month_ago` checkpoints directly inside its SSR HTML `<script id="__NEXT_DATA__">` payload. Fetching the canonical page URL avoids fragile Next.js `buildId` hashes while keeping the GitHub CSV as an automatic client-side fallback.

## Status
Accepted

## Considered Options
- **Hardcoded `_next/data/<buildId>/fear-and-greed-index.json`**: Rejected because Next.js regenerates `buildId` on every deployment, breaking static endpoint paths with HTTP 404 (the original failure mode from ADR-0001).
- **Direct CNN Dataviz API (`production.dataviz.cnn.io`)**: Rejected because upstream WAF/bot policy rules remain unreliable for automated proxied requests and historical data only covers ~1 year.
- **GitHub CSV Only (`whit3rabbit/fear-greed-data`)**: Rejected as primary source due to multi-day update delays; retained as direct client fallback.
- **Splice 2021–2022 GitHub CSV History onto Primary Series**: Rejected because the two sources sample at different daily timestamps and diverge on overlapping dates, creating an artificial seam in the historical chart.
- **Raw HTML Pass-Through from Worker**: Rejected because the full SSR page (~166 KB) includes unrelated cryptocurrency series and markup; extracting slim JSON at the edge shrinks payloads to ~32 KB and lets the Worker reject malformed 200 HTML with uncached `502`.
- **`feargreedmeter.com/fear-and-greed-index` SSR `__NEXT_DATA__` Edge Extraction + GitHub CSV Fallback**: Chosen. Single request with zero `buildId` coupling, timely daily updates from `2022-07-29` onward (supporting `1M`, `6M`, `1Y`, `2Y`, and `ALL` lookbacks), and automatic CSV fallback on upstream errors.

## Consequences
- `worker/index.js` allowlists `/api/feargreed/fear-and-greed-index`, extracts `{ fgi, last_update }` from `__NEXT_DATA__`, caches valid `200` JSON responses at the edge for 1 hour (`3600`s), and returns `502` (`Cache-Control: no-store`) if `__NEXT_DATA__` or `fgi` is missing.
- `vite.config.js` proxies `/api/feargreed` to `https://feargreedmeter.com`; `parseFearGreedPrimaryPayload` in `src/utils/api.js` accepts both edge-extracted JSON (production) and raw SSR HTML (local Vite dev).
- `fetchFearGreedData` falls back to `FEAR_GREED_DIRECT_URL` (`parseFearGreedCSV`) whenever the primary endpoint fails or returns invalid data.
- `getFGCacheKey` bumps to `stockdata_feargreed_v2` to invalidate older cached CSV payloads on existing clients.
