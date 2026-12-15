import { TIME_RANGES, FG_RANGES } from './constants.js';

export const formatPercent = (raw) => {
    if (raw === undefined || raw === null || raw === '-') return '-';
    const num = parseFloat(raw);
    if (isNaN(num)) return '-';
    const val = num * 100;
    const sign = val > 0 ? '+' : '';
    return `${sign}${val.toFixed(2)}%`;
};

export const formatNumber = (raw, decimals = 2) => {
    if (raw === undefined || raw === null || raw === '-') return '-';
    const num = parseFloat(raw);
    if (isNaN(num)) return '-';
    return num.toFixed(decimals);
};

export const formatLargeNumber = (num) => {
    if (num == null || num === '-' || isNaN(num)) return '-';
    const parsed = parseFloat(num);
    const absNum = Math.abs(parsed);
    if (absNum >= 1e12) return `${(parsed / 1e12).toFixed(2)} 萬億`;
    if (absNum >= 1e8) return `${(parsed / 1e8).toFixed(2)} 億`;
    if (absNum >= 1e4) return `${(parsed / 1e4).toFixed(2)} 萬`;
    return parsed.toFixed(2);
};

// 純顯示格式化港股 5 位數補零代碼（不動底層 symbol/counterId）
export const formatDisplaySymbol = (stockOrSymbol, market) => {
    const isObj = stockOrSymbol !== null && typeof stockOrSymbol === 'object';
    if (isObj && !market && stockOrSymbol.displaySymbol) {
        return String(stockOrSymbol.displaySymbol);
    }
    const raw = isObj
        ? String(stockOrSymbol.symbol || stockOrSymbol.code || '').trim()
        : String(stockOrSymbol ?? '').trim();
    if (!raw) return '';
    const resolvedMarket = market || (
        isObj
            ? (stockOrSymbol.market || ((stockOrSymbol.counterId || stockOrSymbol.counter_id)?.includes('/HK/') ? 'HK' : undefined))
            : undefined
    );
    if (resolvedMarket === 'HK' && /^\d+$/.test(raw) && raw.length < 5) {
        return raw.padStart(5, '0');
    }
    return raw;
};

/**
 * 計算現價在 52 週高低點間的位置百分比（0–100；平盤 yearHigh === yearLow 回傳 0；缺值回傳 null）
 */
export const compute52WeekPosition = (price, yearLow, yearHigh) => {
    if (!Number.isFinite(price) || !Number.isFinite(yearLow) || !Number.isFinite(yearHigh)) {
        return null;
    }
    if (yearHigh === yearLow) return 0;
    return Math.max(0, Math.min(100, Math.round(((price - yearLow) / (yearHigh - yearLow)) * 100)));
};

export const formatCode = (counterId) => {
    if (!counterId) return '-';
    const parts = counterId.split('/');
    if (parts.length === 3) {
        return `${formatDisplaySymbol(parts[2], parts[1])}.${parts[1]}`;
    }
    return counterId;
};

export const getVolRateColor = (rate) => {
    const num = parseFloat(rate);
    if (isNaN(num)) return 'text-gray-400 dark:text-gray-500';
    if (num < 0.8) return 'text-gray-400 dark:text-gray-500';
    if (num < 1.2) return 'text-gray-600 dark:text-gray-300';
    if (num < 2.0) return 'text-yellow-600 dark:text-yellow-400';
    if (num < 5.0) return 'text-orange-600 dark:text-orange-400';
    return 'text-red-600 dark:text-red-400';
};

export const getPEColor = (pe) => {
    const num = parseFloat(pe);
    if (isNaN(num) || num < 0) return 'text-gray-400 dark:text-gray-500';
    if (num < 15) return 'text-emerald-600 dark:text-emerald-400';
    if (num < 30) return 'text-amber-600 dark:text-amber-400';
    if (num < 60) return 'text-orange-600 dark:text-orange-400';
    return 'text-rose-600 dark:text-rose-400';
};

