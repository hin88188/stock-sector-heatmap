import test from 'node:test';
import assert from 'node:assert/strict';
import { IND_IDX } from './constants.js';
import {
    computeProcessedSectors,
    computeBreadthStats,
    computeTreemapLayout,
    computeTurnoverRankMap,
    sortStocksList,
    searchStocksList,
    formatDisplaySymbol,
    formatCode,
} from './marketMath.js';

const makeStock = ({ symbol, price, chg1d = 0, bal = 100, pe = '20', mcap = 1000, industry = 'Semis' }) => {
    const indicators = new Array(18).fill('-');
    indicators[IND_IDX.PRICE] = String(price);
    indicators[IND_IDX.CHG_1D] = String(chg1d);
    indicators[IND_IDX.BALANCE] = String(bal);
    indicators[IND_IDX.VOL_RATE] = '1.2';
    indicators[IND_IDX.PB] = String(pe);
    indicators[IND_IDX.MCAP] = String(mcap);
    indicators[IND_IDX.CHG_5D] = String(chg1d * 2);
    indicators[IND_IDX.CHG_10D] = String(chg1d * 3);
    indicators[IND_IDX.CHG_1M] = String(chg1d * 4);
    indicators[IND_IDX.CHG_YTD] = String(chg1d * 5);
    indicators[IND_IDX.CHG_6M] = String(chg1d * 6);
    indicators[IND_IDX.INDUSTRY] = industry;
    return { code: symbol, symbol, counter_id: `ST/US/${symbol}`, name: symbol, indicators };
};

test('sortStocksList handles IND_IDX.PRICE === 0 for both desc and asc', () => {
    const stocks = [
        makeStock({ symbol: 'MID', price: 200, bal: 300 }),
        makeStock({ symbol: 'LOW', price: 11.42, bal: 100 }),
        makeStock({ symbol: 'HIGH', price: 1778.66, bal: 200 }),
    ];
    const rankMap = computeTurnoverRankMap(stocks);

    const desc = sortStocksList(stocks, { key: IND_IDX.PRICE, dir: 'desc' }, IND_IDX.CHG_1D, {}, rankMap);
    assert.deepEqual(desc.map((s) => s.symbol), ['HIGH', 'MID', 'LOW']);

    const asc = sortStocksList(stocks, { key: IND_IDX.PRICE, dir: 'asc' }, IND_IDX.CHG_1D, {}, rankMap);
    assert.deepEqual(asc.map((s) => s.symbol), ['LOW', 'MID', 'HIGH']);
});

test('sortStocksList puts positive PEs before negative PEs on asc and sinks nulls always', () => {
    const stocks = [
        makeStock({ symbol: 'ETF', price: 500, bal: 500, pe: '-', industry: '-' }),
        makeStock({ symbol: 'LOSS', price: 40, bal: 400, pe: '-42.10' }),
        makeStock({ symbol: 'HIGH_PE', price: 130, bal: 300, pe: '198.17' }),
        makeStock({ symbol: 'LOW_PE', price: 12, bal: 200, pe: '9.80' }),
    ];
    const rankMap = computeTurnoverRankMap(stocks);

    const asc = sortStocksList(stocks, { key: IND_IDX.PB, dir: 'asc' }, IND_IDX.CHG_1D, {}, rankMap);
    assert.deepEqual(asc.map((s) => s.symbol), ['LOW_PE', 'HIGH_PE', 'LOSS', 'ETF']);

    const desc = sortStocksList(stocks, { key: IND_IDX.PB, dir: 'desc' }, IND_IDX.CHG_1D, {}, rankMap);
    assert.deepEqual(desc.map((s) => s.symbol), ['HIGH_PE', 'LOW_PE', 'LOSS', 'ETF']);
});

test('sortStocksList sinks missing RS and sector values on both directions', () => {
    const stocks = [
        makeStock({ symbol: 'ETF', price: 500, bal: 500, chg1d: 0.01, industry: '-' }),
        makeStock({ symbol: 'WIN', price: 100, bal: 400, chg1d: 0.05, industry: 'Tech' }),
        makeStock({ symbol: 'LAG', price: 100, bal: 300, chg1d: -0.02, industry: 'Tech' }),
    ];
    const rankMap = computeTurnoverRankMap(stocks);
    const sectorAvgChanges = { Tech: 0.02 };

    const rsAsc = sortStocksList(stocks, { key: 'rs', dir: 'asc' }, IND_IDX.CHG_1D, sectorAvgChanges, rankMap);
    assert.deepEqual(rsAsc.map((s) => s.symbol), ['LAG', 'WIN', 'ETF']);

    const secAsc = sortStocksList(stocks, { key: 'sector', dir: 'asc' }, IND_IDX.CHG_1D, sectorAvgChanges, rankMap);
    assert.equal(secAsc[secAsc.length - 1].symbol, 'ETF');
});

