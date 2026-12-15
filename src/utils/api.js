import {
    API,
    CACHE_TTL_MS,
    FEAR_GREED_DIRECT_URL,
    MARKETS,
    RANK_API_PAGE_SIZE,
    buildMarketRankPath,
} from './constants.js';

export const getCacheKey = (mkt, lang) => `stockdata_${mkt}_${lang}_${MARKETS[mkt]?.limit || RANK_API_PAGE_SIZE}`;
export const getFGCacheKey = () => 'stockdata_feargreed';

export const readCache = (key) => {
    try {
        const raw = localStorage.getItem(key);
        if (!raw) return null;
        const { ts, data } = JSON.parse(raw);
        if (Date.now() - ts > CACHE_TTL_MS) return null;
        return data;
    } catch {
        return null;
    }
};

export const writeCache = (key, data) => {
    try {
        localStorage.setItem(key, JSON.stringify({ ts: Date.now(), data }));
    } catch (e) {
        console.warn('writeCache failed:', e);
    }
};

// 解析圖表數據 - 返回 { points, baseline }
export const parseChartData = (data, timeRange) => {
    try {
        if (!data) return { points: [], baseline: null };

        if (timeRange === '1D') {
            const ts = data?.timeshares?.find((t) => String(t.trade_session) === '0')
                || data?.timeshares?.[0];
            if (!ts?.minutes?.length) return { points: [], baseline: null };

            const baseline = parseFloat(ts.pre_close ?? data.base_price);
            const points = ts.minutes
                .map((m) => ({
                    time: parseInt(m.timestamp, 10),
                    value: parseFloat(m.price),
                }))
                .filter((d) => !isNaN(d.time) && !isNaN(d.value));

            return { points, baseline };
        }

        if (timeRange === '5D') {
            const sessions = (data?.timeshares || [])
                .filter((s) => s?.minutes?.length > 0)
                .sort((a, b) => (a.date || 0) - (b.date || 0))
                .slice(-5);

            if (!sessions.length) return { points: [], baseline: null };

            const baseline = parseFloat(sessions[0].pre_close ?? data.base_price);
            const points = [];

            sessions.forEach((day) => {
                if (Array.isArray(day?.minutes)) {
                    day.minutes.forEach((m) => {
                        const time = parseInt(m.timestamp, 10);
                        const value = parseFloat(m.price);
                        if (!isNaN(time) && !isNaN(value)) {
                            points.push({ time, value });
                        }
                    });
                }
            });

            return { points, baseline };
        }

        const klines = data?.klines;
        if (!Array.isArray(klines) || klines.length < 2) {
            return { points: [], baseline: null };
        }

        const baseline = parseFloat(klines[0].close);
        const points = [];
        for (let i = 1; i < klines.length; i++) {
            const k = klines[i];
            const time = parseInt(k.timestamp, 10);
            const value = parseFloat(k.close);
            if (!isNaN(time) && !isNaN(value)) {
                points.push({ time, value });
            }
        }

        return { points, baseline };
    } catch (e) {
        console.error('parseChartData error:', e);
        return { points: [], baseline: null };
    }
};

export const calcChange = (points, baseline) => {
    if (points.length > 0 && baseline != null && baseline !== 0) {
        return (points[points.length - 1].value - baseline) / baseline;
    }
    return 0;
};

export const calculateDerivedFields = (data) => {
    const {
        last_done,
        prev_close,
        total_shares,
        circulating_shares,
        amount,
        high,
        low,
        eps_ttm,
        eps_forecast,
        eps,
        bps,
    } = data;

    const change = last_done - prev_close;
    const changePercent = prev_close > 0 ? (change / prev_close) * 100 : 0;
    const marketCap = last_done * total_shares;
    const turnoverRate = circulating_shares > 0 ? (amount / circulating_shares) * 100 : 0;
    const amplitude = prev_close > 0 ? ((high - low) / prev_close) * 100 : 0;

    const peTtm = eps_ttm && eps_ttm > 0 ? last_done / eps_ttm : null;
    const peDynamic = eps_forecast && eps_forecast > 0 ? last_done / eps_forecast : null;
    const peStatic = eps && eps > 0 ? last_done / eps : null;
    const pbRatio = bps && bps > 0 ? last_done / bps : null;

    return {
        ...data,
        change,
        changePercent,
        marketCap,
        turnoverRate,
        amplitude,
        peTtm,
        peDynamic,
        peStatic,
        pbRatio,
    };
};

export const parseDetailData = (raw) => {
    if (!raw) return null;
    const baseData = {
        ...raw,
        last_done: parseFloat(raw.last_done),
        prev_close: parseFloat(raw.prev_close),
        open: parseFloat(raw.open),
        high: parseFloat(raw.high),
        low: parseFloat(raw.low),
        amount: parseFloat(raw.amount),
        balance: parseFloat(raw.balance),
        volume_rate: parseFloat(raw.volume_rate),
        year_high: parseFloat(raw.year_high),
        year_low: parseFloat(raw.year_low),
        total_shares: parseFloat(raw.total_shares),
        circulating_shares: parseFloat(raw.circulating_shares),
        bps: parseFloat(raw.bps),
        eps: parseFloat(raw.eps),
        eps_ttm: parseFloat(raw.eps_ttm),
        eps_forecast: parseFloat(raw.eps_forecast),
        dividend_yield: parseFloat(raw.dividend_yield),
        dps_rate: parseFloat(raw.dps_rate),
        unit: parseInt(raw.unit, 10),
    };
    return calculateDerivedFields(baseData);
};

