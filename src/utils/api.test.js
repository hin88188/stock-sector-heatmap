import test from 'node:test';
import assert from 'node:assert/strict';
import { getCacheKey, mergeMarketRankPages, fetchMarketStocks } from './api.js';

const makeApiStock = (id) => ({
    counter_id: `ST/US/${id}`,
    code: id,
    symbol: id,
    name: id,
    indicators: [],
});

test('getCacheKey includes market limit to invalidate older smaller caches', () => {
    assert.equal(getCacheKey('US', 'zh-HK'), 'stockdata_US_zh-HK_900');
    assert.equal(getCacheKey('HK', 'zh-HK'), 'stockdata_HK_zh-HK_300');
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
    assert.equal(stocks[0].code, 'S0');
    assert.equal(stocks[stocks.length - 1].code, 'S899');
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
    assert.deepEqual(partial.map((s) => s.code), ['P0', 'P600']);

    const failingFetch = async () => ({ ok: false, status: 500, json: async () => ({}) });
    await assert.rejects(() => fetchMarketStocks('US', 'zh-HK', { fetchImpl: failingFetch }), /500/);

    assert.equal(mergeMarketRankPages([[makeApiStock('A'), makeApiStock('A'), makeApiStock('B')]], 2).length, 2);
});