test('computeProcessedSectors computes market-cap-weighted averages accurately', () => {
    const stocks = [
        makeStock({ symbol: 'A', price: 100, chg1d: 0.1, mcap: 300, industry: 'Semis' }),
        makeStock({ symbol: 'B', price: 100, chg1d: 0.0, mcap: 100, industry: 'Semis' }),
        makeStock({ symbol: 'C', price: 100, chg1d: -0.05, mcap: 200, industry: 'Retail' }),
    ];
    const sectors = computeProcessedSectors(stocks, '1');
    assert.equal(sectors.length, 2);
    assert.equal(sectors[0].name, 'Semis');
    assert.ok(Math.abs(sectors[0].avgChange - 0.075) < 1e-9);
    assert.equal(sectors[1].name, 'Retail');
});

test('computeBreadthStats classifies 9 distribution buckets mutually exclusively', () => {
    const stocks = [
        makeStock({ symbol: 'D_EXT', price: 10, chg1d: -0.07 }),
        makeStock({ symbol: 'D_MID', price: 10, chg1d: -0.02 }),
        makeStock({ symbol: 'F_POS', price: 10, chg1d: 0.00004 }),
        makeStock({ symbol: 'F_ZERO', price: 10, chg1d: 0 }),
        makeStock({ symbol: 'U_MID', price: 10, chg1d: 0.02 }),
        makeStock({ symbol: 'U_EXT', price: 10, chg1d: 0.07 }),
    ];
    const stats = computeBreadthStats(stocks, IND_IDX.CHG_1D);
    assert.equal(stats.down, 2);
    assert.equal(stats.flat, 2);
    assert.equal(stats.up, 2);
    assert.equal(stats.total, 6);
    assert.equal(stats.distribution[0], 1);
    assert.equal(stats.distribution[3], 1);
    assert.equal(stats.distribution[4], 2);
    assert.equal(stats.distribution[5], 1);
    assert.equal(stats.distribution[8], 1);
    assert.equal(stats.distribution.reduce((a, b) => a + b, 0), stats.total);
});

test('computeTreemapLayout covers full 100x100 area proportionally', () => {
    const tiles = computeTreemapLayout([
        { name: 'A', value: 60 },
        { name: 'B', value: 40 },
    ], 100, 100);
    assert.equal(tiles.length, 2);
    const totalArea = tiles.reduce((sum, t) => sum + t.w * t.h, 0);
    assert.ok(Math.abs(totalArea - 10000) < 1e-6);
});

const makeNamedStock = ({ symbol, name = symbol, market = 'US', industry = 'Semis', bal = 100 }) => {
    const s = makeStock({ symbol, price: 100, bal, industry });
    s.name = name;
    s.counter_id = `ST/${market}/${symbol}`;
    return s;
};

test('searchStocksList prioritizes exact tickers T and C above 25 higher-turnover substring matches', () => {
    const usNoiseT = Array.from({ length: 25 }, (_, i) =>
        makeNamedStock({ symbol: `TS${i}`, name: `Tech Stock ${i}`, bal: 1000 - i })
    );
    const usNoiseC = Array.from({ length: 25 }, (_, i) =>
        makeNamedStock({ symbol: `CR${i}`, name: `Core Stock ${i}`, bal: 1000 - i })
    );
    const exactT = makeNamedStock({ symbol: 'T', name: 'AT&T', bal: 10 });
    const exactC = makeNamedStock({ symbol: 'C', name: 'Citigroup', bal: 10 });
    const allStocksData = { US: [...usNoiseT, ...usNoiseC, exactT, exactC], HK: [] };

    const resT = searchStocksList({ allStocksData, query: 'T', currentMarket: 'US', limit: 20 });
    assert.equal(resT.items[0].symbol, 'T');
    assert.equal(resT.items.length, 20);
    assert.ok(resT.total >= 26);

    const resC = searchStocksList({ allStocksData, query: 'c', currentMarket: 'US', limit: 20 });
    assert.equal(resC.items[0].symbol, 'C');
    assert.equal(resC.items.length, 20);
    assert.ok(resC.total >= 26);
});

