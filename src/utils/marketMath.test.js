import test from 'node:test';
import assert from 'node:assert/strict';
import {
    buildMarketSnapshot,
    compute52WeekPosition,
    computeTreemapLayout,
    sortStocksList,
    searchStocksList,
    formatDisplaySymbol,
    formatCode,
} from './marketMath.js';

const makeStock = ({
    symbol,
    name = symbol,
    market = 'US',
    price = 100,
    chg1d = 0,
    bal = 100,
    pe = 20,
    mcap = 1000,
    sector = 'Semis',
}) => ({
    id: `ST/${market}/${symbol}`,
    counterId: `ST/${market}/${symbol}`,
    market,
    symbol,
    displaySymbol: formatDisplaySymbol(symbol, market),
    name,
    price,
    changeAmount: 0,
    turnover: bal,
    volumeRate: 1.2,
    peTtm: pe,
    marketCap: mcap,
    sector,
    returns: {
        '1D': chg1d,
        '5D': chg1d != null ? chg1d * 2 : null,
        '10D': chg1d != null ? chg1d * 3 : null,
        '1M': chg1d != null ? chg1d * 4 : null,
        '6M': chg1d != null ? chg1d * 6 : null,
        'YTD': chg1d != null ? chg1d * 5 : null,
    },
});

test('sortStocksList handles price === 0 and price key for both desc and asc', () => {
    const stocks = [
        makeStock({ symbol: 'ZERO', price: 0, bal: 400 }),
        makeStock({ symbol: 'MID', price: 200, bal: 300 }),
        makeStock({ symbol: 'LOW', price: 11.42, bal: 100 }),
        makeStock({ symbol: 'HIGH', price: 1778.66, bal: 200 }),
    ];
    const snapshot = buildMarketSnapshot(stocks, '1D');

    const desc = sortStocksList(stocks, { key: 'price', dir: 'desc' }, '1D', snapshot.sectorByName, snapshot.turnoverRankMap);
    assert.deepEqual(desc.map((s) => s.symbol), ['HIGH', 'MID', 'LOW', 'ZERO']);

    const asc = sortStocksList(stocks, { key: 'price', dir: 'asc' }, '1D', snapshot.sectorByName, snapshot.turnoverRankMap);
    assert.deepEqual(asc.map((s) => s.symbol), ['ZERO', 'LOW', 'MID', 'HIGH']);
});

test('sortStocksList puts positive PEs before negative PEs on asc and sinks nulls always', () => {
    const stocks = [
        makeStock({ symbol: 'ETF', price: 500, bal: 500, pe: null, sector: null }),
        makeStock({ symbol: 'LOSS', price: 40, bal: 400, pe: -42.1 }),
        makeStock({ symbol: 'HIGH_PE', price: 130, bal: 300, pe: 198.17 }),
        makeStock({ symbol: 'LOW_PE', price: 12, bal: 200, pe: 9.8 }),
    ];
    const snapshot = buildMarketSnapshot(stocks, '1D');

    const asc = sortStocksList(stocks, { key: 'peTtm', dir: 'asc' }, '1D', snapshot.sectorByName, snapshot.turnoverRankMap);
    assert.deepEqual(asc.map((s) => s.symbol), ['LOW_PE', 'HIGH_PE', 'LOSS', 'ETF']);

    const desc = sortStocksList(stocks, { key: 'peTtm', dir: 'desc' }, '1D', snapshot.sectorByName, snapshot.turnoverRankMap);
    assert.deepEqual(desc.map((s) => s.symbol), ['HIGH_PE', 'LOW_PE', 'LOSS', 'ETF']);
});

