import { useState, useEffect, useMemo, useRef } from 'react';
import { API, CHART_APIS, KLINE_SLICE_MAP, DETAIL_API, IND_IDX } from '../utils/constants.js';
import { parseChartData, parseDetailData, calcChange } from '../utils/api.js';
import {
    formatPercent,
    formatNumber,
    formatLargeNumber,
    formatCode,
    formatDisplaySymbol,
    getVolRateColor,
    getPEColor,
    getStockId,
} from '../utils/marketMath.js';
import { Icons } from './Icons.jsx';
import { TickerLogo, WeekRangeRing, WeekRange52Gauge } from './Widgets.jsx';
import { StockChart, ChartRangeSwitcher } from './StockChart.jsx';
import { useBottomSheetDismiss } from '../hooks/useBottomSheetDismiss.js';

const StockInfoGrid31 = ({ detail, loading, className = '' }) => {
    const market = detail?.counter_id?.includes('/HK/') ? 'HK' : 'US';
    const currencyLabel = market === 'HK' ? 'HKD' : 'USD';

    if (loading) {
        return (
            <div className={className || 'grid grid-cols-2 xl:grid-cols-3 gap-2'}>
                {Array.from({ length: 18 }).map((_, i) => (
                    <div key={i} className="rounded-xl border border-gray-200/75 dark:border-white/[0.07] bg-gray-50/75 dark:bg-white/[0.03] px-3 py-2 space-y-2">
                        <div className="h-3 w-12 bg-gray-200 dark:bg-gray-800 rounded animate-pulse" />
                        <div className="h-4 w-16 bg-gray-100 dark:bg-gray-800/70 rounded animate-pulse" />
                    </div>
                ))}
            </div>
        );
    }

    if (!detail) return null;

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

    const renderValue = (f) => {
        const val = detail[f.key];
        if (val === null || val === undefined || (typeof val === 'number' && isNaN(val)) || val === '') return '-';
        if (f.format === 'code') return formatCode(val);
        if (f.format === 'largeNumber') {
            const s = formatLargeNumber(val);
            return f.suffix && s !== '-' ? `${s}${f.suffix}` : s;
        }
        if (f.key === 'change') {
            const n = parseFloat(val);
            return isNaN(n) ? '-' : `${n > 0 ? '+' : ''}${n.toFixed(2)}`;
        }
        if (f.format === 'percent') return formatPercent(parseFloat(val) / 100);
        if (f.format === 'percentNoSign') {
            const n = parseFloat(val);
            return isNaN(n) ? '-' : `${n.toFixed(2)}%`;
        }
        if (typeof val === 'number') return formatNumber(val);
        return val;
    };

    return (
        <div className={className || 'grid grid-cols-2 xl:grid-cols-3 gap-2'}>
            {DETAIL_FIELDS.map((f) => {
                const rawVal = detail[f.key];
                let valClass = 'text-gray-900 dark:text-gray-100';
                if (f.key === 'change' || f.key === 'changePercent') {
                    valClass = rawVal > 0 ? 'text-quote-up' : rawVal < 0 ? 'text-quote-down' : 'text-quote-neutral';
                } else if (f.compareWithPrevClose && detail.prev_close != null) {
                    const diff = rawVal - detail.prev_close;
                    valClass = diff > 0 ? 'text-quote-up' : diff < 0 ? 'text-quote-down' : 'text-quote-neutral';
                }
                const formattedVal = renderValue(f);
                return (
                    <div
                        key={f.key}
                        className="rounded-xl border border-gray-200/80 dark:border-white/[0.08] bg-gray-50/75 dark:bg-white/[0.03] px-3 py-2 flex flex-col justify-between min-w-0"
                    >
                        <span className="text-[11px] text-gray-500 dark:text-gray-400 leading-tight truncate">
                            {f.label}
                            {f.superscript && <sup className="text-[9px] text-gray-400 ml-0.5">{f.superscript}</sup>}
                        </span>
                        <span
                            title={String(formattedVal)}
                            className={`text-[13px] sm:text-sm font-mono-num font-bold leading-snug mt-1 truncate ${valClass}`}
                        >
                            {formattedVal}
                        </span>
                    </div>
                );
            })}
        </div>
    );
};

