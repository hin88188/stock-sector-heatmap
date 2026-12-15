# Migrate Fear & Greed Index Data Source to GitHub Actions Daily CSV

The previous data source (`feargreedmeter.com` Next.js endpoint) broke because hardcoded Next.js `buildId` hashes invalidated upon redeployment, causing HTTP 404s, while official CNN endpoints block direct automated requests via WAF bot detection. We decided to migrate to `whit3rabbit/fear-greed-data`'s `datasets/cnn_fear_greed.csv`, proxied through `/api/feargreed` with a client-side direct fallback. This provides lightweight (51 KB), stable, daily post-market updated sentiment data without fragile deployment hashes.

## Status
Superseded by [0004-fear-greed-next-data-primary-source.md](./0004-fear-greed-next-data-primary-source.md)

## Considered Options
- **Direct CNN Dataviz API (`production.dataviz.cnn.io`)**: Rejected because Akamai/Cloudflare WAF returns 403/418 policy blocks without dynamic browser tokens.
- **`feargreedmeter.com` Next.js JSON (`/_next/data/...`)**: Rejected because static build IDs regenerate on every upstream build, permanently breaking hardcoded endpoints.
- **Dynamic HTML Scraper for `feargreedmeter.com` Build ID**: Rejected because it requires an extra round-trip and easily breaks when page DOM or headers change.
- **`whit3rabbit/fear-greed-data` (`datasets/cnn_fear_greed.csv`)**: Chosen. Automatically updated daily at 23:00 UTC via GitHub Actions, pure CSV format, 51 KB payload, and zero hash dependencies.

## Consequences
- Reverse proxy configs in `vite.config.js` and `nginx/custom-locations.conf` route `/api/feargreed` to `raw.githubusercontent.com`.
- Frontend parses CSV client-side, deduplicates identical dates (taking the latest score), and resolves lookback points (yesterday, last week, last month) dynamically.
- Frontend implements a fallback to fetch directly from `raw.githubusercontent.com` if the local or Nginx reverse proxy is unavailable.
