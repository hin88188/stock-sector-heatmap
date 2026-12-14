import { useState, useEffect, useMemo, useRef, useCallback, memo, forwardRef } from "react";
import { createChart, BaselineSeries, LineSeries, createSeriesMarkers, CrosshairMode, LineStyle } from "lightweight-charts";

// --- Constants & Config ---

const MARKETS = {
    US: {
        id: 'US',
        label: '美股',
        limit: 2000,
        path: '/api/forward/newmarket/revision/rank/pc/list?key=all&market=US&indicators[]=last_done&indicators[]=chg&indicators[]=change&indicators[]=total_amount&indicators[]=total_balance&indicators[]=five_min_chg&indicators[]=turnover_rate&indicators[]=amplitude&indicators[]=volume_rate&indicators[]=depth_rate&indicators[]=pb_ttm&indicators[]=market_cap&indicators[]=five_day_chg&indicators[]=ten_day_chg&indicators[]=twenty_day_chg&indicators[]=this_year_chg&indicators[]=half_year_chg&indicators[]=industry&sort_indicator=total_balance&order=desc&offset=0&limit=2000'
    },
    HK: {
        id: 'HK',
        label: '港股',
        limit: 300,
        path: '/api/forward/newmarket/revision/rank/pc/list?key=all&market=HK&indicators[]=last_done&indicators[]=chg&indicators[]=change&indicators[]=total_amount&indicators[]=total_balance&indicators[]=five_min_chg&indicators[]=turnover_rate&indicators[]=amplitude&indicators[]=volume_rate&indicators[]=depth_rate&indicators[]=pb_ttm&indicators[]=market_cap&indicators[]=five_day_chg&indicators[]=ten_day_chg&indicators[]=twenty_day_chg&indicators[]=this_year_chg&indicators[]=half_year_chg&indicators[]=industry&sort_indicator=total_balance&order=desc&offset=0&limit=300'
    }
};

const LANGUAGES = {
    'zh-HK': { code: 'zh-HK', label: '繁', name: '繁體中文' },
    'zh-CN': { code: 'zh-CN', label: '簡', name: '简体中文' },
    'en': { code: 'en', label: 'Eng', name: 'English' }
};

const DEFAULT_LANGUAGE = 'zh-HK';

const TIME_RANGES = [
    { label: '1D', key: '1', idx: 1 },
    { label: '5D', key: '12', idx: 12 },
    { label: '10D', key: '13', idx: 13 },
    { label: '1M', key: '14', idx: 14 },
    { label: '6M', key: '16', idx: 16 },
    { label: 'YTD', key: '15', idx: 15 }
];

const IND_IDX = {
    PRICE: 0,
    CHG_1D: 1,
    CHANGE: 2, // Unused
    AMOUNT: 3, // Unused
    BALANCE: 4, // Turnover Value
    CHG_5MIN: 5, // Unused
    TURNOVER: 6, // Unused
    AMP: 7, // Unused
    VOL_RATE: 8, // Unused
    DEPTH: 9, // Unused
    PB: 10, // Unused
    MCAP: 11,
    CHG_5D: 12,
    CHG_10D: 13,
    CHG_1M: 14,
    CHG_YTD: 15,
    CHG_6M: 16,
    INDUSTRY: 17
};

// --- API 路徑設定：開發環境由 Vite proxy 處理，正式環境由 Cloudflare Worker 處理 ---
const API = {
    lbkrs: (path) => `/api/lbkrs${path}`,
    feargreed: (path) => `/api/feargreed${path}`,
};

// --- Utilities ---