test('searchStocksList supports HK leading-zero matching, full counter code, and excludes suffix noise', () => {
    const tencent = makeNamedStock({ symbol: '00700', name: '騰訊控股', market: 'HK', industry: '互聯網' });
    const hkOther = makeNamedStock({ symbol: '01700', name: '某公司', market: 'HK', industry: '金融' });
    const hkPrefix = makeNamedStock({ symbol: '00708', name: '恒大汽車', market: 'HK', industry: '汽車' });
    const nvda = makeNamedStock({ symbol: 'NVDA', name: '英偉達', market: 'US', industry: '半導體' });
    const allStocksData = { US: [nvda], HK: [hkOther, hkPrefix, tencent] };

    const res700 = searchStocksList({ allStocksData, query: '700', currentMarket: 'US' });
    assert.equal(res700.items[0].symbol, '00700');

    const resUsQuery = searchStocksList({ allStocksData, query: 'us', currentMarket: 'US' });
    assert.equal(resUsQuery.total, 0);

    const resExactCode = searchStocksList({ allStocksData, query: 'nvda.us', currentMarket: 'US' });
    assert.equal(resExactCode.items[0].symbol, 'NVDA');
});

test('searchStocksList ranks prefix > substring > sector and respects empty-query scope', () => {
    const secOnly = makeNamedStock({ symbol: 'AVGO', name: '博通', industry: '半導體廠商' });
    const subOnly = makeNamedStock({ symbol: 'X半導', name: '某某半導體', industry: '電子' });
    const prefixStock = makeNamedStock({ symbol: 'SM', name: '半導體龍頭', industry: '科技' });
    const hkTop = makeNamedStock({ symbol: '00700', name: '騰訊控股', market: 'HK' });
    const allStocksData = { US: [secOnly, subOnly, prefixStock], HK: [hkTop] };

    const res = searchStocksList({ allStocksData, query: '半導體', currentMarket: 'US' });
    assert.deepEqual(res.items.map((s) => s.symbol), ['SM', 'X半導', 'AVGO']);

    const hkEmpty = searchStocksList({ allStocksData, query: '', scope: 'HK', currentMarket: 'US' });
    assert.deepEqual(hkEmpty.items.map((s) => s.symbol), ['00700']);
});

test('formatDisplaySymbol and formatCode zero-pad HK numeric codes to 5 digits without altering US codes', () => {
    assert.equal(formatDisplaySymbol('5', 'HK'), '00005');
    assert.equal(formatDisplaySymbol('100', 'HK'), '00100');
    assert.equal(formatDisplaySymbol('700', 'HK'), '00700');
    assert.equal(formatDisplaySymbol('2800', 'HK'), '02800');
    assert.equal(formatDisplaySymbol('00700', 'HK'), '00700');
    assert.equal(formatDisplaySymbol('MU', 'US'), 'MU');
    assert.equal(formatDisplaySymbol({ symbol: '700', counter_id: 'ST/HK/700' }), '00700');
    assert.equal(formatCode('ST/HK/700'), '00700.HK');
    assert.equal(formatCode('ST/US/MU'), 'MU.US');
});

test('searchStocksList and sortStocksList handle unpadded HK numeric codes accurately', () => {
    const hsbc = makeNamedStock({ symbol: '5', name: '匯豐控股', market: 'HK', bal: 100 });
    const tencent = makeNamedStock({ symbol: '700', name: '騰訊控股', market: 'HK', bal: 500 });
    const meituan = makeNamedStock({ symbol: '3690', name: '美團-W', market: 'HK', bal: 400 });
    const tracker = makeNamedStock({ symbol: '2800', name: '盈富基金', market: 'HK', bal: 300 });
    const baiyun = makeNamedStock({ symbol: '100', name: '白馬戶外媒體', market: 'HK', bal: 50 });

    const allStocksData = { US: [], HK: [tencent, meituan, tracker, hsbc, baiyun] };
    assert.equal(searchStocksList({ allStocksData, query: '007', currentMarket: 'HK' }).items[0].symbol, '700');
    assert.equal(searchStocksList({ allStocksData, query: '00700', currentMarket: 'HK' }).items[0].symbol, '700');
    assert.equal(searchStocksList({ allStocksData, query: '700', currentMarket: 'HK' }).items[0].symbol, '700');
    assert.equal(searchStocksList({ allStocksData, query: '00005', currentMarket: 'HK' }).items[0].symbol, '5');
    assert.equal(searchStocksList({ allStocksData, query: '5', currentMarket: 'HK' }).items[0].symbol, '5');

    const stocks = [tencent, meituan, tracker, hsbc, baiyun];
    const rankMap = computeTurnoverRankMap(stocks);
    const sorted = sortStocksList(stocks, { key: 'symbol', dir: 'asc' }, IND_IDX.CHG_1D, {}, rankMap);
    assert.deepEqual(sorted.map((s) => s.symbol), ['5', '100', '700', '2800', '3690']);
});