export const getQuoteHex = (colorScheme = 'green-up') => (
    colorScheme === 'red-up'
        ? { up: '#F03A55', down: '#06A870', neutral: '#646F85' }
        : { up: '#06A870', down: '#F03A55', neutral: '#646F85' }
);

export const getHeatTileStyle = (change, colorScheme = 'green-up', darkMode = true) => {
    const pct = (change || 0) * 100;
    const isUp = pct > 0.05;
    const isDown = pct < -0.05;
    const upIsGreen = colorScheme !== 'red-up';

    const greenPalette = darkMode
        ? ['#134E3A', '#11694B', '#0D8A5F', '#06A870']
        : ['#DCFCE7', '#86EFAC', '#22C55E', '#15803D'];
    const redPalette = darkMode
        ? ['#5C1D28', '#7F1D2E', '#B3263E', '#E12D4B']
        : ['#FFE4E6', '#FDA4AF', '#F43F5E', '#BE123C'];

    if (!isUp && !isDown) {
        return {
            bg: darkMode ? '#1F2937' : '#E5E7EB',
            text: darkMode ? '#E5E7EB' : '#1F2937',
        };
    }

    const absPct = Math.abs(pct);
    const tier = absPct >= 5 ? 3 : absPct >= 2.5 ? 2 : absPct >= 1 ? 1 : 0;
    const palette = isUp === upIsGreen ? greenPalette : redPalette;

    return {
        bg: palette[tier],
        text: darkMode ? '#F9FAFB' : (tier >= 2 ? '#FFFFFF' : '#111827'),
    };
};

export const getGaugeColor = (pct) => {
    const p = Math.max(0, Math.min(100, pct));
    if (p <= 50) {
        const t = p / 50;
        return `hsl(${Math.round(t * 45)}, ${Math.round(80 + t * 10)}%, ${Math.round(50 + t * 8)}%)`;
    }
    const t = (p - 50) / 50;
    return `hsl(${Math.round(45 + t * 95)}, ${Math.round(90 - t * 20)}%, ${Math.round(58 - t * 16)}%)`;
};

export const getFGStatus = (val) => {
    const num = Math.round(val ?? 50);
    return FG_RANGES.find((r) => num >= r.min && num <= r.max) || FG_RANGES[2];
};

const AVATAR_PALETTE = [
    '#2563EB', '#0284C7', '#0D9488', '#059669', '#D97706',
    '#EA580C', '#DC2626', '#E11D48', '#7C3AED', '#4F46E5',
];

export const getTickerColor = (symbol = '') => {
    let hash = 0;
    for (let i = 0; i < symbol.length; i++) {
        hash = ((hash << 5) - hash + symbol.charCodeAt(i)) | 0;
    }
    return AVATAR_PALETTE[Math.abs(hash) % AVATAR_PALETTE.length];
};

const getStockId = (stock) => stock?.id || stock?.counterId || stock?.counter_id || stock?.code || stock?.symbol || '';

// 計算各板塊市值加權平均漲跌幅
const computeProcessedSectors = (stocks, timeRangeKey) => {
    if (!stocks?.length) return [];
    const groups = {};

    stocks.forEach((stock) => {
        const sectorName = stock?.sector;
        if (!sectorName) return;

        if (!groups[sectorName]) {
            groups[sectorName] = {
                name: sectorName,
                stocks: [],
                weightedChgs: {},
                totalMcap: 0,
                totalTurnover: 0,
            };
            TIME_RANGES.forEach((r) => { groups[sectorName].weightedChgs[r.key] = 0; });
        }

        const mcap = stock.marketCap;
        if (typeof mcap !== 'number' || !Number.isFinite(mcap) || mcap <= 0) return;
        const bal = Number.isFinite(stock.turnover) ? stock.turnover : 0;

        groups[sectorName].stocks.push(stock);
        groups[sectorName].totalMcap += mcap;
        groups[sectorName].totalTurnover += bal;

        TIME_RANGES.forEach((r) => {
            const val = stock.returns?.[r.key];
            if (typeof val === 'number' && Number.isFinite(val)) {
                groups[sectorName].weightedChgs[r.key] += val * mcap;
            }
        });
    });

    return Object.values(groups)
        .map((group) => {
            const changes = {};
            TIME_RANGES.forEach((r) => {
                changes[r.key] = group.totalMcap > 0 ? group.weightedChgs[r.key] / group.totalMcap : 0;
            });
            return {
                name: group.name,
                stocks: group.stocks,
                changes,
                avgChange: changes[timeRangeKey] ?? 0,
                totalMcap: group.totalMcap,
                totalTurnover: group.totalTurnover,
                topStocks: [...group.stocks]
                    .sort((a, b) => (b.marketCap ?? 0) - (a.marketCap ?? 0))
                    .slice(0, 3),
            };
        })
        .sort((a, b) => b.avgChange - a.avgChange);
};

