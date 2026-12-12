const LBKRS_ALLOWED_PATHS = new Set([
    '/api/forward/newmarket/revision/rank/pc/list',
    '/api/forward/v3/quote/stock/detail',
    '/api/forward/v5/quote/stock/timeshares',
    '/api/forward/quote/stock/mutitimeshares',
    '/api/forward/v3/quote/kline',
]);

const FEARGREED_ALLOWED_PATHS = new Set(['/datasets/cnn_fear_greed.csv']);
const FEARGREED_CACHE_TTL_SECONDS = 3600;

const PROXY_ROUTES = [
    {
        prefix: '/api/lbkrs',
        allowedPaths: LBKRS_ALLOWED_PATHS,
        buildTargetUrl: (upstreamPath, url) => `https://m-gl.lbkrs.com${upstreamPath}${url.search}`,
        accept: 'application/json, text/plain, */*',
        fetchOptions: {},
        getCacheControl: () => 'no-store',
    },
    {
        prefix: '/api/feargreed',
        allowedPaths: FEARGREED_ALLOWED_PATHS,
        buildTargetUrl: (upstreamPath) =>
            `https://raw.githubusercontent.com/whit3rabbit/fear-greed-data/refs/heads/main${upstreamPath}`,
        accept: 'text/csv, text/plain, */*',
        fetchOptions: {
            cf: {
                cacheEverything: true,
                cacheTtlByStatus: {
                    '200-299': FEARGREED_CACHE_TTL_SECONDS,
                    '400-599': -1,
                },
            },
        },
        getCacheControl: (upstreamRes) =>
            upstreamRes.ok ? `public, max-age=${FEARGREED_CACHE_TTL_SECONDS}` : 'no-store',
    },
];

function matchesPrefix(pathname, prefix) {
    return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

function buildUpstreamHeaders(request, accept) {
    const headers = new Headers();
    headers.set('Accept', accept);
    const userAgent = request.headers.get('User-Agent');
    if (userAgent) {
        headers.set('User-Agent', userAgent);
    }
    return headers;
}

function textResponse(body, status, extraHeaders = {}) {
    return new Response(body, {
        status,
        headers: {
            'X-Content-Type-Options': 'nosniff',
            ...extraHeaders,
        },
    });
}

function buildProxyResponse(upstreamRes, cacheControl) {
    const headers = new Headers();
    const contentType = upstreamRes.headers.get('Content-Type');
    if (contentType) {
        headers.set('Content-Type', contentType);
    }
    headers.set('Cache-Control', cacheControl);
    headers.set('X-Content-Type-Options', 'nosniff');
    return new Response(upstreamRes.body, {
        status: upstreamRes.status,
        headers,
    });
}

function isSameOriginHeaderUrl(rawUrl, expectedHostname) {
    try {
        return new URL(rawUrl).hostname === expectedHostname;
    } catch {
        return false;
    }
}

function isSameOriginRequest(request, requestUrl) {
    const secFetchSite = request.headers.get('Sec-Fetch-Site');
    const origin = request.headers.get('Origin');
    const referer = request.headers.get('Referer');

    const hasSameOriginSecFetch = secFetchSite !== null && secFetchSite.toLowerCase() === 'same-origin';
    if (secFetchSite !== null && !hasSameOriginSecFetch) return false;

    const hasValidOrigin = origin !== null && isSameOriginHeaderUrl(origin, requestUrl.hostname);
    if (origin !== null && !hasValidOrigin) return false;

    const hasValidReferer = referer !== null && isSameOriginHeaderUrl(referer, requestUrl.hostname);
    if (referer !== null && !hasValidReferer) return false;

    return hasSameOriginSecFetch || hasValidOrigin || hasValidReferer;
}

async function handleApiRequest(request, url, upstreamFetch) {
    if (request.method !== 'GET') {
        return textResponse('Method Not Allowed', 405, { Allow: 'GET' });
    }
    if (!isSameOriginRequest(request, url)) {
        return textResponse('Forbidden', 403);
    }

    const route = PROXY_ROUTES.find((r) => matchesPrefix(url.pathname, r.prefix));
    if (!route) {
        return textResponse('Not Found', 404);
    }

    const upstreamPath = url.pathname.slice(route.prefix.length);
    if (!route.allowedPaths.has(upstreamPath)) {
        return textResponse('Forbidden', 403);
    }

    try {
        const upstreamRes = await upstreamFetch(route.buildTargetUrl(upstreamPath, url), {
            method: 'GET',
            headers: buildUpstreamHeaders(request, route.accept),
            ...route.fetchOptions,
        });
        return buildProxyResponse(upstreamRes, route.getCacheControl(upstreamRes));
    } catch {
        return textResponse('Bad Gateway', 502, { 'Cache-Control': 'no-store' });
    }
}

/**
 * 建立 Cloudflare Worker 請求處理器（可注入 upstreamFetch 以便測試）
 * @param {typeof fetch} upstreamFetch
 */
export function createFetchHandler(upstreamFetch = fetch) {
    return async function fetchHandler(request, env) {
        const url = new URL(request.url);
        if (url.pathname.startsWith('/api/')) {
            return handleApiRequest(request, url, upstreamFetch);
        }
        if (env?.ASSETS) {
            return env.ASSETS.fetch(request);
        }
        return textResponse('Not Found', 404);
    };
}

export default { fetch: createFetchHandler() };