export const parseFearGreedCSV = (csvText) => {
    if (!csvText || typeof csvText !== 'string') return null;
    const lines = csvText.trim().split(/\r?\n/);
    if (lines.length < 2) return null;

    const header = lines[0].toLowerCase();
    if (!header.includes('date') || !header.includes('fear greed')) {
        return null;
    }

    const dateMap = new Map();
    for (let i = 1; i < lines.length; i++) {
        const line = lines[i].trim();
        if (!line) continue;
        const parts = line.split(',');
        if (parts.length < 2) continue;

        const date = parts[0].trim();
        const score = parseFloat(parts[1]);
        const rating = (parts[2] || '').trim();
        if (!date || isNaN(score)) continue;

        dateMap.set(date, {
            date,
            now: score,
            rating: rating || 'neutral',
        });
    }

    if (dateMap.size === 0) return null;

    const items = Array.from(dateMap.values()).sort((a, b) => a.date.localeCompare(b.date));
    const latestIndex = items.length - 1;
    const latest = items[latestIndex];
    const prevItem = latestIndex > 0 ? items[latestIndex - 1] : latest;
    latest.previous_close = prevItem.now;

    const latestDateMs = new Date(`${latest.date}T00:00:00Z`).getTime();
    const MS_PER_DAY = 24 * 60 * 60 * 1000;

    const findLookback = (daysAgo) => {
        const targetMs = latestDateMs - daysAgo * MS_PER_DAY;
        for (let i = latestIndex - 1; i >= 0; i--) {
            const itemMs = new Date(`${items[i].date}T00:00:00Z`).getTime();
            if (itemMs <= targetMs) return items[i].now;
        }
        return items[0].now;
    };

    latest.one_week_ago = findLookback(7);
    latest.one_month_ago = findLookback(30);

    return items;
};

export const fetchFearGreedData = async () => {
    const proxyUrl = API.feargreed('/datasets/cnn_fear_greed.csv');
    const fallbackUrl = FEAR_GREED_DIRECT_URL;

    const tryFetchAndParse = async (url, timeoutMs = 5000) => {
        const res = await fetch(url, {
            signal: AbortSignal.timeout(timeoutMs),
            cache: 'no-store',
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const text = await res.text();
        const data = parseFearGreedCSV(text);
        if (!data || data.length === 0) throw new Error('Empty parsed data');
        return data;
    };

    try {
        return await tryFetchAndParse(proxyUrl, 4000);
    } catch (e) {
        console.warn('[FearGreed] Proxy fetch failed, falling back to direct URL...', e.message);
    }

    try {
        return await tryFetchAndParse(fallbackUrl, 6000);
    } catch (e) {
        console.error('[FearGreed] Direct fallback fetch error:', e);
        return null;
    }
};

// 依分頁順序合併排行結果，使用 counter_id/code/symbol 去重（防盤中換名次跨頁重複）
export const mergeMarketRankPages = (pages, maxCount = Infinity) => {
    const seen = new Set();
    const merged = [];
    for (const page of pages || []) {
        if (!Array.isArray(page)) continue;
        for (const stock of page) {
            if (!stock) continue;
            const id = stock.counter_id || stock.code || stock.symbol;
            if (id) {
                if (seen.has(id)) continue;
                seen.add(id);
            }
            merged.push(stock);
            if (merged.length >= maxCount) return merged;
        }
    }
    return merged;
};

/**
 * 並行分頁抓取市場排行（上游每次上限 300 筆：美股 3 頁共 900 檔、港股 1 頁 300 檔）
 */
export const fetchMarketStocks = async (marketId, language, { fetchImpl = fetch } = {}) => {
    const cfg = MARKETS[marketId];
    if (!cfg) throw new Error(`Unknown market: ${marketId}`);

    const totalLimit = cfg.limit || RANK_API_PAGE_SIZE;
    const offsets = [];
    for (let offset = 0; offset < totalLimit; offset += RANK_API_PAGE_SIZE) {
        offsets.push(offset);
    }

    const ts = Date.now();
    const settled = await Promise.allSettled(
        offsets.map(async (offset) => {
            const pageLimit = Math.min(RANK_API_PAGE_SIZE, totalLimit - offset);
            const path = `${buildMarketRankPath(marketId, offset, pageLimit)}&_t=${ts}&locale=${language}`;
            const res = await fetchImpl(API.lbkrs(path), { cache: 'no-store' });
            if (!res.ok) throw new Error(`HTTP error! status: ${res.status}`);
            const json = await res.json();
            if (!json?.data || !Array.isArray(json.data.list)) {
                throw new Error('Invalid API response structure');
            }
            return json.data.list;
        })
    );

    const pages = [];
    let firstError = null;
    for (const item of settled) {
        if (item.status === 'fulfilled') {
            pages.push(item.value);
        } else if (!firstError) {
            firstError = item.reason;
        }
    }

    if (pages.length === 0) {
        throw firstError || new Error('Failed to fetch market stocks');
    }

    return mergeMarketRankPages(pages, totalLimit);
};