// 解析圖表數據 - 返回 { points, baseline }
// 參考 MiniTimesharesSparklineWidget.js 的 normalizeData 邏輯
const parseChartData = (data, timeRange) => {
    try {
        if (!data) return { points: [], baseline: null };

        // 1D: timeshares[0].minutes[] 有 timestamp, price
        // baseline = pre_close（昨收價）
        if (timeRange === '1D') {
            const ts = data?.timeshares?.find(t => String(t.trade_session) === '0')
                || data?.timeshares?.[0];
            if (!ts?.minutes?.length) return { points: [], baseline: null };

            const baseline = parseFloat(ts.pre_close ?? data.base_price);
            const points = ts.minutes.map((m, i) => ({
                time: parseInt(m.timestamp, 10),
                value: parseFloat(m.price)
            })).filter(d => !isNaN(d.time) && !isNaN(d.value));

            return { points, baseline };
        }

        // 5D: timeshares[].minutes[] 有 timestamp, price
        // baseline = 第一個交易日的 pre_close
        if (timeRange === '5D') {
            const sessions = (data?.timeshares || [])
                .filter(s => s?.minutes?.length > 0)
                .sort((a, b) => (a.date || 0) - (b.date || 0))
                .slice(-5);

            if (!sessions.length) return { points: [], baseline: null };

            const baseline = parseFloat(sessions[0].pre_close ?? data.base_price);
            const points = [];

            sessions.forEach(day => {
                if (Array.isArray(day?.minutes)) {
                    day.minutes.forEach(m => {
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

        // 1M/3M/6M/1Y: klines[] 有 timestamp, close
        // baseline = 第一筆 close，從第二筆開始繪製
        const klines = data?.klines;
        if (!Array.isArray(klines) || klines.length < 2) {
            return { points: [], baseline: null };
        }

        const baseline = parseFloat(klines[0].close);
        const points = [];

        // 從第二筆開始（第一筆是基準）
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

const formatPercent = (raw) => {
    const num = parseFloat(raw);
    if (isNaN(num)) return '-';
    const val = num * 100;
    const sign = val > 0 ? '+' : '';
    return `${sign}${val.toFixed(2)}%`;
};

const formatNumber = (raw) => {
    const num = parseFloat(raw);
    if (isNaN(num)) return '-';
    return num.toFixed(2);
}

const formatLargeNumber = (num) => {
    if (num == null || isNaN(num)) return '-';
    const absNum = Math.abs(num);
    if (absNum >= 1e12) return (num / 1e12).toFixed(2) + ' 萬億';
    if (absNum >= 1e8) return (num / 1e8).toFixed(2) + ' 億';
    if (absNum >= 1e4) return (num / 1e4).toFixed(2) + ' 萬';
    return num.toFixed(2);
};

const formatCode = (counterId) => {
    if (!counterId) return '-';
    const parts = counterId.split('/');
    if (parts.length === 3) {
        // 港股保持原始代碼格式 (如 00100.HK, 01810.HK)
        // 美股直接使用代碼 (如 NVDA.US)
        return `${parts[2]}.${parts[1]}`;
    }
    return counterId;
};

const getColorClass = (val) => {
    if (!val && val !== 0) return 'text-quote-neutral';
    if (val > 0) return 'text-quote-up';
    if (val < 0) return 'text-quote-down';
    return 'text-quote-neutral';
};

// 解析股票詳情數據
const parseDetailData = (data) => {
    if (!data) return null;

    const raw = data;
    const lastDone = parseFloat(raw.last_done);
    const prevClose = parseFloat(raw.prev_close);

    // 基礎資料映射
    const baseData = {
        ...raw,
        last_done: lastDone,
        prev_close: prevClose,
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

// 計算衍生欄位
const calculateDerivedFields = (data) => {
    const { last_done, prev_close, total_shares, circulating_shares, amount, high, low, eps_ttm, eps_forecast, eps, bps } = data;

    const change = last_done - prev_close;
    const changePercent = (prev_close > 0) ? (change / prev_close) * 100 : 0;
    const marketCap = last_done * total_shares;
    const turnoverRate = (circulating_shares > 0) ? (amount / circulating_shares) * 100 : 0;
    const amplitude = (prev_close > 0) ? ((high - low) / prev_close) * 100 : 0;

    const peTtm = (eps_ttm && eps_ttm > 0) ? last_done / eps_ttm : null;
    const peDynamic = (eps_forecast && eps_forecast > 0) ? last_done / eps_forecast : null;
    const peStatic = (eps && eps > 0) ? last_done / eps : null;
    const pbRatio = (bps && bps > 0) ? last_done / bps : null;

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
        pbRatio
    };
};

const getBgColorClass = (val) => {
    if (val > 0) return 'bg-quote-up';
    if (val < 0) return 'bg-quote-down';
    return 'bg-quote-neutral';
};

// Helper for Pill Background (always white text)
const getBgPillColor = (val) => {
    if (val > 0) return 'bg-quote-up';
    if (val < 0) return 'bg-quote-down';
    return 'bg-quote-neutral';
};

// --- Icons ---
const SunIcon = () => (
    <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="4" /><path d="M12 2v2" /><path d="M12 20v2" /><path d="m4.93 4.93 1.41 1.41" /><path d="m17.66 17.66 1.41 1.41" /><path d="M2 12h2" /><path d="M20 12h2" /><path d="m6.34 17.66-1.41 1.41" /><path d="m19.07 4.93-1.41 1.41" /></svg>
);
const MoonIcon = () => (
    <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" /></svg>
);
const LoaderIcon = () => (
    <svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="animate-spin text-blue-500"><path d="M21 12a9 9 0 1 1-6.219-8.56" /></svg>
);
const ChevronUpIcon = () => (
    <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-green-500"><path d="m18 15-6-6-6 6" /></svg>
);
const ChevronDownIcon = () => (
    <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-red-500"><path d="m6 9 6 6 6-6" /></svg>
);
const PlusIcon = () => (
    <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14" /><path d="M12 5v14" /></svg>
);
const MinusIcon = () => (
    <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14" /></svg>
);
const NavArrowUp = () => (
    <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m18 15-6-6-6 6" /></svg>
);
const NavArrowDown = () => (
    <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m6 9 6 6 6-6" /></svg>
);
const CloseIcon = () => (
    <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M18 6 6 18" /><path d="m6 6 12 12" /></svg>
);
const SettingsIcon = () => (
    <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" /><circle cx="12" cy="12" r="3" /></svg>
);
const RefreshIcon = () => (
    <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8" /><path d="M21 3v5h-5" /><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16" /><path d="M8 16H3v5" /></svg>
);
const SearchIcon = () => (
    <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="8" /><path d="m21 21-4.3-4.3" /></svg>
);

// --- Skeleton Loading Components ---
const Skeleton = ({ className = "", style = {} }) => (
    <div
        className={`animate-pulse bg-gray-200 dark:bg-gray-700 rounded ${className}`}
        style={style}
    />
);

const TurnoverListSkeleton = ({ count = 10 }) => (
    <div className="flex-1 p-4 space-y-3">
        {/* 表頭骨架 */}
        <div className="flex items-center gap-4 pb-2 border-b border-gray-200 dark:border-gray-800">
            <Skeleton className="w-8 h-4" />
            <Skeleton className="flex-1 h-4 max-w-[200px]" />
            <Skeleton className="w-12 h-4" />
            <Skeleton className="w-16 h-4" />
        </div>
        {/* 列表項骨架 */}
        {Array.from({ length: count }).map((_, i) => (
            <div key={i} className="flex items-center gap-4 py-2">
                <Skeleton className="w-8 h-4" />
                <div className="flex items-center gap-2 flex-1">
                    <Skeleton className="w-8 h-8 rounded" />
                    <div className="flex-1 space-y-1">
                        <Skeleton className="w-26 h-4" />
                        <Skeleton className="w-16 h-3" />
                    </div>
                </div>
                <Skeleton className="w-16 h-4" />
                <Skeleton className="w-16 h-4" />
            </div>
        ))}
    </div>
);

const SectorListSkeleton = ({ count = 8 }) => (
    <div className="flex-1 p-4 space-y-2">
        {/* 表頭骨架 */}
        <div className="flex items-center gap-4 pb-2 border-b border-gray-200 dark:border-gray-800">
            <Skeleton className="w-26 h-4" />
            <Skeleton className="w-16 h-4" />
            <Skeleton className="w-16 h-4" />
            <Skeleton className="w-16 h-4" />
        </div>
        {/* 板塊卡片骨架 */}
        {Array.from({ length: count }).map((_, i) => (
            <div key={i} className="flex items-center gap-3 p-2 rounded-lg bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700">
                <Skeleton className="w-8 h-5" />
                <Skeleton className="flex-1 h-5 max-w-[150px]" />
                <Skeleton className="w-16 h-5" />
            </div>
        ))}
    </div>
);

const MarketBreadth = memo(({ up, down, onClick }) => {
    const total = up + down;
    const downPct = total > 0 ? (down / total) * 100 : 0;
    const upPct = total > 0 ? (up / total) * 100 : 0;

    if (total === 0) return null;

    return (
        <button
            onClick={onClick}
            className={`
                flex flex-col gap-1 w-24 sm:w-32 md:w-40 lg:w-48
                bg-gray-50 dark:bg-gray-800 hover:bg-gray-100 dark:hover:bg-gray-700
                rounded-lg border border-gray-200 dark:border-gray-700
                p-1.5 transition-colors duration-200 group
            `}
        >
            <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-red-500 dark:text-red-400">{down}</span>
                <span className="font-bold text-green-500 dark:text-green-400">{up}</span>
            </div>

            <div className="relative h-2 bg-gray-200 dark:bg-gray-800 rounded-full overflow-hidden flex">
                <div className="absolute left-1/2 top-0 bottom-0 border-l border-dashed border-gray-400 dark:border-gray-500 z-10 transform -translate-x-1/2" />
                <div
                    style={{ width: `${downPct}%` }}
                    className="bg-red-500 dark:bg-red-500 h-full transition-all duration-500"
                />
                <div
                    style={{ width: `${upPct}%` }}
                    className="bg-green-500 dark:bg-green-500 h-full transition-all duration-500"
                />
            </div>
        </button>
    );
});

// --- Components ---

const SectorCard = memo(forwardRef(({ name, count, change, maxVal, onClick, isSelected }, ref) => {
    // Normalize width relative to max value of its own group (gainers or losers)
    const widthPercent = maxVal > 0
        ? Math.min(100, (Math.abs(change) / maxVal) * 100)
        : 0;

    return (
        <div
            ref={ref}
            onClick={onClick}
            className={`
                relative flex flex-col justify-center p-1 rounded-lg cursor-pointer transition-all duration-200 overflow-hidden
                ${isSelected
                    ? 'bg-blue-100 dark:bg-blue-900 ring-2 ring-blue-500 shadow-lg transform scale-[1.02]'
                    : 'bg-white dark:bg-gray-800 hover:bg-gray-50 dark:hover:bg-gray-750 shadow-sm border border-gray-200 dark:border-gray-700'}
            `}
        >
            {/* Background Bar */}
            <div
                className={`absolute bottom-0 left-0 top-0 opacity-25 transition-all duration-500 ${getBgColorClass(change)}`}
                style={{ width: `${widthPercent}%` }}
            />

            <div className="flex items-center justify-between z-10 gap-2">
                <div className="flex items-center gap-2 flex-1 min-w-0">
                    <span className="flex-none text-xs text-gray-500 dark:text-gray-400 font-mono bg-gray-100 dark:bg-gray-800/50 px-1.5 rounded">
                        {count}
                    </span>
                    <span className="font-medium text-sm truncate" title={name}>{name}</span>
                </div>
                <span className={`text-sm font-bold text-right font-mono ${getColorClass(change)}`}>
                    {formatPercent(change)}
                </span>
            </div>
        </div>
    );
}));

const StockTable = ({ stocks, timeRangeIdx, className = '' }) => {
    const [sortConfig, setSortConfig] = useState({ key: null, direction: null });

    // Reset sort when sector changes (stocks prop changes)
    useEffect(() => {
        setSortConfig({ key: null, direction: null });
    }, [stocks]);

    if (!stocks || stocks.length === 0) {
        return (
            <div className={`flex flex-col items-center justify-center h-full text-gray-400 ${className}`}>
                <p>請選擇上方板塊以查看詳情</p>
            </div>
        );
    }

    const handleSort = (key) => {
        setSortConfig(current => {
            if (current.key === key) {
                if (current.direction === 'desc') return { key, direction: 'asc' };
                if (current.direction === 'asc') return { key: null, direction: null };
            }
            return { key, direction: 'desc' };
        });
    };

    const getSortIcon = (key) => {
        if (sortConfig.key !== key) return null;
        return sortConfig.direction === 'asc' ? '▲' : '▼';
    };

    // Sort logic
    const sortedStocks = useMemo(() => {
        let sortableStocks = [...stocks];

        if (sortConfig.key !== null) {
            sortableStocks.sort((a, b) => {
                let valA, valB;

                // Handle specific column keys
                if (sortConfig.key === 'symbol') {
                    valA = a.symbol || a.code;
                    valB = b.symbol || b.code;
                    if (valA < valB) return sortConfig.direction === 'asc' ? -1 : 1;
                    if (valA > valB) return sortConfig.direction === 'asc' ? 1 : -1;
                    return 0;
                } else if (sortConfig.key === 'name') {
                    valA = a.name;
                    valB = b.name;
                    if (valA < valB) return sortConfig.direction === 'asc' ? -1 : 1;
                    if (valA > valB) return sortConfig.direction === 'asc' ? 1 : -1;
                    return 0;
                } else {
                    // Numeric columns (indicators)
                    valA = parseFloat(a.indicators[sortConfig.key]) || 0;
                    valB = parseFloat(b.indicators[sortConfig.key]) || 0;
                    return sortConfig.direction === 'asc' ? valA - valB : valB - valA;
                }
            });
        } else {
            // Default sort: Current time range change Descending
            sortableStocks.sort((a, b) => {
                const valA = parseFloat(a.indicators[timeRangeIdx]) || 0;
                const valB = parseFloat(b.indicators[timeRangeIdx]) || 0;
                return valB - valA;
            });
        }
        return sortableStocks;
    }, [stocks, timeRangeIdx, sortConfig]);

    return (
        <div className={`overflow-auto relative overscroll-none pb-6 ${className}`}>
            <table className="w-full text-sm text-left border-collapse">
                <thead className="text-xs text-gray-500 uppercase bg-gray-50 dark:bg-gray-800 dark:text-gray-400 sticky top-0 z-20 shadow-sm cursor-pointer select-none">
                    <tr>
                        <th scope="col" onClick={() => handleSort('symbol')} className="px-3 py-3 sticky left-0 z-30 bg-gray-50 dark:bg-gray-800 border-b dark:border-gray-700 shadow-[2px_0_5px_-2px_rgba(0,0,0,0.1)] w-20 min-w-[5rem] hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors">
                            代號 <span className="text-[10px] ml-0.5">{getSortIcon('symbol')}</span>
                        </th>
                        <th scope="col" onClick={() => handleSort('name')} className="px-3 py-3 sticky left-20 z-30 bg-gray-50 dark:bg-gray-800 border-b dark:border-gray-700 shadow-[2px_0_5px_-2px_rgba(0,0,0,0.1)] w-28 min-w-[7rem] hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors">
                            名稱 <span className="text-[10px] ml-0.5">{getSortIcon('name')}</span>
                        </th>
                        <th scope="col" onClick={() => handleSort(IND_IDX.PRICE)} className="px-3 py-3 whitespace-nowrap border-b dark:border-gray-700 text-right hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors">
                            現價 <span className="text-[10px] ml-0.5">{getSortIcon(IND_IDX.PRICE)}</span>
                        </th>

                        {TIME_RANGES.map(range => (
                            <th
                                key={range.key}
                                scope="col"
                                onClick={() => handleSort(range.idx)}
                                className={`px-3 py-3 whitespace-nowrap border-b dark:border-gray-700 text-right hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors ${range.idx === timeRangeIdx ? 'bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400' : ''}`}
                            >
                                {range.label} <span className="text-[10px] ml-0.5">{getSortIcon(range.idx)}</span>
                            </th>
                        ))}

                        <th scope="col" onClick={() => handleSort(IND_IDX.MCAP)} className="px-3 py-3 whitespace-nowrap border-b dark:border-gray-700 text-right text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors">
                            市值 <span className="text-[10px] ml-0.5">{getSortIcon(IND_IDX.MCAP)}</span>
                        </th>
                        <th scope="col" onClick={() => handleSort(IND_IDX.BALANCE)} className="px-3 py-3 whitespace-nowrap border-b dark:border-gray-700 text-right text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors">
                            成交額 <span className="text-[10px] ml-0.5">{getSortIcon(IND_IDX.BALANCE)}</span>
                        </th>
                    </tr>
                </thead>
                <tbody className="divide-y divide-gray-200 dark:divide-gray-700">                            {sortedStocks.map((stock, idx) => (
                    <tr key={stock.code || idx} className="bg-white dark:bg-gray-900 hover:bg-gray-50 dark:hover:bg-gray-800">
                        <td className="px-3 py-2 font-medium text-gray-900 dark:text-white whitespace-nowrap sticky left-0 z-10 bg-white dark:bg-gray-900 border-r dark:border-gray-800 shadow-[2px_0_5px_-2px_rgba(0,0,0,0.1)] w-20 min-w-[5rem]">
                            {stock.symbol || stock.code}
                        </td>
                        <td className="px-3 py-2 truncate sticky left-20 z-10 bg-white dark:bg-gray-900 border-r dark:border-gray-800 shadow-[2px_0_5px_-2px_rgba(0,0,0,0.1)] w-28 min-w-[7rem] max-w-[7rem]" title={stock.name}>
                            {stock.name}
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap font-mono text-right">
                            {formatNumber(stock.indicators[IND_IDX.PRICE])}
                        </td>

                        {TIME_RANGES.map(range => {
                            const val = stock.indicators[range.idx];
                            return (
                                <td
                                    key={range.key}
                                    className={`px-3 py-2 whitespace-nowrap font-mono text-right ${getColorClass(val)} ${range.idx === timeRangeIdx ? 'bg-blue-50/50 dark:bg-blue-900/10' : ''}`}
                                >
                                    {formatPercent(val)}
                                </td>
                            );
                        })}

                        <td className="px-3 py-2 whitespace-nowrap text-gray-500 text-right font-mono text-xs">
                            {formatLargeNumber(stock.indicators[IND_IDX.MCAP])}
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap text-gray-500 text-right font-mono text-xs">
                            {formatLargeNumber(stock.indicators[IND_IDX.BALANCE])}
                        </td>
                    </tr>
                ))}
                </tbody>
            </table>
        </div>
    );
};

// ========================================
// 顏色輔助函數
// ----------------------------------------
// Vol Rate 和 PE 的顏色區間計算
// ========================================

// Vol Rate 顏色區間
const getVolRateColor = (rate) => {
    const num = parseFloat(rate);
    if (isNaN(num)) return 'text-gray-400';
    if (num < 0.8) return 'text-gray-400';
    if (num < 1.2) return 'text-gray-600 dark:text-gray-300'; // 預設
    if (num < 2.0) return 'text-yellow-500 dark:text-yellow-400';
    if (num < 5.0) return 'text-orange-500 dark:text-orange-400';
    return 'text-red-500 dark:text-red-400';
};

// PE 市盈率顏色區間
const getPEColor = (pe) => {
    const num = parseFloat(pe);
    if (isNaN(num) || num < 0) return 'text-gray-400';
    if (num < 15) return 'text-green-500 dark:text-green-400';
    if (num < 30) return 'text-yellow-500 dark:text-yellow-400';
    if (num < 60) return 'text-orange-500 dark:text-orange-400';
    return 'text-red-500 dark:text-red-400';
};

// ========================================
// MiniSectorCard
// ----------------------------------------
// 精簡版板塊卡片，用於 TurnoverList 的 Industry 欄位
// 樣式與 SectorCard 一致，單行固定高度
// ========================================
const MiniSectorCard = memo(({ name, change, count, maxVal, onClick }) => {
    // 背景條寬度：相對於最大值計算
    const widthPercent = maxVal > 0
        ? Math.min(100, (Math.abs(change || 0) / maxVal) * 100)
        : Math.min(100, (Math.abs(change || 0) / 0.1) * 100);

    return (
        <div
            onClick={onClick}
            className="relative flex items-center p-1.5 rounded-lg cursor-pointer transition-all duration-200 overflow-hidden
                bg-white dark:bg-gray-800 hover:bg-gray-50 dark:hover:bg-gray-750 shadow-sm border border-gray-200 dark:border-gray-700"
            style={{ minWidth: '75px', height: '28px', overflow: 'hidden' }}
        >
            {/* 背景條 */}
            <div
                className={`absolute inset-y-0 left-0 opacity-25 transition-all duration-500 ${getBgColorClass(change)}`}
                style={{ width: `${widthPercent}%` }}
            />

            {/* 內容：單行 */}
            <div className="relative flex items-center justify-between w-full gap-1 z-10">
                {/* 左側：數量 + 行業名稱（可截斷） */}
                <div className="flex items-center gap-1 min-w-0 flex-1 overflow-hidden">
                    {count !== undefined && (
                        <span className="flex-shrink-0 text-[10px] text-gray-500 dark:text-gray-400 font-mono bg-gray-100 dark:bg-gray-800/50 px-1 rounded">
                            {count}
                        </span>
                    )}
                    <span className="text-xs font-medium truncate" title={name}>{name || '-'}</span>
                </div>
                {/* 右側：漲跌幅（不截斷） */}
                <span className={`flex-shrink-0 text-xs font-bold font-mono whitespace-nowrap ${getColorClass(change)}`}>
                    {formatPercent(change)}
                </span>
            </div>
        </div>
    );
});

// ========================================
// SearchModal
// ----------------------------------------
// 搜尋股票彈窗元件，支援跨市場模糊搜尋
// ========================================
const SearchModal = ({ isOpen, onClose, allStocksData, onSelectStock, currentMarket }) => {
    const [query, setQuery] = useState('');
    const [results, setResults] = useState([]);
    const [selectedIndex, setSelectedIndex] = useState(0);
    const inputRef = useRef(null);
    const resultsContainerRef = useRef(null);

    // 當開啟時聚焦輸入框
    useEffect(() => {
        if (isOpen && inputRef.current) {
            inputRef.current.focus();
            setQuery('');
            setResults([]);
            setSelectedIndex(0);
        }
    }, [isOpen]);

    // 模糊搜尋邏輯
    const searchStocks = useCallback((searchQuery) => {
        if (!searchQuery.trim()) {
            setResults([]);
            return;
        }

        const q = searchQuery.toLowerCase().trim();
        const matches = [];

        // 搜尋所有市場的資料
        Object.entries(allStocksData).forEach(([marketId, stocks]) => {
            if (!stocks) return;

            stocks.forEach((stock, index) => {
                const symbol = (stock.symbol || stock.code || '').toLowerCase();
                const name = (stock.name || '').toLowerCase();

                let score = 0;

                // 完全匹配
                if (symbol === q || name === q) {
                    score = 100;
                }
                // 前綴匹配
                else if (symbol.startsWith(q) || name.startsWith(q)) {
                    score = 80;
                }
                // 包含匹配
                else if (symbol.includes(q) || name.includes(q)) {
                    score = 60;
                }

                if (score > 0) {
                    matches.push({
                        ...stock,
                        market: marketId,
                        originalIndex: index,
                        score
                    });
                }
            });
        });

        // 排序：分數高的在前，同分時當前市場優先
        matches.sort((a, b) => {
            if (b.score !== a.score) return b.score - a.score;
            if (a.market === currentMarket && b.market !== currentMarket) return -1;
            if (b.market === currentMarket && a.market !== currentMarket) return 1;
            return 0;
        });

        setResults(matches.slice(0, 15));
        setSelectedIndex(0);
    }, [allStocksData, currentMarket]);

    // Debounce 搜尋
    useEffect(() => {
        const timer = setTimeout(() => {
            searchStocks(query);
        }, 300);
        return () => clearTimeout(timer);
    }, [query, searchStocks]);

    // 確保選中項目在可視區域內
    useEffect(() => {
        if (resultsContainerRef.current && results.length > 0) {
            const container = resultsContainerRef.current;
            const selectedItem = container.children[selectedIndex];
            if (selectedItem) {
                selectedItem.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
            }
        }
    }, [selectedIndex, results.length]);

    // 鍵盤導航
    const handleKeyDown = (e) => {
        if (e.key === 'ArrowDown') {
            e.preventDefault();
            setSelectedIndex(prev => Math.min(prev + 1, results.length - 1));
        } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setSelectedIndex(prev => Math.max(prev - 1, 0));
        } else if (e.key === 'Enter' && results.length > 0) {
            e.preventDefault();
            handleSelect(results[selectedIndex]);
        } else if (e.key === 'Escape') {
            e.preventDefault();
            onClose();
        }
    };

    const handleSelect = (stock) => {
        onSelectStock(stock);
        onClose();
    };

    if (!isOpen) return null;

    return (
        <div
            className="fixed inset-0 z-[100] flex items-start justify-center pt-16 px-4"
            onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
        >
            {/* 背景遮罩 */}
            <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />

            {/* 搜尋框容器 */}
            <div className="relative w-full max-w-lg bg-white dark:bg-gray-900 rounded-xl shadow-2xl border border-gray-200 dark:border-gray-700 overflow-hidden">
                {/* 搜尋輸入 */}
                <div className="flex items-center gap-3 px-4 py-3 border-b border-gray-200 dark:border-gray-700">
                    <label htmlFor="stock-search" className="sr-only">搜尋股票代碼或名稱</label>
                    <SearchIcon aria-hidden="true" />
                    <input
                        id="stock-search"
                        ref={inputRef}
                        type="text"
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        onKeyDown={handleKeyDown}
                        placeholder="搜尋股票代碼或名稱..."
                        className="flex-1 bg-transparent outline-none text-gray-900 dark:text-white placeholder-gray-400"
                        autoComplete="off"
                    />
                    {query && (
                        <button
                            onClick={() => setQuery('')}
                            className="p-1 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded"
                            aria-label="清除搜尋"
                        >
                            <CloseIcon aria-hidden="true" />
                        </button>
                    )}
                </div>

                {/* 搜尋結果 */}
                {results.length > 0 && (
                    <div ref={resultsContainerRef} className="max-h-80 overflow-y-auto">
                        {results.map((stock, idx) => {
                            const change = parseFloat(stock.indicators?.[IND_IDX.CHG_1D]) || 0;
                            const price = stock.indicators?.[IND_IDX.PRICE];

                            return (
                                <div
                                    key={`${stock.market}-${stock.code}-${idx}`}
                                    onClick={() => handleSelect(stock)}
                                    onMouseEnter={() => setSelectedIndex(idx)}
                                    className={`flex items-center gap-3 px-4 py-3 cursor-pointer transition-colors ${idx === selectedIndex
                                        ? 'bg-blue-50 dark:bg-blue-900/30'
                                        : 'hover:bg-gray-50 dark:hover:bg-gray-800'
                                        }`}
                                >
                                    {/* 市場標籤 */}
                                    <span className={`text-xs font-bold px-1.5 py-0.5 rounded ${stock.market === 'US'
                                        ? 'bg-blue-100 dark:bg-blue-900/50 text-blue-600 dark:text-blue-400'
                                        : 'bg-orange-100 dark:bg-orange-900/50 text-orange-600 dark:text-orange-400'
                                        }`}>
                                        {stock.market}
                                    </span>

                                    {/* 股票資訊 */}
                                    <div className="flex-1 min-w-0">
                                        <div className="flex items-baseline gap-2">
                                            <span className="font-bold text-gray-900 dark:text-white">
                                                {stock.symbol || stock.code}
                                            </span>
                                            <span className="text-sm text-gray-500 dark:text-gray-400 truncate">
                                                {stock.name}
                                            </span>
                                        </div>
                                    </div>

                                    {/* 價格和漲跌幅 */}
                                    <div className="flex flex-col items-end flex-shrink-0 gap-1">
                                        <span className="font-mono text-sm font-bold text-gray-900 dark:text-white">{formatNumber(price)}</span>
                                        <span className={`px-1.5 py-0.5 rounded text-white font-bold font-mono text-xs ${getBgColorClass(change)}`}>
                                            {formatPercent(change)}
                                        </span>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}

                {/* 無結果提示 */}
                {query && results.length === 0 && (
                    <div className="px-4 py-8 text-center text-gray-500">
                        找不到符合「{query}」的股票
                    </div>
                )}

                {/* 提示文字 */}
                {!query && (
                    <div className="px-4 py-6 text-center text-gray-400 text-sm">
                        輸入股票代碼或公司名稱開始搜尋<br />
                        <span className="text-xs mt-1 block">支援 US 和 HK 市場</span>
                    </div>
                )}
            </div>
        </div>
    );
};

// ========================================
// 52 週區間顏色工具函數
// ----------------------------------------
// 恐貪指數漸層色：0% 紅 → 50% 黃 → 100% 綠
// 供 WeekRange52Card 和 WeekRangeRing 共用
// ========================================
const getGaugeColor = (pct) => {
    if (pct <= 50) {
        // 紅 (0,80,60) → 黃 (45,90,55)
        const t = pct / 50;
        const h = Math.round(0 + t * 45);
        const s = Math.round(80 + t * 10);
        const l = Math.round(50 + t * 8);
        return `hsl(${h}, ${s}%, ${l}%)`;
    } else {
        // 黃 (45,90,55) → 綠 (140,70,42)
        const t = (pct - 50) / 50;
        const h = Math.round(45 + t * 95);
        const s = Math.round(90 - t * 20);
        const l = Math.round(58 - t * 16);
        return `hsl(${h}, ${s}%, ${l}%)`;
    }
};

// ========================================
// WeekRangeRing - 52 週區間圓形進度環
// ----------------------------------------
// 20×20px SVG 圓環，中央顯示排名編號
// 顏色與 WeekRange52Card 一致（紅→黃→綠）
// ========================================
const WeekRangeRing = memo(({ rank, percent, size: propSize }) => {
    const clampedPercent = Math.max(0, Math.min(100, percent));
    const color = getGaugeColor(clampedPercent);

    // SVG 圓環參數
    const size = propSize || 22;
    const cx = size / 2;
    const cy = size / 2;
    const r = (size - 4) / 2; // 半徑：留出 strokeWidth 的空間
    const strokeWidth = 2.5;
    const circumference = 2 * Math.PI * r;
    const dashOffset = circumference * (1 - clampedPercent / 100);
    const fontSize = rank > 999 ? size * 0.32 : rank > 99 ? size * 0.36 : size * 0.41;

    return (
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="flex-shrink-0">
            {/* 灰色底圓 */}
            <circle
                cx={cx} cy={cy} r={r}
                fill="none"
                stroke="currentColor"
                className="text-gray-200 dark:text-gray-700"
                strokeWidth={strokeWidth}
            />
            {/* 彩色進度弧 */}
            <circle
                cx={cx} cy={cy} r={r}
                fill="none"
                stroke={color}
                strokeWidth={strokeWidth}
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={dashOffset}
                transform={`rotate(-90 ${cx} ${cy})`}
            />
            {/* 中央編號 */}
            <text
                x={cx} y={cy}
                textAnchor="middle"
                dominantBaseline="central"
                className="fill-gray-600 dark:fill-gray-300"
                style={{ fontSize: `${fontSize}px`, fontWeight: 600, fontFamily: 'ui-monospace, monospace' }}
            >
                {rank}
            </text>
        </svg>
    );
});

// ========================================
// TurnoverList (Virtual Scrolling)
// ----------------------------------------
// 成交排行列表元件，使用虛擬滾動技術
// 只渲染可視區域的元素，支援 2000+ 筆資料流暢滾動
// ========================================
const TurnoverList = ({ stocks, market, sectorAvgChanges, sectorData, globalMaxVal, timeRangeIdx, onMiniSectorClick, onStockClick, onScroll, barsVisible, highlightedStockCode, fontSizePercent = 100, headerHeight = 40, weekRange52Cache, onVisibleStocksChange }) => {
    // 虛擬滾動核心變數
    const ROW_HEIGHT_EXPANDED = 30; // 展開模式每列高度 (px) - 單行
    const ROW_HEIGHT_COLLAPSED = 44; // 收起模式每列高度 (px) - 雙行
    const BUFFER_COUNT = 8; // 上下緩衝區列數

    // 狀態
    const [scrollTop, setScrollTop] = useState(0);
    const [containerHeight, setContainerHeight] = useState(600); // 預設容器高度
    const [stockExpanded, setStockExpanded] = useState(() => {
        const saved = localStorage.getItem('stockExpanded');
        return saved !== null ? saved === 'true' : true; // 預設展開
    });
    const [showScrollTop, setShowScrollTop] = useState(false);

    // Refs
    const scrollContainerRef = useRef(null);
    const hideTimerRef = useRef(null);

    // 保存展開/收起狀態到 localStorage
    useEffect(() => {
        localStorage.setItem('stockExpanded', stockExpanded.toString());
    }, [stockExpanded]);

    // 測量容器高度
    useEffect(() => {
        if (scrollContainerRef.current) {
            const resizeObserver = new ResizeObserver((entries) => {
                for (const entry of entries) {
                    setContainerHeight(entry.contentRect.height);
                }
            });
            resizeObserver.observe(scrollContainerRef.current);
            setContainerHeight(scrollContainerRef.current.clientHeight);
            return () => resizeObserver.disconnect();
        }
    }, [stocks, stockExpanded]); // 添加依賴：視圖切換或資料變化時重新測量

    // 計算可視區域 - 動態行高（混合方案：≤100% 固定行高，>100% 縮放）
    const fontScale = fontSizePercent > 100 ? fontSizePercent / 100 : 1;
    const rowHeight = stockExpanded
        ? Math.ceil(ROW_HEIGHT_EXPANDED * fontScale)
        : Math.ceil(ROW_HEIGHT_COLLAPSED * fontScale);

    // 動態欄位寬度（混合方案：≤100% 固定寬度，>100% 縮放）
    const colWidthVol = Math.ceil(50 * fontScale);
    const colWidthPE = Math.ceil(70 * fontScale);
    const colWidthRS = Math.ceil(70 * fontScale);
    const colWidthIndustry = Math.ceil(150 * fontScale);

    const visibleCount = Math.ceil(containerHeight / rowHeight) + 1;

    // 計算應渲染的資料範圍
    const { startIndex, endIndex, topSpacerHeight, bottomSpacerHeight } = useMemo(() => {
        const totalCount = stocks.length;
        const start = Math.max(0, Math.floor(scrollTop / rowHeight) - BUFFER_COUNT);
        const end = Math.min(totalCount, Math.floor(scrollTop / rowHeight) + visibleCount + BUFFER_COUNT);

        return {
            startIndex: start,
            endIndex: end,
            topSpacerHeight: start * rowHeight,
            bottomSpacerHeight: Math.max(0, (totalCount - end) * rowHeight)
        };
    }, [scrollTop, stocks.length, visibleCount, rowHeight]);

    // 清除計時器
    const clearHideTimer = useCallback(() => {
        if (hideTimerRef.current) {
            clearTimeout(hideTimerRef.current);
            hideTimerRef.current = null;
        }
    }, []);

    // 設定 5 秒自動隱藏
    const startHideTimer = useCallback(() => {
        clearHideTimer();
        hideTimerRef.current = setTimeout(() => {
            setShowScrollTop(false);
        }, 5000);
    }, [clearHideTimer]);

    // 處理滾動事件
    const handleScroll = useCallback((e) => {
        const newScrollTop = e.target.scrollTop;
        setScrollTop(newScrollTop);

        // 呼叫父元件的 onScroll
        onScroll && onScroll(e);

        // 控制回到頂部按鈕
        if (newScrollTop > 0) {
            setShowScrollTop(true);
            startHideTimer();
        } else {
            setShowScrollTop(false);
            clearHideTimer();
        }
    }, [onScroll, startHideTimer, clearHideTimer]);

    // 回到頂部
    const scrollToTop = useCallback(() => {
        if (scrollContainerRef.current) {
            scrollContainerRef.current.scrollTo({ top: 0, behavior: 'instant' });
        }
        setShowScrollTop(false);
        clearHideTimer();
    }, [clearHideTimer]);

    // 高亮股票時自動滾動到該位置
    useEffect(() => {
        if (highlightedStockCode && scrollContainerRef.current) {
            const stockIndex = stocks.findIndex(s => s.code === highlightedStockCode);
            if (stockIndex >= 0) {
                const targetScrollTop = stockIndex * rowHeight - containerHeight / 2 + rowHeight / 2;
                scrollContainerRef.current.scrollTo({
                    top: Math.max(0, targetScrollTop),
                    behavior: 'smooth'
                });
            }
        }
    }, [highlightedStockCode, stocks, containerHeight]);

    // 組件卸載時清除計時器
    useEffect(() => {
        return () => clearHideTimer();
    }, [clearHideTimer]);

    // 計算 RS (相對強弱)
    const getRSValue = useCallback((stock) => {
        const industry = stock.indicators[IND_IDX.INDUSTRY];
        const stockChange = parseFloat(stock.indicators[timeRangeIdx]) || 0;
        const sectorChange = sectorAvgChanges[industry] || 0;
        return stockChange - sectorChange;
    }, [timeRangeIdx, sectorAvgChanges]);

    // 切換展開/收起
    const toggleStockExpanded = useCallback(() => {
        setStockExpanded(prev => !prev);
    }, []);

    // 回報可視範圍股票，供 52 週預載 Hook 使用（必須在 early return 之前）
    const visibleStocks = stocks?.length > 0 ? stocks.slice(startIndex, endIndex) : [];
    useEffect(() => {
        if (onVisibleStocksChange && visibleStocks.length > 0) {
            onVisibleStocksChange(visibleStocks);
        }
    }, [startIndex, endIndex, stocks, onVisibleStocksChange]);

    // 空資料處理
    if (!stocks || stocks.length === 0) {
        return (
            <div className="flex-1 flex items-center justify-center text-gray-500">
                <span>無數據</span>
            </div>
        );
    }

    const isHK = market === 'HK';
    const totalHeight = stocks.length * rowHeight;

    return (
        <div
            ref={scrollContainerRef}
            onScroll={handleScroll}
            className="flex-1 overflow-y-auto overflow-x-auto relative overscroll-none"
        >
            <div style={{ height: totalHeight, position: 'relative' }}>
                {/* 表頭 - 固定在頂部 */}
                <table
                    className="text-sm border-collapse"
                    style={{
                        position: 'sticky',
                        top: 0,
                        zIndex: 20,
                        tableLayout: 'fixed',
                        width: stockExpanded ? '100%' : 'max(100%, 530px)'
                    }}
                >
                    {/* 欄寬定義 */}
                    <colgroup>
                        <col style={{ width: '40px' }} />
                        {stockExpanded ? (
                            <col style={{ width: 'auto' }} />
                        ) : (
                            <>
                                <col style={{ width: 'clamp(170px, calc(50vw - 40px), 300px)' }} />
                                <col style={{ width: `${colWidthVol}px` }} />
                                <col style={{ width: `${colWidthPE}px` }} />
                                <col style={{ width: `${colWidthRS}px` }} />
                                <col style={{ minWidth: `${colWidthIndustry}px` }} />
                            </>
                        )}
                    </colgroup>
                    <thead className="bg-gray-50 dark:bg-gray-900 text-xs text-gray-500 dark:text-gray-400 uppercase">
                        <tr>
                            {/* Sticky: 排名 */}
                            <th className="sticky left-0 z-30 bg-gray-50 dark:bg-gray-900 px-1 py-2 text-center border-b border-gray-200 dark:border-gray-800 shadow-[1px_0_0_0_rgba(0,0,0,0.05)] dark:shadow-[1px_0_0_0_rgba(255,255,255,0.05)]" style={{ width: '40px' }}>#</th>
                            {/* Sticky: 股票資訊 */}
                            <th
                                className="sticky z-30 bg-gray-50 dark:bg-gray-900 px-2 py-2 text-left border-b border-gray-200 dark:border-gray-800 shadow-[2px_0_0_0_rgba(0,0,0,0.05)] dark:shadow-[2px_0_0_0_rgba(255,255,255,0.05)] cursor-pointer hover:bg-gray-100 dark:hover:bg-gray-850 select-none transition-colors whitespace-nowrap"
                                style={{ left: '40px' }}
                                onClick={toggleStockExpanded}
                            >
                                Stock {stockExpanded ? '«' : '»'}
                            </th>
                            {/* 收起模式下顯示其他欄位 */}
                            {!stockExpanded && (
                                <>
                                    <th className="px-2 py-2 text-right border-b border-gray-200 dark:border-gray-800 whitespace-nowrap">Vol</th>
                                    <th className="px-2 py-2 text-right border-b border-gray-200 dark:border-gray-800 whitespace-nowrap">PE</th>
                                    <th className="px-2 py-2 text-right border-b border-gray-200 dark:border-gray-800 whitespace-nowrap">RS</th>
                                    <th className="px-2 py-2 text-right border-b border-gray-200 dark:border-gray-800 whitespace-nowrap">Industry</th>
                                </>
                            )}
                        </tr>
                    </thead>
                </table>

                {/* 虛擬滾動內容 */}
                <div style={{ position: 'absolute', top: 0, left: 0, right: 0, paddingTop: topSpacerHeight + 30 }}>
                    <table
                        className="text-sm border-collapse"
                        style={{
                            tableLayout: 'fixed',
                            width: stockExpanded ? '100%' : 'max(100%, 530px)'
                        }}
                    >
                        {/* 欄寬定義 - 與表頭相同 */}
                        <colgroup>
                            <col style={{ width: '40px' }} />
                            {stockExpanded ? (
                                <col style={{ width: 'auto' }} />
                            ) : (
                                <>
                                    <col style={{ width: 'clamp(170px, calc(50vw - 40px), 300px)' }} />
                                    <col style={{ width: `${colWidthVol}px` }} />
                                    <col style={{ width: `${colWidthPE}px` }} />
                                    <col style={{ width: `${colWidthRS}px` }} />
                                    <col style={{ minWidth: `${colWidthIndustry}px` }} />
                                </>
                            )}
                        </colgroup>

                        <tbody className="divide-y divide-gray-200 dark:divide-gray-800">
                            {visibleStocks.map((stock, localIdx) => {
                                const realIndex = startIndex + localIdx;
                                const change = parseFloat(stock.indicators[timeRangeIdx]) || 0;
                                const changeWidthPercent = Math.min(100, (Math.abs(change) / 0.1) * 100);
                                const rsValue = getRSValue(stock);
                                const industry = stock.indicators[IND_IDX.INDUSTRY];
                                const isHighlighted = highlightedStockCode === stock.code;

                                return (
                                    <tr
                                        key={stock.code || realIndex}
                                        onClick={() => onStockClick && onStockClick(stock)}
                                        className={`hover:bg-gray-50 dark:hover:bg-gray-850 active:bg-gray-100 dark:active:bg-gray-900 transition-colors cursor-pointer ${isHighlighted
                                            ? 'bg-yellow-100 dark:bg-yellow-900/30 ring-2 ring-yellow-400 dark:ring-yellow-500'
                                            : 'bg-white dark:bg-gray-950'
                                            }`}
                                        style={{ height: rowHeight }}
                                    >
                                        {/* Sticky: 排名（含 52 週區間圓環）*/}
                                        <td className={`sticky left-0 z-10 px-0 py-0 shadow-[1px_0_0_0_rgba(0,0,0,0.05)] dark:shadow-[1px_0_0_0_rgba(255,255,255,0.05)] hover:bg-gray-50 dark:hover:bg-gray-850 ${isHighlighted ? 'bg-yellow-100 dark:bg-yellow-900/30' : 'bg-white dark:bg-gray-950'}`} style={{ width: '40px' }}>
                                            <div className="flex items-center justify-center w-full h-full">
                                                {(() => {
                                                    const cached = weekRange52Cache?.get(stock.counter_id);
                                                    if (cached) {
                                                        const { yearHigh, yearLow } = cached;
                                                        const price = parseFloat(stock.indicators[IND_IDX.PRICE]);
                                                        const percent = (yearHigh !== yearLow)
                                                            ? Math.round((price - yearLow) / (yearHigh - yearLow) * 100)
                                                            : 0;
                                                        return <WeekRangeRing rank={realIndex + 1} percent={percent} size={stockExpanded ? 22 : 30} />;
                                                    }
                                                    // 未快取：脈衝動畫提示載入中
                                                    return <span className="text-xs text-gray-400 dark:text-gray-500 font-mono animate-pulse">{realIndex + 1}</span>;
                                                })()}
                                            </div>
                                        </td>
                                        {/* Sticky: 股票資訊 */}
                                        <td className={`sticky z-10 px-2 py-1 shadow-[2px_0_0_0_rgba(0,0,0,0.05)] dark:shadow-[2px_0_0_0_rgba(255,255,255,0.05)] relative overflow-hidden hover:bg-gray-50 dark:hover:bg-gray-850 ${isHighlighted ? 'bg-yellow-100 dark:bg-yellow-900/30' : 'bg-white dark:bg-gray-950'}`} style={{ left: '40px' }}>
                                            {/* 背景條 */}
                                            <div
                                                className={`absolute inset-y-0 left-0 opacity-20 ${getBgColorClass(change)}`}
                                                style={{ width: `${changeWidthPercent}%` }}
                                            />
                                            {stockExpanded ? (
                                                /* 展開模式：水平一行排列 */
                                                <div className="relative flex items-center w-full">
                                                    <div className="flex-shrink-0 w-8">
                                                        <img
                                                            src={`https://assets.lbkrs.com/ticker/${stock.counter_id}.png`}
                                                            alt=""
                                                            className="w-6 h-6 rounded object-cover"
                                                            onError={(e) => { e.target.style.display = 'none'; }}
                                                            loading="lazy"
                                                        />
                                                    </div>
                                                    <div className="flex items-center flex-1 min-w-0 overflow-hidden">
                                                        {isHK ? (
                                                            <>
                                                                <span className="font-bold text-sm truncate flex-1 min-w-0" title={stock.name}>{stock.name}</span>
                                                                <span className="text-xs text-gray-400 w-16 ml-2 flex-shrink-0 text-left">{stock.symbol || stock.code}</span>
                                                            </>
                                                        ) : (
                                                            <>
                                                                <span className="font-bold text-sm w-16 flex-shrink-0">{stock.symbol || stock.code}</span>
                                                                <span className="text-xs text-gray-400 ml-2 truncate min-w-0" title={stock.name}>{stock.name}</span>
                                                            </>
                                                        )}
                                                    </div>
                                                    <span className="font-mono text-sm font-bold text-right whitespace-nowrap flex-shrink-0 text-gray-900 dark:text-white">
                                                        {formatNumber(stock.indicators[IND_IDX.PRICE])}
                                                    </span>
                                                    <span className={`ml-2 px-1.5 py-0.5 rounded text-white font-bold w-20 flex justify-center items-center font-mono text-xs whitespace-nowrap flex-shrink-0 ${getBgPillColor(change)}`}>
                                                        {formatPercent(change)}
                                                    </span>
                                                </div>
                                            ) : (
                                                /* 收起模式：兩行佈局 */
                                                <div className="relative flex items-center gap-2 w-full overflow-hidden">
                                                    <img
                                                        src={`https://assets.lbkrs.com/ticker/${stock.counter_id}.png`}
                                                        alt=""
                                                        className="w-6 h-6 rounded object-cover flex-shrink-0"
                                                        onError={(e) => { e.target.style.display = 'none'; }}
                                                        loading="lazy"
                                                    />
                                                    <div className="flex items-center gap-2 flex-nowrap flex-1 justify-between min-w-0">
                                                        <div className="flex flex-col min-w-0">
                                                            {isHK ? (
                                                                <>
                                                                    <span className="font-bold text-sm truncate">{stock.name}</span>
                                                                    <span className="text-xs text-gray-400">{stock.symbol || stock.code}</span>
                                                                </>
                                                            ) : (
                                                                <>
                                                                    <span className="font-bold text-sm">{stock.symbol || stock.code}</span>
                                                                    <span className="text-xs text-gray-400 truncate">{stock.name}</span>
                                                                </>
                                                            )}
                                                        </div>
                                                        <div className="flex flex-col items-end flex-shrink-0 ml-2 gap-1">
                                                            <span className="font-mono text-sm font-bold text-gray-900 dark:text-white">
                                                                {formatNumber(stock.indicators[IND_IDX.PRICE])}
                                                            </span>
                                                            <span className={`px-1.5 py-0.5 rounded text-white font-bold font-mono text-xs ${getBgPillColor(change)}`}>
                                                                {formatPercent(change)}
                                                            </span>
                                                        </div>
                                                    </div>
                                                </div>
                                            )}
                                        </td>
                                        {/* 收起模式下顯示其他欄位 */}
                                        {!stockExpanded && (
                                            <>
                                                <td className={`px-2 py-1 text-right font-mono text-sm ${getVolRateColor(stock.indicators[IND_IDX.VOL_RATE])}`}>
                                                    {formatNumber(stock.indicators[IND_IDX.VOL_RATE])}
                                                </td>
                                                <td className={`px-2 py-1 text-right font-mono text-sm ${getPEColor(stock.indicators[IND_IDX.PB])}`}>
                                                    {formatNumber(stock.indicators[IND_IDX.PB])}
                                                </td>
                                                <td className={`px-2 py-1 text-right font-mono text-sm ${getColorClass(rsValue)}`}>
                                                    {rsValue > 0 ? '+' : ''}{(rsValue * 100).toFixed(2)}%
                                                </td>
                                                <td className="px-2 py-1">
                                                    <MiniSectorCard
                                                        name={industry}
                                                        change={sectorAvgChanges[industry]}
                                                        count={sectorData[industry]?.stockCount}
                                                        maxVal={globalMaxVal}
                                                        onClick={(e) => { e.stopPropagation(); onMiniSectorClick && onMiniSectorClick(industry); }}
                                                    />
                                                </td>
                                            </>
                                        )}
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            </div>


            {/* 回到頂部浮動按鈕 */}
            {showScrollTop && (
                <button
                    onClick={scrollToTop}
                    className="fixed right-4 w-12 h-12 rounded-full bg-gray-800/80 dark:bg-gray-200/80 text-white dark:text-gray-800 flex items-center justify-center shadow-lg hover:bg-gray-700/90 dark:hover:bg-gray-300/90 z-50"
                    style={{ bottom: barsVisible ? 144 : 24, transition: 'bottom 300ms ease-out' }}
                    title="回到頂部"
                >
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 15l7-7 7 7" />
                    </svg>
                </button>
            )}
        </div>
    );
};


// ========================================
// StockChart - 股票走勢圖組件 (Baseline Series)
// 使用 lightweight-charts 5 API
// ========================================
const StockChart = ({ data, baseline, loading, stockName }) => {
    const chartContainerRef = useRef(null);
    const chartRef = useRef(null);
    const seriesRef = useRef(null);
    const seriesMarkersRef = useRef(null);
    const resizeObserverRef = useRef(null);
    const priceLineRef = useRef(null);
    const maxPriceLineRef = useRef(null);
    const minPriceLineRef = useRef(null);

    // Tooltip 顯示狀態
    const [tooltipData, setTooltipData] = useState(null);

    // 格式化日期與時間 (Split for new tooltip layout)
    const formatTooltipTime = (timestamp) => {
        const date = new Date(timestamp * 1000);
        return {
            dateStr: date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
            timeStr: date.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', hour12: false })
        };
    };

    // 計算漲跌幅（基於 baseline）
    const getChangeInfo = useCallback((price) => {
        if (baseline == null || price == null) return { change: 0, isPositive: false };
        const change = (price - baseline) / baseline;
        return { change, isPositive: change >= 0 };
    }, [baseline]);

    // Tooltip 內容計算（使用 useMemo 避免狀態追蹤問題）
    const tooltipContent = useMemo(() => {
        if (!tooltipData || tooltipData.x == null) return null;

        const { change, isPositive } = getChangeInfo(tooltipData.price);
        const { dateStr, timeStr } = formatTooltipTime(tooltipData.time);

        // Tooltip Position Logic (Smooth Clamping)
        const TOOLTIP_WIDTH = 120;
        const halfWidth = TOOLTIP_WIDTH / 2;
        const containerW = tooltipData.containerWidth || 0;
        const maxLeft = containerW - TOOLTIP_WIDTH;
        const idealLeft = tooltipData.x - halfWidth;
        const clampedLeft = Math.max(0, Math.min(idealLeft, maxLeft));

        return {
            price: tooltipData.price,
            time: tooltipData.time,
            x: tooltipData.x,
            y: tooltipData.y,
            change,
            isPositive,
            dateStr,
            timeStr,
            clampedLeft
        };
    }, [tooltipData, getChangeInfo]);

    // 初始化圖表
    useEffect(() => {
        if (!chartContainerRef.current) return;

        // 創建圖表 (只執行一次)
        const chart = createChart(chartContainerRef.current, {
            layout: {
                background: { type: 'solid', color: 'transparent' },
                textColor: '#9CA3AF',
                attributionLogo: false
            },
            grid: {
                vertLines: { visible: false },
                horzLines: { color: 'rgba(42, 46, 57, 0.15)' }
            },
            rightPriceScale: { borderVisible: false },
            timeScale: {
                borderVisible: false,
                timeVisible: true,
                secondsVisible: false,
                // 強制顯示完整數據範圍（無論螢幕多窄）
                minBarSpacing: 0.001,
                fixLeftEdge: true,
                fixRightEdge: true,
                // X 軸刻度格式化（使用瀏覽器時區）
                tickMarkFormatter: (timestamp, tickMarkType, locale) => {
                    const date = new Date(timestamp * 1000);
                    // tickMarkType: 0=Year, 1=Month, 2=DayOfMonth, 3=Time, 4=TimeWithSeconds
                    if (tickMarkType <= 2) {
                        // 日期格式
                        return date.toLocaleDateString(undefined, {
                            month: 'short',
                            day: 'numeric'
                        });
                    }
                    // 時間格式
                    return date.toLocaleTimeString(undefined, {
                        hour: '2-digit',
                        minute: '2-digit',
                        hour12: false
                    });
                },
            },
            localization: {
                // Crosshair label 和 tooltip 時間格式化
                timeFormatter: (timestamp) => {
                    const date = new Date(timestamp * 1000);
                    return date.toLocaleTimeString(undefined, {
                        hour: '2-digit',
                        minute: '2-digit',
                        hour12: false
                    });
                },
            },
            crosshair: {
                mode: CrosshairMode.Normal,
                vertLine: {
                    visible: true,
                    labelVisible: false,
                    style: 0, // Solid style
                    color: 'rgba(255,255,255,0.2)'
                },
                horzLine: { visible: false, labelVisible: false },
            },
            handleScroll: false,
            handleScale: false,
        });
        chartRef.current = chart;

        // 創建 Baseline Series (5.x 語法: addSeries(BaselineSeries, ...))
        const series = chart.addSeries(BaselineSeries, {
            baseValue: { type: 'price', price: 0 },
            topLineColor: '#06A870',
            topFillColor1: 'rgba(6, 168, 112, 0.28)',
            topFillColor2: 'rgba(6, 168, 112, 0.05)',
            bottomLineColor: '#F03A55',
            bottomFillColor1: 'rgba(240, 58, 85, 0.05)',
            bottomFillColor2: 'rgba(240, 58, 85, 0.28)',
            lineWidth: 2,
            priceLineVisible: false,
            lastValueVisible: false, // 隱藏預設的最後價格標籤
            crosshairMarkerVisible: false, // 隱藏預設的圓點，我們自己畫
        });
        seriesRef.current = series;
        seriesMarkersRef.current = createSeriesMarkers(series, []);

        // ResizeObserver 處理容器大小變化
        resizeObserverRef.current = new ResizeObserver(entries => {
            if (entries.length > 0 && chartRef.current) {
                const { width, height } = entries[0].contentRect;
                if (width > 0 && height > 0) {
                    chartRef.current.resize(width, height);
                    // 調整大小後適配內容
                    chartRef.current.timeScale().fitContent();
                }
            }
        });
        resizeObserverRef.current.observe(chartContainerRef.current);

        // Tooltip: 訂閱 crosshairMove 事件
        chart.subscribeCrosshairMove(param => {
            if (
                param.point === undefined ||
                !param.time ||
                param.point.x < 0 ||
                param.point.x > chartContainerRef.current.clientWidth ||
                param.point.y < 0 ||
                param.point.y > chartContainerRef.current.clientHeight
            ) {
                setTooltipData(null);
            } else {
                const seriesData = param.seriesData.get(series);
                if (!seriesData) {
                    setTooltipData(null);
                    return;
                }

                const price = seriesData.value !== undefined ? seriesData.value : seriesData.close;

                // 轉換座標
                const x = chart.timeScale().timeToCoordinate(param.time);
                const y = series.priceToCoordinate(price);

                if (x === null || y === null) {
                    setTooltipData(null);
                    return;
                }

                setTooltipData({
                    x,
                    y,
                    price,
                    time: param.time,
                    containerWidth: chartContainerRef.current.clientWidth,
                });
            }
        });

        return () => {
            resizeObserverRef.current?.disconnect();
            chart.remove();
            chartRef.current = null;
            seriesRef.current = null;
            seriesMarkersRef.current = null;
        };
    }, []); // Empty dependency array - init once

    // 更新數據
    useEffect(() => {
        if (!seriesRef.current || !chartRef.current) return;

        if (data && data.length > 0) {
            // 使用傳入的 baseline，若無則用第一個數據點
            const basePrice = baseline ?? data[0].value;
            seriesRef.current.applyOptions({
                baseValue: { type: 'price', price: basePrice }
            });
            seriesRef.current.setData(data);

            // 1. 設定 Markers (Max/Min)
            let minVal = Infinity;
            let maxVal = -Infinity;
            let minTime = null;
            let maxTime = null;

            data.forEach(d => {
                if (d.value < minVal) {
                    minVal = d.value;
                    minTime = d.time;
                }
                if (d.value > maxVal) {
                    maxVal = d.value;
                    maxTime = d.time;
                }
            });

            const markers = [];
            if (maxTime) {
                markers.push({
                    time: maxTime,
                    position: 'aboveBar',
                    color: '#06A870', // Green
                    shape: 'arrowDown',
                    text: '最高',
                    size: 0.5, // default is 1
                });
            }
            if (minTime) {
                markers.push({
                    time: minTime,
                    position: 'belowBar',
                    color: '#F03A55', // Red
                    shape: 'arrowUp',
                    text: '最低',
                    size: 0.5,
                });
            }
            // Sort markers by time in ascending order as required by lightweight-charts
            markers.sort((a, b) => a.time - b.time);
            seriesMarkersRef.current?.setMarkers(markers);

            // 1.5 Add Max/Min Lines
            if (maxPriceLineRef.current) {
                seriesRef.current.removePriceLine(maxPriceLineRef.current);
                maxPriceLineRef.current = null;
            }
            if (minPriceLineRef.current) {
                seriesRef.current.removePriceLine(minPriceLineRef.current);
                minPriceLineRef.current = null;
            }

            if (maxVal > -Infinity) {
                maxPriceLineRef.current = seriesRef.current.createPriceLine({
                    price: maxVal,
                    color: '#06A870', // Green
                    lineWidth: 1,
                    lineStyle: LineStyle.Dashed,
                    axisLabelVisible: true,
                    title: '',
                });
            }

            if (minVal < Infinity) {
                minPriceLineRef.current = seriesRef.current.createPriceLine({
                    price: minVal,
                    color: '#F03A55', // Red
                    lineWidth: 1,
                    lineStyle: LineStyle.Dashed,
                    axisLabelVisible: true,
                    title: '',
                });
            }

            // 2. 設定 Current Price Line
            if (priceLineRef.current) {
                seriesRef.current.removePriceLine(priceLineRef.current);
                priceLineRef.current = null;
            }

            const lastData = data[data.length - 1];
            if (lastData) {
                priceLineRef.current = seriesRef.current.createPriceLine({
                    price: lastData.value,
                    color: '#9CA3AF', // Gray-400
                    lineWidth: 1,
                    lineStyle: LineStyle.Dashed,
                    axisLabelVisible: true,
                    title: '',
                });
            }

            // 使用 fitContent 強制顯示完整時間範圍
            chartRef.current.timeScale().fitContent();
        } else {
            // 清空數據
            seriesRef.current.setData([]);
            seriesMarkersRef.current?.setMarkers([]);
            if (priceLineRef.current) {
                seriesRef.current.removePriceLine(priceLineRef.current);
                priceLineRef.current = null;
            }
            if (maxPriceLineRef.current) {
                seriesRef.current.removePriceLine(maxPriceLineRef.current);
                maxPriceLineRef.current = null;
            }
            if (minPriceLineRef.current) {
                seriesRef.current.removePriceLine(minPriceLineRef.current);
                minPriceLineRef.current = null;
            }
        }
    }, [data, baseline]);

    return (
        <div className="relative w-full h-64 min-h-[256px] landscape:h-full landscape:min-h-0">
            {loading && (
                <div className="absolute inset-0 flex items-center justify-center bg-white/80 dark:bg-gray-900/80 z-10 rounded-lg">
                    <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
                </div>
            )}
            {!loading && (!data || data.length === 0) && (
                <div className="absolute inset-0 flex items-center justify-center text-gray-400 dark:text-gray-500">
                    <div className="text-center">
                        <svg className="w-12 h-12 mx-auto mb-2 opacity-50" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                        </svg>
                        <p className="text-sm">暫無數據</p>
                    </div>
                </div>
            )}
            <div ref={chartContainerRef} className="w-full h-full cursor-crosshair" />

            {/* Custom Tooltip Overlay (Fixed Top) */}
            {tooltipContent && (
                <>
                    {/* Crosshair Dot */}
                    <div
                        className="absolute w-3 h-3 bg-white rounded-full shadow-[0_0_10px_rgba(255,255,255,0.8)] border-2 border-blue-500 z-30 pointer-events-none"
                        style={{
                            left: tooltipContent.x,
                            top: tooltipContent.y,
                            transform: 'translate(-50%, -50%)'
                        }}
                    />

                    {/* Fixed Tooltip Box (Vertical Stack) */}
                    <div
                        key={tooltipContent.time}
                        className="absolute px-3 py-2 rounded-xl shadow-xl backdrop-blur-md bg-white/90 dark:bg-gray-800/90 border border-gray-100 dark:border-gray-700 flex flex-col items-center min-w-[90px]"
                        style={{
                            position: 'absolute',
                            top: '12px',
                            left: `${tooltipContent.clampedLeft}px`,
                            width: '120px',
                            pointerEvents: 'none',
                            zIndex: 50,
                        }}
                    >
                        {/* Date Time */}
                        <div className="text-[10px] text-gray-500 dark:text-gray-400 font-mono text-center leading-tight mb-1">
                            {tooltipContent.dateStr} <span className="opacity-75 ml-1">{tooltipContent.timeStr}</span>
                        </div>
                        {/* Price */}
                        <div className="text-xl font-bold text-gray-900 dark:text-white font-mono leading-none">
                            {tooltipContent.price?.toFixed(2)}
                        </div>
                        {/* Change */}
                        <div className={`text-xs font-bold font-mono mt-0.5 ${tooltipContent.isPositive ? 'text-quote-up' : 'text-quote-down'}`}>
                            {formatPercent(tooltipContent.change)}
                        </div>
                    </div>
                </>
            )}
        </div>
    );
};


// ========================================
// TimeRangeSwitcher - 時間範圍切換器
// ========================================
const TimeRangeSwitcher = ({ selectedRange, onRangeChange, rangeData, className }) => {
    const ranges = ['1D', '5D', '1M', '3M', '6M', '1Y'];

    return (
        <div className={className || "grid grid-cols-3 sm:grid-cols-6 gap-1 sm:gap-2"}>
            {ranges.map(range => {
                const isActive = selectedRange === range;
                const changePercent = rangeData?.[range]?.change;
                const isPositive = changePercent > 0;
                const isNegative = changePercent < 0;

                return (
                    <button
                        key={range}
                        onClick={() => onRangeChange(range)}
                        className={`w-full min-w-0 whitespace-normal break-words py-1.5 px-2 rounded-lg text-center transition-colors leading-tight
                            ${isActive
                                ? 'bg-blue-600'
                                : 'bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700'
                            }`}
                    >
                        <div className={`text-xs font-medium ${isActive ? 'text-white' : 'text-gray-700 dark:text-gray-300'}`}>
                            {range}
                        </div>
                        <div className={`text-xs font-bold ${isPositive ? 'text-emerald-500' :
                            isNegative ? 'text-red-500' :
                                (isActive ? 'text-white/70' : 'text-gray-400')
                            }`}>
                            {changePercent != null ? formatPercent(changePercent) : '-'}
                        </div>
                    </button>
                );
            })}
        </div>
    );
};


// ========================================
// DetailTabHeader - 詳情頁分頁標籤
// ========================================
const DetailTabHeader = ({ tabs, activeTab, onTabClick }) => {
    return (
        <div className="flex items-center gap-6 border-b border-gray-200 dark:border-gray-700 px-4">
            {tabs.map(tab => (
                <button
                    key={tab.id}
                    onClick={() => {
                        onTabClick(tab.id);
                        if (tab.ref?.current) {
                            tab.ref.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
                        }
                    }}
                    className={`
                        relative pb-3 text-sm font-bold transition-all
                        ${activeTab === tab.id
                            ? 'text-gray-900 dark:text-white'
                            : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300'}
                    `}
                >
                    {tab.label}
                    {activeTab === tab.id && (
                        <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-amber-500 rounded-t-full" />
                    )}
                </button>
            ))}
        </div>
    );
};

const StockInfoGrid = ({ data, loading, className }) => {
    // 根據 counter_id 判斷市場
    const market = data?.counter_id?.includes('/HK/') ? 'HK' : 'US';
    const currencyLabel = market === 'HK' ? 'HKD' : 'USD';

    const DETAIL_FIELDS = [
        { key: 'stock_name', label: '名稱' },
        { key: 'counter_id', label: '代碼', format: 'code' },
        { key: 'industry_name', label: '行業' },
        { key: 'last_done', label: '現價' },
        { key: 'change', label: '漲跌額' },
        { key: 'changePercent', label: '漲跌幅', format: 'percent' },
        { key: 'open', label: '今開', compareWithPrevClose: true },
        { key: 'prev_close', label: '昨收' },
        { key: 'high', label: '最高', compareWithPrevClose: true },
        { key: 'low', label: '最低', compareWithPrevClose: true },
        { key: 'balance', label: '成交額', format: 'largeNumber' },
        { key: 'amount', label: '成交量', format: 'largeNumber', suffix: '股' },
        { key: 'turnoverRate', label: '換手率', format: 'percentNoSign' },
        { key: 'amplitude', label: '振幅', format: 'percentNoSign' },
        { key: 'year_high', label: '52周高' },
        { key: 'year_low', label: '52周低' },
        { key: 'peTtm', label: '市盈率', superscript: 'TTM' },
        { key: 'peDynamic', label: '市盈率', superscript: '動' },
        { key: 'peStatic', label: '市盈率', superscript: '靜' },
        { key: 'pbRatio', label: '市淨率' },
        { key: 'volume_rate', label: '量比' },
        { key: 'marketCap', label: '總市值', format: 'largeNumber', superscript: currencyLabel },
        { key: 'total_shares', label: '總股本', format: 'largeNumber', suffix: '股' },
        { key: 'circulating_shares', label: '流通股本', format: 'largeNumber', suffix: '股' },
        { key: 'bps', label: '每股淨資產' },
        { key: 'eps', label: '每股收益', superscript: '靜' },
        { key: 'eps_ttm', label: '每股收益', superscript: 'TTM' },
        { key: 'eps_forecast', label: '每股收益', superscript: '動' },
        { key: 'dividend_yield', label: '股息', superscript: 'TTM' },
        { key: 'dps_rate', label: '股息率', superscript: 'TTM', format: 'percent' },
        { key: 'unit', label: '每手' },
    ];

    const gridClass = className || "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-x-8 gap-y-0 p-4";

    if (loading) {
        return (
            <div className={gridClass}>
                {Array.from({ length: 31 }).map((_, i) => (
                    <div key={i} className="flex justify-between items-center py-2">
                        <div className="h-4 w-16 bg-gray-200 dark:bg-gray-700 rounded animate-pulse" />
                        <div className="h-4 w-20 bg-gray-100 dark:bg-gray-800 rounded animate-pulse" />
                    </div>
                ))}
            </div>
        );
    }

    const renderValue = (field) => {
        const val = data?.[field.key];
        if (val === null || val === undefined || (typeof val === 'number' && isNaN(val)) || val === '') return '-';

        if (field.format === 'code') return formatCode(val);
        if (field.format === 'largeNumber') {
            let res = formatLargeNumber(val);
            if (field.suffix && res !== '-') res += field.suffix;
            return res;
        }
        if (field.key === 'change') {
            const num = parseFloat(val);
            if (isNaN(num)) return '-';
            const sign = num > 0 ? '+' : '';
            return `${sign}${num.toFixed(2)}`; // 2小數位，可根據需要調整
        }

        if (field.format === 'percent') {
            return formatPercent(parseFloat(val) / 100);
        }
        if (field.format === 'percentNoSign') {
            // 振幅、換手率等不需要正負號的百分比
            const num = parseFloat(val);
            if (isNaN(num)) return '-';
            return `${num.toFixed(2)}%`;
        }
        if (typeof val === 'number') return formatNumber(val);
        return val;
    };

    return (
        <div className={gridClass}>
            {DETAIL_FIELDS.map((field) => (
                <div key={field.key} className="flex justify-between items-center py-2">
                    <span className="text-gray-500 dark:text-gray-400 text-sm">
                        {field.label}
                        {field.superscript && <sup className="text-xs text-gray-400 ml-0.5">{field.superscript}</sup>}
                    </span>
                    <span className={`text-sm font-medium ${(field.key === 'change' || field.key === 'changePercent')
                        ? getColorClass(data?.[field.key])
                        : field.compareWithPrevClose
                            ? getColorClass(data?.[field.key] - data?.prev_close)
                            : 'text-gray-900 dark:text-white'
                        }`}>
                        {renderValue(field)}
                    </span>
                </div>
            ))}
        </div>
    );
};

// ========================================
// WeekRange52Card - 52 週區間儀表板卡片
// ========================================
const WeekRange52Card = ({ yearHigh, yearLow, currentPrice }) => {
    // 計算百分比（四捨五入整數）
    const percent = (yearHigh != null && yearLow != null && currentPrice != null && yearHigh !== yearLow)
        ? Math.round((currentPrice - yearLow) / (yearHigh - yearLow) * 100)
        : null;

    // 將百分比 clamp 到 0~100
    const clampedPercent = percent != null ? Math.max(0, Math.min(100, percent)) : 0;

    // SVG 半圓儀表板參數
    const cx = 70, cy = 62, r = 50;
    const startAngle = Math.PI;     // 180° (左)
    const endAngle = 0;             // 0° (右)
    const sweepAngle = Math.PI;     // 半圓

    // 底弧路徑（完整半圓）
    const arcPath = (startA, endA) => {
        const x1 = cx + r * Math.cos(startA);
        const y1 = cy - r * Math.sin(startA);
        const x2 = cx + r * Math.cos(endA);
        const y2 = cy - r * Math.sin(endA);
        return `M ${x1} ${y1} A ${r} ${r} 0 0 1 ${x2} ${y2}`;
    };

    // 進度弧路徑
    const progressAngle = startAngle - (clampedPercent / 100) * sweepAngle;
    const progressPath = (clampedPercent > 0)
        ? arcPath(startAngle, progressAngle)
        : '';

    // 恐貪指數漸層色：複用全域 getGaugeColor

    const gaugeColor = getGaugeColor(clampedPercent);

    // 百分比文字顏色
    const textColor = gaugeColor;

    return (
        <div className="flex-shrink-0 w-[160px] rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800/60 p-3 flex flex-col items-center">
            {/* 標題 */}
            <div className="text-sm font-bold text-gray-800 dark:text-gray-200 text-center mb-1">
                52 週區間
            </div>

            {/* SVG 儀表板 */}
            <svg viewBox="0 0 140 75" className="w-full max-w-[130px]">
                <defs>
                    <linearGradient id="gaugeGradient52w" x1="0%" y1="0%" x2="100%" y2="0%">
                        <stop offset="0%" stopColor="hsl(0, 80%, 50%)" />
                        <stop offset="50%" stopColor="hsl(45, 90%, 58%)" />
                        <stop offset="100%" stopColor="hsl(140, 70%, 42%)" />
                    </linearGradient>
                </defs>

                {/* 底弧（灰色軌道）*/}
                <path
                    d={arcPath(startAngle, endAngle)}
                    fill="none"
                    stroke="currentColor"
                    className="text-gray-200 dark:text-gray-700"
                    strokeWidth="8"
                    strokeLinecap="round"
                />

                {/* 進度弧 */}
                {clampedPercent > 0 && (
                    <path
                        d={progressPath}
                        fill="none"
                        stroke={gaugeColor}
                        strokeWidth="8"
                        strokeLinecap="round"
                    />
                )}

                {/* 中央百分比 */}
                <text
                    x={cx}
                    y={cy - 5}
                    textAnchor="middle"
                    dominantBaseline="middle"
                    className="text-xl font-bold"
                    style={{ fill: textColor, fontSize: '22px', fontWeight: 700 }}
                >
                    {percent != null ? `${clampedPercent}%` : '-'}
                </text>
            </svg>

            {/* 底部標籤：52周低 / 52周高 */}
            <div className="flex justify-between w-full mt-0.5 px-1">
                <span className="text-[10px] text-gray-400 dark:text-gray-500 font-mono">
                    {yearLow != null ? formatNumber(yearLow) : '-'}
                </span>
                <span className="text-[10px] text-gray-400 dark:text-gray-500 font-mono">
                    {yearHigh != null ? formatNumber(yearHigh) : '-'}
                </span>
            </div>
        </div>
    );
};


// ========================================
// KeyMetricsPanel - 主要指標卡片水平滑動容器
// ========================================
const KeyMetricsPanel = ({ detailData, loading, currentPrice }) => {
    if (loading) {
        return (
            <div className="flex gap-3 p-4 overflow-x-auto no-scrollbar">
                {Array.from({ length: 3 }).map((_, i) => (
                    <div key={i} className="flex-shrink-0 w-[160px] h-[130px] rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-100 dark:bg-gray-800 animate-pulse" />
                ))}
            </div>
        );
    }

    return (
        <div className="flex gap-3 p-4 overflow-x-auto no-scrollbar">
            <WeekRange52Card
                yearHigh={detailData?.year_high}
                yearLow={detailData?.year_low}
                currentPrice={currentPrice ?? detailData?.last_done}
            />
            {/* 未來可在此新增更多卡片 */}
        </div>
    );
};


// ========================================
// StockDetailModal - 股票詳情模態框
// ========================================
const CHART_APIS = {
    // 1D: 分時數據（timeshares v5，獨立結構）
    '1D': (id) => `/api/forward/v5/quote/stock/timeshares?counter_id=${id}&trade_session=0`,
    // 5D: 多日分時（mutitimeshares，獨立結構）
    '5D': (id) => `/api/forward/quote/stock/mutitimeshares?counter_id=${id}&merge_minute=0`,
    // K線：統一取 260 筆（1Y），前端切片產生 1M/3M/6M/1Y
    'KLINE': (id) => `/api/forward/v3/quote/kline?counter_id=${id}&line_num=260&line_type=1000`,
};

// K 線切片映射：從完整 260 筆數據的尾端取對應數量
const KLINE_SLICE_MAP = { '1M': 24, '3M': 65, '6M': 130, '1Y': 260 };

// 計算漲跌幅
const calcChange = (points, baseline) => {
    if (points.length > 0 && baseline != null) {
        return (points[points.length - 1].value - baseline) / baseline;
    }
    return 0;
};

const DETAIL_API = (id) => `/api/forward/v3/quote/stock/detail?counter_id=${id}`;

const StockDetailModal = ({ stock, onClose, sectorData, sectorAvgChanges, processedSectors, globalMaxVal, timeRangeIdx, language }) => {
    const [selectedRange, setSelectedRange] = useState('1D');
    const [chartData, setChartData] = useState([]);
    const [loading, setLoading] = useState(true);
    const [detailData, setDetailData] = useState(null);
    const [detailLoading, setDetailLoading] = useState(true);
    const [rangeData, setRangeData] = useState({});
    const [error, setError] = useState(null);
    const [showSectorStocks, setShowSectorStocks] = useState(false); // 行業成分股展開狀態
    const [activeTab, setActiveTab] = useState('chart'); // 當前選中的 Tab
    const chartRef = useRef(null); // 圖表區塊 ref
    const keyRef = useRef(null); // 主要區塊 ref
    const infoRef = useRef(null); // 資訊區塊 ref
    const contentRef = useRef(null); // 滾動容器 ref

    useEffect(() => {
        if (stock) {
            setSelectedRange('1D');
            setChartData([]);
            setLoading(true);
            setDetailData(null);
            setDetailLoading(true);
            setRangeData({});
            setError(null);
            setShowSectorStocks(false); // 重置行業成分股展開狀態
        }
    }, [stock]);

    useEffect(() => {
        const handleKeyDown = (e) => {
            if (e.key === 'Escape') onClose();
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [onClose]);

    useEffect(() => {
        if (!stock) return;

        const controller = new AbortController();

        // 共用的 proxy fetch 工具函數
        const fetchWithProxy = async (apiPath) => {
            const url = API.lbkrs(apiPath);
            const res = await fetch(url, { signal: controller.signal });
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            return res.json();
        };

        // 取得股票詳情
        const fetchDetailData = async () => {
            try {
                const apiUrl = DETAIL_API(stock.counter_id) + `&locale=${language}`;
                console.log(`[Detail] Fetching for ${stock.counter_id}:`, apiUrl);
                const json = await fetchWithProxy(apiUrl);
                console.log(`[Detail] Response:`, json);
                const parsed = parseDetailData(json.data);
                if (!controller.signal.aborted) setDetailData(parsed);
            } catch (e) {
                if (e.name !== 'AbortError') {
                    console.error(`[Detail] Failed to fetch detail:`, e);
                }
            } finally {
                if (!controller.signal.aborted) setDetailLoading(false);
            }
        };

        // 並行取得所有圖表數據（3 個 API：1D + 5D + KLINE）
        const fetchAllChartData = async () => {
            try {
                const [res1D, res5D, resKline] = await Promise.allSettled([
                    fetchWithProxy(CHART_APIS['1D'](stock.counter_id)),
                    fetchWithProxy(CHART_APIS['5D'](stock.counter_id)),
                    fetchWithProxy(CHART_APIS['KLINE'](stock.counter_id)),
                ]);

                if (controller.signal.aborted) return;

                const newRangeData = {};

                // 處理 1D 分時數據
                if (res1D.status === 'fulfilled') {
                    const { points, baseline } = parseChartData(res1D.value.data, '1D');
                    newRangeData['1D'] = { data: points, baseline, change: calcChange(points, baseline) };
                    console.log(`[Chart] 1D parsed: ${points.length} points, baseline=${baseline}`);
                } else {
                    console.error('[Chart] 1D fetch failed:', res1D.reason);
                }

                // 處理 5D 多日分時數據
                if (res5D.status === 'fulfilled') {
                    const { points, baseline } = parseChartData(res5D.value.data, '5D');
                    newRangeData['5D'] = { data: points, baseline, change: calcChange(points, baseline) };
                    console.log(`[Chart] 5D parsed: ${points.length} points, baseline=${baseline}`);
                } else {
                    console.error('[Chart] 5D fetch failed:', res5D.reason);
                }

                // 處理 K 線數據：一次取 260 筆，切片產生 1M/3M/6M/1Y
                if (resKline.status === 'fulfilled') {
                    const fullKlines = resKline.value.data?.klines;
                    if (Array.isArray(fullKlines) && fullKlines.length >= 2) {
                        Object.entries(KLINE_SLICE_MAP).forEach(([range, sliceNum]) => {
                            const sliced = fullKlines.slice(-sliceNum);
                            const { points, baseline } = parseChartData({ klines: sliced }, range);
                            newRangeData[range] = { data: points, baseline, change: calcChange(points, baseline) };
                            console.log(`[Chart] ${range} parsed (sliced ${sliceNum}): ${points.length} points, baseline=${baseline}`);
                        });
                    }
                } else {
                    console.error('[Chart] KLINE fetch failed:', resKline.reason);
                }

                if (!controller.signal.aborted) {
                    setRangeData(newRangeData);
                    setLoading(false);
                }
            } catch (e) {
                if (e.name !== 'AbortError') {
                    console.error('[Chart] fetchAllChartData error:', e);
                    setError(e.message);
                    setLoading(false);
                }
            }
        };

        // 並行發送 detail + chart 請求
        fetchDetailData();
        fetchAllChartData();

        return () => controller.abort();
    }, [stock, language]);

    useEffect(() => {
        if (rangeData[selectedRange]) {
            setChartData(rangeData[selectedRange].data);
            setLoading(false);
        } else {
            setLoading(true);
        }
    }, [selectedRange, rangeData]);

    // 取得當前 range 的 baseline
    const currentBaseline = rangeData[selectedRange]?.baseline ?? null;

    // IntersectionObserver - 監聽區塊可見性以同步 Tab 狀態
    useEffect(() => {
        if (!contentRef.current) return;

        const observer = new IntersectionObserver(
            (entries) => {
                entries.forEach(entry => {
                    if (entry.isIntersecting && entry.intersectionRatio >= 0.3) {
                        if (entry.target.id === 'section-chart') {
                            setActiveTab('chart');
                        } else if (entry.target.id === 'section-key') {
                            setActiveTab('key');
                        } else if (entry.target.id === 'section-info') {
                            setActiveTab('info');
                        }
                    }
                });
            },
            {
                root: contentRef.current,
                threshold: [0.3]
            }
        );

        if (chartRef.current) observer.observe(chartRef.current);
        if (keyRef.current) observer.observe(keyRef.current);
        if (infoRef.current) observer.observe(infoRef.current);

        return () => observer.disconnect();
    }, [stock]);

    // Tab 定義
    const tabs = [
        { id: 'chart', label: '圖表', ref: chartRef },
        { id: 'key', label: '主要', ref: keyRef },
        { id: 'info', label: '資訊', ref: infoRef }
    ];

    // 取得股票所屬行業
    const industry = stock?.indicators?.[IND_IDX.INDUSTRY];
    const industryChange = sectorAvgChanges?.[industry] || 0;
    const industryData = sectorData?.[industry];

    // 取得行業成分股
    const sectorStocks = useMemo(() => {
        if (!industry || !processedSectors) return [];
        const sector = processedSectors.find(s => s.name === industry);
        return sector ? sector.stocks : [];
    }, [industry, processedSectors]);

    if (!stock) return null;

    // Header Data
    const price = stock.indicators[0];
    const changePercent = stock.indicators[1];
    const changeAmount = stock.indicators[2];
    const isUp = changePercent >= 0;
    const colorClass = isUp ? 'text-emerald-500' : 'text-red-500';
    const sign = changeAmount > 0 ? '+' : '';

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4"
            onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
            <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />

            <div className="relative w-full max-w-[80vw] max-h-[80vh] landscape:w-full landscape:h-full landscape:max-w-none landscape:max-h-none landscape:rounded-none landscape:m-0 bg-white dark:bg-gray-900 rounded-xl shadow-2xl border border-gray-200 dark:border-gray-700 flex flex-col overflow-hidden">
                <div className="p-4 border-b border-gray-200 dark:border-gray-700">
                    <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                            <img src={`https://assets.lbkrs.com/ticker/${stock.counter_id}.png`}
                                className="w-10 h-10 rounded-full"
                                onError={(e) => e.target.style.display = 'none'} />
                            <div>
                                <div className="font-bold text-lg dark:text-white">{stock.name}</div>
                                <div className="text-sm text-gray-500">{stock.code || stock.symbol}</div>
                            </div>
                        </div>
                        <div className="flex items-center gap-4">
                            <div className={`text-right flex flex-col items-end ${colorClass}`}>
                                <div className="font-bold text-xl flex items-center gap-1 leading-none">
                                    {formatNumber(price)}
                                    <span className="text-lg">{isUp ? '↑' : '↓'}</span>
                                </div>
                                <div className="text-sm font-medium flex items-center gap-1 mt-0.5">
                                    <span>{sign}{formatNumber(changeAmount)}</span>
                                    <span>({formatPercent(changePercent)})</span>
                                </div>
                            </div>
                            <button onClick={onClose} className="p-2 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-full">
                                <svg className="w-5 h-5 dark:text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                                </svg>
                            </button>
                        </div>
                    </div>

                    {/* Industry SectorCard - 行業方塊 */}
                    {industry && industry !== '-' && (
                        <div className="mt-3">
                            <SectorCard
                                name={industry}
                                count={industryData?.stockCount || sectorStocks.length}
                                change={industryChange}
                                maxVal={globalMaxVal || 0.1}
                                onClick={() => setShowSectorStocks(prev => !prev)}
                                isSelected={showSectorStocks}
                            />
                        </div>
                    )}
                </div>

                <div className="relative flex-1 flex flex-col landscape:flex-row min-h-0 overflow-hidden">
                    {/* Tab Header - Portrait Only */}
                    <div className="landscape:hidden">
                        <DetailTabHeader tabs={tabs} activeTab={activeTab} onTabClick={setActiveTab} />
                    </div>

                    {/* Left Column: Info Grid - Landscape Only */}
                    <div className="hidden landscape:block w-[35%] h-full overflow-y-auto border-r border-gray-200 dark:border-gray-700 scroll-container">
                        {/* 主要指標卡片 - Landscape */}
                        <KeyMetricsPanel
                            detailData={detailData}
                            loading={detailLoading}
                            currentPrice={stock.indicators[0]}
                        />
                        <StockInfoGrid
                            data={detailData}
                            loading={detailLoading}
                            className="grid grid-cols-1 xl:grid-cols-2 gap-x-6 gap-y-0 p-4"
                        />
                    </div>

                    {/* Right Column / Main Content */}
                    <div className="flex-1 overflow-y-auto landscape:w-[65%] landscape:h-full landscape:overflow-hidden landscape:flex landscape:flex-row" ref={contentRef}>
                        {/* 圖表區塊 (Chart Block) */}
                        <div ref={chartRef} id="section-chart" className="p-4 landscape:p-0 landscape:flex-1 landscape:min-w-0 landscape:flex landscape:flex-col landscape:h-full landscape:relative">
                            <div className="mb-4 landscape:mb-0 landscape:flex-1 landscape:relative landscape:h-full">
                                <StockChart data={chartData} baseline={currentBaseline} loading={loading} stockName={stock.name} />
                            </div>
                            {/* Portrait Switcher */}
                            <div className="landscape:hidden">
                                <TimeRangeSwitcher selectedRange={selectedRange} onRangeChange={setSelectedRange} rangeData={rangeData} />
                            </div>
                        </div>

                        {/* Landscape Switcher (Right side) */}
                        <div className="hidden landscape:flex flex-col border-l border-gray-200 dark:border-gray-700 bg-gray-50/50 dark:bg-gray-800/20 w-26 min-w-[6.5rem]">
                            <TimeRangeSwitcher
                                selectedRange={selectedRange}
                                onRangeChange={setSelectedRange}
                                rangeData={rangeData}
                                className="flex flex-col gap-2 p-2 h-full overflow-y-auto no-scrollbar overscroll-y-contain"
                            />
                        </div>

                        {/* 主要區塊 - Portrait Only */}
                        <div ref={keyRef} id="section-key" className="mt-4 landscape:hidden">
                            <KeyMetricsPanel
                                detailData={detailData}
                                loading={detailLoading}
                                currentPrice={stock.indicators[0]}
                            />
                        </div>

                        {/* 資訊區塊 - Portrait Only */}
                        <div ref={infoRef} id="section-info" className="mt-4 landscape:hidden">
                            <StockInfoGrid data={detailData} loading={detailLoading} />
                        </div>
                    </div>

                    {/* 行業成分股明細 - 覆蓋層 (Overlay) */}
                    {showSectorStocks && sectorStocks.length > 0 && (
                        <div className="absolute inset-0 z-20 bg-white dark:bg-gray-900 flex flex-col border-t border-gray-200 dark:border-gray-700">
                            <StockTable
                                stocks={sectorStocks}
                                timeRangeIdx={timeRangeIdx || IND_IDX.CHG_1D}
                                className="h-full"
                            />
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};



// ========================================
// Fear & Greed Index (恐貪指數) Components
// ========================================

// Constants & Helpers
const FG_RANGES = [
    { min: 0, max: 19, label: '極度恐懼', color: '#ef4444', textClass: 'text-red-500' },     // 0-19 Red
    { min: 20, max: 39, label: '恐懼', color: '#f97316', textClass: 'text-orange-500' },     // 20-39 Orange
    { min: 40, max: 59, label: '中性', color: '#eab308', textClass: 'text-yellow-500' },     // 40-59 Yellow
    { min: 60, max: 79, label: '貪婪', color: '#84cc16', textClass: 'text-lime-500' },       // 60-79 Light Green
    { min: 80, max: 100, label: '極度貪婪', color: '#22c55e', textClass: 'text-green-500' }, // 80-100 Green
];

const getFGStatus = (val) => {
    const num = Math.round(val);
    return FG_RANGES.find(r => num >= r.min && num <= r.max) || FG_RANGES[2];
};

const FEAR_GREED_DIRECT_URL = 'https://raw.githubusercontent.com/whit3rabbit/fear-greed-data/refs/heads/main/datasets/cnn_fear_greed.csv';

const parseFearGreedCSV = (csvText) => {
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

        // 若有重複日期，保留後出現者（符合盤後最新重跑）
        dateMap.set(date, {
            date,
            now: score,
            rating: rating || 'neutral',
        });
    }

    if (dateMap.size === 0) return null;

    // 依日期嚴格由舊至新遞增排序（Lightweight Charts 嚴格要求時間遞增）
    const items = Array.from(dateMap.values()).sort((a, b) => a.date.localeCompare(b.date));
    if (items.length === 0) return null;

    const latestIndex = items.length - 1;
    const latest = items[latestIndex];
    const prevItem = latestIndex > 0 ? items[latestIndex - 1] : latest;
    latest.previous_close = prevItem.now;

    // 以日曆天計算歷史回溯點（向前搜尋最接近且不大於目標日的交易日）
    const latestDateMs = new Date(latest.date + 'T00:00:00Z').getTime();
    const MS_PER_DAY = 24 * 60 * 60 * 1000;

    const findLookback = (daysAgo) => {
        const targetMs = latestDateMs - daysAgo * MS_PER_DAY;
        for (let i = latestIndex - 1; i >= 0; i--) {
            const itemMs = new Date(items[i].date + 'T00:00:00Z').getTime();
            if (itemMs <= targetMs) {
                return items[i].now;
            }
        }
        return items[0].now;
    };

    latest.one_week_ago = findLookback(7);
    latest.one_month_ago = findLookback(30);

    return items;
};

const fetchFearGreedData = async () => {
    const proxyUrl = API.feargreed("/datasets/cnn_fear_greed.csv");
    const fallbackUrl = FEAR_GREED_DIRECT_URL;

    const tryFetchAndParse = async (url, timeoutMs = 5000) => {
        const res = await fetch(url, {
            signal: AbortSignal.timeout(timeoutMs),
            cache: 'no-store'
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const text = await res.text();
        const data = parseFearGreedCSV(text);
        if (!data || data.length === 0) throw new Error('Empty parsed data');
        return data;
    };

    // 1. 優先嘗試反向代理端點（逾時 4 秒）
    try {
        return await tryFetchAndParse(proxyUrl, 4000);
    } catch (e) {
        console.warn('[FearGreed] Proxy fetch failed, falling back to direct URL...', e.message);
    }

    // 2. 代理超時或失敗時，Fallback 直連 GitHub Raw（逾時 6 秒）
    try {
        return await tryFetchAndParse(fallbackUrl, 6000);
    } catch (e) {
        console.error('[FearGreed] Direct fallback fetch error:', e);
        return null;
    }
};

// Header Widget Icon
const FearGreedWidget = ({ data, onClick }) => {
    if (!data || data.length === 0) return null;

    const currentItem = data[data.length - 1];
    const prevItem = data[data.length - 2];
    const val = Math.round(currentItem.now);
    const prevVal = prevItem ? Math.round(prevItem.now) : val;
    const status = getFGStatus(val);

    // Trend
    let TrendIcon = null;
    if (val > prevVal) TrendIcon = <span className="text-green-500 text-[10px] mr-0.5">▲</span>;
    else if (val < prevVal) TrendIcon = <span className="text-red-500 text-[10px] mr-0.5">▼</span>;

    // Gauge calculations
    // Radius 18, Stroke 4.
    // Arc length = PI * 18 ≈ 56.5
    const radius = 18;
    const circumference = Math.PI * radius;
    const progress = (val / 100) * circumference;

    return (
        <button
            onClick={onClick}
            className="flex items-center justify-center bg-gray-50 dark:bg-gray-800 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg border border-gray-200 dark:border-gray-700 transition-colors group px-2 py-1"
            title={`恐貪指數: ${status.label} (${val})`}
        >
            <div className="relative w-[44px] h-[24px] flex items-end justify-center">
                <svg width="44" height="24" viewBox="0 0 44 24" className="overflow-visible">
                    {/* Background Arc */}
                    <path d="M 2 22 A 18 18 0 0 1 42 22" fill="none" stroke="#e5e7eb" strokeWidth="4" strokeLinecap="round" className="dark:stroke-gray-700" />

                    {/* Active Arc */}
                    <path
                        d="M 2 22 A 18 18 0 0 1 42 22"
                        fill="none"
                        stroke={status.color}
                        strokeWidth="4"
                        strokeLinecap="round"
                        strokeDasharray={`${progress} ${circumference}`}
                        strokeDashoffset="0"
                    />
                </svg>

                {/* Centered Value & Triangle - Positioned at the bottom center inside the arc */}
                <div className="absolute bottom-0 left-0 right-0 flex items-baseline justify-center mb-0.5 transform translate-y-0.5">
                    {TrendIcon}
                    <span className={`text-sm font-bold font-mono leading-none ${status.textClass}`}>{val}</span>
                </div>
            </div>
        </button>
    );
};

// Large Gauge for Modal
const FearGreedGauge = ({ value }) => {
    const radius = 80;
    const strokeWidth = 16;
    const center = 100;

    const createSegment = (index, color) => {
        const startAngle = 180 + index * 36 + 2;
        const endAngle = 180 + (index + 1) * 36 - 2;

        const startRad = startAngle * Math.PI / 180;
        const endRad = endAngle * Math.PI / 180;

        const x1 = center + radius * Math.cos(startRad);
        const y1 = center + radius * Math.sin(startRad);
        const x2 = center + radius * Math.cos(endRad);
        const y2 = center + radius * Math.sin(endRad);

        // SVG Path: M start A r r 0 0 1 end
        return (
            <path
                key={index}
                d={`M ${x1} ${y1} A ${radius} ${radius} 0 0 1 ${x2} ${y2}`}
                fill="none"
                stroke={color}
                strokeWidth={strokeWidth}
                strokeLinecap="round"
            />
        );
    };

    // Dot Position
    const val = Math.max(0, Math.min(100, value));
    const angle = 180 + (val / 100) * 180;
    const rad = angle * Math.PI / 180;
    // Position dot on the arc center line
    const dotX = center + radius * Math.cos(rad);
    const dotY = center + radius * Math.sin(rad);

    return (
        <div className="relative w-[200px] h-[110px] flex justify-center">
            <svg width="200" height="110" viewBox="0 0 200 110">
                {FG_RANGES.map((r, i) => createSegment(i, r.color))}

                {/* Indicator Dot */}
                <circle
                    cx={dotX}
                    cy={dotY}
                    r="14"
                    fill="white"
                    stroke="rgba(0,0,0,0.2)"
                    strokeWidth="2"
                    className="drop-shadow-md transition-all duration-500 ease-out"
                />
                {/* Inner Dot */}
                <circle
                    cx={dotX}
                    cy={dotY}
                    r="8"
                    fill={FG_RANGES.find(r => val >= r.min && val <= r.max)?.color || '#eab308'}
                    className="transition-all duration-500 ease-out"
                />
            </svg>
        </div>
    );
};

// Historical Chart with multi-color line segments
const FearGreedChart = ({ data, timeRange }) => {
    const chartContainerRef = useRef(null);
    const chartRef = useRef(null);
    const seriesListRef = useRef([]);

    // Get color for a value based on FG_RANGES
    const getColor = (value) => {
        const range = FG_RANGES.find(r => value >= r.min && value <= r.max);
        return range ? range.color : '#eab308';
    };

    // Filter data based on timeRange
    const chartData = useMemo(() => {
        if (!data) return [];
        const now = new Date();
        let cutoffDate = new Date(0); // All

        if (timeRange === '1M') {
            cutoffDate = new Date();
            cutoffDate.setMonth(now.getMonth() - 1);
        } else if (timeRange === '1Y') {
            cutoffDate = new Date();
            cutoffDate.setFullYear(now.getFullYear() - 1);
        }

        return data
            .map(item => ({
                time: item.date, // String 'YYYY-MM-DD' works for Lightweight Charts
                value: item.now,
                dateObj: new Date(item.date)
            }))
            .filter(d => d.dateObj >= cutoffDate)
            .map(({ time, value }) => ({ time, value }));
    }, [data, timeRange]);

    // Create colored segments for multi-color line
    const createColoredSegments = (chartData) => {
        if (chartData.length === 0) return [];
        const segments = []; // { color, data: [{time, value}] }
        let currentSegment = null;

        for (let i = 0; i < chartData.length; i++) {
            const point = chartData[i];
            const color = getColor(point.value);

            if (!currentSegment || currentSegment.color !== color) {
                // Start new segment
                if (currentSegment && currentSegment.data.length > 0) {
                    // Add transition point to old segment
                    currentSegment.data.push({ ...point });
                }
                currentSegment = { color, data: [] };
                // Add previous point as transition start
                if (i > 0) {
                    currentSegment.data.push({ ...chartData[i - 1] });
                }
                currentSegment.data.push({ ...point });
                segments.push(currentSegment);
            } else {
                currentSegment.data.push({ ...point });
            }
        }
        return segments;
    };

    // Find min/max values for markers
    const extremes = useMemo(() => {
        if (chartData.length === 0) return { min: null, max: null };
        let minPoint = chartData[0];
        let maxPoint = chartData[0];
        for (const point of chartData) {
            if (point.value < minPoint.value) minPoint = point;
            if (point.value > maxPoint.value) maxPoint = point;
        }
        return { min: minPoint, max: maxPoint };
    }, [chartData]);

    useEffect(() => {
        if (!chartContainerRef.current) return;

        const chart = createChart(chartContainerRef.current, {
            layout: { background: { type: 'solid', color: 'transparent' }, textColor: '#9CA3AF', attributionLogo: false },
            grid: { vertLines: { visible: false }, horzLines: { color: 'rgba(42, 46, 57, 0.1)' } },
            rightPriceScale: {
                borderVisible: false,
                visible: true,
                autoScale: false,
                scaleMargins: { top: 0.05, bottom: 0.05 },
            },
            timeScale: { borderVisible: false, fixLeftEdge: true, fixRightEdge: true },
            handleScroll: false,
            handleScale: false,
            crosshair: {
                vertLine: {
                    labelVisible: true,
                    labelBackgroundColor: '#4B5563',
                },
                horzLine: {
                    labelVisible: true,
                    labelBackgroundColor: '#4B5563',
                }
            },
            localization: {
                priceFormatter: (price) => {
                    if (price < 0 || price > 100) return "";
                    return Math.round(price).toString();
                },
                dateFormat: 'yyyy/MM/dd',
            },
        });

        // 自訂價格刻度：顯示 0/20/40/60/80/100
        chart.priceScale('right').applyOptions({
            autoScale: false,
            minValue: -10,
            maxValue: 110,
            scaleMargins: { top: 0.02, bottom: 0.02 },
        });

        // 動態更新 Y 軸 crosshair 標示顏色（根據數值對應區間顏色）
        chart.subscribeCrosshairMove((param) => {
            if (param.seriesData && param.seriesData.size > 0) {
                let value = null;
                param.seriesData.forEach((data) => {
                    if (data.value !== undefined) value = data.value;
                });
                if (value !== null) {
                    const color = getColor(value);
                    chart.applyOptions({
                        crosshair: {
                            horzLine: {
                                labelBackgroundColor: color,
                            }
                        }
                    });
                }
            }
        });

        chartRef.current = chart;
        seriesListRef.current = [];

        const resizeObserver = new ResizeObserver(entries => {
            if (entries.length > 0 && chartRef.current) {
                const { width, height } = entries[0].contentRect;
                if (width > 0 && height > 0) {
                    chartRef.current.resize(width, height);
                    chartRef.current.timeScale().fitContent();
                }
            }
        });
        resizeObserver.observe(chartContainerRef.current);

        return () => {
            resizeObserver.disconnect();
            chart.remove();
            chartRef.current = null;
            seriesListRef.current = [];
        };
    }, []);

    // Update series when chartData changes
    useEffect(() => {
        if (!chartRef.current) return;

        // Remove old series
        seriesListRef.current.forEach(s => {
            try { chartRef.current.removeSeries(s); } catch (e) { }
        });
        seriesListRef.current = [];

        if (chartData.length === 0) return;

        // Create colored segments
        const segments = createColoredSegments(chartData);

        // Create a series for each segment
        segments.forEach((segment, idx) => {
            const series = chartRef.current.addSeries(LineSeries, {
                color: segment.color,
                lineWidth: 2,
                crosshairMarkerVisible: idx === segments.length - 1, // Only last segment shows crosshair
                crosshairMarkerRadius: 4,
                priceScaleId: 'right',
                lastValueVisible: false,
                priceLineVisible: false,
                autoscaleInfoProvider: () => ({
                    priceRange: { minValue: -10, maxValue: 110 },
                }),
            });
            series.setData(segment.data);
            seriesListRef.current.push(series);
        });

        // Add reference lines at 20, 40, 60, 80
        if (seriesListRef.current.length > 0) {
            const mainSeries = seriesListRef.current[0];
            const commonOptions = { lineWidth: 1, lineStyle: 2, axisLabelVisible: false };

            mainSeries.createPriceLine({ price: 20, color: 'rgba(239, 68, 68, 0.5)', ...commonOptions }); // Red
            mainSeries.createPriceLine({ price: 40, color: 'rgba(249, 115, 22, 0.5)', ...commonOptions }); // Orange
            mainSeries.createPriceLine({ price: 60, color: 'rgba(132, 204, 22, 0.5)', ...commonOptions }); // Lime
            mainSeries.createPriceLine({ price: 80, color: 'rgba(34, 197, 94, 0.5)', ...commonOptions }); // Green
        }

        // Add min/max markers to the correct series
        if (seriesListRef.current.length > 0 && extremes.min && extremes.max) {
            const markersBySeries = new Map(); // seriesIndex -> markers[]

            const addMarkerToSeries = (point, position, shape) => {
                // Find which segment contains this point
                for (let i = 0; i < segments.length; i++) {
                    const hasPoint = segments[i].data.some(d => d.time === point.time);
                    if (hasPoint) {
                        if (!markersBySeries.has(i)) markersBySeries.set(i, []);
                        markersBySeries.get(i).push({
                            time: point.time,
                            position,
                            color: getColor(point.value),
                            shape,
                            text: Math.round(point.value).toString(),
                        });
                        break; // Only add to the first matching series
                    }
                }
            };

            addMarkerToSeries(extremes.min, 'belowBar', 'arrowUp');

            if (extremes.max.time !== extremes.min.time) {
                addMarkerToSeries(extremes.max, 'aboveBar', 'arrowDown');
            }

            // Apply markers
            markersBySeries.forEach((markers, seriesIndex) => {
                const series = seriesListRef.current[seriesIndex];
                if (series) {
                    markers.sort((a, b) => a.time.localeCompare(b.time));
                    createSeriesMarkers(series, markers);
                }
            });
        }

        chartRef.current.timeScale().fitContent();
    }, [chartData, extremes]);

    return <div ref={chartContainerRef} className="w-full h-64" />;
};

const FearGreedModal = ({ isOpen, onClose, data }) => {
    const [timeRange, setTimeRange] = useState('1Y');
    const scrollRef = useRef(null);

    // Calculate Percentile
    const percentile = useMemo(() => {
        if (!data || data.length === 0) return 0;
        const latest = data[data.length - 1].now;

        // Filter data based on selected range for percentile calc
        const now = new Date();
        let cutoffDate = new Date(0);
        if (timeRange === '1M') cutoffDate.setMonth(now.getMonth() - 1);
        else if (timeRange === '1Y') cutoffDate.setFullYear(now.getFullYear() - 1);

        const rangeData = data.filter(d => new Date(d.date) >= cutoffDate);
        const countLower = rangeData.filter(d => d.now < latest).length;
        return Math.round((countLower / rangeData.length) * 100);
    }, [data, timeRange]);

    // Handle ESC key to close
    useEffect(() => {
        const handleKeyDown = (e) => {
            if (e.key === 'Escape' && isOpen) {
                onClose();
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [isOpen, onClose]);

    if (!isOpen || !data || data.length === 0) return null;

    const current = data[data.length - 1];
    const prev = data[data.length - 2]; // Yesterday (actual trading day)
    // API provides one_week_ago, one_month_ago in the item? 
    // The JSON structure says item has { now, previous_close, one_week_ago, one_month_ago, one_year_ago }
    // Let's use the current item's history fields if available

    const history = [
        { label: '昨天', val: current.previous_close },
        { label: '上週', val: current.one_week_ago },
        { label: '上月', val: current.one_month_ago },
    ];

    const status = getFGStatus(current.now);
    const val = Math.round(current.now);
    const prevVal = Math.round(current.previous_close);

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm"
            onClick={(e) => e.target === e.currentTarget && onClose()}>
            <div className="bg-white dark:bg-gray-900 w-full max-w-md rounded-2xl shadow-2xl overflow-hidden border border-gray-200 dark:border-gray-800 flex flex-col max-h-[90vh]">
                {/* Header */}
                <div className="flex justify-between items-center p-4 border-b border-gray-100 dark:border-gray-800">
                    <h2 className="text-lg font-bold text-gray-900 dark:text-white">恐懼與貪婪指數</h2>
                    <button onClick={onClose} className="p-1 rounded-full hover:bg-gray-100 dark:hover:bg-gray-800 text-gray-500">
                        <CloseIcon />
                    </button>
                </div>

                {/* Scrollable Content */}
                <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-6 scroll-lock-vertical">
                    {/* Gauge + History 並排區域 */}
                    <div className="flex items-center gap-3">
                        {/* 左側：Gauge 儀表板 */}
                        <div className="flex-1 flex flex-col items-center min-w-0">
                            <FearGreedGauge value={current.now} />
                            <div className="flex items-baseline gap-2 -mt-16 z-10">
                                {val > prevVal && <span className="text-green-500 text-xl">▲</span>}
                                {val < prevVal && <span className="text-red-500 text-xl">▼</span>}
                                <span className={`text-5xl font-bold ${status.textClass}`}>{val}</span>
                            </div>
                            <div className={`text-xl font-bold ${status.textClass}`}>{status.label}</div>
                        </div>
                        {/* 右側：歷史數據垂直列表 */}
                        <div className="flex flex-col gap-2 shrink-0">
                            {history.map((h, i) => {
                                const hStatus = getFGStatus(h.val);
                                return (
                                    <div key={i} className="flex items-center gap-2 px-3 py-2 bg-gray-50 dark:bg-gray-800/50 rounded-xl">
                                        <span className="text-xs text-gray-500 dark:text-gray-400 w-7">{h.label}</span>
                                        <div className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: hStatus.color }}></div>
                                        <span className="text-sm font-bold dark:text-white font-mono">{Math.round(h.val)}</span>
                                        <span className={`text-xs ${hStatus.textClass}`}>{hStatus.label}</span>
                                    </div>
                                );
                            })}
                        </div>
                    </div>

                    {/* Chart Controls */}
                    <div className="flex justify-between items-center mt-2">
                        <div className="flex bg-gray-100 dark:bg-gray-800 p-1 rounded-lg">
                            {['1M', '1Y', 'All'].map(r => (
                                <button
                                    key={r}
                                    onClick={() => setTimeRange(r)}
                                    className={`px-3 py-1 text-xs font-bold rounded-md transition-all ${timeRange === r
                                        ? 'bg-white dark:bg-gray-700 shadow-sm text-gray-900 dark:text-white'
                                        : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200'
                                        }`}
                                >
                                    {{ '1M': '近1月', '1Y': '近1年', 'All': '全部' }[r]}
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* Stats */}
                    <div className="flex justify-between items-center px-2">
                        <div>
                            <div className="text-xs text-gray-500">恐貪指數</div>
                            <div className={`font-bold ${status.textClass}`}>{status.label} {val}</div>
                        </div>
                        <div className="text-right">
                            <div className="text-xs text-gray-500">指數百分位</div>
                            <div className="font-bold text-gray-900 dark:text-white font-mono">{percentile}%</div>
                        </div>
                    </div>

                    {/* Chart */}
                    <div className="bg-gray-50 dark:bg-gray-800/30 rounded-xl p-2 h-64 overflow-hidden border border-gray-100 dark:border-gray-800">
                        <FearGreedChart data={data} timeRange={timeRange} />
                    </div>

                    <div className="text-[10px] text-gray-400 text-center">
                        更新時間: {current.date}
                    </div>
                </div>
            </div>
        </div>
    );
};

// Market Breadth Modal - 市場寬度詳細資訊
const MarketBreadthModal = ({ isOpen, onClose, data }) => {
    // ESC 鍵關閉
    useEffect(() => {
        const handleKeyDown = (e) => {
            if (e.key === 'Escape' && isOpen) {
                onClose();
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [isOpen, onClose]);

    if (!isOpen || !data) return null;

    const { up, down, flat, total, distribution } = data;

    // 級距標籤
    const labels = ['<-7%', '-7~-5%', '-5~-3%', '-3~0%', '0%', '0~+3%', '+3~+5%', '+5~+7%', '>+7%'];

    // 計算百分比
    const getPercentage = (value) => total > 0 ? ((value / total) * 100).toFixed(1) : '0.0';

    // 判斷級距顏色（根據漲跌）
    const getBarColor = (index) => {
        if (index <= 3) return 'bg-red-500'; // 下跌
        if (index === 4) return 'bg-gray-400'; // 持平
        return 'bg-green-500'; // 上漲
    };

    const getTextColor = (index) => {
        if (index <= 3) return 'text-red-500';
        if (index === 4) return 'text-gray-500';
        return 'text-green-500';
    };

    // 找出最大值用於縮放長條圖
    const maxCount = Math.max(...distribution);

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm"
            onClick={(e) => e.target === e.currentTarget && onClose()}>
            <div className="bg-white dark:bg-gray-900 w-full max-w-md rounded-2xl shadow-2xl overflow-hidden border border-gray-200 dark:border-gray-800 flex flex-col max-h-[90vh]">
                {/* Header */}
                <div className="flex justify-between items-center p-4 border-b border-gray-100 dark:border-gray-800">
                    <h2 className="text-lg font-bold text-gray-900 dark:text-white">漲跌分佈</h2>
                    <button onClick={onClose} className="p-1 rounded-full hover:bg-gray-100 dark:hover:bg-gray-800 text-gray-500">
                        <CloseIcon />
                    </button>
                </div>

                {/* Content */}
                <div className="flex-1 overflow-y-auto p-4 space-y-6">
                    {/* 總結進度條 */}
                    <div className="space-y-3">
                        <div className="flex justify-between text-sm">
                            <span className="text-gray-600 dark:text-gray-400">市場概況</span>
                            <span className="text-gray-900 dark:text-gray-100 font-medium">{(up + down + flat).toLocaleString()} 檔股票</span>
                        </div>
                        {/* 三色進度條 */}
                        <div className="h-4 flex rounded-full overflow-hidden">
                            {down > 0 && (
                                <div
                                    className="bg-red-500 flex items-center justify-center text-[10px] text-white font-medium"
                                    style={{ width: `${(down / total) * 100}%` }}
                                >
                                    {((down / total) * 100) >= 8 && down}
                                </div>
                            )}
                            {flat > 0 && (
                                <div
                                    className="bg-gray-400 flex items-center justify-center text-[10px] text-white font-medium"
                                    style={{ width: `${(flat / total) * 100}%` }}
                                >
                                    {((flat / total) * 100) >= 8 && flat}
                                </div>
                            )}
                            {up > 0 && (
                                <div
                                    className="bg-green-500 flex items-center justify-center text-[10px] text-white font-medium"
                                    style={{ width: `${(up / total) * 100}%` }}
                                >
                                    {((up / total) * 100) >= 8 && up}
                                </div>
                            )}
                        </div>
                        {/* 圖例 */}
                        <div className="flex justify-between text-xs">
                            <div className="flex items-center gap-1.5">
                                <div className="w-2 h-2 rounded-full bg-red-500"></div>
                                <span className="text-red-500 font-medium">下跌 {down}</span>
                                <span className="text-gray-400">({getPercentage(down)}%)</span>
                            </div>
                            <div className="flex items-center gap-1.5">
                                <div className="w-2 h-2 rounded-full bg-gray-400"></div>
                                <span className="text-gray-500 font-medium">持平 {flat}</span>
                                <span className="text-gray-400">({getPercentage(flat)}%)</span>
                            </div>
                            <div className="flex items-center gap-1.5">
                                <div className="w-2 h-2 rounded-full bg-green-500"></div>
                                <span className="text-green-500 font-medium">上漲 {up}</span>
                                <span className="text-gray-400">({getPercentage(up)}%)</span>
                            </div>
                        </div>
                    </div>

                    {/* 分隔線 */}
                    <div className="border-t border-gray-200 dark:border-gray-700"></div>

                    {/* 9級距直方圖 */}
                    <div className="space-y-3">
                        <div className="text-sm text-gray-600 dark:text-gray-400">漲跌幅級距分佈</div>
                        <div className="space-y-2">
                            {distribution.map((count, index) => {
                                const percentage = getPercentage(count);
                                const barWidth = maxCount > 0 ? (count / maxCount) * 100 : 0;

                                return (
                                    <div key={index} className="flex items-center gap-3">
                                        {/* 標籤 */}
                                        <div className={`w-16 text-xs font-medium ${getTextColor(index)}`}>
                                            {labels[index]}
                                        </div>
                                        {/* 長條圖 */}
                                        <div className="flex-1 h-6 bg-gray-100 dark:bg-gray-800 rounded-md overflow-hidden relative">
                                            <div
                                                className={`h-full ${getBarColor(index)} transition-all duration-500 ease-out`}
                                                style={{ width: `${barWidth}%` }}
                                            ></div>
                                        </div>
                                        {/* 數值 */}
                                        <div className="w-16 text-right">
                                            <span className="text-xs font-medium text-gray-700 dark:text-gray-300">{count}</span>
                                            <span className="text-[10px] text-gray-400 ml-1">({percentage}%)</span>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>


                </div>
            </div>
        </div>
    );
};
const App = () => {

    // ========================================
    // App - 主應用程式元件
    // ----------------------------------------
    // 整合所有子元件與狀態管理
    // ========================================

    // State
    // 讀取市場設定（預設：美股）
    const [market, setMarket] = useState(() => {
        const saved = localStorage.getItem('market');
        return saved || 'US';
    });
    // 讀取時間週期設定（預設：1D）
    const [timeRange, setTimeRange] = useState(() => {
        const saved = localStorage.getItem('timeRange');
        const savedIdx = parseInt(saved, 10);
        return !isNaN(savedIdx) && savedIdx >= 0 && savedIdx < TIME_RANGES.length ? TIME_RANGES[savedIdx] : TIME_RANGES[0];
    });
    // 讀取排行模式設定（預設：成交排行）
    const [viewMode, setViewMode] = useState(() => {
        const saved = localStorage.getItem('viewMode');
        return saved || 'turnover';
    });
    const [selectedSector, setSelectedSector] = useState(null);
    const [splitViewSector, setSplitViewSector] = useState(null); // Split View 控制
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);
    const [rawData, setRawData] = useState([]);
    const [barsVisible, setBarsVisible] = useState(true); // 標題欄/導航欄可見性
    const [showScrollTop, setShowScrollTop] = useState(false); // 回到頂部按鈕顯示狀態
    // 背景刷新狀態：有緩存時 loading=false，用 isRefreshing 表示背景圖示完成
    const [isRefreshing, setIsRefreshing] = useState(false);

    // 搜尋相關狀態
    const [searchOpen, setSearchOpen] = useState(false);
    const [highlightedStock, setHighlightedStock] = useState(null);
    const [allStocksData, setAllStocksData] = useState({ US: [], HK: [] }); // 跨市場搜尋用

    // Race condition guard：每次 fetchData 呼叫遞增，完成時若 ID 不符則丟棄
    const fetchIdRef = useRef(0);
    // 預載另一市場的 race condition guard
    const fetchOtherMarketIdRef = useRef(0);

    // Fear & Greed Index State
    const [fearGreedData, setFearGreedData] = useState([]);
    const [fearGreedModalOpen, setFearGreedModalOpen] = useState(false);
    const [marketBreadthModalOpen, setMarketBreadthModalOpen] = useState(false);

    // 股票詳情 Modal 狀態
    const [selectedStock, setSelectedStock] = useState(null);
    const handleStockClick = (stock) => setSelectedStock(stock);
    const handleCloseStockModal = () => setSelectedStock(null);

    // 52 週區間預載狀態
    const [visibleStocksForPrefetch, setVisibleStocksForPrefetch] = useState([]);
    const weekRange52CacheRef = useRef(null);
    if (weekRange52CacheRef.current === null) {
        // 首次渲染：從 localStorage 復原 52 週快取（TTL 24 小時，高低點不常變動）
        try {
            const raw = localStorage.getItem('weekRange52Cache');
            if (raw) {
                const { ts, data } = JSON.parse(raw);
                if (Date.now() - ts < 24 * 60 * 60 * 1000) {
                    weekRange52CacheRef.current = new Map(Object.entries(data));
                }
            }
        } catch { /* 忽略損壞的快取 */ }
        if (!weekRange52CacheRef.current) weekRange52CacheRef.current = new Map();
    }
    const weekRange52PendingRef = useRef(new Set());  // 正在抓取的 ID
    const weekRange52FailedRef = useRef(new Map());   // 失敗的 ID → 重試次數
    const [weekRange52Version, setWeekRange52Version] = useState(0); // 觸發重渲染用

    // 52 週區間可視區域批次預載
    useEffect(() => {
        if (!visibleStocksForPrefetch?.length) return;

        const controller = new AbortController();
        const cache = weekRange52CacheRef.current;
        const pending = weekRange52PendingRef.current;
        const failed = weekRange52FailedRef.current;
        const MAX_RETRIES = 1;

        // 篩選出需要抓取的股票（未快取且未在抓取中）
        // 也納入失敗但重試次數未達上限的 ID
        const queue = visibleStocksForPrefetch.filter(s => {
            if (!s.counter_id || cache.has(s.counter_id) || pending.has(s.counter_id)) return false;
            const retries = failed.get(s.counter_id) || 0;
            return retries <= MAX_RETRIES;
        });
        if (queue.length === 0) return;

        const BATCH_SIZE = 10;
        const BATCH_DELAY = 50;
        let batchIdx = 0;

        const processBatch = async () => {
            if (controller.signal.aborted) return;
            const batch = queue.slice(batchIdx, batchIdx + BATCH_SIZE);
            if (batch.length === 0) return;
            batchIdx += BATCH_SIZE;

            await Promise.allSettled(
                batch.map(async (stock) => {
                    const id = stock.counter_id;
                    pending.add(id);
                    try {
                        const url = API.lbkrs(DETAIL_API(id));
                        const res = await fetch(url, { signal: controller.signal });
                        const json = await res.json();
                        const yh = parseFloat(json.data?.year_high);
                        const yl = parseFloat(json.data?.year_low);
                        if (!isNaN(yh) && !isNaN(yl)) {
                            cache.set(id, { yearHigh: yh, yearLow: yl });
                        }
                    } catch (e) {
                        // abort 不記錄為失敗
                        if (e?.name !== 'AbortError') {
                            failed.set(id, (failed.get(id) || 0) + 1);
                        }
                    }
                    finally { pending.delete(id); }
                })
            );
            // 觸發重渲染以顯示新圓環
            setWeekRange52Version(v => v + 1);
            // 持久化到 localStorage
            try {
                const obj = Object.fromEntries(cache);
                localStorage.setItem('weekRange52Cache', JSON.stringify({ ts: Date.now(), data: obj }));
            } catch { /* localStorage 可能已滿，忽略 */ }
            // 繼續下一批
            if (!controller.signal.aborted && batchIdx < queue.length) {
                setTimeout(processBatch, BATCH_DELAY);
            }
        };

        // 延遲 300ms 開始（等捲動穩定後再抓）
        const timer = setTimeout(processBatch, 300);
        return () => { controller.abort(); clearTimeout(timer); };
    }, [visibleStocksForPrefetch]);


    // 設定相關狀態
    const [settingsOpen, setSettingsOpen] = useState(false);
    // 字型大小：基準為原本的 90%（現為 100%），範圍 50%-200%，每次 10%
    const BASE_FONT_SIZE = 14.4; // 原本的 16 * 0.9 = 14.4px
    const [fontSizePercent, setFontSizePercent] = useState(() => {
        const saved = localStorage.getItem('fontSizePercent');
        const parsed = parseInt(saved, 10);
        return saved && !isNaN(parsed) && parsed >= 50 && parsed <= 200 ? parsed : 100;
    });

    // 讀取語言設定（預設：繁體中文 zh-HK）
    const [language, setLanguage] = useState(() => {
        const saved = localStorage.getItem('language');
        return saved && LANGUAGES[saved] ? saved : DEFAULT_LANGUAGE;
    });

    // 儲存字型大小到 localStorage
    useEffect(() => {
        localStorage.setItem('fontSizePercent', fontSizePercent.toString());
        document.documentElement.style.fontSize = `${BASE_FONT_SIZE * fontSizePercent / 100}px`;
    }, [fontSizePercent]);

    // 增減字型大小
    const increaseFontSize = () => setFontSizePercent(prev => Math.min(prev + 10, 200));
    const decreaseFontSize = () => setFontSizePercent(prev => Math.max(prev - 10, 50));
    const resetFontSize = () => setFontSizePercent(100);

    // 重置所有設定為預設值
    const resetAllSettings = () => {
        setDarkMode(true);          // 預設暗黑模式
        setFontSizePercent(100);    // 預設字型 100%
        setMarket('US');            // 預設美股
        setViewMode('turnover');    // 預設成交排行
        setTimeRange(TIME_RANGES[0]); // 預設 1D

        // 清除所有資料緩存（stockdata_ 前綴），下次重整強制重新抓取
        const keysToRemove = Object.keys(localStorage).filter(k => k.startsWith('stockdata_'));
        keysToRemove.forEach(k => localStorage.removeItem(k));
        // 清除 52 週區間快取
        localStorage.removeItem('weekRange52Cache');
    };

    // 讀取暗黑模式設定
    const [darkMode, setDarkMode] = useState(() => {
        const saved = localStorage.getItem('darkMode');
        return saved !== null ? saved === 'true' : true;
    });

    // 儲存暗黑模式設定
    useEffect(() => {
        localStorage.setItem('darkMode', darkMode);
    }, [darkMode]);

    // 儲存市場設定
    useEffect(() => {
        localStorage.setItem('market', market);
    }, [market]);

    // 儲存時間週期設定
    useEffect(() => {
        const idx = TIME_RANGES.indexOf(timeRange);
        localStorage.setItem('timeRange', idx.toString());
    }, [timeRange]);

    // 儲存排行模式設定
    useEffect(() => {
        localStorage.setItem('viewMode', viewMode);
    }, [viewMode]);

    const sectorRefs = useRef({});
    const scrollContainerRef = useRef(null);
    const headerRef = useRef(null); // Header 元素參考
    const [headerHeight, setHeaderHeight] = useState(40); // Header 動態高度
    const lastScrollY = useRef(0); // 記錄上次滾動位置
    const scrollThreshold = 10; // 滾動閾值 (px)，避免過於敏感
    const hideTimerRef = useRef(null); // 回到頂部按鈕 5 秒自動隱藏計時器

    // 清除回到頂部按鈕計時器
    const clearHideTimer = () => {
        if (hideTimerRef.current) {
            clearTimeout(hideTimerRef.current);
            hideTimerRef.current = null;
        }
    };

    // 設定 5 秒自動隱藏
    const startHideTimer = () => {
        clearHideTimer();
        hideTimerRef.current = setTimeout(() => {
            setShowScrollTop(false);
        }, 5000);
    };

    // 組件卸載時清除計時器
    useEffect(() => {
        return () => clearHideTimer();
    }, []);

    // 動態測量 Header 高度
    useEffect(() => {
        if (!headerRef.current) return;
        const observer = new ResizeObserver((entries) => {
            for (const entry of entries) {
                setHeaderHeight(entry.contentRect.height);
            }
        });
        observer.observe(headerRef.current);
        setHeaderHeight(headerRef.current.offsetHeight);
        return () => observer.disconnect();
    }, []);

    // Effects
    useEffect(() => {
        document.documentElement.classList.toggle('dark', darkMode);
    }, [darkMode]);

    // 語言設定持久化
    useEffect(() => {
        localStorage.setItem('language', language);
    }, [language]);

    // 滾動方向偵測 - 控制標題欄與導航欄的隱藏/顯示
    const handleMainScroll = useCallback((e) => {
        const currentScrollY = e.target.scrollTop;
        const delta = currentScrollY - lastScrollY.current;

        // 只有超過閾值才觸發狀態變化
        if (Math.abs(delta) > scrollThreshold) {
            if (delta > 0 && currentScrollY > 50) {
                // 向下滾動且不在頂部 -> 隱藏
                setBarsVisible(false);
            } else if (delta < 0) {
                // 向上滾動 -> 顯示
                setBarsVisible(true);
            }
            lastScrollY.current = currentScrollY;
        }

        // 控制回到頂部按鈕的顯示/隱藏
        if (currentScrollY > 0) {
            setShowScrollTop(true);
            // 清除舊計時器並設定新的 5 秒自動隱藏
            if (hideTimerRef.current) {
                clearTimeout(hideTimerRef.current);
            }
            hideTimerRef.current = setTimeout(() => {
                setShowScrollTop(false);
            }, 5000);
        } else {
            setShowScrollTop(false);
            if (hideTimerRef.current) {
                clearTimeout(hideTimerRef.current);
                hideTimerRef.current = null;
            }
        }
    }, [scrollThreshold]);

    // 回到頂部
    const scrollToTop = () => {
        if (scrollContainerRef.current) {
            scrollContainerRef.current.scrollTo({ top: 0, behavior: 'smooth' });
        }
        setShowScrollTop(false);
        clearHideTimer();
    };

    useEffect(() => {
        fetchData();
        // Reset selection when market changes
        setSelectedSector(null);
    }, [market]);

    // 語言改變時重新抓取資料
    useEffect(() => {
        fetchData();
        // 同時重新抓取另一市場資料（如果已載入過）
        const otherMarket = market === 'US' ? 'HK' : 'US';
        if (allStocksData[otherMarket].length > 0) {
            fetchOtherMarketData(otherMarket);
        }
    }, [language]);

    // Scroll selected sector into view with offset for sticky header
    useEffect(() => {
        if (selectedSector && sectorRefs.current[selectedSector] && scrollContainerRef.current) {
            const cardElement = sectorRefs.current[selectedSector];
            const container = scrollContainerRef.current;
            const rowElement = cardElement.closest('tr');

            if (rowElement) {
                // Calculate position: Row's top position - Header height (approx 40px)
                // We subtract a bit more (e.g. 40px) to ensure the header doesn't cover it
                const headerHeight = 40;
                const targetTop = rowElement.offsetTop - headerHeight;

                container.scrollTo({
                    top: targetTop,
                    behavior: 'smooth'
                });
            }
        }
    }, [selectedSector]);

    // ========================================
    // 效能優化：資料緩存 key 工廠
    // ----------------------------------------
    // 格式：stockdata_<market>_<language>
    // TTL：5 分鐘（避免過時資料過久佔用）
    // ========================================
    const CACHE_TTL_MS = 5 * 60 * 1000; // 5 分鐘
    const getCacheKey = (mkt, lang) => `stockdata_${mkt}_${lang}`;
    const getFGCacheKey = () => 'stockdata_feargreed';

    // 讀取緩存，過期則返回 null
    const readCache = (key) => {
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

    // 寫入緩存
    const writeCache = (key, data) => {
        try {
            localStorage.setItem(key, JSON.stringify({ ts: Date.now(), data }));
        } catch (e) {
            // localStorage 可能已滿，忽略錯誤
            console.warn('writeCache failed:', e);
        }
    };

    const fetchData = async () => {
        setError(null);
        setIsRefreshing(true); // 請求開始，不管有沒有緩存都旋轉

        // Race condition guard：記錄本次請求 ID，fetch 完成時若已被新請求取代則丟棄
        const thisId = ++fetchIdRef.current;

        // 方案 A：先從 localStorage 讀取緩存，立即顯示舊資料
        const cacheKey = getCacheKey(market, language);
        const cached = readCache(cacheKey);
        // F&G 緩存也在此時立即讀取並套用，不等主資料 fetch
        const fgCached = readCache(getFGCacheKey());
        if (fetchIdRef.current === thisId) {
            if (cached) {
                setRawData(cached);
                setAllStocksData(prev => ({ ...prev, [market]: cached }));
                setLoading(false);
            } else {
                setLoading(true);
            }
            // F&G 有緩存就立即顯示，不必等主資料
            if (fgCached) setFearGreedData(fgCached);
        }

        try {
            const path = MARKETS[market].path + '&_t=' + Date.now() + '&locale=' + language;
            const proxyUrl = API.lbkrs(path);

            // 方案 B：並行呼叫主資料 API 與 Fear & Greed API（F&G 有緩存則跳過網路）
            const [res] = await Promise.all([
                fetch(proxyUrl, { cache: 'no-store' }),
                fgCached
                    ? Promise.resolve(null)
                    : fetchFearGreedData().then(fgData => {
                        if (fgData) {
                            setFearGreedData(fgData);
                            writeCache(getFGCacheKey(), fgData);
                        }
                    })
            ]);

            // fetch 完成後，檢查是否仍是最新的請求，若已過期則丟棄
            if (fetchIdRef.current !== thisId) return;

            if (!res.ok) throw new Error(`HTTP error! status: ${res.status}`);

            const json = await res.json();

            if (json.data && Array.isArray(json.data.list)) {
                const list = json.data.list;
                setRawData(list);
                setAllStocksData(prev => ({ ...prev, [market]: list }));

                // 方案 A：寫入緩存供下次使用
                writeCache(cacheKey, list);

                setLoading(false);

                // 刷新完成：結束動畫
                setIsRefreshing(false);

                // 方案 C：主資料完成後，延遲 3 秒再預載另一市場（避免競爭頻寬）
                const otherMarket = market === 'US' ? 'HK' : 'US';
                if (allStocksData[otherMarket].length === 0) {
                    setTimeout(() => fetchOtherMarketData(otherMarket), 3000);
                }

                return;
            } else {
                throw new Error('Invalid API response structure');
            }
        } catch (err) {
            // 若已被新請求取代，靜默丟棄
            if (fetchIdRef.current !== thisId) return;

            console.error("Fetch failed:", err);
            // 若有緩存舊資料，不顯示錯誤（靜默降級）
            if (!cached) {
                setError(err ? err.message : 'Failed to fetch data');
            }
            setLoading(false);
            setIsRefreshing(false); // 失敗時也要結束動畫
        }
    };

    // 預載另一市場資料（含緩存）
    const fetchOtherMarketData = async (otherMarket) => {
        // Race condition guard
        const thisId = ++fetchOtherMarketIdRef.current;

        // 方案 A：先嘗試緩存
        const cacheKey = getCacheKey(otherMarket, language);
        const cached = readCache(cacheKey);
        if (cached) {
            if (fetchOtherMarketIdRef.current === thisId) {
                setAllStocksData(prev => ({ ...prev, [otherMarket]: cached }));
            }
            return;
        }

        try {
            const path = MARKETS[otherMarket].path + '&_t=' + Date.now() + '&locale=' + language;
            const proxyUrl = API.lbkrs(path);

            const res = await fetch(proxyUrl, { cache: 'no-store' });
            if (!res.ok) return;

            const json = await res.json();
            if (json.data && Array.isArray(json.data.list)) {
                const list = json.data.list;
                // fetch 完成後再次檢查是否仍是最新請求
                if (fetchOtherMarketIdRef.current === thisId) {
                    setAllStocksData(prev => ({ ...prev, [otherMarket]: list }));
                    // 方案 A：同樣寫入緩存
                    writeCache(cacheKey, list);
                }
            }
        } catch (err) {
            console.warn(`Prefetch ${otherMarket} failed:`, err);
        }
    };

    // 搜尋選擇處理函數
    const handleSearchSelect = useCallback((stock) => {
        // 如果選中的股票在不同市場，先切換市場
        if (stock.market !== market) {
            setMarket(stock.market);
        }

        // 切換到成交排行視圖
        setViewMode('turnover');

        // 設定高亮股票
        setHighlightedStock(stock.code);

        // 3 秒後清除高亮
        setTimeout(() => {
            setHighlightedStock(null);
        }, 3000);
    }, [market]);
    // 方案 C：移除啟動時立即預載另一市場的 useEffect
    // 改為在 fetchData 成功後延遲 3s 觸發（見上方 fetchData 實作）

    // Process Data: Group and Calculate
    const processedSectors = useMemo(() => {
        if (!rawData.length) return [];

        const groups = {};

        // 1. Group by Industry
        rawData.forEach(stock => {
            const industry = stock.indicators[IND_IDX.INDUSTRY];
            // Filter invalid industries
            if (!industry || industry === '-') return;

            if (!groups[industry]) {
                groups[industry] = {
                    name: industry,
                    stocks: [],
                    weightedChgs: {},
                    totalMcap: 0
                };
                // Initialize accumulators
                TIME_RANGES.forEach(r => groups[industry].weightedChgs[r.key] = 0);
            }

            const mcap = parseFloat(stock.indicators[IND_IDX.MCAP]);

            if (isNaN(mcap) || mcap <= 0) return;

            groups[industry].stocks.push(stock);
            groups[industry].totalMcap += mcap;

            // Accumulate for each range
            TIME_RANGES.forEach(r => {
                const val = parseFloat(stock.indicators[r.idx]);
                if (!isNaN(val)) {
                    groups[industry].weightedChgs[r.key] += (val * mcap);
                }
            });
        });

        // 2. Calculate Weighted Average & Flatten
        const sectorList = Object.values(groups).map(group => {
            const changes = {};
            TIME_RANGES.forEach(r => {
                changes[r.key] = group.totalMcap > 0
                    ? group.weightedChgs[r.key] / group.totalMcap
                    : 0;
            });

            const avgChange = changes[timeRange.key];

            return {
                name: group.name,
                stocks: group.stocks,
                changes: changes,
                avgChange: avgChange
            };
        });

        // 3. Sort by Avg Change Descending (Default)
        return sectorList.sort((a, b) => b.avgChange - a.avgChange);
    }, [rawData, timeRange]);

    // Derived min/max values for scaling chart colors
    const chartScale = useMemo(() => {
        if (!fearGreedData || fearGreedData.length === 0) return { min: 0, max: 100 };
        const values = fearGreedData.map(d => d.now);
        return {
            min: Math.min(...values),
            max: Math.max(...values)
        };
    }, [fearGreedData]);

    // Sort logic for display (用於強勢/弱勢排行)
    const displaySectors = useMemo(() => {
        // strong = 強勢排行（降序）, weak = 弱勢排行（升序）
        return viewMode === 'weak'
            ? [...processedSectors].reverse()
            : processedSectors;
    }, [processedSectors, viewMode]);

    // Global Max Absolute Value for consistent bar scaling
    const globalMaxVal = useMemo(() => {
        if (processedSectors.length === 0) return 0.0001;
        return Math.max(...processedSectors.map(s => Math.abs(s.avgChange)));

    }, [processedSectors]);

    // Calculate Market Breadth (Up/Down counts)
    const breadthStats = useMemo(() => {
        // 級距閾值常量（百分比）
        const THRESHOLDS = {
            FLAT: 0.01,      // 持平閾值: |漲跌幅| < 0.01%
            LEVEL_3: 3,      // 3% 級距
            LEVEL_5: 5,      // 5% 級距
            LEVEL_7: 7       // 7% 級距
        };

        let up = 0;
        let down = 0;
        let flat = 0;
        const distribution = new Array(9).fill(0);

        rawData.forEach(stock => {
            const val = parseFloat(stock.indicators[timeRange.idx]);
            if (!isNaN(val)) {
                // 將小數轉換為百分比
                const pct = val * 100;
                const absPct = Math.abs(pct);

                // 計算 up/down（保持現有邏輯向後相容）
                if (pct > 0) up++;
                else if (pct < 0) down++;

                // 計算 flat（漲跌幅絕對值 < 0.01%）
                if (absPct < THRESHOLDS.FLAT) {
                    flat++;
                }

                // 計算級距分佈
                if (pct < -THRESHOLDS.LEVEL_7) {
                    distribution[0]++; // <-7%
                } else if (pct < -THRESHOLDS.LEVEL_5) {
                    distribution[1]++; // -7% ~ -5%
                } else if (pct < -THRESHOLDS.LEVEL_3) {
                    distribution[2]++; // -5% ~ -3%
                } else if (pct < -THRESHOLDS.FLAT) {
                    distribution[3]++; // -3% ~ 0%
                } else if (absPct < THRESHOLDS.FLAT) {
                    distribution[4]++; // 0%（持平）
                } else if (pct < THRESHOLDS.LEVEL_3) {
                    distribution[5]++; // 0% ~ +3%
                } else if (pct < THRESHOLDS.LEVEL_5) {
                    distribution[6]++; // +3% ~ +5%
                } else if (pct < THRESHOLDS.LEVEL_7) {
                    distribution[7]++; // +5% ~ +7%
                } else {
                    distribution[8]++; // >+7%
                }
            }
        });

        const total = up + down;

        return { up, down, flat, total, distribution };
    }, [rawData, timeRange]);

    // 計算各板塊的市值加權平均漲跌幅 (用於 RS 計算)
    const sectorAvgChanges = useMemo(() => {
        const changes = {};
        processedSectors.forEach(sector => {
            changes[sector.name] = sector.avgChange;
        });
        return changes;
    }, [processedSectors]);

    // 計算各板塊資料 (用於 MiniSectorCard)
    const sectorData = useMemo(() => {
        const data = {};
        processedSectors.forEach(sector => {
            data[sector.name] = {
                stockCount: sector.stocks.length,
                avgChange: sector.avgChange
            };
        });
        return data;
    }, [processedSectors]);

    // Handlers
    const handleSectorClick = useCallback((sectorName) => {
        setSelectedSector(prev => sectorName === prev ? null : sectorName);
    }, []);

    // Split View - 點擊 MiniSectorCard 時觸發
    const handleSplitViewSectorClick = useCallback((sectorName) => {
        if (!sectorName || sectorName === '-') return;
        setSplitViewSector(prev => sectorName === prev ? null : sectorName);
    }, []);

    const handleNavigate = useCallback((direction) => {
        setSelectedSector(prev => {
            if (!prev) return prev;
            const currentIndex = displaySectors.findIndex(s => s.name === prev);
            if (currentIndex === -1) return prev;

            let newIndex = currentIndex + direction;
            // Wrap around
            if (newIndex < 0) newIndex = displaySectors.length - 1;
            if (newIndex >= displaySectors.length) newIndex = 0;

            return displaySectors[newIndex].name;
        });
    }, [displaySectors]);

    // Derived
    const activeStocks = useMemo(() => {
        if (!selectedSector) return [];
        const sector = processedSectors.find(s => s.name === selectedSector);
        return sector ? sector.stocks : [];
    }, [selectedSector, processedSectors]);

    return (
        <div className="flex flex-col h-full">
            {/* Fear & Greed Modal */}
            <FearGreedModal
                isOpen={fearGreedModalOpen}
                onClose={() => setFearGreedModalOpen(false)}
                data={fearGreedData}
            />

            {/* Market Breadth Modal */}
            <MarketBreadthModal
                isOpen={marketBreadthModalOpen}
                onClose={() => setMarketBreadthModalOpen(false)}
                data={breadthStats}
            />

            {/* Loading / Error Overlay */}
            {loading && (
                <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
                    <LoaderIcon />
                </div>
            )}
            {error && (
                <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
                    <div className="bg-red-900/90 p-6 rounded-xl text-white max-w-md text-center border border-red-700">
                        <h3 className="text-lg font-bold mb-2">發生錯誤</h3>
                        <p className="mb-4">{error}</p>
                        <button
                            onClick={fetchData}
                            className="px-4 py-2 bg-red-700 hover:bg-red-600 rounded-lg transition-colors"
                        >
                            重試
                        </button>
                        <p className="mt-4 text-xs text-gray-300">提示：請檢查您的網路連線或安裝 CORS 解除擴充功能。</p>
                    </div>
                </div>
            )}

            {/* 1. Header - 絕對定位，浮在內容上方，毛玉璃效果 */}
            <header ref={headerRef} className="fixed top-0 left-0 right-0 z-50 px-4 py-1 bg-white/90 dark:bg-gray-900/90 backdrop-blur-sm border-b border-gray-200 dark:border-gray-800 flex items-center justify-between">
                <h1 className="text-lg font-bold bg-gradient-to-r from-blue-600 to-purple-600 bg-clip-text text-transparent hidden sm:block">
                    行業板塊
                </h1>
                {/* Mobile Title (Short) */}
                <h1 className="text-lg font-bold bg-gradient-to-r from-blue-600 to-purple-600 bg-clip-text text-transparent sm:hidden">
                    板塊
                </h1>

                <div className="flex flex-1 items-center justify-center sm:ml-4">
                    <div className="flex items-center justify-center bg-gray-50/50 dark:bg-gray-800/50 rounded-xl p-1 gap-2 border border-gray-200/50 dark:border-gray-700/50 backdrop-blur-sm">
                        <FearGreedWidget
                            data={fearGreedData}
                            onClick={() => setFearGreedModalOpen(true)}
                        />
                        {breadthStats.total > 0 && (
                            <>
                                <div className="w-px h-6 bg-gray-200 dark:bg-gray-700 hidden min-[360px]:block"></div>
                                <div className="hidden min-[360px]:block">
                                    <MarketBreadth
                                        up={breadthStats.up}
                                        down={breadthStats.down}
                                        onClick={() => setMarketBreadthModalOpen(true)}
                                    />
                                </div>
                            </>
                        )}
                    </div>
                </div>

                <div className="flex items-center gap-2 sm:gap-4">
                    {/* Search Button */}
                    <button
                        onClick={() => setSearchOpen(true)}
                        className="p-2 text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-full transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                        title="搜尋股票"
                        aria-label="搜尋股票"
                    >
                        <SearchIcon aria-hidden="true" />
                    </button>

                    {/* Refresh Button */}
                    <button
                        onClick={fetchData}
                        disabled={isRefreshing}
                        className="p-2 text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-full transition-colors disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                        title="重新整理"
                        aria-label="重新整理"
                    >
                        <div className={isRefreshing ? "animate-spin" : "transition-transform hover:rotate-180 duration-300"} aria-hidden="true">
                            <RefreshIcon />
                        </div>
                    </button>

                    {/* Settings Button */}
                    <div className="relative">
                        <button
                            onClick={() => setSettingsOpen(!settingsOpen)}
                            className="p-2 text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-full transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                            title="設定"
                            aria-label="設定"
                            aria-expanded={settingsOpen}
                        >
                            <SettingsIcon aria-hidden="true" />
                        </button>

                        {/* Settings Panel */}
                        {settingsOpen && (
                            <>
                                {/* 背景遮罩 */}
                                <div
                                    className="fixed inset-0 z-40"
                                    onClick={() => setSettingsOpen(false)}
                                />
                                {/* 浮動面板 - 使用固定字型大小不受全局設定影響 */}
                                <div className="absolute top-full right-0 mt-2 bg-white dark:bg-gray-800 rounded-xl shadow-xl border border-gray-200 dark:border-gray-700 z-50 overflow-hidden" style={{ fontSize: '14px', width: '256px' }}>
                                    {/* 標題 */}
                                    <div style={{ padding: '12px 16px' }} className="border-b border-gray-200 dark:border-gray-700 flex items-center justify-between">
                                        <span className="font-bold text-gray-800 dark:text-gray-200">設定</span>
                                        <button
                                            onClick={() => setSettingsOpen(false)}
                                            className="text-gray-500 hover:text-gray-700 dark:hover:text-gray-300 rounded-full hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
                                            style={{ padding: '4px' }}
                                        >
                                            <CloseIcon />
                                        </button>
                                    </div>

                                    {/* 明暗模式 */}
                                    <div style={{ padding: '12px 16px' }} className="border-b border-gray-200 dark:border-gray-700">
                                        <div style={{ fontSize: '12px', marginBottom: '8px' }} className="font-medium text-gray-600 dark:text-gray-400">外觀模式</div>
                                        <div className="flex" style={{ gap: '8px' }}>
                                            <button
                                                onClick={() => setDarkMode(false)}
                                                style={{ fontSize: '12px', padding: '8px 12px' }}
                                                className={`flex-1 rounded-lg font-medium transition-colors flex items-center justify-center gap-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${!darkMode ? 'bg-blue-500 text-white' : 'bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600'}`}
                                            >
                                                <SunIcon aria-hidden="true" /> 明亮
                                            </button>
                                            <button
                                                onClick={() => setDarkMode(true)}
                                                style={{ fontSize: '12px', padding: '8px 12px' }}
                                                className={`flex-1 rounded-lg font-medium transition-colors flex items-center justify-center gap-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${darkMode ? 'bg-blue-500 text-white' : 'bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600'}`}
                                            >
                                                <MoonIcon aria-hidden="true" /> 暗黑
                                            </button>
                                        </div>
                                    </div>

                                    {/* 語言設定 */}
                                    <div style={{ padding: '12px 16px' }} className="border-b border-gray-200 dark:border-gray-700">
                                        <div style={{ fontSize: '12px', marginBottom: '8px' }} className="font-medium text-gray-600 dark:text-gray-400">API 語言</div>
                                        <div className="flex" style={{ gap: '8px' }}>
                                            {Object.values(LANGUAGES).map((lang) => (
                                                <button
                                                    key={lang.code}
                                                    onClick={() => {
                                                        setLanguage(lang.code);
                                                        setSettingsOpen(false);
                                                    }}
                                                    style={{ fontSize: '12px', padding: '8px 12px' }}
                                                    className={`flex-1 rounded-lg font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${language === lang.code
                                                        ? 'bg-blue-500 text-white'
                                                        : 'bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600'
                                                        }`}
                                                >
                                                    {lang.label}
                                                </button>
                                            ))}
                                        </div>
                                    </div>

                                    {/* 字型大小 */}
                                    <div style={{ padding: '12px 16px' }}>
                                        <div style={{ fontSize: '12px', marginBottom: '8px' }} className="font-medium text-gray-600 dark:text-gray-400">字型大小</div>
                                        <div className="flex items-center justify-center" style={{ gap: '12px' }}>
                                            <button
                                                onClick={decreaseFontSize}
                                                disabled={fontSizePercent <= 50}
                                                style={{ width: '40px', height: '40px', fontSize: '20px' }}
                                                className="rounded-lg bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600 disabled:opacity-40 disabled:cursor-not-allowed transition-colors font-bold"
                                            >
                                                −
                                            </button>
                                            <button
                                                onClick={resetFontSize}
                                                style={{ width: '64px', fontSize: '18px' }}
                                                className="text-center font-mono font-bold text-gray-800 dark:text-gray-200 hover:text-blue-500 dark:hover:text-blue-400 transition-colors cursor-pointer"
                                                title="點擊重置為 100%"
                                            >
                                                {fontSizePercent}%
                                            </button>
                                            <button
                                                onClick={increaseFontSize}
                                                disabled={fontSizePercent >= 200}
                                                style={{ width: '40px', height: '40px', fontSize: '20px' }}
                                                className="rounded-lg bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600 disabled:opacity-40 disabled:cursor-not-allowed transition-colors font-bold"
                                            >
                                                +
                                            </button>
                                        </div>
                                    </div>

                                    {/* 重置所有設定 */}
                                    <div style={{ padding: '12px 16px', borderTop: '1px solid' }} className="border-gray-200 dark:border-gray-700">
                                        <button
                                            onClick={resetAllSettings}
                                            style={{ fontSize: '13px', padding: '10px 16px', width: '100%' }}
                                            className="rounded-lg bg-red-500 hover:bg-red-600 text-white font-medium transition-colors active:scale-95 transform flex items-center justify-center gap-1.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-300"
                                        >
                                            <RefreshIcon aria-hidden="true" /> 重置所有設定
                                        </button>
                                    </div>
                                </div>
                            </>
                        )}
                    </div>
                </div>
            </header>

            {/* Main Content Area - 始終全屏，無動態 padding */}
            <div className="flex-1 flex flex-col min-h-0 relative overflow-hidden">
                {/* 根據 viewMode 顯示不同內容 */}
                {loading && rawData.length === 0 ? (
                    // 初次載入：顯示 Skeleton
                    viewMode === 'turnover' ? (
                        <TurnoverListSkeleton count={15} />
                    ) : (
                        <SectorListSkeleton count={12} />
                    )
                ) : viewMode === 'turnover' ? (
                    // ========================================
                    // 成交排行視圖
                    // ========================================
                    <>
                        {/* 上方：成交排行列表 */}
                        <div className="w-full flex flex-col min-h-0 bg-white dark:bg-gray-950 flex-1" style={{ paddingTop: headerHeight }}>
                            <TurnoverList
                                stocks={rawData}
                                market={market}
                                sectorAvgChanges={sectorAvgChanges}
                                sectorData={sectorData}
                                globalMaxVal={globalMaxVal}
                                timeRangeIdx={timeRange.idx}
                                onMiniSectorClick={handleSplitViewSectorClick}
                                onStockClick={handleStockClick}
                                onScroll={handleMainScroll}
                                barsVisible={barsVisible}
                                highlightedStockCode={highlightedStock}
                                fontSizePercent={fontSizePercent}
                                headerHeight={headerHeight}
                                weekRange52Cache={weekRange52CacheRef.current}
                                onVisibleStocksChange={setVisibleStocksForPrefetch}
                            />
                        </div>
                        {/* 下方：Split View - 板塊成分股 */}
                        {splitViewSector && (
                            <div className={`flex flex-col bg-white dark:bg-gray-900 border-t border-gray-200 dark:border-gray-800 shadow-[0_-4px_6px_-1px_rgba(0,0,0,0.1)] z-10 transition-all duration-300 ${barsVisible ? 'pb-40' : 'pb-4'}`} style={{ maxHeight: '66vh' }}>
                                {/* Split View Header */}
                                <div className="px-4 py-2 bg-blue-50 dark:bg-blue-900/20 border-b dark:border-gray-800 flex items-center justify-between flex-none">
                                    <div className="flex items-baseline gap-2">
                                        <span className="font-bold text-lg text-blue-700 dark:text-blue-300">{splitViewSector}</span>
                                        <span className="text-sm text-gray-500 font-mono font-medium">
                                            {processedSectors.find(s => s.name === splitViewSector)?.stocks.length ?? 0}
                                        </span>
                                    </div>
                                    <button
                                        onClick={() => setSplitViewSector(null)}
                                        className="px-3 py-1.5 hover:bg-red-100 dark:hover:bg-red-900/30 text-gray-500 dark:text-gray-400 hover:text-red-600 dark:hover:text-red-400 rounded-md transition-colors"
                                        title="關閉"
                                    >
                                        <CloseIcon />
                                    </button>
                                </div>
                                <StockTable
                                    stocks={processedSectors.find(s => s.name === splitViewSector)?.stocks || []}
                                    timeRangeIdx={timeRange.idx}
                                />
                            </div>
                        )}
                    </>
                ) : (
                    // ========================================
                    // 強勢/弱勢排行視圖
                    // ========================================
                    <>
                        {/* Upper Panel: Sector Ranking */}
                        <div className="w-full flex flex-col bg-gray-50 dark:bg-gray-950 flex-1 min-h-[200px]" style={{ paddingTop: headerHeight }}>
                            <div ref={scrollContainerRef} onScroll={handleMainScroll} className="flex-1 overflow-auto relative overscroll-none">
                                <table className="min-w-full border-separate border-spacing-0 table-fixed">
                                    <thead className="bg-gray-50 dark:bg-gray-950 z-20 sticky" style={{ top: 0 }}>
                                        <tr>
                                            {/* Sticky Left Header: Current Time Range Label */}
                                            <th className="sticky left-0 z-30 bg-gray-50 dark:bg-gray-950 border-b border-gray-200 dark:border-gray-800 p-2 text-right" style={{ minWidth: '140px', maxWidth: '50vw' }}>
                                                <span className="text-xs font-bold text-blue-600 dark:text-blue-400">{timeRange.label}</span>
                                            </th>
                                            {TIME_RANGES.filter(r => r.key !== timeRange.key).map(r => (
                                                <th key={r.key} className="bg-gray-50 dark:bg-gray-950 border-b border-gray-200 dark:border-gray-800 p-2 text-right min-w-[80px]">
                                                    <span className="text-xs font-bold text-gray-500 dark:text-gray-400">{r.label}</span>
                                                </th>
                                            ))}
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {displaySectors.length > 0 ? displaySectors.map(sector => (
                                            <tr key={sector.name} className="group">
                                                {/* Sticky Left Column: Sector Card */}
                                                <td className="sticky left-0 z-10 bg-gray-50 dark:bg-gray-950 border-b border-gray-200 dark:border-gray-800 p-1 align-middle" style={{ minWidth: '140px', maxWidth: '50vw' }}>
                                                    <SectorCard
                                                        ref={el => sectorRefs.current[sector.name] = el}
                                                        name={sector.name}
                                                        count={sector.stocks.length}
                                                        change={sector.avgChange}
                                                        maxVal={globalMaxVal}
                                                        onClick={() => handleSectorClick(sector.name)}
                                                        isSelected={selectedSector === sector.name}
                                                    />
                                                </td>
                                                {/* Other Timeframes */}
                                                {TIME_RANGES.filter(r => r.key !== timeRange.key).map(r => (
                                                    <td key={r.key} className="border-b border-gray-200 dark:border-gray-800 p-1 text-right align-middle bg-white dark:bg-gray-900 group-hover:bg-gray-50 dark:group-hover:bg-gray-900/50 min-w-[80px]">
                                                        <span className={`text-sm font-mono font-medium ${getColorClass(sector.changes[r.key])}`}>
                                                            {formatPercent(sector.changes[r.key])}
                                                        </span>
                                                    </td>
                                                ))}
                                            </tr>
                                        )) : (<tr>
                                            <td colSpan={TIME_RANGES.length} className="text-center text-gray-400 py-8 text-sm">
                                                無數據
                                            </td>
                                        </tr>
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        </div>

                        {/* 3. Lower Panel: Details (Conditionally Rendered) */}
                        {selectedSector && (
                            <div className={`flex flex-col bg-white dark:bg-gray-900 border-t border-gray-200 dark:border-gray-800 shadow-[0_-4px_6px_-1px_rgba(0,0,0,0.1)] z-10 transition-all duration-300 ${barsVisible ? 'pb-40' : 'pb-4'}`} style={{ maxHeight: '66vh' }}>
                                {/* Info Header for Selected Sector */}
                                <div className="px-4 py-2 bg-blue-50 dark:bg-blue-900/20 border-b dark:border-gray-800 flex items-center justify-between flex-none">
                                    {/* Left: Name & Count */}
                                    <div className="flex items-baseline gap-2">
                                        <span className="font-bold text-lg text-blue-700 dark:text-blue-300">{selectedSector}</span>
                                        <span className="text-sm text-gray-500 font-mono font-medium">{activeStocks.length}</span>
                                    </div>

                                    {/* Right: Navigation Buttons */}
                                    <div className="flex items-center gap-1 bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 p-1 shadow-sm">
                                        <button
                                            onClick={() => handleNavigate(-1)}
                                            className="px-4 py-1.5 hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-500 dark:text-gray-400 rounded-md transition-colors"
                                            title="上一個板塊"
                                        >
                                            <NavArrowUp />
                                        </button>
                                        <button
                                            onClick={() => handleNavigate(1)}
                                            className="px-4 py-1.5 hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-500 dark:text-gray-400 rounded-md transition-colors"
                                            title="下一個板塊"
                                        >
                                            <NavArrowDown />
                                        </button>
                                        <div className="w-px h-4 bg-gray-200 dark:bg-gray-700 mx-1"></div>
                                        <button
                                            onClick={() => setSelectedSector(null)}
                                            className="px-4 py-1.5 hover:bg-red-100 dark:hover:bg-red-900/30 text-gray-500 dark:text-gray-400 hover:text-red-600 dark:hover:text-red-400 rounded-md transition-colors"
                                            title="關閉"
                                        >
                                            <CloseIcon />
                                        </button>
                                    </div>
                                </div>
                                <StockTable stocks={activeStocks} timeRangeIdx={timeRange.idx} />
                            </div>
                        )}
                    </>
                )
                }

                {/* 回到頂部浮動按鈕 (強勢/弱勢排行視圖) */}
                {
                    viewMode !== 'turnover' && showScrollTop && (
                        <button
                            onClick={scrollToTop}
                            className="fixed right-4 w-12 h-12 rounded-full bg-gray-800/80 dark:bg-gray-200/80 text-white dark:text-gray-800 flex items-center justify-center shadow-lg hover:bg-gray-700/90 dark:hover:bg-gray-300/90 z-50"
                            style={{ bottom: barsVisible ? 144 : 24, transition: 'bottom 300ms ease-out' }}
                            title="回到頂部"
                        >
                            <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 15l7-7 7 7" />
                            </svg>
                        </button>
                    )
                }
            </div >

            {/* 4. Bottom Navigation - 絕對定位，浮在內容下方，毛玉璃效果 */}
            <div className={`fixed bottom-0 left-0 right-0 z-50 bg-white/90 dark:bg-gray-900/90 backdrop-blur-sm border-t border-gray-200 dark:border-gray-800 pb-safe transition-transform duration-300 ease-out ${barsVisible ? 'translate-y-0' : 'translate-y-full'}`}>

                {/* Time Range Selector - 時間週期 */}
                < div className="flex overflow-x-auto no-scrollbar border-b border-gray-100 dark:border-gray-800 overscroll-none" >
                    {
                        TIME_RANGES.map(range => (
                            <button
                                key={range.key}
                                onClick={() => setTimeRange(range)}
                                className={`
                                flex-1 py-3 px-4 text-sm font-medium whitespace-nowrap transition-colors relative
                                ${timeRange.key === range.key
                                        ? 'text-blue-600 dark:text-blue-400'
                                        : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200'}
                            `}
                            >
                                {range.label}
                                {timeRange.key === range.key && (
                                    <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-blue-500 mx-2 rounded-t-full"></div>
                                )}
                            </button>
                        ))
                    }
                </div >

                {/* View Mode Selector - 排行按鈕 */}
                < div className="flex border-b border-gray-100 dark:border-gray-800" >
                    <button
                        onClick={() => setViewMode('turnover')}
                        className={`
                            flex-1 py-2.5 text-sm font-bold transition-colors relative
                            ${viewMode === 'turnover'
                                ? 'text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-900/20'
                                : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200'}
                        `}
                    >
                        成交排行
                        {viewMode === 'turnover' && (
                            <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-blue-500 mx-2 rounded-t-full"></div>
                        )}
                    </button>
                    <button
                        onClick={() => setViewMode('strong')}
                        className={`
                            flex-1 py-2.5 text-sm font-bold transition-colors relative
                            ${viewMode === 'strong'
                                ? 'text-green-600 dark:text-green-400 bg-green-50 dark:bg-green-900/20'
                                : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200'}
                        `}
                    >
                        強勢排行
                        {viewMode === 'strong' && (
                            <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-green-500 mx-2 rounded-t-full"></div>
                        )}
                    </button>
                    <button
                        onClick={() => setViewMode('weak')}
                        className={`
                            flex-1 py-2.5 text-sm font-bold transition-colors relative
                            ${viewMode === 'weak'
                                ? 'text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-900/20'
                                : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200'}
                        `}
                    >
                        弱勢排行
                        {viewMode === 'weak' && (
                            <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-red-500 mx-2 rounded-t-full"></div>
                        )}
                    </button>
                </div >

                {/* Market Switcher */}
                < div className="flex" >
                    {
                        Object.values(MARKETS).map(m => (
                            <button
                                key={m.id}
                                onClick={() => setMarket(m.id)}
                                className={`
                                flex-1 py-4 text-center font-bold transition-colors
                                ${market === m.id
                                        ? 'bg-gray-100 dark:bg-gray-800 text-gray-900 dark:text-white'
                                        : 'bg-white dark:bg-gray-900 text-gray-400 dark:text-gray-500 hover:bg-gray-50 dark:hover:bg-gray-800'}
                            `}
                            >
                                {m.label}
                            </button>
                        ))
                    }
                </div >
                {/* Safe area spacing for mobile */}
                < div className="h-[env(safe-area-inset-bottom)] bg-white dark:bg-gray-900" ></div >
            </div >

            {/* Search Modal */}
            < SearchModal
                isOpen={searchOpen}
                onClose={() => setSearchOpen(false)}
                allStocksData={allStocksData}
                onSelectStock={handleSearchSelect}
                currentMarket={market}
            />

            {/* Stock Detail Modal */}
            <StockDetailModal
                stock={selectedStock}
                onClose={handleCloseStockModal}
                sectorData={sectorData}
                sectorAvgChanges={sectorAvgChanges}
                processedSectors={processedSectors}
                globalMaxVal={globalMaxVal}
                timeRangeIdx={timeRange.idx}
                language={language}
            />
        </div >
    );
};


export default App;