test('sortStocksList sinks missing RS and sector values on both directions', () => {
    const stocks = [
        makeStock({ symbol: 'ETF', price: 500, bal: 500, chg1d: 0.01, sector: null }),
        makeStock({ symbol: 'WIN', price: 100, bal: 400, chg1d: 0.05, sector: 'Tech', mcap: 1000 }),
        makeStock({ symbol: 'LAG', price: 100, bal: 300, chg1d: -0.02, sector: 'Tech', mcap: 1000 }),
    ];
    const snapshot = buildMarketSnapshot(stocks, '1D');

    const rsAsc = sortStocksList(stocks, { key: 'rs', dir: 'asc' }, '1D', snapshot.sectorByName, snapshot.turnoverRankMap);
    assert.deepEqual(rsAsc.map((s) => s.symbol), ['LAG', 'WIN', 'ETF']);

    const secAsc = sortStocksList(stocks, { key: 'sector', dir: 'asc' }, '1D', snapshot.sectorByName, snapshot.turnoverRankMap);
    assert.equal(secAsc[secAsc.length - 1].symbol, 'ETF');
});

test('buildMarketSnapshot unifies weighted sector averages, lookup map, breadth, and turnover rank', () => {
    const stocks = [
        makeStock({ symbol: 'A', price: 100, chg1d: 0.1, bal: 100, mcap: 300, sector: 'Semis' }),
        makeStock({ symbol: 'B', price: 100, chg1d: 0.0, bal: 500, mcap: 100, sector: 'Semis' }),
        makeStock({ symbol: 'C', price: 100, chg1d: -0.05, bal: 300, mcap: 200, sector: 'Retail' }),
        makeStock({ symbol: 'D', price: 10, chg1d: -0.07, bal: 50, mcap: 50, sector: null }),
        makeStock({ symbol: 'E', price: 10, chg1d: 0.00004, bal: 40, mcap: 50, sector: null }),
        makeStock({ symbol: 'F', price: 10, chg1d: 0.02, bal: 20, mcap: 50, sector: null }),
    ];
    const snapshot = buildMarketSnapshot(stocks, '1D');

    assert.equal(snapshot.timeRangeKey, '1D');
    assert.equal(snapshot.sectors.length, 2);
    assert.equal(snapshot.sectors[0].name, 'Semis');
    assert.ok(Math.abs(snapshot.sectors[0].avgChange - 0.075) < 1e-9);
    assert.equal(snapshot.sectorByName.get('Retail').stocks.length, 1);
    assert.ok(Math.abs(snapshot.maxAbsSectorChange - 0.075) < 1e-9);

    assert.equal(snapshot.turnoverRankMap.get('ST/US/B'), 1);
    assert.equal(snapshot.turnoverRankMap.get('ST/US/C'), 2);
    assert.equal(snapshot.turnoverRankMap.get('ST/US/A'), 3);

    assert.equal(snapshot.breadth.down, 2);
    assert.equal(snapshot.breadth.flat, 2);
    assert.equal(snapshot.breadth.up, 2);
    assert.equal(snapshot.breadth.total, 6);
    assert.equal(snapshot.breadth.distribution[0], 1);
    assert.equal(snapshot.breadth.distribution[2], 1);
    assert.equal(snapshot.breadth.distribution[4], 2);
    assert.equal(snapshot.breadth.distribution[5], 1);
    assert.equal(snapshot.breadth.distribution[8], 1);
    assert.equal(snapshot.breadth.distribution.reduce((a, b) => a + b, 0), snapshot.breadth.total);
});

