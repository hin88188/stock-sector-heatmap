import test from 'node:test';
import assert from 'node:assert/strict';
import { createFetchHandler } from './index.js';

test('rejects non-GET methods on /api/lbkrs and /api/feargreed with 405 Allow: GET', async () => {
    const handler = createFetchHandler(async () => {
        throw new Error('upstreamFetch should not be called');
    });

    const paths = [
        '/api/lbkrs/api/forward/newmarket/revision/rank/pc/list',
        '/api/feargreed/fear-and-greed-index',
    ];

    for (const method of ['POST', 'PUT', 'DELETE', 'OPTIONS']) {
        for (const path of paths) {
            const req = new Request(`https://topstock.kkh.qzz.io${path}`, {
                method,
                headers: { 'Sec-Fetch-Site': 'same-origin' },
            });
            const res = await handler(req, {});
            assert.equal(res.status, 405, `${method} ${path} should return 405`);
            assert.equal(res.headers.get('Allow'), 'GET');
        }
    }
});

test('enforces same-origin on /api/* and rejects missing/mismatched/malformed origin headers with 403', async () => {
    const handler = createFetchHandler(async () => new Response('{}', { status: 200 }));
    const apiUrl = 'https://topstock.kkh.qzz.io/api/lbkrs/api/forward/newmarket/revision/rank/pc/list';

    const rejectedCases = [
        { name: 'no headers', headers: {} },
        { name: 'cross-site Sec-Fetch-Site', headers: { 'Sec-Fetch-Site': 'cross-site' } },
        { name: 'same-site Sec-Fetch-Site', headers: { 'Sec-Fetch-Site': 'same-site' } },
        { name: 'none Sec-Fetch-Site', headers: { 'Sec-Fetch-Site': 'none' } },
        { name: 'mismatched Origin', headers: { Origin: 'https://evil.example' } },
        { name: 'malformed Origin', headers: { Origin: 'not-a-valid-url' } },
        { name: 'mismatched Referer', headers: { Referer: 'https://evil.example/page' } },
        { name: 'malformed Referer', headers: { Referer: ':::bad-referer' } },
        {
            name: 'valid Sec-Fetch-Site but mismatched Origin',
            headers: { 'Sec-Fetch-Site': 'same-origin', Origin: 'https://evil.example' },
        },
        {
            name: 'valid Origin but mismatched Referer',
            headers: { Origin: 'https://topstock.kkh.qzz.io', Referer: 'https://evil.example/' },
        },
    ];

    for (const c of rejectedCases) {
        const res = await handler(new Request(apiUrl, { headers: c.headers }), {});
        assert.equal(res.status, 403, `Expected 403 for ${c.name}`);
    }

    const allowedCases = [
        {
            name: 'topstock with Sec-Fetch-Site',
            url: apiUrl,
            headers: { 'Sec-Fetch-Site': 'Same-Origin' },
        },
        {
            name: 'workers.dev with Origin',
            url: 'https://stock-sector-heatmap.demo.workers.dev/api/lbkrs/api/forward/newmarket/revision/rank/pc/list',
            headers: { Origin: 'https://stock-sector-heatmap.demo.workers.dev' },
        },
        {
            name: 'localhost with Referer',
            url: 'http://localhost:8787/api/lbkrs/api/forward/newmarket/revision/rank/pc/list',
            headers: { Referer: 'http://localhost:8787/' },
        },
    ];

    for (const c of allowedCases) {
        const res = await handler(new Request(c.url, { headers: c.headers }), {});
        assert.notEqual(res.status, 403, `Expected allowed (non-403) for ${c.name}`);
    }
});