// 計算市場寬度與 9 級距分佈（嚴格互斥：跌 0~3、平 4、漲 5~8，total = up + flat + down）
const computeBreadthStats = (stocks, timeRangeKey) => {
    const THRESHOLDS = { FLAT: 0.01, LEVEL_3: 3, LEVEL_5: 5, LEVEL_7: 7 };
    let up = 0;
    let down = 0;
    let flat = 0;
    const distribution = new Array(9).fill(0);

    (stocks || []).forEach((stock) => {
        const val = stock?.returns?.[timeRangeKey];
        if (typeof val !== 'number' || !Number.isFinite(val)) return;
        const pct = val * 100;
        const absPct = Math.abs(pct);

        if (absPct < THRESHOLDS.FLAT) {
            flat++;
            distribution[4]++;
        } else if (pct < 0) {
            down++;
            if (pct <= -THRESHOLDS.LEVEL_7) distribution[0]++;
            else if (pct < -THRESHOLDS.LEVEL_5) distribution[1]++;
            else if (pct < -THRESHOLDS.LEVEL_3) distribution[2]++;
            else distribution[3]++;
        } else {
            up++;
            if (pct < THRESHOLDS.LEVEL_3) distribution[5]++;
            else if (pct < THRESHOLDS.LEVEL_5) distribution[6]++;
            else if (pct < THRESHOLDS.LEVEL_7) distribution[7]++;
            else distribution[8]++;
        }
    });

    return { up, down, flat, total: up + flat + down, distribution };
};

// Squarified Treemap 演算法（輸出 0~100 百分比座標）
export const computeTreemapLayout = (items, width = 100, height = 100) => {
    if (!items?.length) return [];
    const sorted = [...items]
        .filter((item) => item.value > 0)
        .sort((a, b) => b.value - a.value);
    const totalVal = sorted.reduce((sum, item) => sum + item.value, 0);
    if (totalVal <= 0) return [];

    const totalArea = width * height;
    const normalized = sorted.map((item) => ({
        ...item,
        area: (item.value / totalVal) * totalArea,
    }));

    const result = [];

    const worstAspect = (row, sideLength) => {
        if (!row.length || sideLength <= 0) return Infinity;
        const sum = row.reduce((s, r) => s + r.area, 0);
        const maxArea = Math.max(...row.map((r) => r.area));
        const minArea = Math.min(...row.map((r) => r.area));
        const s2 = sideLength * sideLength;
        return Math.max((s2 * maxArea) / (sum * sum), (sum * sum) / (s2 * minArea));
    };

    const layoutRow = (row, x, y, w, h) => {
        const sum = row.reduce((s, r) => s + r.area, 0);
        if (w >= h) {
            const rowW = sum / h;
            let curY = y;
            row.forEach((item) => {
                const itemH = item.area / rowW;
                result.push({ ...item, x, y: curY, w: rowW, h: itemH });
                curY += itemH;
            });
            return { x: x + rowW, y, w: w - rowW, h };
        }
        const rowH = sum / w;
        let curX = x;
        row.forEach((item) => {
            const itemW = item.area / rowH;
            result.push({ ...item, x: curX, y, w: itemW, h: rowH });
            curX += itemW;
        });
        return { x, y: y + rowH, w, h: h - rowH };
    };

    let rect = { x: 0, y: 0, w: width, h: height };
    let currentRow = [];

    for (let i = 0; i < normalized.length; i++) {
        const item = normalized[i];
        const side = Math.min(rect.w, rect.h);
        if (currentRow.length === 0) {
            currentRow.push(item);
        } else {
            const nextRow = [...currentRow, item];
            if (worstAspect(nextRow, side) <= worstAspect(currentRow, side)) {
                currentRow = nextRow;
            } else {
                rect = layoutRow(currentRow, rect.x, rect.y, rect.w, rect.h);
                currentRow = [item];
            }
        }
    }
    if (currentRow.length > 0) {
        layoutRow(currentRow, rect.x, rect.y, rect.w, rect.h);
    }

    return result;
};

