import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
    MARKETS,
    LANGUAGES,
    DEFAULT_LANGUAGE,
    TIME_RANGES,
    IND_IDX,
    API,
    DETAIL_API,
    FG_LOOKBACK_RANGES,
    DEFAULT_FG_RANGE,
} from './utils/constants.js';
import {
    getCacheKey,
    getFGCacheKey,
    readCache,
    writeCache,
    fetchFearGreedData,
    fetchMarketStocks,
} from './utils/api.js';
import {
    computeProcessedSectors,
    computeBreadthStats,
    getFGStatus,
} from './utils/marketMath.js';
import { Icons } from './components/Icons.jsx';
import { TurnoverTableSkeleton, MatrixSkeleton } from './components/Widgets.jsx';
import { PulseCards } from './components/PulseCards.jsx';
import { TurnoverTable } from './components/TurnoverTable.jsx';
import { SectorMatrix } from './components/SectorMatrix.jsx';
import { SectorHeatmap } from './components/SectorHeatmap.jsx';
import { SectorPanel } from './components/SectorPanel.jsx';
import { StockDetailModal } from './components/StockDetailModal.jsx';
import { FearGreedModal } from './components/FearGreedModal.jsx';
import { MarketBreadthModal } from './components/MarketBreadthModal.jsx';
import { SearchModal } from './components/SearchModal.jsx';
import { SettingsPopover } from './components/SettingsPopover.jsx';

const NAV_VIEWS = [
    { id: 'turnover', label: '成交排行', shortLabel: '成交排行', icon: Icons.List },
    { id: 'matrix', label: '多週期矩陣', shortLabel: '熱力矩陣', icon: Icons.TrendUp },
    { id: 'heatmap', label: '板塊熱力圖', shortLabel: '熱力圖', icon: Icons.Grid },
];

const getBaseFontSize = (width) => {
    if (width >= 1280) return 17.6;
    if (width >= 1024) return 16;
    return 14.4;
};

const MARKET_ACTIVE_CLASS = {
    US: 'bg-blue-600 text-white shadow-sm shadow-blue-600/35 ring-1 ring-blue-400/50',
    HK: 'bg-violet-600 text-white shadow-sm shadow-violet-600/35 ring-1 ring-violet-400/50',
};