export const StockDetailModal = ({
    stock,
    onClose,
    sectorData,
    sectorAvgChanges,
    processedSectors,
    globalMaxVal,
    timeRangeIdx,
    language,
    darkMode,
    colorScheme,
    weekRange52Cache,
    onSelectStock,
    onOpenSectorPanel,
}) => {
    const [chartRange, setChartRange] = useState('1D');
    const [chartLoading, setChartLoading] = useState(true);
    const [rangeData, setRangeData] = useState({});
    const [detailData, setDetailData] = useState(null);
    const [detailLoading, setDetailLoading] = useState(true);

    const [rightTab, setRightTab] = useState('metrics'); // 'metrics' | 'peers'
    const [activeMobileSection, setActiveMobileSection] = useState('chart'); // 'chart' | 'key' | 'info'
    const [mobilePeersOpen, setMobilePeersOpen] = useState(false);

    const sheetRef = useRef(null);
    const backdropRef = useRef(null);
    const mobileScrollRef = useRef(null);
    const mobilePeersScrollRef = useRef(null);
    const chartSectionRef = useRef(null);
    const keySectionRef = useRef(null);
    const infoSectionRef = useRef(null);

    // 切換標的時重置狀態並並行抓取真實詳情與圖表 API
    useEffect(() => {
        if (!stock) return;

        setChartRange('1D');
        setRangeData({});
        setChartLoading(true);
        setDetailData(null);
        setDetailLoading(true);
        setRightTab('metrics');
        setActiveMobileSection('chart');
        setMobilePeersOpen(false);

        const controller = new AbortController();

        const fetchWithProxy = async (apiPath) => {
            const res = await fetch(API.lbkrs(apiPath), { signal: controller.signal });
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            return res.json();
        };

        const fetchDetail = async () => {
            try {
                const json = await fetchWithProxy(`${DETAIL_API(stock.counter_id)}&locale=${language}`);
                if (!controller.signal.aborted) {
                    setDetailData(parseDetailData(json.data));
                }
            } catch (e) {
                if (e.name !== 'AbortError') {
                    console.error('[Detail] Failed to fetch detail:', e);
                }
            } finally {
                if (!controller.signal.aborted) setDetailLoading(false);
            }
        };

        const fetchCharts = async () => {
            try {
                const [res1D, res5D, resKline] = await Promise.allSettled([
                    fetchWithProxy(CHART_APIS['1D'](stock.counter_id)),
                    fetchWithProxy(CHART_APIS['5D'](stock.counter_id)),
                    fetchWithProxy(CHART_APIS.KLINE(stock.counter_id)),
                ]);
                if (controller.signal.aborted) return;

                const nextRanges = {};
                if (res1D.status === 'fulfilled') {
                    const { points, baseline } = parseChartData(res1D.value.data, '1D');
                    nextRanges['1D'] = { data: points, baseline, change: calcChange(points, baseline) };
                }
                if (res5D.status === 'fulfilled') {
                    const { points, baseline } = parseChartData(res5D.value.data, '5D');
                    nextRanges['5D'] = { data: points, baseline, change: calcChange(points, baseline) };
                }
                if (resKline.status === 'fulfilled') {
                    const fullKlines = resKline.value.data?.klines;
                    if (Array.isArray(fullKlines) && fullKlines.length >= 2) {
                        Object.entries(KLINE_SLICE_MAP).forEach(([range, sliceNum]) => {
                            const sliced = fullKlines.slice(-sliceNum);
                            const { points, baseline } = parseChartData({ klines: sliced }, range);
                            nextRanges[range] = { data: points, baseline, change: calcChange(points, baseline) };
                        });
                    }
                }
                if (!controller.signal.aborted) {
                    setRangeData(nextRanges);
                    setChartLoading(false);
                }
            } catch (e) {
                if (e.name !== 'AbortError') {
                    console.error('[Chart] fetchCharts error:', e);
                    setChartLoading(false);
                }
            }
        };

        fetchDetail();
        fetchCharts();

        return () => controller.abort();
    }, [stock, language]);

    // Esc 關閉
    useEffect(() => {
        if (!stock) return;
        const onKey = (e) => {
            if (e.key === 'Escape') onClose();
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [stock, onClose]);

    // 手機端連續滾動錨點同步
    useEffect(() => {
        if (!stock || mobilePeersOpen || !mobileScrollRef.current) return;
        const root = mobileScrollRef.current;
        const observer = new IntersectionObserver(
            (entries) => {
                entries.forEach((entry) => {
                    if (entry.isIntersecting && entry.intersectionRatio >= 0.15) {
                        if (entry.target.id === 'd-section-chart') setActiveMobileSection('chart');
                        else if (entry.target.id === 'd-section-key') setActiveMobileSection('key');
                        else if (entry.target.id === 'd-section-info') setActiveMobileSection('info');
                    }
                });
            },
            { root, threshold: [0.15, 0.35] }
        );
        if (chartSectionRef.current) observer.observe(chartSectionRef.current);
        if (keySectionRef.current) observer.observe(keySectionRef.current);
        if (infoSectionRef.current) observer.observe(infoSectionRef.current);
        return () => observer.disconnect();
    }, [stock, mobilePeersOpen]);

    const industry = stock?.indicators?.[IND_IDX.INDUSTRY];
    const hasSector = Boolean(industry && industry !== '-');
    const sectorChange = hasSector ? (sectorAvgChanges?.[industry] ?? 0) : 0;

    const sectorStocks = useMemo(() => {
        if (!hasSector || !processedSectors) return [];
        const sec = processedSectors.find((s) => s.name === industry);
        return sec
            ? [...sec.stocks].sort((a, b) => (parseFloat(b.indicators?.[timeRangeIdx]) || 0) - (parseFloat(a.indicators?.[timeRangeIdx]) || 0))
            : [];
    }, [hasSector, industry, processedSectors, timeRangeIdx]);

    const { isHandlePressed } = useBottomSheetDismiss({
        enabled: Boolean(stock),
        sheetRef,
        backdropRef,
        getScrollElement: () => (mobilePeersOpen ? mobilePeersScrollRef.current : mobileScrollRef.current),
        onClose,
    });

    if (!stock) return null;

    const sym = stock.symbol || stock.code;
    const market = stock.counter_id?.includes('/HK/') ? 'HK' : 'US';
    const displaySym = formatDisplaySymbol(stock, market);
    const price = parseFloat(stock.indicators?.[IND_IDX.PRICE]);
    const changePercent = parseFloat(stock.indicators?.[IND_IDX.CHG_1D]) || 0;
    const changeAmount = parseFloat(stock.indicators?.[IND_IDX.CHANGE]) || 0;
    const isUp = changePercent >= 0;

    const stockRangeChg = parseFloat(stock.indicators?.[timeRangeIdx]) || 0;
    const rsValue = hasSector ? stockRangeChg - sectorChange : null;
    const volRate = stock.indicators?.[IND_IDX.VOL_RATE];
    const peVal = stock.indicators?.[IND_IDX.PB];
    const secBarW = globalMaxVal > 0 ? Math.min(100, (Math.abs(sectorChange) / globalMaxVal) * 100) : 20;

    const cached52 = weekRange52Cache?.get(stock.counter_id);
    const yHigh = detailData?.year_high ?? cached52?.yearHigh ?? null;
    const yLow = detailData?.year_low ?? cached52?.yearLow ?? null;
    const curPrice = detailData?.last_done ?? price;
    const pct52 = yHigh != null && yLow != null && curPrice != null && yHigh !== yLow
        ? Math.max(0, Math.min(100, Math.round(((curPrice - yLow) / (yHigh - yLow)) * 100)))
        : null;

    const activeChart = rangeData[chartRange] || { data: [], baseline: null };

    const renderPeersList = (isMobile = false) => (
        <div className="space-y-1.5">
            {sectorStocks.map((peer, idx) => {
                const chg = parseFloat(peer.indicators?.[timeRangeIdx]) || 0;
                const peerPrice = parseFloat(peer.indicators?.[IND_IDX.PRICE]);
                const peerSym = peer.symbol || peer.code;
                const peerDisplaySym = formatDisplaySymbol(peer, market);
                const isSelf = getStockId(peer) === getStockId(stock);
                const c52 = weekRange52Cache?.get(peer.counter_id);
                const p52 = c52 && c52.yearHigh !== c52.yearLow
                    ? Math.round(((peerPrice - c52.yearLow) / (c52.yearHigh - c52.yearLow)) * 100)
                    : null;

                return (
                    <button
                        key={getStockId(peer) || idx}
                        onClick={() => {
                            onSelectStock(peer);
                            if (isMobile) setMobilePeersOpen(false);
                        }}
                        className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-left transition-colors ${isSelf
                            ? 'bg-blue-500/12 ring-1 ring-blue-500/40'
                            : 'hover:bg-gray-100 dark:hover:bg-white/[0.05]'
                            }`}
                    >
                        <div className="flex items-center gap-2.5 min-w-0">
                            {p52 !== null ? (
                                <WeekRangeRing rank={idx + 1} percent={p52} size={24} darkMode={darkMode} />
                            ) : (
                                <span className="w-6 text-center text-xs font-mono-num text-gray-400">{idx + 1}</span>
                            )}
                            <TickerLogo counterId={peer.counter_id} symbol={peerSym} size={26} />
                            <div className="min-w-0">
                                <div className="text-xs font-sans font-bold text-gray-900 dark:text-white truncate">{peer.name}</div>
                                <div className="text-[0.76rem] font-mono-num text-gray-500 dark:text-gray-400 truncate">{peerDisplaySym}</div>
                            </div>
                        </div>
                        <div className="text-right font-mono-num flex-shrink-0">
                            <div className="text-xs font-bold text-gray-900 dark:text-white">{formatNumber(peerPrice)}</div>
                            <div className={`text-[11px] font-bold ${chg >= 0 ? 'text-quote-up' : 'text-quote-down'}`}>
                                {formatPercent(chg)}
                            </div>
                        </div>
                    </button>
                );
            })}
        </div>
    );

    return (
        <div
            ref={backdropRef}
            className="fixed inset-0 z-[85] h-[100dvh] flex items-end lg:items-center justify-center pt-[max(env(safe-area-inset-top),16px)] lg:p-6 bg-black/65 backdrop-blur-xs overscroll-none"
            onClick={onClose}
            role="dialog"
            aria-modal="true"
            aria-label={`${displaySym} 個股詳情`}
        >
            <div
                ref={sheetRef}
                onClick={(e) => e.stopPropagation()}
                className="w-full h-[88dvh] max-h-full lg:w-[92vw] lg:max-w-[1140px] lg:h-[85dvh] lg:max-h-[820px] rounded-t-2xl lg:rounded-2xl bg-white dark:bg-[#11161F] border-t lg:border border-gray-200 dark:border-white/10 shadow-2xl flex flex-col overflow-hidden"
            >
                <div
                    data-sheet-drag-handle="true"
                    data-sheet-handle-bar="true"
                    className="lg:hidden flex justify-center py-2.5 flex-shrink-0 touch-none select-none cursor-grab active:cursor-grabbing"
                >
                    <div
                        className={`h-1 rounded-full transition-all duration-150 ${isHandlePressed
                            ? 'w-12 bg-gray-400 dark:bg-gray-500'
                            : 'w-10 bg-gray-300 dark:bg-gray-700'
                            }`}
                    />
                </div>

                {/* 頂部報價與板塊列 */}
                <div
                    data-sheet-drag-handle="true"
                    className="px-3.5 sm:px-6 pt-0.5 pb-2.5 sm:py-3 border-b border-gray-200 dark:border-white/[0.08] flex-shrink-0 space-y-2.5"
                >
                    <div className="flex items-center justify-between gap-2 sm:gap-3 min-w-0">
                        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
                            <TickerLogo counterId={stock.counter_id} symbol={sym} size={38} />
                            <div className="min-w-0">
                                <div className="flex items-center gap-2">
                                    <h2 className="font-bold text-base sm:text-lg text-gray-900 dark:text-white truncate">{stock.name}</h2>
                                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-gray-100 dark:bg-white/10 text-gray-500 dark:text-gray-300 font-mono-num flex-shrink-0">
                                        {market}
                                    </span>
                                </div>
                                <div className="text-xs font-mono-num text-gray-500 dark:text-gray-400 truncate">{displaySym}</div>
                            </div>
                        </div>

                        <div className="flex items-center gap-2 sm:gap-4 flex-shrink-0">
                            <div className={`text-right font-mono-num ${isUp ? 'text-quote-up' : 'text-quote-down'}`}>
                                <div className="text-lg sm:text-2xl font-extrabold leading-none flex items-center justify-end gap-1 whitespace-nowrap">
                                    {formatNumber(price)}
                                    <span className="text-sm">{isUp ? '↑' : '↓'}</span>
                                </div>
                                <div className="text-[11px] sm:text-xs font-bold mt-1 whitespace-nowrap">
                                    {changeAmount > 0 ? '+' : ''}{formatNumber(changeAmount)} ({formatPercent(changePercent)})
                                </div>
                            </div>

                            <button
                                type="button"
                                onClick={onClose}
                                className="p-2 rounded-xl bg-gray-100 dark:bg-white/[0.06] hover:bg-gray-200 dark:hover:bg-white/[0.12] text-gray-500 dark:text-gray-300 transition-colors flex-shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                                title="關閉 (Esc)"
                                aria-label="關閉視窗"
                            >
                                <Icons.Close className="w-4 h-4" />
                            </button>
                        </div>
                    </div>

                    {hasSector && (
                        <div className="flex items-center gap-2">
                            <button
                                onClick={() => {
                                    setRightTab((t) => (t === 'peers' ? 'metrics' : 'peers'));
                                    setMobilePeersOpen((o) => !o);
                                }}
                                className="relative flex-1 flex items-center justify-between px-3 py-1.5 rounded-xl border border-gray-200 dark:border-white/10 bg-gray-50/70 dark:bg-white/[0.03] hover:border-blue-500/50 overflow-hidden transition-colors text-left"
                            >
                                <div
                                    className={`absolute inset-y-0 left-0 opacity-20 ${sectorChange >= 0 ? 'bg-quote-up' : 'bg-quote-down'}`}
                                    style={{ width: `${secBarW}%` }}
                                />
                                <div className="relative flex items-center gap-2 text-xs">
                                    <span className="font-mono-num text-[10px] px-1.5 py-0.5 rounded bg-gray-200/80 dark:bg-white/10 text-gray-600 dark:text-gray-300">
                                        {sectorData?.[industry]?.stockCount ?? sectorStocks.length} 檔
                                    </span>
                                    <span className="font-bold text-gray-800 dark:text-gray-100">{industry}</span>
                                    <span className="hidden sm:inline text-[11px] text-gray-400">· 點擊檢視同板塊成分股</span>
                                </div>
                                <span className={`relative font-mono-num text-xs font-bold ${sectorChange >= 0 ? 'text-quote-up' : 'text-quote-down'}`}>
                                    {formatPercent(sectorChange)}
                                </span>
                            </button>

                            {onOpenSectorPanel && (
                                <button
                                    onClick={() => { onOpenSectorPanel(industry); onClose(); }}
                                    className="hidden sm:inline-flex px-2.5 py-1.5 rounded-xl text-xs font-semibold bg-blue-500/10 text-blue-600 dark:text-blue-400 hover:bg-blue-500/20 whitespace-nowrap"
                                >
                                    在主畫面開板塊 →
                                </button>
                            )}
                        </div>
                    )}
                </div>

                {/* === 桌面端雙欄內容 === */}
                <div className="hidden lg:flex flex-1 min-h-0">
                    <div className="w-[58%] border-r border-gray-200 dark:border-white/[0.08] p-5 flex flex-col min-h-0 gap-4">
                        <div className="flex items-center justify-between text-xs text-gray-500 dark:text-gray-400">
                            <span>價格走勢 ({chartRange}) · 含區間最高 / 最低 / 基準線標記</span>
                            <span className="font-mono-num">
                                區間基準 {activeChart.baseline != null ? formatNumber(activeChart.baseline) : '-'}
                            </span>
                        </div>
                        <div className="flex-1 min-h-0 rounded-2xl border border-gray-200/80 dark:border-white/[0.07] bg-gray-50/50 dark:bg-[#0B0F16] p-3">
                            <StockChart
                                data={activeChart.data}
                                baseline={activeChart.baseline}
                                loading={chartLoading}
                                fillHeight
                                darkMode={darkMode}
                                colorScheme={colorScheme}
                            />
                        </div>
                        <ChartRangeSwitcher
                            selectedRange={chartRange}
                            onRangeChange={setChartRange}
                            rangeData={rangeData}
                        />
                    </div>

                    <div className="w-[42%] flex flex-col min-h-0">
                        <div className="flex border-b border-gray-200 dark:border-white/[0.08] px-4 pt-2.5 gap-4 flex-shrink-0">
                            <button
                                onClick={() => setRightTab('metrics')}
                                className={`pb-2.5 text-xs font-bold border-b-2 transition-colors ${rightTab === 'metrics'
                                    ? 'border-blue-500 text-gray-900 dark:text-white'
                                    : 'border-transparent text-gray-400 hover:text-gray-700 dark:hover:text-gray-200'
                                    }`}
                            >
                                52 週與完整 31 項指標
                            </button>
                            {hasSector && (
                                <button
                                    onClick={() => setRightTab('peers')}
                                    className={`pb-2.5 text-xs font-bold border-b-2 transition-colors ${rightTab === 'peers'
                                        ? 'border-blue-500 text-gray-900 dark:text-white'
                                        : 'border-transparent text-gray-400 hover:text-gray-700 dark:hover:text-gray-200'
                                        }`}
                                >
                                    同板塊成分股 ({sectorStocks.length})
                                </button>
                            )}
                        </div>

                        <div className="flex-1 overflow-y-auto p-4 space-y-4">
                            {rightTab === 'metrics' ? (
                                <>
                                    <div className="flex items-center justify-between gap-3 p-3.5 rounded-2xl border border-gray-200 dark:border-white/[0.08] bg-gray-50/60 dark:bg-white/[0.02]">
                                        <div className="grid grid-cols-2 gap-x-4 gap-y-2 flex-1">
                                            <div>
                                                <div className="text-[10px] text-gray-400">量比</div>
                                                <div className={`text-sm font-mono-num font-bold ${getVolRateColor(volRate)}`}>{formatNumber(volRate)}</div>
                                            </div>
                                            <div>
                                                <div className="text-[10px] text-gray-400">PE (TTM)</div>
                                                <div className={`text-sm font-mono-num font-bold ${getPEColor(peVal)}`}>{formatNumber(peVal)}</div>
                                            </div>
                                            <div>
                                                <div className="text-[10px] text-gray-400">相對強弱 RS</div>
                                                <div className={`text-sm font-mono-num font-bold ${rsValue === null ? 'text-gray-400' : rsValue >= 0 ? 'text-quote-up' : 'text-quote-down'}`}>
                                                    {rsValue === null ? '-' : formatPercent(rsValue)}
                                                </div>
                                            </div>
                                            <div>
                                                <div className="text-[10px] text-gray-400">52 週分位</div>
                                                <div className="text-sm font-mono-num font-bold text-gray-900 dark:text-white">
                                                    {pct52 !== null ? `${pct52}%` : '-'}
                                                </div>
                                            </div>
                                        </div>
                                        <WeekRange52Gauge yearHigh={yHigh} yearLow={yLow} currentPrice={curPrice} compact />
                                    </div>

                                    <StockInfoGrid31 detail={detailData} loading={detailLoading} />
                                </>
                            ) : (
                                renderPeersList(false)
                            )}
                        </div>
                    </div>
                </div>

                {/* === 手機端內容（單頁連續上下滾動 + 錨點跳轉 + 同板塊覆蓋層）=== */}
                <div className="flex lg:hidden flex-col flex-1 min-h-0 relative">
                    <div className="flex items-center justify-between border-b border-gray-200 dark:border-white/[0.08] px-4 pt-2 flex-shrink-0">
                        <div className="flex gap-5">
                            {[
                                { id: 'chart', label: '圖表', ref: chartSectionRef },
                                { id: 'key', label: '主要', ref: keySectionRef },
                                { id: 'info', label: '資訊', ref: infoSectionRef },
                            ].map((t) => {
                                const isActive = !mobilePeersOpen && activeMobileSection === t.id;
                                return (
                                    <button
                                        key={t.id}
                                        onClick={() => {
                                            setMobilePeersOpen(false);
                                            setActiveMobileSection(t.id);
                                            setTimeout(() => {
                                                t.ref.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                                            }, 20);
                                        }}
                                        className={`pb-2.5 text-xs font-bold border-b-2 transition-colors ${isActive
                                            ? 'border-blue-500 text-gray-900 dark:text-white'
                                            : 'border-transparent text-gray-400'
                                            }`}
                                    >
                                        {t.label}
                                    </button>
                                );
                            })}
                        </div>
                        {hasSector && (
                            <button
                                onClick={() => setMobilePeersOpen((o) => !o)}
                                className={`mb-1.5 px-2 py-1 rounded-lg text-[11px] font-semibold transition-colors ${mobilePeersOpen
                                    ? 'bg-blue-600 text-white'
                                    : 'bg-gray-100 dark:bg-white/[0.07] text-gray-600 dark:text-gray-300'
                                    }`}
                            >
                                同板塊({sectorStocks.length})
                            </button>
                        )}
                    </div>

                    <div ref={mobileScrollRef} className="flex-1 overflow-y-auto overscroll-y-contain p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] space-y-6">
                        <section id="d-section-chart" ref={chartSectionRef} className="space-y-3 scroll-mt-3">
                            <div className="rounded-2xl border border-gray-200 dark:border-white/[0.07] bg-gray-50/50 dark:bg-[#0B0F16] p-2">
                                <StockChart
                                    data={activeChart.data}
                                    baseline={activeChart.baseline}
                                    loading={chartLoading}
                                    height={230}
                                    darkMode={darkMode}
                                    colorScheme={colorScheme}
                                />
                            </div>
                            <ChartRangeSwitcher
                                selectedRange={chartRange}
                                onRangeChange={setChartRange}
                                rangeData={rangeData}
                            />
                        </section>

                        <section id="d-section-key" ref={keySectionRef} className="space-y-3 pt-2 border-t border-gray-100 dark:border-white/[0.06] scroll-mt-3">
                            <div className="text-xs font-bold text-gray-800 dark:text-gray-100">主要指標與 52 週區間</div>
                            <div className="flex items-center justify-between gap-3 p-3.5 rounded-2xl border border-gray-200 dark:border-white/[0.08] bg-gray-50/60 dark:bg-white/[0.02]">
                                <div className="grid grid-cols-2 gap-x-4 gap-y-2 flex-1">
                                    <div>
                                        <div className="text-[10px] text-gray-400">量比</div>
                                        <div className={`text-sm font-mono-num font-bold ${getVolRateColor(volRate)}`}>{formatNumber(volRate)}</div>
                                    </div>
                                    <div>
                                        <div className="text-[10px] text-gray-400">PE (TTM)</div>
                                        <div className={`text-sm font-mono-num font-bold ${getPEColor(peVal)}`}>{formatNumber(peVal)}</div>
                                    </div>
                                    <div>
                                        <div className="text-[10px] text-gray-400">相對強弱 RS</div>
                                        <div className={`text-sm font-mono-num font-bold ${rsValue === null ? 'text-gray-400' : rsValue >= 0 ? 'text-quote-up' : 'text-quote-down'}`}>
                                            {rsValue === null ? '-' : formatPercent(rsValue)}
                                        </div>
                                    </div>
                                    <div>
                                        <div className="text-[10px] text-gray-400">52 週分位</div>
                                        <div className="text-sm font-mono-num font-bold text-gray-900 dark:text-white">
                                            {pct52 !== null ? `${pct52}%` : '-'}
                                        </div>
                                    </div>
                                </div>
                                <WeekRange52Gauge yearHigh={yHigh} yearLow={yLow} currentPrice={curPrice} compact />
                            </div>
                        </section>

                        <section id="d-section-info" ref={infoSectionRef} className="space-y-2.5 pt-2 border-t border-gray-100 dark:border-white/[0.06] scroll-mt-3 pb-4">
                            <div className="text-xs font-bold text-gray-800 dark:text-gray-100">完整財務資訊 (31 項)</div>
                            <StockInfoGrid31 detail={detailData} loading={detailLoading} className="grid grid-cols-2 min-[520px]:grid-cols-3 sm:grid-cols-4 gap-2" />
                        </section>
                    </div>

                    {mobilePeersOpen && hasSector && (
                        <div className="absolute inset-0 top-[41px] z-20 bg-white dark:bg-[#11161F] flex flex-col">
                            <div className="px-4 py-2 border-b border-gray-100 dark:border-white/[0.06] flex items-center justify-between text-xs">
                                <span className="font-bold text-gray-700 dark:text-gray-200">{industry} 成分股</span>
                                <button
                                    onClick={() => setMobilePeersOpen(false)}
                                    className="px-2 py-0.5 rounded bg-gray-100 dark:bg-white/[0.08] text-blue-600 dark:text-blue-400 font-semibold"
                                >
                                    ← 返回個股資料
                                </button>
                            </div>
                            <div ref={mobilePeersScrollRef} className="flex-1 overflow-y-auto overscroll-y-contain p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
                                {renderPeersList(true)}
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};