// 固定成交額原始排名對照表
const computeTurnoverRankMap = (stocks) => {
    const ranked = [...(stocks || [])].sort((a, b) => {
        const ba = typeof a?.turnover === 'number' && Number.isFinite(a.turnover) ? a.turnover : -Infinity;
        const bb = typeof b?.turnover === 'number' && Number.isFinite(b.turnover) ? b.turnover : -Infinity;
        return bb - ba;
    });
    const map = new Map();
    ranked.forEach((s, i) => map.set(getStockId(s), i + 1));
    return map;
};

/**
 * 單一市場快照（Market Snapshot）：一次產出板塊排行、板塊查表、市場寬度與成交額基準排名
 */
export const buildMarketSnapshot = (stocks, timeRangeKey = '1D') => {
    const sectors = computeProcessedSectors(stocks, timeRangeKey);
    const sectorByName = new Map();
    sectors.forEach((s) => sectorByName.set(s.name, s));
    const maxAbsSectorChange = sectors.length
        ? Math.max(0.005, ...sectors.map((s) => Math.abs(s.avgChange)))
        : 0.01;

    return {
        timeRangeKey,
        sectors,
        sectorByName,
        maxAbsSectorChange,
        breadth: computeBreadthStats(stocks, timeRangeKey),
        turnoverRankMap: computeTurnoverRankMap(stocks),
    };
};

// 成交排行三態排序（安全處理 0 值、空值沉底、PE 正數低估值優先）
export const sortStocksList = (stocks, tableSort, timeRangeKey, sectorByName, turnoverRankMap) => {
    const activeKey = tableSort?.key !== null && tableSort?.key !== undefined && tableSort?.key !== ''
        ? tableSort.key
        : 'turnover';
    const activeDir = tableSort?.key !== null && tableSort?.key !== undefined && tableSort?.key !== ''
        ? tableSort.dir
        : 'desc';

    const getNumericValue = (stock, key) => {
        if (key === 'change') {
            const v = stock?.returns?.[timeRangeKey];
            return typeof v === 'number' && Number.isFinite(v) ? v : null;
        }
        if (key === 'rs') {
            if (!stock?.sector) return null;
            const chg = stock?.returns?.[timeRangeKey];
            if (typeof chg !== 'number' || !Number.isFinite(chg)) return null;
            return chg - (sectorByName?.get(stock.sector)?.avgChange ?? 0);
        }
        if (key === 'sector') {
            if (!stock?.sector) return null;
            const secVal = sectorByName?.get(stock.sector)?.avgChange;
            return typeof secVal === 'number' && Number.isFinite(secVal) ? secVal : null;
        }
        const v = stock?.[key];
        return typeof v === 'number' && Number.isFinite(v) ? v : null;
    };

    return [...(stocks || [])].sort((a, b) => {
        const tieBreak = (turnoverRankMap?.get(getStockId(a)) ?? 0) - (turnoverRankMap?.get(getStockId(b)) ?? 0);

        if (activeKey === 'symbol') {
            const symA = formatDisplaySymbol(a);
            const symB = formatDisplaySymbol(b);
            const cmp = symA.localeCompare(symB);
            return cmp !== 0 ? (activeDir === 'asc' ? cmp : -cmp) : tieBreak;
        }

        const va = getNumericValue(a, activeKey);
        const vb = getNumericValue(b, activeKey);

        if (va === null && vb === null) return tieBreak;
        if (va === null) return 1;
        if (vb === null) return -1;

        if (activeKey === 'peTtm' && activeDir === 'asc') {
            const aPos = va > 0;
            const bPos = vb > 0;
            if (aPos !== bPos) return aPos ? -1 : 1;
            if (aPos && bPos) return va !== vb ? va - vb : tieBreak;
            return va !== vb ? vb - va : tieBreak;
        }

        if (va === vb) return tieBreak;
        return activeDir === 'asc' ? va - vb : vb - va;
    });
};

