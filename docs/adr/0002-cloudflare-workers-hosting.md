# Migrate Hosting & API Reverse Proxy to Cloudflare Workers + Static Assets

Hosting the static SPA and reverse proxy locally behind Nginx Proxy Manager (NPM) exposed the home IP address and caused downtime whenever the host computer powered off. Because the application is a stateless React SPA requiring only two lightweight reverse-proxy routes (`/api/lbkrs` and `/api/feargreed`), we decided to migrate production hosting to **Cloudflare Workers + Static Assets** (`wrangler.jsonc` and `worker/index.js`) with GitHub auto-deploy and Custom Domain `topstock.kkh.qzz.io`.

## Status
Accepted

## Considered Options
- **Local Host + Nginx Proxy Manager (Dropped)**: Exposes home network IP, requires manual `deploy.sh` builds, and goes offline whenever the local machine shuts down.
- **Vercel / Netlify**: Free tiers impose stricter bandwidth/invocation limits and non-commercial restrictions, and plain `rewrites` cannot strip `Accept-Language` without a custom serverless function.
- **Self-Managed Cloud VPS (Hetzner / Vultr / Oracle Free Tier)**: Supports existing `nginx/custom-locations.conf` directly, but adds Linux patching, firewall, and SSL maintenance overhead plus recurring cost (or free-tier reclamation risk).
- **Cloudflare Pages + Pages Functions**: Works cleanly, but Cloudflare's active platform investment and unified static-asset + Worker routing have moved to Workers + Static Assets.
- **Cloudflare Workers + Static Assets**: Chosen. Static assets are served from the edge without consuming the 100k/day Worker request quota, supports native GitHub auto-deploy and PR previews, keeps `topstock.kkh.qzz.io` on existing Cloudflare DNS with zero origin IP exposure, and handles header stripping in `worker/index.js`.

## Consequences
- `worker/index.js` handles `/api/*` (`run_worker_first: ["/api/*"]`) with `GET`-only enforcement (`405`), same-origin checks (`Sec-Fetch-Site` / `Origin` / `Referer`), an exact 6-endpoint pathname allowlist (`403` otherwise), and an allowlisted upstream header set that drops `Accept-Language`, `Cookie`, and `Authorization`.
- `/api/lbkrs/*` proxies uncached (`Cache-Control: no-store`) for live quotes; `/api/feargreed/*` strips query strings and caches `2xx` responses at the edge for 1 hour (`cacheTtlByStatus: { "200-299": 3600, "400-599": -1 }`) while leaving errors uncached.
- Vite switches from `vite-plugin-singlefile` to standard chunked hashed assets (`dist/index.html` + `dist/assets/*`), removing `deploy.sh`, `.env.deploy.example`, `nginx/`, and `sector_heatmap.html` from the repository.
- Before switching the `topstock.kkh.qzz.io` DNS record, the `*.workers.dev` preview URL must be verified to confirm `m-gl.lbkrs.com` does not block Cloudflare Worker egress IPs.