test('enforces exact pathname allowlist for /api/lbkrs, /api/feargreed, and returns 404 for unknown /api/*', async () => {
    const validNextHtml = '<html><script id="__NEXT_DATA__" type="application/json">{"props":{"pageProps":{"data":{"fgiData":{"fgi":[{"date":"2026-12-15","now":24}]}}}}}</script></html>';
    const handler = createFetchHandler(async (targetUrl) => {
        const body = String(targetUrl).includes('feargreedmeter.com') ? validNextHtml : 'ok';
        return new Response(body, { status: 200 });
    });
    const headers = { 'Sec-Fetch-Site': 'same-origin' };

    const allowedPaths = [
        '/api/lbkrs/api/forward/newmarket/revision/rank/pc/list',
        '/api/lbkrs/api/forward/v3/quote/stock/detail',
        '/api/lbkrs/api/forward/v5/quote/stock/timeshares',
        '/api/lbkrs/api/forward/quote/stock/mutitimeshares',
        '/api/lbkrs/api/forward/v3/quote/kline',
        '/api/feargreed/fear-and-greed-index',
    ];

    for (const path of allowedPaths) {
        const res = await handler(new Request(`https://topstock.kkh.qzz.io${path}`, { headers }), {});
        assert.equal(res.status, 200, `Expected 200 for allowlisted path ${path}`);
    }

    const forbiddenPaths = [
        '/api/lbkrs',
        '/api/lbkrs/',
        '/api/lbkrs/api/forward/v3/quote/kline/extra',
        '/api/lbkrs/api/v1/user/login',
        '/api/feargreed',
        '/api/feargreed/datasets/cnn_fear_greed.csv',
        '/api/feargreed/datasets/other.csv',
        '/api/feargreed/fear-and-greed-index/extra',
    ];

    for (const path of forbiddenPaths) {
        const res = await handler(new Request(`https://topstock.kkh.qzz.io${path}`, { headers }), {});
        assert.equal(res.status, 403, `Expected 403 for disallowed path ${path}`);
    }

    for (const path of ['/api/unknown', '/api/lbkrs-fake/test', '/api/']) {
        const res = await handler(new Request(`https://topstock.kkh.qzz.io${path}`, { headers }), {});
        assert.equal(res.status, 404, `Expected 404 for unknown API path ${path}`);
    }
});

test('proxies /api/lbkrs with full query string, strips sensitive headers, and returns no-store response', async () => {
    let capturedUrl = null;
    let capturedInit = null;

    const handler = createFetchHandler(async (targetUrl, init) => {
        capturedUrl = targetUrl;
        capturedInit = init;
        return new Response(JSON.stringify({ code: 0, data: { ok: true } }), {
            status: 200,
            headers: {
                'Content-Type': 'application/json; charset=utf-8',
                'Set-Cookie': 'upstream=secret',
            },
        });
    });

    const req = new Request(
        'https://topstock.kkh.qzz.io/api/lbkrs/api/forward/newmarket/revision/rank/pc/list?key=all&market=US&indicators[]=last_done&locale=zh-HK',
        {
            headers: {
                'Sec-Fetch-Site': 'same-origin',
                Origin: 'https://topstock.kkh.qzz.io',
                Referer: 'https://topstock.kkh.qzz.io/',
                'Accept-Language': 'en-US,en;q=0.9',
                Cookie: 'session=abc',
                Authorization: 'Bearer secret',
                'User-Agent': 'TestBrowser/1.0',
            },
        },
    );

    const res = await handler(req, {});

    assert.equal(
        capturedUrl,
        'https://m-gl.lbkrs.com/api/forward/newmarket/revision/rank/pc/list?key=all&market=US&indicators[]=last_done&locale=zh-HK',
    );
    assert.equal(capturedInit?.method, 'GET');

    const forwardedHeaders = new Headers(capturedInit?.headers);
    assert.equal(forwardedHeaders.get('Accept'), 'application/json, text/plain, */*');
    assert.equal(forwardedHeaders.get('User-Agent'), 'TestBrowser/1.0');
    assert.equal(forwardedHeaders.get('Accept-Language'), null);
    assert.equal(forwardedHeaders.get('Cookie'), null);
    assert.equal(forwardedHeaders.get('Authorization'), null);
    assert.equal(forwardedHeaders.get('Origin'), null);
    assert.equal(forwardedHeaders.get('Referer'), null);

    assert.equal(res.status, 200);
    assert.equal(res.headers.get('Content-Type'), 'application/json; charset=utf-8');
    assert.equal(res.headers.get('Cache-Control'), 'no-store');
    assert.equal(res.headers.get('X-Content-Type-Options'), 'nosniff');
    assert.deepEqual(await res.json(), { code: 0, data: { ok: true } });
});

