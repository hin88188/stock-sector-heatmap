import test from 'node:test';
import assert from 'node:assert/strict';
import {
    getCacheKey,
    getFGCacheKey,
    normalizeStock,
    mergeMarketRankPages,
    fetchMarketStocks,
    parseFearGreedPrimaryPayload,
    parseFearGreedCSV,
    fetchFearGreedData,
} from './api.js';
import { FEAR_GREED_DIRECT_URL } from './constants.js';

const makeApiStock = (id, { market = 'US', indicators = [] } = {}) => ({
    counter_id: `ST/${market}/${id}`,
    code: id,
    symbol: id,
    name: id,
    indicators,
});

test('getCacheKey includes v2 prefix and market limit to invalidate older smaller caches', () => {
    assert.equal(getCacheKey('US', 'zh-HK'), 'stockdata_v2_US_zh-HK_900');
    assert.equal(getCacheKey('HK', 'zh-HK'), 'stockdata_v2_HK_zh-HK_300');
});

test('fetchMarketStocks fetches 3 parallel pages for US (900) and deduplicates cross-page items', async () => {
    const requestedUrls = [];
    const mockFetch = async (url) => {
        requestedUrls.push(url);
        const parsed = new URL(url, 'http://localhost');
        const offset = Number(parsed.searchParams.get('offset'));
        const limit = Number(parsed.searchParams.get('limit'));
        assert.equal(limit, 300);

        // 模擬第 2 頁與第 1 頁重疊 2 檔（例如盤中名次交換）
        const list = Array.from({ length: 300 }, (_, i) => {
            const idx = offset === 300 && i < 2 ? 298 + i : offset + i;
            return makeApiStock(`S${idx}`);
        });

        return {
            ok: true,
            status: 200,
            json: async () => ({ data: { list } }),
        };
    };

    const stocks = await fetchMarketStocks('US', 'zh-HK', { fetchImpl: mockFetch });
    assert.equal(requestedUrls.length, 3);
    assert.deepEqual(
        requestedUrls.map((u) => Number(new URL(u, 'http://localhost').searchParams.get('offset'))),
        [0, 300, 600]
    );
    assert.equal(stocks.length, 898);
    assert.equal(stocks[0].symbol, 'S0');
    assert.equal(stocks[0].market, 'US');
    assert.equal(stocks[0].displaySymbol, 'S0');
    assert.equal(stocks[0].id, 'ST/US/S0');
    assert.equal(stocks[stocks.length - 1].symbol, 'S899');
});

test('fetchMarketStocks sends 1 page request for HK (300)', async () => {
    const requestedUrls = [];
    const mockFetch = async (url) => {
        requestedUrls.push(url);
        return {
            ok: true,
            status: 200,
            json: async () => ({ data: { list: [makeApiStock('00700')] } }),
        };
    };

    const stocks = await fetchMarketStocks('HK', 'zh-HK', { fetchImpl: mockFetch });
    assert.equal(requestedUrls.length, 1);
    const parsed = new URL(requestedUrls[0], 'http://localhost');
    assert.equal(parsed.searchParams.get('offset'), '0');
    assert.equal(parsed.searchParams.get('limit'), '300');
    assert.equal(stocks.length, 1);
});

test('fetchMarketStocks keeps succeeded pages on partial failure and throws when all pages fail', async () => {
    const partialFetch = async (url) => {
        const offset = Number(new URL(url, 'http://localhost').searchParams.get('offset'));
        if (offset === 300) {
            return { ok: false, status: 502, json: async () => ({}) };
        }
        return {
            ok: true,
            status: 200,
            json: async () => ({ data: { list: [makeApiStock(`P${offset}`)] } }),
        };
    };

    const partial = await fetchMarketStocks('US', 'zh-HK', { fetchImpl: partialFetch });
    assert.deepEqual(partial.map((s) => s.symbol), ['P0', 'P600']);

    const failingFetch = async () => ({ ok: false, status: 500, json: async () => ({}) });
    await assert.rejects(() => fetchMarketStocks('US', 'zh-HK', { fetchImpl: failingFetch }), /500/);

    assert.equal(mergeMarketRankPages([[makeApiStock('A'), makeApiStock('A'), makeApiStock('B')]], 2).length, 2);
});

test('normalizeStock maps lbkrs positional array to canonical Stock fields, handles 0/nulls, and pads HK displaySymbol', () => {
    const indicators = new Array(18).fill('-');
    indicators[0] = '0';       // last_done
    indicators[1] = '0.015';   // chg (1D)
    indicators[2] = '0';       // change
    indicators[4] = '9876543'; // total_balance -> turnover
    indicators[8] = '1.45';    // volume_rate -> volumeRate
    indicators[10] = '24.5';   // pb_ttm -> peTtm
    indicators[11] = '500000'; // market_cap -> marketCap
    indicators[12] = '-';      // five_day_chg (5D)
    indicators[13] = '0.03';   // ten_day_chg (10D)
    indicators[14] = '0.04';   // twenty_day_chg (1M)
    indicators[15] = '0.12';   // this_year_chg (YTD)
    indicators[16] = '-0.02';  // half_year_chg (6M)
    indicators[17] = '互聯網'; // industry -> sector

    const hkStock = normalizeStock(
        makeApiStock('700', { market: 'HK', indicators }),
        'HK'
    );

    assert.deepEqual(hkStock, {
        id: 'ST/HK/700',
        counterId: 'ST/HK/700',
        market: 'HK',
        symbol: '700',
        displaySymbol: '00700',
        name: '700',
        price: 0,
        changeAmount: 0,
        turnover: 9876543,
        volumeRate: 1.45,
        peTtm: 24.5,
        marketCap: 500000,
        sector: '互聯網',
        returns: {
            '1D': 0.015,
            '5D': null,
            '10D': 0.03,
            '1M': 0.04,
            '6M': -0.02,
            'YTD': 0.12,
        },
    });

    const missing = normalizeStock(makeApiStock('ETF', { market: 'US', indicators: [] }), 'US');
    assert.equal(missing.sector, null);
    assert.equal(missing.peTtm, null);
    assert.equal(missing.price, null);
    assert.equal(missing.returns['1D'], null);
});