// 跨市場股票搜尋：依完全匹配 > 前綴 > 包含 > 行業分級排序，避免高成交額子字串擠掉精確代碼（如 T、C）
export const searchStocksList = ({
    allStocksData,
    query = '',
    scope = 'ALL',
    currentMarket = 'US',
    limit = 30,
}) => {
    const tagMarket = (arr, mkt) => (arr || []).map((s, idx) => ({ ...s, _market: mkt, _rank: idx }));
    const usList = tagMarket(allStocksData?.US, 'US');
    const hkList = tagMarket(allStocksData?.HK, 'HK');

    const pool = scope === 'US'
        ? usList
        : scope === 'HK'
            ? hkList
            : [...usList, ...hkList];

    const q = String(query || '').trim().toLowerCase();
    if (!q) {
        if (scope === 'US' || scope === 'HK') {
            const items = pool.slice(0, 10);
            return { items, total: pool.length };
        }
        const curList = currentMarket === 'HK' ? hkList : usList;
        const base = curList.length ? curList : pool;
        const items = base.slice(0, 10);
        return { items, total: base.length };
    }

    const isDigits = /^\d+$/.test(q);
    const qNoZero = isDigits ? (q.replace(/^0+/, '') || '0') : '';

    const scored = [];
    for (let i = 0; i < pool.length; i++) {
        const s = pool[i];
        const sym = String(s?.symbol || '').trim().toLowerCase();
        const displaySym = String(s?.displaySymbol || formatDisplaySymbol(s, s._market)).trim().toLowerCase();
        const name = String(s?.name || '').trim().toLowerCase();
        const sec = String(s?.sector || '').trim().toLowerCase();
        const cid = s?.counterId || s?.counter_id || '';
        const codeFull = cid ? formatCode(cid).toLowerCase() : '';

        const symDigits = /^\d+$/.test(sym);
        const symNoZero = symDigits ? (sym.replace(/^0+/, '') || '0') : '';

        let score = 0;
        if (
            sym === q ||
            displaySym === q ||
            (codeFull && codeFull === q) ||
            (isDigits && symDigits && symNoZero === qNoZero)
        ) {
            score = 1000;
        } else if (name && name === q) {
            score = 800;
        } else if (
            sym.startsWith(q) ||
            displaySym.startsWith(q) ||
            (isDigits && symDigits && symNoZero.startsWith(qNoZero))
        ) {
            score = 600;
        } else if (name.startsWith(q)) {
            score = 450;
        } else if (sym.includes(q) || displaySym.includes(q)) {
            score = 300;
        } else if (name.includes(q)) {
            score = 200;
        } else if (sec && sec.includes(q)) {
            score = 100;
        }

        if (score > 0) {
            scored.push({ stock: s, score });
        }
    }

    scored.sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        const aCur = a.stock._market === currentMarket ? 0 : 1;
        const bCur = b.stock._market === currentMarket ? 0 : 1;
        if (aCur !== bCur) return aCur - bCur;
        return a.stock._rank - b.stock._rank;
    });

    return {
        items: scored.slice(0, limit).map((x) => x.stock),
        total: scored.length,
    };
};