test('proxies /api/feargreed, extracts slim __NEXT_DATA__ JSON, caches 1h on 200, and returns no-store 502 on invalid HTML or 503 on upstream error', async () => {
    let capturedUrl = null;
    let capturedInit = null;
    let nextStatus = 200;
    const validHtml = `<!doctype html><html><head></head><body><script id="__NEXT_DATA__" type="application/json">${JSON.stringify({
        buildId: 'test-build-id',
        props: {
            pageProps: {
                data: {
                    fgiData: {
                        last_update: '2026-12-15T11:50:46',
                        fgi_crypto: [{ value: '5', timestamp: '1797292800' }],
                        fgi: [
                            { date: '2026-12-15', now: 24, previous_close: 0, one_week_ago: 29, one_month_ago: 37, one_year_ago: 49 },
                            { date: '2026-12-14', now: 25, previous_close: 24, one_week_ago: 31, one_month_ago: 37, one_year_ago: 39 },
                        ],
                    },
                },
            },
        },
    })}</script></body></html>`;
    let nextBody = validHtml;

    const handler = createFetchHandler(async (targetUrl, init) => {
        capturedUrl = targetUrl;
        capturedInit = init;
        return new Response(nextBody, {
            status: nextStatus,
            headers: { 'Content-Type': 'text/html; charset=utf-8' },
        });
    });

    const reqHeaders = {
        'Sec-Fetch-Site': 'same-origin',
        Cookie: 'session=abc',
        'Accept-Language': 'zh-HK',
    };

    const okRes = await handler(
        new Request('https://topstock.kkh.qzz.io/api/feargreed/fear-and-greed-index?bust=123', {
            headers: reqHeaders,
        }),
        {},
    );

    assert.equal(capturedUrl, 'https://feargreedmeter.com/fear-and-greed-index');
    assert.equal(capturedInit?.method, 'GET');
    assert.deepEqual(capturedInit?.cf, {
        cacheEverything: true,
        cacheTtlByStatus: { '200-299': 3600, '400-599': -1 },
    });

    const forwardedHeaders = new Headers(capturedInit?.headers);
    assert.equal(forwardedHeaders.get('Accept'), 'text/html, application/xhtml+xml, */*');
    assert.equal(forwardedHeaders.get('Cookie'), null);
    assert.equal(forwardedHeaders.get('Accept-Language'), null);

    assert.equal(okRes.status, 200);
    assert.equal(okRes.headers.get('Content-Type'), 'application/json; charset=utf-8');
    assert.equal(okRes.headers.get('Cache-Control'), 'public, max-age=3600');
    assert.equal(okRes.headers.get('X-Content-Type-Options'), 'nosniff');

    const payload = await okRes.json();
    assert.equal(payload.last_update, '2026-12-15T11:50:46');
    assert.equal('fgi_crypto' in payload, false);
    assert.deepEqual(payload.fgi, [
        { date: '2026-12-14', now: 25 },
        { date: '2026-12-15', now: 24, previous_close: 0, one_week_ago: 29, one_month_ago: 37 },
    ]);

    // 上游回傳 200 但缺 __NEXT_DATA__ 或 fgi 為空時應回 502 no-store，避免壞頁面被快取
    for (const badHtml of ['<html><body>Just a moment...</body></html>', '<html><script id="__NEXT_DATA__">{"props":{"pageProps":{"data":{"fgiData":{"fgi":[]}}}}}</script></html>']) {
        nextStatus = 200;
        nextBody = badHtml;
        const badRes = await handler(
            new Request('https://topstock.kkh.qzz.io/api/feargreed/fear-and-greed-index', { headers: reqHeaders }),
            {},
        );
        assert.equal(badRes.status, 502);
        assert.equal(badRes.headers.get('Cache-Control'), 'no-store');
        assert.equal(badRes.headers.get('X-Content-Type-Options'), 'nosniff');
    }

    nextStatus = 503;
    nextBody = 'error';
    const errRes = await handler(
        new Request('https://topstock.kkh.qzz.io/api/feargreed/fear-and-greed-index', {
            headers: reqHeaders,
        }),
        {},
    );
    assert.equal(errRes.status, 503);
    assert.equal(errRes.headers.get('Cache-Control'), 'no-store');
    assert.equal(errRes.headers.get('X-Content-Type-Options'), 'nosniff');
});

test('returns 502 no-store when upstream fetch throws', async () => {
    const handler = createFetchHandler(async () => {
        throw new Error('network error');
    });

    const headers = { 'Sec-Fetch-Site': 'same-origin' };
    for (const path of [
        '/api/lbkrs/api/forward/v3/quote/stock/detail?counter_id=US/AAPL',
        '/api/feargreed/fear-and-greed-index',
    ]) {
        const res = await handler(new Request(`https://topstock.kkh.qzz.io${path}`, { headers }), {});
        assert.equal(res.status, 502);
        assert.equal(res.headers.get('Cache-Control'), 'no-store');
        assert.equal(res.headers.get('X-Content-Type-Options'), 'nosniff');
    }
});

test('delegates non-/api/* requests to env.ASSETS.fetch and returns 404 when ASSETS binding is absent', async () => {
    const handler = createFetchHandler(async () => {
        throw new Error('upstreamFetch should not be called');
    });

    let assetReq = null;
    const env = {
        ASSETS: {
            fetch: async (req) => {
                assetReq = req;
                return new Response('<html>app</html>', { status: 200 });
            },
        },
    };

    const req = new Request('https://topstock.kkh.qzz.io/index.html');
    const assetRes = await handler(req, env);
    assert.equal(assetReq, req);
    assert.equal(assetRes.status, 200);
    assert.equal(await assetRes.text(), '<html>app</html>');

    const noAssetRes = await handler(req, {});
    assert.equal(noAssetRes.status, 404);
});