test('getFGCacheKey uses versioned stockdata_ prefix key', () => {
    const key = getFGCacheKey();
    assert.equal(key, 'stockdata_feargreed_v2');
    assert.ok(key.startsWith('stockdata_'));
});

test('parseFearGreedPrimaryPayload parses slim JSON, raw __NEXT_DATA__ HTML, and fills missing lookbacks', () => {
    const slimJson = JSON.stringify({
        fgi: [
            { date: '2026-12-15', now: 24, previous_close: 0, one_week_ago: 29, one_month_ago: 37 },
            { date: '2026-11-10', now: 37 },
        ],
    });
    const fromJson = parseFearGreedPrimaryPayload(slimJson);
    assert.equal(fromJson.length, 2);
    assert.deepEqual(fromJson[0], { date: '2026-11-10', now: 37 });
    assert.deepEqual(fromJson[1], {
        date: '2026-12-15',
        now: 24,
        previous_close: 0,
        one_week_ago: 29,
        one_month_ago: 37,
    });

    const rawHtml = `<html><script type="application/json" id="__NEXT_DATA__">${JSON.stringify({
        props: {
            pageProps: {
                data: {
                    fgiData: {
                        fgi: [
                            { date: '2026-11-10', now: 40 },
                            { date: '2026-12-07', now: 31 },
                            { date: '2026-12-14', now: 23 },
                            { date: '2026-12-15', now: 24 },
                            { date: '2026-12-15', now: 26 },
                        ],
                    },
                },
            },
        },
    })}</script></html>`;
    const fromHtml = parseFearGreedPrimaryPayload(rawHtml);
    assert.equal(fromHtml.length, 4);
    assert.deepEqual(fromHtml[3], {
        date: '2026-12-15',
        now: 26,
        previous_close: 23,
        one_week_ago: 31,
        one_month_ago: 40,
    });

    assert.equal(parseFearGreedPrimaryPayload(''), null);
    assert.equal(parseFearGreedPrimaryPayload('<html>no next data</html>'), null);
    assert.equal(parseFearGreedPrimaryPayload('{"fgi":[]}'), null);
});

test('parseFearGreedCSV deduplicates dates and resolves lookback checkpoints', () => {
    const csv = [
        'Date,Fear Greed,Rating',
        '2026-11-10,41,fear',
        '2026-12-04,33,fear',
        '2026-12-10,25,fear',
        '2026-12-11,24.4,extreme fear',
        '2026-12-11,24.8,extreme fear',
    ].join('\n');

    const parsed = parseFearGreedCSV(csv);
    assert.equal(parsed.length, 4);
    assert.equal(parsed[3].date, '2026-12-11');
    assert.equal(parsed[3].now, 24.8);
    assert.equal(parsed[3].previous_close, 25);
    assert.equal(parsed[3].one_week_ago, 33);
    assert.equal(parsed[3].one_month_ago, 41);

    assert.equal(parseFearGreedCSV('bad,header\n2026-12-11,24'), null);
});

test('fetchFearGreedData uses primary endpoint first, falls back to GitHub CSV, and returns null when both fail', async () => {
    const primaryUrls = [];
    const primaryResult = await fetchFearGreedData({
        fetchImpl: async (url) => {
            primaryUrls.push(url);
            return {
                ok: true,
                status: 200,
                text: async () => JSON.stringify({
                    fgi: [{ date: '2026-12-15', now: 24, previous_close: 24, one_week_ago: 29, one_month_ago: 37 }],
                }),
            };
        },
    });
    assert.deepEqual(primaryUrls, ['/api/feargreed/fear-and-greed-index']);
    assert.equal(primaryResult[0].date, '2026-12-15');

    const fallbackUrls = [];
    const fallbackResult = await fetchFearGreedData({
        fetchImpl: async (url) => {
            fallbackUrls.push(url);
            if (url === '/api/feargreed/fear-and-greed-index') {
                return { ok: false, status: 502, text: async () => 'Bad Gateway' };
            }
            return {
                ok: true,
                status: 200,
                text: async () => 'Date,Fear Greed,Rating\n2026-12-11,24.4,extreme fear',
            };
        },
    });
    assert.deepEqual(fallbackUrls, ['/api/feargreed/fear-and-greed-index', FEAR_GREED_DIRECT_URL]);
    assert.equal(fallbackResult[0].date, '2026-12-11');

    const failedResult = await fetchFearGreedData({
        fetchImpl: async () => ({ ok: false, status: 500, text: async () => 'error' }),
    });
    assert.equal(failedResult, null);
});
