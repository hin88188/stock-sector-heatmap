import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { MARKETS, IND_IDX } from '../utils/constants.js';
import {
    formatPercent,
    formatNumber,
    formatLargeNumber,
    formatDisplaySymbol,
    getVolRateColor,
    getPEColor,
    getStockId,
    computeTurnoverRankMap,
    sortStocksList,
} from '../utils/marketMath.js';
import { Icons } from './Icons.jsx';
import { TickerLogo, WeekRangeRing } from './Widgets.jsx';
import { useTableScrollLock } from '../hooks/useTableScrollLock.js';

export const TurnoverTable = ({
    stocks,
    market,
    timeRange,
    sectorAvgChanges,
    onSelectStock,
    onSelectSector,
    mobileCompactTable,
    setMobileCompactTable,
    highlightedStockCode,
    fontSizePercent = 100,
    uiScale,
    weekRange52Cache,
    weekRange52Version,
    onVisibleStocksChange,
    darkMode,
}) => {
    const BASE_ROW_HEIGHT = 38;
    const BUFFER_COUNT = 10;

    const [tableSort, setTableSort] = useState({ key: null, dir: null }); // key=null 為預設（成交額高→低）
    const [scrollTop, setScrollTop] = useState(0);
    const [containerHeight, setContainerHeight] = useState(600);
    const [showScrollTop, setShowScrollTop] = useState(false);

    const scrollContainerRef = useRef(null);
    const hideTimerRef = useRef(null);

    const effectiveScale = uiScale ?? (fontSizePercent / 100);
    const scaleFactor = Math.max(1, effectiveScale);
    const rowHeight = Math.ceil(BASE_ROW_HEIGHT * scaleFactor);
    const logoSize = Math.round(21 * scaleFactor);
    const ringSize = Math.round(24 * scaleFactor);

    // 測量滾動容器高度
    useEffect(() => {
        const el = scrollContainerRef.current;
        if (!el) return;
        const ro = new ResizeObserver((entries) => {
            for (const entry of entries) {
                if (entry.contentRect.height > 0) {
                    setContainerHeight(entry.contentRect.height);
                }
            }
        });
        ro.observe(el);
        setContainerHeight(el.clientHeight || 600);
        return () => ro.disconnect();
    }, [stocks.length, mobileCompactTable]);

    const turnoverRankMap = useMemo(() => computeTurnoverRankMap(stocks), [stocks]);

    const sortedStocks = useMemo(
        () => sortStocksList(stocks, tableSort, timeRange.idx, sectorAvgChanges, turnoverRankMap),
        [stocks, tableSort, timeRange.idx, sectorAvgChanges, turnoverRankMap]
    );

    useTableScrollLock(scrollContainerRef, { enabled: sortedStocks.length > 0 });

    const toggleSort = useCallback((key) => {
        setTableSort((prev) => {
            if (key === IND_IDX.BALANCE) {
                if (prev.key === IND_IDX.BALANCE && prev.dir === 'asc') {
                    return { key: null, dir: null };
                }
                return { key: IND_IDX.BALANCE, dir: 'asc' };
            }
            if (prev.key === key) {
                if (prev.dir === 'desc') return { key, dir: 'asc' };
                if (prev.dir === 'asc') return { key: null, dir: null };
            }
            return { key, dir: 'desc' };
        });
    }, []);

    const visibleCount = Math.ceil(containerHeight / rowHeight) + 2;
    const { startIndex, endIndex, topSpacerHeight, bottomSpacerHeight } = useMemo(() => {
        const total = sortedStocks.length;
        const start = Math.max(0, Math.floor(scrollTop / rowHeight) - BUFFER_COUNT);
        const end = Math.min(total, Math.floor(scrollTop / rowHeight) + visibleCount + BUFFER_COUNT);
        return {
            startIndex: start,
            endIndex: end,
            topSpacerHeight: start * rowHeight,
            bottomSpacerHeight: Math.max(0, (total - end) * rowHeight),
        };
    }, [scrollTop, sortedStocks.length, visibleCount, rowHeight]);

    const visibleStocks = useMemo(
        () => (sortedStocks.length > 0 ? sortedStocks.slice(startIndex, endIndex) : []),
        [sortedStocks, startIndex, endIndex]
    );

    useEffect(() => {
        if (onVisibleStocksChange && visibleStocks.length > 0) {
            onVisibleStocksChange(visibleStocks);
        }
    }, [visibleStocks, onVisibleStocksChange]);

    // 搜尋定位滾動
    useEffect(() => {
        if (!highlightedStockCode || !scrollContainerRef.current) return;
        const idx = sortedStocks.findIndex((s) => s.code === highlightedStockCode || s.symbol === highlightedStockCode);
        if (idx >= 0) {
            const targetTop = Math.max(0, idx * rowHeight - containerHeight / 2 + rowHeight / 2);
            scrollContainerRef.current.scrollTo({ top: targetTop, behavior: 'smooth' });
        }
    }, [highlightedStockCode, sortedStocks, rowHeight, containerHeight]);

    const clearHideTimer = useCallback(() => {
        if (hideTimerRef.current) {
            clearTimeout(hideTimerRef.current);
            hideTimerRef.current = null;
        }
    }, []);

    useEffect(() => () => clearHideTimer(), [clearHideTimer]);

    const handleScroll = useCallback((e) => {
        const top = e.target.scrollTop;
        setScrollTop(top);
        if (top > 120) {
            setShowScrollTop(true);
            clearHideTimer();
            hideTimerRef.current = setTimeout(() => setShowScrollTop(false), 5000);
        } else {
            setShowScrollTop(false);
            clearHideTimer();
        }
    }, [clearHideTimer]);

    const scrollToTop = useCallback(() => {
        scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
        setShowScrollTop(false);
        clearHideTimer();
    }, [clearHideTimer]);

    const SortHead = ({ label, sortKey, align = 'right', className = '' }) => {
        const active = tableSort.key === sortKey;
        const isDefaultTurnover = sortKey === IND_IDX.BALANCE && tableSort.key === null;
        return (
            <th
                onClick={() => toggleSort(sortKey)}
                className={`px-2.5 py-2 text-[0.76rem] font-semibold cursor-pointer select-none whitespace-nowrap border-b border-gray-200 dark:border-white/[0.08] hover:bg-gray-100 dark:hover:bg-white/[0.05] ${align === 'left' ? 'text-left' : 'text-right'} ${active ? 'text-blue-600 dark:text-blue-400' : 'text-gray-500 dark:text-gray-400'} ${className}`}
            >
                {label}{' '}
                {active ? (
                    <span>{tableSort.dir === 'desc' ? '▼' : '▲'}</span>
                ) : isDefaultTurnover ? (
                    <span className="text-gray-400/70" title="預設排序：成交額由高到低">▼</span>
                ) : null}
            </th>
        );
    };

    const colCount = mobileCompactTable ? 4 : 9;

    return (
        <div className="flex-1 min-h-0 rounded-2xl bg-white dark:bg-[#121822] border border-gray-200/80 dark:border-white/[0.07] flex flex-col overflow-hidden relative">
            {/* 表頭功能條 */}
            <div className="px-3 py-2 border-b border-gray-100 dark:border-white/[0.06] flex items-center justify-between text-xs flex-shrink-0">
                <span className="font-semibold text-gray-600 dark:text-gray-300">
                    {MARKETS[market].flag} {MARKETS[market].label}成交排行 ({stocks.length} 檔) · 點擊欄位標題可排序
                </span>
                <button
                    onClick={() => setMobileCompactTable((c) => !c)}
                    className="sm:hidden px-2.5 py-1 rounded-lg bg-gray-100 dark:bg-white/[0.07] text-[11px] font-semibold"
                >
                    {mobileCompactTable ? '展開全指標' : '精簡看價'}
                </button>
            </div>

            {/* 虛擬滾動高密度表格 */}
            {sortedStocks.length === 0 ? (
                <div className="flex-1 flex items-center justify-center text-sm text-gray-400 py-16">
                    無數據
                </div>
            ) : (
                <div ref={scrollContainerRef} onScroll={handleScroll} className="flex-1 overflow-auto overscroll-none">
                    <table className="w-full border-collapse text-xs font-mono-num">
                        <thead className="sticky top-0 z-20 bg-gray-50 dark:bg-[#161D2A]">
                            <tr>
                                <th className="sticky left-0 z-30 bg-gray-50 dark:bg-[#161D2A] w-9 px-1 py-2 text-center text-[0.76rem] text-gray-400 border-b border-r border-gray-200 dark:border-white/[0.07]">
                                    #
                                </th>
                                <th
                                    onClick={() => toggleSort('symbol')}
                                    className={`sticky left-9 z-30 bg-gray-50 dark:bg-[#161D2A] px-2.5 py-2 text-left text-[0.76rem] font-semibold border-b border-r border-gray-200 dark:border-white/[0.07] cursor-pointer min-w-[140px] sm:min-w-[185px] hover:bg-gray-100 dark:hover:bg-white/[0.05] ${tableSort.key === 'symbol' ? 'text-blue-600 dark:text-blue-400' : 'text-gray-500 dark:text-gray-400'}`}
                                >
                                    股票標的 {tableSort.key === 'symbol' ? (tableSort.dir === 'desc' ? '▼' : '▲') : ''}
                                </th>
                                <SortHead label="現價" sortKey={IND_IDX.PRICE} />
                                <SortHead label={`${timeRange.label} 漲跌`} sortKey="change" />
                                <SortHead label="量比" sortKey={IND_IDX.VOL_RATE} className={mobileCompactTable ? 'hidden sm:table-cell' : ''} />
                                <SortHead label="PE" sortKey={IND_IDX.PB} className={mobileCompactTable ? 'hidden sm:table-cell' : ''} />
                                <SortHead label="RS" sortKey="rs" className={mobileCompactTable ? 'hidden sm:table-cell' : ''} />
                                <SortHead label="所屬板塊" sortKey="sector" className={mobileCompactTable ? 'hidden sm:table-cell' : ''} />
                                <SortHead label="成交額" sortKey={IND_IDX.BALANCE} className={mobileCompactTable ? 'hidden sm:table-cell' : ''} />
                            </tr>
                        </thead>

                        <tbody className="divide-y divide-gray-100 dark:divide-white/[0.05]">
                            {topSpacerHeight > 0 && (
                                <tr style={{ height: topSpacerHeight }} aria-hidden="true">
                                    <td colSpan={colCount} className="p-0 border-0" />
                                </tr>
                            )}

                            {visibleStocks.map((stock, localIdx) => {
                                const realRank = turnoverRankMap.get(getStockId(stock)) ?? (startIndex + localIdx + 1);
                                const rawSym = stock.symbol || stock.code;
                                const displaySym = formatDisplaySymbol(stock, market);
                                const chg = parseFloat(stock.indicators?.[timeRange.idx]) || 0;
                                const price = parseFloat(stock.indicators?.[IND_IDX.PRICE]);
                                const volRate = stock.indicators?.[IND_IDX.VOL_RATE];
                                const pe = stock.indicators?.[IND_IDX.PB];
                                const industry = stock.indicators?.[IND_IDX.INDUSTRY];
                                const hasSec = industry && industry !== '-';
                                const secChg = hasSec ? (sectorAvgChanges?.[industry] ?? 0) : 0;
                                const rs = hasSec ? chg - secChg : null;
                                const heatW = Math.min(100, (Math.abs(chg) / 0.1) * 100);
                                const isHighlighted = highlightedStockCode && (stock.code === highlightedStockCode || stock.symbol === highlightedStockCode);

                                // 從 52 週快取讀取百分比
                                const cached52 = weekRange52Cache?.get(stock.counter_id);
                                const pct52 = cached52 && !isNaN(price) && cached52.yearHigh !== cached52.yearLow
                                    ? Math.round(((price - cached52.yearLow) / (cached52.yearHigh - cached52.yearLow)) * 100)
                                    : null;

                                const stickyBg = isHighlighted
                                    ? 'bg-amber-100 dark:bg-amber-900/35'
                                    : 'bg-white dark:bg-[#121822]';

                                return (
                                    <tr
                                        key={getStockId(stock) || (startIndex + localIdx)}
                                        data-ver={weekRange52Version}
                                        onClick={() => onSelectStock(stock)}
                                        style={{ height: rowHeight }}
                                        className={`cursor-pointer transition-colors ${isHighlighted
                                            ? 'bg-amber-100/80 dark:bg-amber-900/30 ring-1 ring-inset ring-amber-400/70'
                                            : 'bg-white dark:bg-[#121822] hover:bg-gray-50 dark:hover:bg-white/[0.04]'
                                            }`}
                                    >
                                        <td className={`sticky left-0 z-10 px-1 text-center border-r border-gray-100 dark:border-white/[0.05] ${stickyBg}`}>
                                            <div className="flex justify-center items-center">
                                                {pct52 !== null ? (
                                                    <WeekRangeRing rank={realRank} percent={pct52} size={ringSize} darkMode={darkMode} />
                                                ) : (
                                                    <span className="text-[0.76rem] font-mono-num text-gray-400 dark:text-gray-500 animate-pulse">
                                                        {realRank}
                                                    </span>
                                                )}
                                            </div>
                                        </td>

                                        <td className={`sticky left-9 z-10 px-2.5 border-r border-gray-100 dark:border-white/[0.05] relative overflow-hidden ${stickyBg}`}>
                                            <div
                                                className={`absolute inset-y-0 left-0 opacity-15 pointer-events-none ${chg >= 0 ? 'bg-quote-up' : 'bg-quote-down'}`}
                                                style={{ width: `${heatW}%` }}
                                            />
                                            <div className="relative w-full flex items-center gap-2 min-w-0 max-w-[175px] sm:max-w-none">
                                                <TickerLogo counterId={stock.counter_id} symbol={rawSym} size={logoSize} />
                                                <span className="font-bold font-sans text-gray-900 dark:text-white truncate min-w-0 flex-1 text-left" title={stock.name}>
                                                    {stock.name}
                                                </span>
                                                <span className="text-[0.76rem] font-mono-num text-gray-400 flex-shrink-0 text-right">
                                                    {displaySym}
                                                </span>
                                            </div>
                                        </td>

                                        <td className="px-2.5 text-right font-semibold text-gray-900 dark:text-white whitespace-nowrap">
                                            {formatNumber(price)}
                                        </td>

                                        <td className="px-2.5 text-right whitespace-nowrap">
                                            <span className={`inline-block px-1.5 py-0.5 rounded text-white font-bold text-[0.76rem] min-w-[4.5rem] text-center ${chg > 0 ? 'bg-quote-up' : chg < 0 ? 'bg-quote-down' : 'bg-quote-neutral'}`}>
                                                {formatPercent(chg)}
                                            </span>
                                        </td>

                                        <td className={`px-2.5 text-right whitespace-nowrap ${getVolRateColor(volRate)} ${mobileCompactTable ? 'hidden sm:table-cell' : ''}`}>
                                            {formatNumber(volRate)}
                                        </td>

                                        <td className={`px-2.5 text-right whitespace-nowrap ${getPEColor(pe)} ${mobileCompactTable ? 'hidden sm:table-cell' : ''}`}>
                                            {formatNumber(pe)}
                                        </td>

                                        <td className={`px-2.5 text-right font-semibold whitespace-nowrap ${rs === null ? 'text-gray-400' : rs >= 0 ? 'text-quote-up' : 'text-quote-down'} ${mobileCompactTable ? 'hidden sm:table-cell' : ''}`}>
                                            {rs === null ? '-' : formatPercent(rs)}
                                        </td>

                                        <td className={`px-2.5 text-right whitespace-nowrap ${mobileCompactTable ? 'hidden sm:table-cell' : ''}`}>
                                            {hasSec ? (
                                                <button
                                                    onClick={(e) => { e.stopPropagation(); onSelectSector(industry); }}
                                                    className="px-2 py-0.5 rounded-lg bg-gray-100 dark:bg-white/[0.06] hover:bg-blue-500/15 font-sans text-[0.76rem] inline-flex items-center gap-1.5 transition-colors"
                                                >
                                                    <span className="text-gray-700 dark:text-gray-200 max-w-[7rem] truncate">{industry}</span>
                                                    <span className={`font-mono-num font-bold ${secChg >= 0 ? 'text-quote-up' : 'text-quote-down'}`}>
                                                        {formatPercent(secChg)}
                                                    </span>
                                                </button>
                                            ) : (
                                                <span className="text-gray-400">-</span>
                                            )}
                                        </td>

                                        <td className={`px-2.5 text-right text-gray-500 dark:text-gray-400 whitespace-nowrap ${mobileCompactTable ? 'hidden sm:table-cell' : ''}`}>
                                            {formatLargeNumber(stock.indicators?.[IND_IDX.BALANCE])}
                                        </td>
                                    </tr>
                                );
                            })}

                            {bottomSpacerHeight > 0 && (
                                <tr style={{ height: bottomSpacerHeight }} aria-hidden="true">
                                    <td colSpan={colCount} className="p-0 border-0" />
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            )}

            {/* 回到頂部浮動按鈕 */}
            {showScrollTop && (
                <button
                    onClick={scrollToTop}
                    className="absolute right-4 bottom-4 z-30 w-10 h-10 rounded-full bg-gray-900/85 dark:bg-white/90 text-white dark:text-gray-900 flex items-center justify-center shadow-lg hover:scale-105 transition-transform"
                    title="回到頂部"
                    aria-label="回到頂部"
                >
                    <Icons.ArrowUp className="w-4 h-4" />
                </button>
            )}
        </div>
    );
};
