const LBKRS_ALLOWED_PATHS = new Set([
    '/api/forward/newmarket/revision/rank/pc/list',
    '/api/forward/v3/quote/stock/detail',
    '/api/forward/v5/quote/stock/timeshares',
    '/api/forward/quote/stock/mutitimeshares',
    '/api/forward/v3/quote/kline',
]);

const FEARGREED_ALLOWED_PATHS = new Set(['/fear-and-greed-index']);
const FEARGREED_CACHE_TTL_SECONDS = 3600;
const NEXT_DATA_RE = /<script[^>]*\bid=["']__NEXT_DATA__["'][^>]*>([\s\S]*?)<\/script>/i;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const toFiniteNumber = (val) => {
    if (val === undefined || val === null || val === '') return null;
    const num = Number(val);
    return Number.isFinite(num) ? num : null;
};

/**
 * 從 feargreedmeter.com SSR HTML 的 __NEXT_DATA__ 抽取精簡恐貪序列
 * @param {string} html
 */
export function extractFearGreedPayloadFromHtml(html) {
    if (!html || typeof html !== 'string') return null;
    const match = html.match(NEXT_DATA_RE);
    if (!match?.[1]) return null;

    let parsed;
    try {
        parsed = JSON.parse(match[1]);
    } catch {
        return null;
    }

    const fgiData = parsed?.props?.pageProps?.data?.fgiData;
    const rawList = fgiData?.fgi;
    if (!Array.isArray(rawList) || rawList.length === 0) return null;

    const dateMap = new Map();
    for (const item of rawList) {
        const date = typeof item?.date === 'string' ? item.date.trim() : '';
        const now = toFiniteNumber(item?.now);
        if (!ISO_DATE_RE.test(date) || now === null) continue;
        dateMap.set(date, { date, now, raw: item });
    }

    if (dateMap.size === 0) return null;

    const sorted = Array.from(dateMap.values()).sort((a, b) => a.date.localeCompare(b.date));
    const lastIdx = sorted.length - 1;
    const fgi = sorted.map((entry, idx) => {
        if (idx !== lastIdx) {
            return { date: entry.date, now: entry.now };
        }
        const latest = { date: entry.date, now: entry.now };
        for (const key of ['previous_close', 'one_week_ago', 'one_month_ago']) {
            const num = toFiniteNumber(entry.raw?.[key]);
            if (num !== null) latest[key] = num;
        }
        return latest;
    });

    return {
        fgi,
        last_update: typeof fgiData?.last_update === 'string' ? fgiData.last_update : null,
    };
}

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
        buildTargetUrl: (upstreamPath) => `https://feargreedmeter.com${upstreamPath}`,
        accept: 'text/html, application/xhtml+xml, */*',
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
        transformResponse: async (upstreamRes) => {
            const html = await upstreamRes.text();
            const payload = extractFearGreedPayloadFromHtml(html);
            if (!payload) {
                return textResponse('Bad Gateway', 502, { 'Cache-Control': 'no-store' });
            }
            return new Response(JSON.stringify(payload), {
                status: 200,
                headers: {
                    'Content-Type': 'application/json; charset=utf-8',
                    'Cache-Control': `public, max-age=${FEARGREED_CACHE_TTL_SECONDS}`,
                    'X-Content-Type-Options': 'nosniff',
                },
            });
        },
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
        if (upstreamRes.ok && route.transformResponse) {
            return await route.transformResponse(upstreamRes);
        }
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