test('compute52WeekPosition clamps 0..100, returns 0 on flat range, and null on missing inputs', () => {
    assert.equal(compute52WeekPosition(150, 100, 200), 50);
    assert.equal(compute52WeekPosition(80, 100, 200), 0);
    assert.equal(compute52WeekPosition(240, 100, 200), 100);
    assert.equal(compute52WeekPosition(100, 100, 100), 0);
    assert.equal(compute52WeekPosition(null, 100, 200), null);
    assert.equal(compute52WeekPosition(150, undefined, 200), null);
    assert.equal(compute52WeekPosition(150, 100, NaN), null);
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

test('searchStocksList prioritizes exact tickers T and C above 25 higher-turnover substring matches', () => {
    const usNoiseT = Array.from({ length: 25 }, (_, i) =>
        makeStock({ symbol: `TS${i}`, name: `Tech Stock ${i}`, bal: 1000 - i })
    );
    const usNoiseC = Array.from({ length: 25 }, (_, i) =>
        makeStock({ symbol: `CR${i}`, name: `Core Stock ${i}`, bal: 1000 - i })
    );
    const exactT = makeStock({ symbol: 'T', name: 'AT&T', bal: 10 });
    const exactC = makeStock({ symbol: 'C', name: 'Citigroup', bal: 10 });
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
    const tencent = makeStock({ symbol: '00700', name: '騰訊控股', market: 'HK', sector: '互聯網' });
    const hkOther = makeStock({ symbol: '01700', name: '某公司', market: 'HK', sector: '金融' });
    const hkPrefix = makeStock({ symbol: '00708', name: '恒大汽車', market: 'HK', sector: '汽車' });
    const nvda = makeStock({ symbol: 'NVDA', name: '英偉達', market: 'US', sector: '半導體' });
    const allStocksData = { US: [nvda], HK: [hkOther, hkPrefix, tencent] };

    const res700 = searchStocksList({ allStocksData, query: '700', currentMarket: 'US' });
    assert.equal(res700.items[0].symbol, '00700');

    const resUsQuery = searchStocksList({ allStocksData, query: 'us', currentMarket: 'US' });
    assert.equal(resUsQuery.total, 0);

    const resExactCode = searchStocksList({ allStocksData, query: 'nvda.us', currentMarket: 'US' });
    assert.equal(resExactCode.items[0].symbol, 'NVDA');
});

test('searchStocksList ranks prefix > substring > sector and respects empty-query scope', () => {
    const secOnly = makeStock({ symbol: 'AVGO', name: '博通', sector: '半導體廠商' });
    const subOnly = makeStock({ symbol: 'X半導', name: '某某半導體', sector: '電子' });
    const prefixStock = makeStock({ symbol: 'SM', name: '半導體龍頭', sector: '科技' });
    const hkTop = makeStock({ symbol: '00700', name: '騰訊控股', market: 'HK' });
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
    assert.equal(formatDisplaySymbol({ symbol: '700', counterId: 'ST/HK/700' }), '00700');
    assert.equal(formatCode('ST/HK/700'), '00700.HK');
    assert.equal(formatCode('ST/US/MU'), 'MU.US');
});

test('searchStocksList and sortStocksList handle unpadded HK numeric codes accurately', () => {
    const hsbc = makeStock({ symbol: '5', name: '匯豐控股', market: 'HK', bal: 100 });
    const tencent = makeStock({ symbol: '700', name: '騰訊控股', market: 'HK', bal: 500 });
    const meituan = makeStock({ symbol: '3690', name: '美團-W', market: 'HK', bal: 400 });
    const tracker = makeStock({ symbol: '2800', name: '盈富基金', market: 'HK', bal: 300 });
    const baiyun = makeStock({ symbol: '100', name: '白馬戶外媒體', market: 'HK', bal: 50 });

    const allStocksData = { US: [], HK: [tencent, meituan, tracker, hsbc, baiyun] };
    assert.equal(searchStocksList({ allStocksData, query: '007', currentMarket: 'HK' }).items[0].symbol, '700');
    assert.equal(searchStocksList({ allStocksData, query: '00700', currentMarket: 'HK' }).items[0].symbol, '700');
    assert.equal(searchStocksList({ allStocksData, query: '700', currentMarket: 'HK' }).items[0].symbol, '700');
    assert.equal(searchStocksList({ allStocksData, query: '00005', currentMarket: 'HK' }).items[0].symbol, '5');
    assert.equal(searchStocksList({ allStocksData, query: '5', currentMarket: 'HK' }).items[0].symbol, '5');

    const stocks = [tencent, meituan, tracker, hsbc, baiyun];
    const snapshot = buildMarketSnapshot(stocks, '1D');
    const sorted = sortStocksList(stocks, { key: 'symbol', dir: 'asc' }, '1D', snapshot.sectorByName, snapshot.turnoverRankMap);
    assert.deepEqual(sorted.map((s) => s.symbol), ['5', '100', '700', '2800', '3690']);
});