const App = () => {
    // === 持久化偏好狀態 ===
    const [market, setMarket] = useState(() => localStorage.getItem('market') || 'US');
    const [timeRange, setTimeRange] = useState(() => {
        const savedIdx = parseInt(localStorage.getItem('timeRange'), 10);
        return !isNaN(savedIdx) && savedIdx >= 0 && savedIdx < TIME_RANGES.length
            ? TIME_RANGES[savedIdx]
            : TIME_RANGES[0];
    });
    const [viewMode, setViewMode] = useState(() => {
        const saved = localStorage.getItem('viewMode');
        if (saved === 'strong' || saved === 'weak') return 'matrix';
        return saved === 'matrix' || saved === 'heatmap' || saved === 'turnover' ? saved : 'turnover';
    });
    const [darkMode, setDarkMode] = useState(() => {
        const saved = localStorage.getItem('darkMode');
        return saved !== null ? saved === 'true' : true;
    });
    const [colorScheme, setColorScheme] = useState(() => (
        localStorage.getItem('colorScheme') === 'red-up' ? 'red-up' : 'green-up'
    ));
    const [language, setLanguage] = useState(() => {
        const saved = localStorage.getItem('language');
        return saved && LANGUAGES[saved] ? saved : DEFAULT_LANGUAGE;
    });
    const [fontSizePercent, setFontSizePercent] = useState(() => {
        const parsed = parseInt(localStorage.getItem('fontSizePercent'), 10);
        return !isNaN(parsed) && parsed >= 50 && parsed <= 200 ? parsed : 100;
    });
    const [baseFontSize, setBaseFontSize] = useState(() => (
        typeof window !== 'undefined' ? getBaseFontSize(window.innerWidth) : 14.4
    ));
    const [cardsOpen, setCardsOpen] = useState(() => {
        const saved = localStorage.getItem('cardsOpen');
        return saved !== null ? saved === 'true' : true;
    });
    const [sidebarCollapsed, setSidebarCollapsed] = useState(() => (
        localStorage.getItem('sidebarCollapsed') === 'true'
    ));
    const [mobileCompactTable, setMobileCompactTable] = useState(() => {
        const saved = localStorage.getItem('mobileCompactTable');
        return saved !== null ? saved === 'true' : true;
    });
    const [fgRange, setFgRange] = useState(() => {
        const saved = localStorage.getItem('fgRange');
        return FG_LOOKBACK_RANGES.some((r) => r.id === saved) ? saved : DEFAULT_FG_RANGE;
    });

    // === 資料與互動狀態 ===
    const [loading, setLoading] = useState(false);
    const [isRefreshing, setIsRefreshing] = useState(false);
    const [error, setError] = useState(null);
    const [rawData, setRawData] = useState([]);
    const [allStocksData, setAllStocksData] = useState({ US: [], HK: [] });
    const [fearGreedData, setFearGreedData] = useState([]);

    const [selectedSector, setSelectedSector] = useState(null);
    const [selectedStock, setSelectedStock] = useState(null);
    const [highlightedStock, setHighlightedStock] = useState(null);

    const [settingsOpen, setSettingsOpen] = useState(false);
    const [searchOpen, setSearchOpen] = useState(false);
    const [fearGreedModalOpen, setFearGreedModalOpen] = useState(false);
    const [marketBreadthModalOpen, setMarketBreadthModalOpen] = useState(false);

    // Race condition guards & refs
    const fetchIdRef = useRef(0);
    const fetchOtherMarketIdRef = useRef(0);
    const loadedScopeRef = useRef({ market: null, language: null });
    const allStocksDataRef = useRef(allStocksData);
    allStocksDataRef.current = allStocksData;

    // 52 週區間預載快取 (24h TTL)
    const [visibleStocksForPrefetch, setVisibleStocksForPrefetch] = useState([]);
    const weekRange52CacheRef = useRef(null);
    if (weekRange52CacheRef.current === null) {
        try {
            const raw = localStorage.getItem('weekRange52Cache');
            if (raw) {
                const { ts, data } = JSON.parse(raw);
                if (Date.now() - ts < 24 * 60 * 60 * 1000) {
                    weekRange52CacheRef.current = new Map(Object.entries(data));
                }
            }
        } catch { /* ignore */ }
        if (!weekRange52CacheRef.current) weekRange52CacheRef.current = new Map();
    }
    const weekRange52PendingRef = useRef(new Set());
    const weekRange52FailedRef = useRef(new Map());
    const [weekRange52Version, setWeekRange52Version] = useState(0);
    const [weekRange52ResetSeq, setWeekRange52ResetSeq] = useState(0);

    // === 偏好持久化 ===
    useEffect(() => { localStorage.setItem('market', market); }, [market]);
    useEffect(() => { localStorage.setItem('timeRange', String(TIME_RANGES.indexOf(timeRange))); }, [timeRange]);
    useEffect(() => { localStorage.setItem('viewMode', viewMode); }, [viewMode]);
    useEffect(() => {
        localStorage.setItem('darkMode', String(darkMode));
        document.documentElement.classList.toggle('dark', darkMode);
    }, [darkMode]);
    useEffect(() => { localStorage.setItem('colorScheme', colorScheme); }, [colorScheme]);
    useEffect(() => { localStorage.setItem('language', language); }, [language]);
    useEffect(() => {
        const onResize = () => {
            const next = getBaseFontSize(window.innerWidth);
            setBaseFontSize((prev) => (prev !== next ? next : prev));
        };
        window.addEventListener('resize', onResize);
        return () => window.removeEventListener('resize', onResize);
    }, []);
    useEffect(() => {
        localStorage.setItem('fontSizePercent', String(fontSizePercent));
        document.documentElement.style.fontSize = `${(baseFontSize * fontSizePercent) / 100}px`;
    }, [baseFontSize, fontSizePercent]);
    useEffect(() => { localStorage.setItem('cardsOpen', String(cardsOpen)); }, [cardsOpen]);
    useEffect(() => { localStorage.setItem('sidebarCollapsed', String(sidebarCollapsed)); }, [sidebarCollapsed]);
    useEffect(() => { localStorage.setItem('mobileCompactTable', String(mobileCompactTable)); }, [mobileCompactTable]);
    useEffect(() => { localStorage.setItem('fgRange', fgRange); }, [fgRange]);

    // ⌘K / Ctrl+K 快捷搜尋
    useEffect(() => {
        const onKey = (e) => {
            if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
                e.preventDefault();
                setSearchOpen((prev) => !prev);
            }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, []);

    // 按 Esc 關閉已展開的板塊面板（若無開啟其他彈窗）
    useEffect(() => {
        if (!selectedSector || selectedStock || searchOpen || fearGreedModalOpen || marketBreadthModalOpen) return;
        const onKey = (e) => {
            if (e.key === 'Escape') setSelectedSector(null);
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [selectedSector, selectedStock, searchOpen, fearGreedModalOpen, marketBreadthModalOpen]);

    // === 52 週區間可視區域批次預載 ===
    useEffect(() => {
        if (!visibleStocksForPrefetch?.length) return;

        const controller = new AbortController();
        const cache = weekRange52CacheRef.current;
        const pending = weekRange52PendingRef.current;
        const failed = weekRange52FailedRef.current;
        const MAX_RETRIES = 1;

        const queue = visibleStocksForPrefetch.filter((s) => {
            if (!s.counter_id || cache.has(s.counter_id) || pending.has(s.counter_id)) return false;
            return (failed.get(s.counter_id) || 0) <= MAX_RETRIES;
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
                        const res = await fetch(API.lbkrs(DETAIL_API(id)), { signal: controller.signal });
                        const json = await res.json();
                        const yh = parseFloat(json.data?.year_high);
                        const yl = parseFloat(json.data?.year_low);
                        if (!isNaN(yh) && !isNaN(yl)) {
                            cache.set(id, { yearHigh: yh, yearLow: yl });
                        }
                    } catch (e) {
                        if (e?.name !== 'AbortError') {
                            failed.set(id, (failed.get(id) || 0) + 1);
                        }
                    } finally {
                        pending.delete(id);
                    }
                })
            );

            setWeekRange52Version((v) => v + 1);
            try {
                localStorage.setItem('weekRange52Cache', JSON.stringify({
                    ts: Date.now(),
                    data: Object.fromEntries(cache),
                }));
            } catch { /* ignore */ }

            if (!controller.signal.aborted && batchIdx < queue.length) {
                setTimeout(processBatch, BATCH_DELAY);
            }
        };

        const timer = setTimeout(processBatch, 300);
        return () => {
            controller.abort();
            clearTimeout(timer);
        };
    }, [visibleStocksForPrefetch, weekRange52ResetSeq]);

    // === 資料抓取 ===
    const fetchOtherMarketData = useCallback(async (otherMarket, activeLang) => {
        const thisId = ++fetchOtherMarketIdRef.current;
        const cacheKey = getCacheKey(otherMarket, activeLang);
        const cached = readCache(cacheKey);
        if (cached) {
            if (fetchOtherMarketIdRef.current === thisId) {
                setAllStocksData((prev) => ({ ...prev, [otherMarket]: cached }));
            }
            return;
        }

        try {
            const list = await fetchMarketStocks(otherMarket, activeLang);
            if (fetchOtherMarketIdRef.current === thisId) {
                setAllStocksData((prev) => ({ ...prev, [otherMarket]: list }));
                writeCache(cacheKey, list);
            }
        } catch (err) {
            console.warn(`Prefetch ${otherMarket} failed:`, err);
        }
    }, []);

    const fetchData = useCallback(async () => {
        setError(null);
        setIsRefreshing(true);
        const thisId = ++fetchIdRef.current;

        const cacheKey = getCacheKey(market, language);
        const cached = readCache(cacheKey);
        const fgCached = readCache(getFGCacheKey());

        if (fetchIdRef.current === thisId) {
            if (cached) {
                loadedScopeRef.current = { market, language };
                setRawData(cached);
                setAllStocksData((prev) => ({ ...prev, [market]: cached }));
                setLoading(false);
            } else {
                // 切換至未快取市場/語言時清空舊清單，避免遮住載入骨架與錯誤重試視窗
                if (loadedScopeRef.current.market !== market || loadedScopeRef.current.language !== language) {
                    setRawData([]);
                }
                setLoading(true);
            }
            if (fgCached) setFearGreedData(fgCached);
        }

        try {
            const [list] = await Promise.all([
                fetchMarketStocks(market, language),
                fgCached
                    ? Promise.resolve(null)
                    : fetchFearGreedData().then((fgData) => {
                        if (fgData) {
                            setFearGreedData(fgData);
                            writeCache(getFGCacheKey(), fgData);
                        }
                    }),
            ]);

            if (fetchIdRef.current !== thisId) return;

            loadedScopeRef.current = { market, language };
            setRawData(list);
            setAllStocksData((prev) => ({ ...prev, [market]: list }));
            writeCache(cacheKey, list);
            setLoading(false);
            setIsRefreshing(false);

            const otherMarket = market === 'US' ? 'HK' : 'US';
            if ((allStocksDataRef.current[otherMarket] || []).length === 0) {
                setTimeout(() => fetchOtherMarketData(otherMarket, language), 3000);
            }
        } catch (err) {
            if (fetchIdRef.current !== thisId) return;
            console.error('Fetch failed:', err);
            if (!cached) {
                setError(err ? err.message : 'Failed to fetch data');
            }
            setLoading(false);
            setIsRefreshing(false);
        }
    }, [market, language, fetchOtherMarketData]);

    useEffect(() => {
        fetchData();
        setSelectedSector(null);
    }, [market, language, fetchData]);

    // 語言改變時若已載入另一市場資料則同步重抓
    useEffect(() => {
        const otherMarket = market === 'US' ? 'HK' : 'US';
        if ((allStocksDataRef.current[otherMarket] || []).length > 0) {
            fetchOtherMarketData(otherMarket, language);
        }
    }, [language, market, fetchOtherMarketData]);

    // 開啟搜尋時若另一市場尚未載入，立即預抓以確保跨市場搜尋完整
    useEffect(() => {
        if (!searchOpen) return;
        const otherMarket = market === 'US' ? 'HK' : 'US';
        if ((allStocksDataRef.current[otherMarket] || []).length === 0) {
            fetchOtherMarketData(otherMarket, language);
        }
    }, [searchOpen, market, language, fetchOtherMarketData]);

    const resetAllSettings = useCallback(() => {
        setDarkMode(true);
        setColorScheme('green-up');
        setFontSizePercent(100);
        setMarket('US');
        setViewMode('turnover');
        setTimeRange(TIME_RANGES[0]);
        setCardsOpen(true);
        setSidebarCollapsed(false);
        setMobileCompactTable(true);
        setFgRange(DEFAULT_FG_RANGE);
        setSelectedSector(null);
        setSelectedStock(null);

        Object.keys(localStorage)
            .filter((k) => k.startsWith('stockdata_'))
            .forEach((k) => localStorage.removeItem(k));
        localStorage.removeItem('weekRange52Cache');
        weekRange52CacheRef.current = new Map();
        weekRange52FailedRef.current = new Map();
        setWeekRange52Version((v) => v + 1);
        setWeekRange52ResetSeq((n) => n + 1);
    }, []);

    // === 衍生計算 ===
    const processedSectors = useMemo(
        () => computeProcessedSectors(rawData, timeRange.key),
        [rawData, timeRange.key]
    );

    const sectorAvgChanges = useMemo(() => {
        const map = {};
        processedSectors.forEach((s) => { map[s.name] = s.avgChange; });
        return map;
    }, [processedSectors]);

    const sectorData = useMemo(() => {
        const map = {};
        processedSectors.forEach((s) => {
            map[s.name] = { stockCount: s.stocks.length, avgChange: s.avgChange };
        });
        return map;
    }, [processedSectors]);

    const globalMaxVal = useMemo(() => {
        if (!processedSectors.length) return 0.01;
        return Math.max(0.005, ...processedSectors.map((s) => Math.abs(s.avgChange)));
    }, [processedSectors]);

    const breadthStats = useMemo(
        () => computeBreadthStats(rawData, timeRange.idx),
        [rawData, timeRange.idx]
    );

    const activeSectorObj = useMemo(
        () => processedSectors.find((s) => s.name === selectedSector) || null,
        [processedSectors, selectedSector]
    );

    const fearGreedLatest = fearGreedData?.length ? fearGreedData[fearGreedData.length - 1] : null;
    const fgVal = fearGreedLatest?.now != null ? Math.round(fearGreedLatest.now) : null;
    const fgStatus = getFGStatus(fgVal ?? 50);
    const uiScale = (baseFontSize / 14.4) * (fontSizePercent / 100);

    // === Handlers ===
    const handlePickSector = useCallback((sectorName) => {
        if (!sectorName || sectorName === '-') return;
        setSelectedSector((prev) => (prev === sectorName ? null : sectorName));
    }, []);

    const handleNavigateSector = useCallback((delta) => {
        if (!processedSectors.length || !selectedSector) return;
        const idx = processedSectors.findIndex((s) => s.name === selectedSector);
        if (idx === -1) return;
        const next = processedSectors[(idx + delta + processedSectors.length) % processedSectors.length];
        setSelectedSector(next.name);
    }, [processedSectors, selectedSector]);

    const handleSearchSelect = useCallback((stock, targetMarket) => {
        if (targetMarket && targetMarket !== market) {
            setMarket(targetMarket);
            setSelectedSector(null);
        }
        setSelectedStock(stock);
        setHighlightedStock(stock.code || stock.symbol);
        setTimeout(() => setHighlightedStock(null), 3000);
    }, [market]);

    return (
        <div className={`font-variant-a h-full w-full flex flex-col lg:flex-row bg-[#F3F5F9] dark:bg-[#090C11] text-gray-900 dark:text-gray-100 overflow-hidden ${colorScheme === 'red-up' ? 'quote-red-up' : ''}`}>
            {/* === 桌面端左側導覽軌道 === */}
            <aside
                className={`hidden lg:flex lg:flex-col ${sidebarCollapsed ? 'w-16 px-2 py-3.5 items-center' : 'w-52 p-3.5'} flex-shrink-0 bg-white dark:bg-[#0F141D] border-r border-gray-200 dark:border-white/[0.07] justify-between transition-[width,padding] duration-200 overflow-hidden`}
            >
                <div className="space-y-5 w-full">
                    <div className={`flex items-center ${sidebarCollapsed ? 'justify-center' : 'gap-2.5 px-1'}`}>
                        <button
                            type="button"
                            onClick={() => setSidebarCollapsed((v) => !v)}
                            className="w-8 h-8 rounded-xl bg-gray-100 dark:bg-white/[0.07] hover:bg-gray-200/80 dark:hover:bg-white/[0.12] text-gray-600 dark:text-gray-300 flex items-center justify-center flex-shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                            aria-label={sidebarCollapsed ? '展開側欄' : '收合側欄'}
                            aria-expanded={!sidebarCollapsed}
                            title={sidebarCollapsed ? '展開側欄' : '收合側欄'}
                        >
                            <Icons.PanelLeft className="w-4 h-4" active={!sidebarCollapsed} />
                        </button>
                        {!sidebarCollapsed && (
                            <div className="min-w-0">
                                <h1 className="font-bold text-sm tracking-tight leading-tight truncate">行業板塊</h1>
                                <div className="text-[0.7rem] text-gray-400 truncate">美港股板塊與成交看板</div>
                            </div>
                        )}
                    </div>

                    {/* 市場切換膠囊 */}
                    <div
                        className={`${sidebarCollapsed ? 'flex flex-col gap-1' : 'grid grid-cols-2 gap-1'} p-1 rounded-xl bg-gray-200/75 dark:bg-[#080B10] border border-gray-200 dark:border-white/10 w-full`}
                    >
                        {Object.values(MARKETS).map((m) => {
                            const isActive = market === m.id;
                            return (
                                <button
                                    key={m.id}
                                    type="button"
                                    aria-pressed={isActive}
                                    aria-label={m.label}
                                    title={`${m.flag} ${m.label}`}
                                    onClick={() => setMarket(m.id)}
                                    className={`${sidebarCollapsed ? 'py-1.5 px-1' : 'py-1.5 px-2'} rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 ${isActive
                                        ? MARKET_ACTIVE_CLASS[m.id] || MARKET_ACTIVE_CLASS.US
                                        : 'text-gray-500 dark:text-gray-400 opacity-60 hover:opacity-100 hover:text-gray-900 dark:hover:text-white hover:bg-black/[0.04] dark:hover:bg-white/[0.06]'
                                        }`}
                                >
                                    {!sidebarCollapsed && isActive && (
                                        <span className="w-1.5 h-1.5 rounded-full bg-white shadow-[0_0_6px_rgba(255,255,255,0.9)] flex-shrink-0" />
                                    )}
                                    <span>{sidebarCollapsed ? m.flag : `${m.flag} ${m.label}`}</span>
                                </button>
                            );
                        })}
                    </div>

                    {/* 3 大核心視圖導覽 */}
                    <nav className="space-y-1 w-full">
                        {NAV_VIEWS.map((tab) => {
                            const Icon = tab.icon;
                            const active = viewMode === tab.id;
                            return (
                                <button
                                    key={tab.id}
                                    type="button"
                                    onClick={() => setViewMode(tab.id)}
                                    aria-label={tab.label}
                                    title={tab.label}
                                    className={`w-full flex items-center ${sidebarCollapsed ? 'justify-center py-2.5' : 'gap-2.5 px-3 py-2.5'} rounded-xl text-sm font-semibold transition-all ${active
                                        ? 'bg-blue-600 text-white shadow-md shadow-blue-600/25'
                                        : 'text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-white/[0.05]'
                                        }`}
                                >
                                    <Icon className="w-4 h-4 flex-shrink-0" />
                                    {!sidebarCollapsed && <span className="truncate">{tab.label}</span>}
                                </button>
                            );
                        })}
                    </nav>
                </div>

                {/* 側欄底部快捷脈搏摘要 */}
                <div className="space-y-2 pt-3 border-t border-gray-200 dark:border-white/[0.07] text-xs w-full">
                    {sidebarCollapsed ? (
                        <>
                            <button
                                type="button"
                                onClick={() => fearGreedLatest && setFearGreedModalOpen(true)}
                                disabled={!fearGreedLatest}
                                title={fgVal !== null ? `恐懼與貪婪：${fgVal} · ${fgStatus.label}` : '恐懼與貪婪'}
                                aria-label="恐懼與貪婪"
                                className="w-full py-2 px-1 rounded-xl bg-gray-50 dark:bg-white/[0.04] hover:bg-gray-100 dark:hover:bg-white/[0.08] flex flex-col items-center gap-0.5 transition-colors disabled:opacity-60"
                            >
                                <span className="text-[0.65rem] text-gray-400 leading-none">F&G</span>
                                <span className="font-mono-num text-sm font-extrabold leading-tight" style={{ color: fgVal !== null ? fgStatus.color : '#9CA3AF' }}>
                                    {fgVal ?? '--'}
                                </span>
                            </button>
                            <button
                                type="button"
                                onClick={() => breadthStats.total > 0 && setMarketBreadthModalOpen(true)}
                                disabled={!breadthStats.total}
                                title={`跌平漲家數：${breadthStats.down} / ${breadthStats.flat} / ${breadthStats.up}`}
                                aria-label="跌平漲家數"
                                className="w-full p-2 rounded-xl bg-gray-50 dark:bg-white/[0.04] hover:bg-gray-100 dark:hover:bg-white/[0.08] flex flex-col items-center gap-1.5 transition-colors disabled:opacity-60"
                            >
                                <div className="font-mono-num text-[0.65rem] font-bold flex items-center justify-center gap-1 leading-none">
                                    <span className="text-quote-down">{breadthStats.down}</span>
                                    <span className="text-gray-400">/</span>
                                    <span className="text-quote-up">{breadthStats.up}</span>
                                </div>
                                <div className="w-full h-1.5 rounded-full overflow-hidden flex bg-gray-200 dark:bg-gray-800">
                                    {breadthStats.down > 0 && (
                                        <div className="bg-quote-down h-full" style={{ flexGrow: breadthStats.down, flexBasis: 0 }} />
                                    )}
                                    {breadthStats.flat > 0 && (
                                        <div className="bg-quote-neutral h-full" style={{ flexGrow: breadthStats.flat, flexBasis: 0 }} />
                                    )}
                                    {breadthStats.up > 0 && (
                                        <div className="bg-quote-up h-full" style={{ flexGrow: breadthStats.up, flexBasis: 0 }} />
                                    )}
                                </div>
                            </button>
                        </>
                    ) : (
                        <>
                            <button
                                type="button"
                                onClick={() => fearGreedLatest && setFearGreedModalOpen(true)}
                                disabled={!fearGreedLatest}
                                className="w-full p-2.5 rounded-xl bg-gray-50 dark:bg-white/[0.04] hover:bg-gray-100 dark:hover:bg-white/[0.08] flex items-center justify-between transition-colors disabled:opacity-60"
                            >
                                <span className="text-gray-500 dark:text-gray-400">恐懼與貪婪</span>
                                <span className="font-mono-num font-extrabold" style={{ color: fgVal !== null ? fgStatus.color : '#9CA3AF' }}>
                                    {fgVal !== null ? `${fgVal} · ${fgStatus.label}` : '--'}
                                </span>
                            </button>
                            <button
                                type="button"
                                onClick={() => breadthStats.total > 0 && setMarketBreadthModalOpen(true)}
                                disabled={!breadthStats.total}
                                className="w-full p-2.5 rounded-xl bg-gray-50 dark:bg-white/[0.04] hover:bg-gray-100 dark:hover:bg-white/[0.08] transition-colors disabled:opacity-60"
                            >
                                <div className="flex items-center justify-between mb-1.5">
                                    <span className="text-gray-500 dark:text-gray-400">跌平漲家數</span>
                                    <span className="font-mono-num font-bold">
                                        <span className="text-quote-down">{breadthStats.down}</span>
                                        <span className="text-gray-400"> / {breadthStats.flat} / </span>
                                        <span className="text-quote-up">{breadthStats.up}</span>
                                    </span>
                                </div>
                                <div className="h-1.5 rounded-full overflow-hidden flex bg-gray-200 dark:bg-gray-800">
                                    {breadthStats.down > 0 && (
                                        <div className="bg-quote-down h-full" style={{ flexGrow: breadthStats.down, flexBasis: 0 }} />
                                    )}
                                    {breadthStats.flat > 0 && (
                                        <div className="bg-quote-neutral h-full" style={{ flexGrow: breadthStats.flat, flexBasis: 0 }} />
                                    )}
                                    {breadthStats.up > 0 && (
                                        <div className="bg-quote-up h-full" style={{ flexGrow: breadthStats.up, flexBasis: 0 }} />
                                    )}
                                </div>
                            </button>
                        </>
                    )}
                </div>
            </aside>

            {/* === 右側主區 === */}
            <div className="flex-1 flex flex-col min-w-0 min-h-0">
                {/* 頂部指令列 */}
                <header className="relative z-30 flex-shrink-0 bg-white/90 dark:bg-[#0F141D]/90 backdrop-blur-md border-b border-gray-200 dark:border-white/[0.07] px-3 lg:px-5 py-2 flex items-center justify-between gap-2">
                    {/* 手機端左側：市場切換 + 迷你 F&G / 寬度 */}
                    <div className="flex lg:hidden items-center gap-1.5 min-w-0">
                        <div className="grid grid-cols-2 gap-0.5 p-0.5 rounded-lg bg-gray-200/75 dark:bg-[#080B10] border border-gray-200 dark:border-white/10 text-xs flex-shrink-0">
                            {Object.values(MARKETS).map((m) => {
                                const isActive = market === m.id;
                                return (
                                    <button
                                        key={m.id}
                                        type="button"
                                        aria-pressed={isActive}
                                        onClick={() => setMarket(m.id)}
                                        className={`px-2.5 py-1 rounded-md font-bold transition-all whitespace-nowrap ${isActive
                                            ? MARKET_ACTIVE_CLASS[m.id] || MARKET_ACTIVE_CLASS.US
                                            : 'text-gray-500 dark:text-gray-400 opacity-60 hover:opacity-100'
                                            }`}
                                    >
                                        {m.flag} {m.label}
                                    </button>
                                );
                            })}
                        </div>
                        <button
                            onClick={() => fearGreedLatest && setFearGreedModalOpen(true)}
                            disabled={!fearGreedLatest}
                            className="px-2 py-1 rounded-lg bg-gray-100 dark:bg-white/[0.06] text-[11px] font-mono-num font-bold flex items-center gap-1 flex-shrink-0 disabled:opacity-60"
                            style={{ color: fgVal !== null ? fgStatus.color : '#9CA3AF' }}
                        >
                            <span>F&G</span>
                            <span>{fgVal ?? '--'}</span>
                        </button>
                        {breadthStats.total > 0 && (
                            <button
                                onClick={() => setMarketBreadthModalOpen(true)}
                                className="hidden min-[380px]:flex items-center gap-1 px-2 py-1 rounded-lg bg-gray-100 dark:bg-white/[0.06] text-[11px] font-mono-num flex-shrink-0"
                            >
                                <span className="text-quote-down font-bold">↓{breadthStats.down}</span>
                                <span className="text-quote-up font-bold">↑{breadthStats.up}</span>
                            </button>
                        )}
                    </div>

                    {/* 桌面端左側：搜尋觸發器 */}
                    <button
                        onClick={() => setSearchOpen(true)}
                        className="hidden lg:flex items-center justify-between w-72 px-3 py-1.5 rounded-xl bg-gray-100 dark:bg-white/[0.05] hover:bg-gray-200/70 dark:hover:bg-white/[0.09] text-xs text-gray-500 dark:text-gray-400 transition-colors"
                    >
                        <span className="flex items-center gap-2">
                            <Icons.Search className="w-3.5 h-3.5" />
                            <span>搜尋代碼、名稱或板塊...</span>
                        </span>
                        <kbd className="px-1.5 py-0.5 rounded bg-white dark:bg-gray-800 text-[0.7rem] font-mono-num">⌘K</kbd>
                    </button>

                    {/* 桌面端中央：時間週期切換 (1D–YTD) */}
                    <div className="hidden lg:flex items-center gap-1 p-1 rounded-xl bg-gray-100 dark:bg-white/[0.05]">
                        {TIME_RANGES.map((r) => (
                            <button
                                key={r.key}
                                onClick={() => setTimeRange(r)}
                                className={`px-2.5 py-1 rounded-lg text-xs font-mono-num font-bold transition-all ${timeRange.key === r.key
                                    ? 'bg-blue-600 text-white shadow-xs'
                                    : 'text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white'
                                    }`}
                            >
                                {r.label}
                            </button>
                        ))}
                    </div>

                    {/* 右側功能鍵 */}
                    <div className="flex items-center gap-1 relative flex-shrink-0">
                        <button
                            type="button"
                            onClick={() => setSearchOpen(true)}
                            className="lg:hidden p-1.5 rounded-xl hover:bg-gray-100 dark:hover:bg-white/[0.06] text-gray-600 dark:text-gray-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                            aria-label="搜尋股票"
                            title="搜尋股票"
                        >
                            <Icons.Search />
                        </button>
                        <button
                            type="button"
                            onClick={() => setCardsOpen((v) => !v)}
                            className={`p-1.5 rounded-xl transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${cardsOpen
                                ? 'bg-blue-500/12 text-blue-600 dark:text-blue-400 hover:bg-blue-500/20'
                                : 'hover:bg-gray-100 dark:hover:bg-white/[0.06] text-gray-600 dark:text-gray-300'
                                }`}
                            aria-label={cardsOpen ? '收合卡片' : '展開卡片'}
                            aria-pressed={cardsOpen}
                            title={cardsOpen ? '收合卡片' : '展開卡片'}
                        >
                            <Icons.PanelTop active={cardsOpen} />
                        </button>
                        <button
                            type="button"
                            onClick={fetchData}
                            disabled={isRefreshing}
                            className="p-1.5 rounded-xl hover:bg-gray-100 dark:hover:bg-white/[0.06] text-gray-600 dark:text-gray-300 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                            aria-label="重新整理"
                            title="重新整理"
                        >
                            <Icons.Refresh className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : 'transition-transform duration-300 hover:rotate-180'}`} />
                        </button>
                        <div className="relative">
                            <button
                                type="button"
                                onClick={() => setSettingsOpen((o) => !o)}
                                className="p-1.5 rounded-xl hover:bg-gray-100 dark:hover:bg-white/[0.06] text-gray-600 dark:text-gray-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                                aria-label="設定"
                                aria-expanded={settingsOpen}
                                title="設定"
                            >
                                <Icons.Settings />
                            </button>
                            <SettingsPopover
                                isOpen={settingsOpen}
                                onClose={() => setSettingsOpen(false)}
                                darkMode={darkMode}
                                setDarkMode={setDarkMode}
                                colorScheme={colorScheme}
                                setColorScheme={setColorScheme}
                                language={language}
                                setLanguage={setLanguage}
                                fontSizePercent={fontSizePercent}
                                setFontSizePercent={setFontSizePercent}
                                onResetAll={resetAllSettings}
                            />
                        </div>
                    </div>
                </header>

                {/* 全寬頂部市場脈搏卡片列（獨立於下方分割區） */}
                {cardsOpen && (
                    <PulseCards
                        processedSectors={processedSectors}
                        timeRangeLabel={timeRange.label}
                        selectedSector={selectedSector}
                        onSelectSector={handlePickSector}
                        fearGreedLatest={fearGreedLatest}
                        breadthStats={breadthStats}
                        darkMode={darkMode}
                        colorScheme={colorScheme}
                        onOpenFG={() => fearGreedLatest && setFearGreedModalOpen(true)}
                        onOpenBreadth={() => breadthStats.total > 0 && setMarketBreadthModalOpen(true)}
                    />
                )}

                {/* 主體滾動與聯動容器 */}
                <div className="flex-1 flex flex-col lg:flex-row min-h-0 overflow-hidden relative">
                    {error && rawData.length === 0 && (
                        <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/55 backdrop-blur-xs p-4">
                            <div className="bg-white dark:bg-[#141923] p-6 rounded-2xl max-w-md w-full text-center border border-rose-500/40 shadow-2xl">
                                <h3 className="text-lg font-bold text-rose-500 mb-2">資料載入失敗</h3>
                                <p className="text-sm text-gray-600 dark:text-gray-300 mb-4">{error}</p>
                                <button
                                    onClick={fetchData}
                                    className="px-5 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-xl font-semibold text-sm transition-colors"
                                >
                                    重新整理
                                </button>
                                <p className="mt-3 text-xs text-gray-400">請檢查您的網路連線或 API 代理狀態。</p>
                            </div>
                        </div>
                    )}
                    <div className="flex-1 flex flex-col min-w-0 min-h-0 overflow-y-auto overscroll-y-contain px-2.5 sm:px-4 pt-2.5 pb-[96px] lg:pb-4 space-y-3">
                        {loading && rawData.length === 0 ? (
                            viewMode === 'turnover' ? <TurnoverTableSkeleton /> : <MatrixSkeleton />
                        ) : viewMode === 'turnover' ? (
                            <TurnoverTable
                                stocks={rawData}
                                market={market}
                                timeRange={timeRange}
                                sectorAvgChanges={sectorAvgChanges}
                                onSelectStock={setSelectedStock}
                                onSelectSector={handlePickSector}
                                mobileCompactTable={mobileCompactTable}
                                setMobileCompactTable={setMobileCompactTable}
                                highlightedStockCode={highlightedStock}
                                fontSizePercent={fontSizePercent}
                                uiScale={uiScale}
                                weekRange52Cache={weekRange52CacheRef.current}
                                weekRange52Version={weekRange52Version}
                                onVisibleStocksChange={setVisibleStocksForPrefetch}
                                darkMode={darkMode}
                            />
                        ) : viewMode === 'matrix' ? (
                            <SectorMatrix
                                processedSectors={processedSectors}
                                timeRange={timeRange}
                                selectedSector={selectedSector}
                                onSelectSector={handlePickSector}
                                colorScheme={colorScheme}
                                darkMode={darkMode}
                            />
                        ) : (
                            <SectorHeatmap
                                processedSectors={processedSectors}
                                timeRange={timeRange}
                                selectedSector={selectedSector}
                                onSelectSector={handlePickSector}
                                onSelectStock={setSelectedStock}
                                colorScheme={colorScheme}
                                darkMode={darkMode}
                            />
                        )}
                    </div>

                    {/* 自適應板塊成分股面板 (≥1440px 右側停靠，1024-1439px 抽屜，<1024px Bottom Sheet) */}
                    <SectorPanel
                        activeSectorObj={activeSectorObj}
                        timeRange={timeRange}
                        setTimeRange={setTimeRange}
                        onClose={() => setSelectedSector(null)}
                        onNavigate={handleNavigateSector}
                        onSelectStock={setSelectedStock}
                        weekRange52Cache={weekRange52CacheRef.current}
                        darkMode={darkMode}
                    />
                </div>
            </div>

            {/* === 手機端雙層緊湊底部操作欄 === */}
            <div className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-[#0F141D]/95 backdrop-blur-md border-t border-gray-200 dark:border-white/10">
                <div className="h-9 px-2 flex items-center justify-between gap-1 border-b border-gray-100 dark:border-white/[0.06] overflow-x-auto no-scrollbar">
                    {TIME_RANGES.map((r) => (
                        <button
                            key={r.key}
                            onClick={() => setTimeRange(r)}
                            className={`flex-1 min-w-[46px] py-1 rounded-lg text-[11px] font-mono-num font-bold transition-colors ${timeRange.key === r.key
                                ? 'bg-blue-600 text-white'
                                : 'text-gray-500 dark:text-gray-400'
                                }`}
                        >
                            {r.label}
                        </button>
                    ))}
                </div>
                <nav className="h-12 grid grid-cols-3">
                    {NAV_VIEWS.map((tab) => {
                        const Icon = tab.icon;
                        const active = viewMode === tab.id;
                        return (
                            <button
                                key={tab.id}
                                onClick={() => setViewMode(tab.id)}
                                className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors ${active
                                    ? 'text-blue-600 dark:text-blue-400'
                                    : 'text-gray-500 dark:text-gray-400'
                                    }`}
                            >
                                <Icon className="w-4 h-4" />
                                <span>{tab.shortLabel}</span>
                            </button>
                        );
                    })}
                </nav>
                <div className="h-[env(safe-area-inset-bottom)]" />
            </div>

            {/* === 全域彈窗 === */}
            <SearchModal
                isOpen={searchOpen}
                onClose={() => setSearchOpen(false)}
                allStocksData={allStocksData}
                currentMarket={market}
                timeRangeIdx={timeRange.idx}
                onSelectStock={handleSearchSelect}
            />

            <FearGreedModal
                isOpen={fearGreedModalOpen}
                onClose={() => setFearGreedModalOpen(false)}
                data={fearGreedData}
                darkMode={darkMode}
                fgRange={fgRange}
                setFgRange={setFgRange}
            />

            <MarketBreadthModal
                isOpen={marketBreadthModalOpen}
                onClose={() => setMarketBreadthModalOpen(false)}
                stats={breadthStats}
                timeRangeLabel={timeRange.label}
                colorScheme={colorScheme}
            />

            <StockDetailModal
                stock={selectedStock}
                onClose={() => setSelectedStock(null)}
                sectorData={sectorData}
                sectorAvgChanges={sectorAvgChanges}
                processedSectors={processedSectors}
                globalMaxVal={globalMaxVal}
                timeRangeIdx={timeRange.idx}
                language={language}
                darkMode={darkMode}
                colorScheme={colorScheme}
                weekRange52Cache={weekRange52CacheRef.current}
                onSelectStock={setSelectedStock}
                onOpenSectorPanel={setSelectedSector}
            />
        </div>
    );
};

export default App;
