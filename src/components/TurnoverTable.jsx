import { useState, useEffect, useMemo, useRef, useCallback, memo } from 'react';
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
import { useSplitTableScroll } from '../hooks/useTableScrollLock.js';

// 提升至元件外避免虛擬滾動每次更新 scrollTop 時卸載重建欄位標題
const SortHead = ({ label, sortKey, tableSort, onToggleSort, align = 'right', className = '' }) => {
    const active = tableSort.key === sortKey;
    const isDefaultTurnover = sortKey === IND_IDX.BALANCE && tableSort.key === null;
    return (
        <button
            type="button"
            onClick={() => onToggleSort(sortKey)}
            className={`w-full px-2.5 py-2 text-[0.76rem] font-semibold cursor-pointer select-none whitespace-nowrap bg-gray-50 dark:bg-[#161D2A] hover:bg-gray-100 dark:hover:bg-[#1E2738] flex items-center gap-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500 ${align === 'left' ? 'justify-start text-left' : 'justify-end text-right'} ${active ? 'text-blue-600 dark:text-blue-400' : 'text-gray-500 dark:text-gray-400'} ${className}`}
        >
            <span>{label}</span>
            {active ? (
                <span>{tableSort.dir === 'desc' ? '▼' : '▲'}</span>
            ) : isDefaultTurnover ? (
                <span className="text-gray-400/70" title="預設排序：成交額由高到低">▼</span>
            ) : null}
        </button>
    );
};

const LEFT_SHADOW_CLASS = 'transition-shadow data-[scrolled-x=true]:shadow-[4px_0_8px_-4px_rgba(0,0,0,0.22)] dark:data-[scrolled-x=true]:shadow-[4px_0_10px_-3px_rgba(0,0,0,0.65)]';

export const TurnoverTable = memo(({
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
    const [containerWidth, setContainerWidth] = useState(640);
    const [showScrollTop, setShowScrollTop] = useState(false);
    const [hoveredRowId, setHoveredRowId] = useState(null);

    const verticalScrollRef = useRef(null);
    const headerTrackRef = useRef(null);
    const bodyHorizontalRef = useRef(null);
    const leftHeaderRef = useRef(null);
    const leftBodyRef = useRef(null);
    const hideTimerRef = useRef(null);

    const effectiveScale = uiScale ?? (fontSizePercent / 100);
    const scaleFactor = Math.max(1, effectiveScale);
    const rowHeight = Math.ceil(BASE_ROW_HEIGHT * scaleFactor);
    const logoSize = Math.round(21 * scaleFactor);
    const ringSize = Math.round(24 * scaleFactor);
    const rankColWidth = Math.max(40, ringSize + 14);

    // 測量滾動容器高度與寬度
    useEffect(() => {
        const el = verticalScrollRef.current;
        if (!el) return;
        const ro = new ResizeObserver((entries) => {
            for (const entry of entries) {
                const { width, height } = entry.contentRect;
                if (height > 0) setContainerHeight(height);
                if (width > 0) setContainerWidth(width);
            }
        });
        ro.observe(el);
        if (el.clientHeight > 0) setContainerHeight(el.clientHeight);
        if (el.clientWidth > 0) setContainerWidth(el.clientWidth);
        return () => ro.disconnect();
    }, [stocks.length, mobileCompactTable]);

    const turnoverRankMap = useMemo(() => computeTurnoverRankMap(stocks), [stocks]);

    const sortedStocks = useMemo(
        () => sortStocksList(stocks, tableSort, timeRange.idx, sectorAvgChanges, turnoverRankMap),
        [stocks, tableSort, timeRange.idx, sectorAvgChanges, turnoverRankMap]
    );

    const isCompactLayout = mobileCompactTable && containerWidth < 640;
    const compactScale = Math.min(scaleFactor, 1.35);
    const compactPriceColW = Math.round(70 * compactScale);
    const compactChgColW = Math.round(84 * compactScale);
    const compactRightWidth = compactPriceColW + compactChgColW;
    const nameColWidth = containerWidth < 640 ? 140 : 190;
    const leftPaneWidth = rankColWidth + nameColWidth;
    const rightGridCols = isCompactLayout
        ? `${compactPriceColW}px ${compactChgColW}px`
        : 'minmax(74px, 0.9fr) minmax(88px, 1fr) minmax(58px, 0.7fr) minmax(62px, 0.75fr) minmax(74px, 0.85fr) minmax(136px, 1.45fr) minmax(84px, 0.95fr)';
    const rightMinWidth = isCompactLayout ? undefined : 576;

    useEffect(() => {
        if (bodyHorizontalRef.current) bodyHorizontalRef.current.scrollLeft = 0;
        if (headerTrackRef.current) headerTrackRef.current.style.transform = 'translate3d(0px, 0, 0)';
        if (leftHeaderRef.current) leftHeaderRef.current.dataset.scrolledX = 'false';
        if (leftBodyRef.current) leftBodyRef.current.dataset.scrolledX = 'false';
    }, [isCompactLayout]);

    useSplitTableScroll({
        verticalRef: verticalScrollRef,
        headerTrackRef,
        bodyHorizontalRef,
        leftShadowRefs: [leftHeaderRef, leftBodyRef],
        enabled: sortedStocks.length > 0,
    });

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
        if (!highlightedStockCode || !verticalScrollRef.current) return;
        const idx = sortedStocks.findIndex((s) => s.code === highlightedStockCode || s.symbol === highlightedStockCode);
        if (idx >= 0) {
            const targetTop = Math.max(0, idx * rowHeight - containerHeight / 2 + rowHeight / 2);
            verticalScrollRef.current.scrollTo({ top: targetTop, behavior: 'smooth' });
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
        verticalScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
        setShowScrollTop(false);
        clearHideTimer();
    }, [clearHideTimer]);

    const visibleRows = useMemo(() => visibleStocks.map((stock, localIdx) => {
        const rowId = getStockId(stock) || String(startIndex + localIdx);
        const realRank = turnoverRankMap.get(getStockId(stock)) ?? (startIndex + localIdx + 1);
        const rawSym = stock.symbol || stock.code;
        const displaySym = formatDisplaySymbol(stock, market);
        const chg = parseFloat(stock.indicators?.[timeRange.idx]) || 0;
        const price = parseFloat(stock.indicators?.[IND_IDX.PRICE]);
        const volRate = stock.indicators?.[IND_IDX.VOL_RATE];
        const pe = stock.indicators?.[IND_IDX.PB];
        const industry = stock.indicators?.[IND_IDX.INDUSTRY];
        const hasSec = Boolean(industry && industry !== '-');
        const secChg = hasSec ? (sectorAvgChanges?.[industry] ?? 0) : 0;
        const rs = hasSec ? chg - secChg : null;
        const heatW = Math.min(100, (Math.abs(chg) / 0.1) * 100);
        const isHighlighted = Boolean(
            highlightedStockCode && (stock.code === highlightedStockCode || stock.symbol === highlightedStockCode)
        );
        const cached52 = weekRange52Cache?.get(stock.counter_id);
        const pct52 = cached52 && !isNaN(price)
            ? (cached52.yearHigh !== cached52.yearLow
                ? Math.round(((price - cached52.yearLow) / (cached52.yearHigh - cached52.yearLow)) * 100)
                : 0)
            : null;

        return {
            stock,
            rowId,
            realRank,
            rawSym,
            displaySym,
            chg,
            price,
            volRate,
            pe,
            industry,
            hasSec,
            secChg,
            rs,
            heatW,
            isHighlighted,
            pct52,
        };
    }), [visibleStocks, startIndex, turnoverRankMap, market, timeRange.idx, sectorAvgChanges, highlightedStockCode, weekRange52Cache]);

    const getRowBgClass = (isHighlighted, isHovered) => {
        if (isHighlighted) return 'bg-amber-100 dark:bg-[#3A2A14]';
        if (isHovered) return 'bg-gray-50 dark:bg-[#171F2E]';
        return 'bg-white dark:bg-[#121822]';
    };

    return (
        <div className="flex-1 min-h-0 rounded-2xl bg-white dark:bg-[#121822] border border-gray-200/80 dark:border-white/[0.07] flex flex-col overflow-hidden relative">
            {/* 表頭功能條 */}
            <div className="px-3 py-2 border-b border-gray-100 dark:border-white/[0.06] flex items-center justify-between text-xs flex-shrink-0">
                <span className="font-semibold text-gray-600 dark:text-gray-300">
                    {MARKETS[market].flag} {MARKETS[market].label}成交排行 ({stocks.length} 檔) · 點擊欄位標題可排序
                </span>
                <button
                    type="button"
                    onClick={() => setMobileCompactTable((c) => !c)}
                    className="sm:hidden px-2.5 py-1 rounded-lg bg-gray-100 dark:bg-white/[0.07] text-[11px] font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                >
                    {mobileCompactTable ? '展開全指標' : '精簡看價'}
                </button>
            </div>

            {/* 分軸 1D 巢狀虛擬滾動表格（外層純 Y + 右側純 X） */}
            {sortedStocks.length === 0 ? (
                <div className="flex-1 flex items-center justify-center text-sm text-gray-400 py-16">
                    無數據
                </div>
            ) : (
                <div
                    ref={verticalScrollRef}
                    onScroll={handleScroll}
                    onMouseLeave={() => setHoveredRowId(null)}
                    className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden overscroll-none font-mono-num text-xs"
                >
                    {/* 頂部凍結表頭 */}
                    <div className="sticky top-0 z-20 flex bg-gray-50 dark:bg-[#161D2A] border-b border-gray-200 dark:border-white/[0.08]">
                        <div
                            ref={leftHeaderRef}
                            data-scrolled-x="false"
                            style={isCompactLayout ? undefined : { width: leftPaneWidth }}
                            className={`${isCompactLayout ? 'flex-1 min-w-0' : 'flex-shrink-0'} flex bg-gray-50 dark:bg-[#161D2A] border-r border-gray-200 dark:border-white/[0.07] relative z-10 ${LEFT_SHADOW_CLASS}`}
                        >
                            <div
                                style={{ width: rankColWidth }}
                                className="flex-shrink-0 px-1 py-2 flex items-center justify-center text-[0.76rem] text-gray-400 border-r border-gray-200 dark:border-white/[0.07]"
                            >
                                #
                            </div>
                            <button
                                type="button"
                                onClick={() => toggleSort('symbol')}
                                className={`flex-1 min-w-0 px-2.5 py-2 text-left text-[0.76rem] font-semibold cursor-pointer select-none bg-gray-50 dark:bg-[#161D2A] hover:bg-gray-100 dark:hover:bg-[#1E2738] flex items-center gap-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500 ${tableSort.key === 'symbol' ? 'text-blue-600 dark:text-blue-400' : 'text-gray-500 dark:text-gray-400'}`}
                            >
                                <span>股票標的</span>
                                {tableSort.key === 'symbol' && <span>{tableSort.dir === 'desc' ? '▼' : '▲'}</span>}
                            </button>
                        </div>

                        <div
                            style={isCompactLayout ? { width: compactRightWidth } : undefined}
                            className={`${isCompactLayout ? 'flex-shrink-0' : 'flex-1 min-w-0'} overflow-hidden`}
                        >
                            <div
                                ref={headerTrackRef}
                                className="grid w-full will-change-transform"
                                style={{ gridTemplateColumns: rightGridCols, minWidth: rightMinWidth }}
                            >
                                <SortHead label="現價" sortKey={IND_IDX.PRICE} tableSort={tableSort} onToggleSort={toggleSort} />
                                <SortHead label={`${timeRange.label} 漲跌`} sortKey="change" tableSort={tableSort} onToggleSort={toggleSort} />
                                {!isCompactLayout && (
                                    <>
                                        <SortHead label="量比" sortKey={IND_IDX.VOL_RATE} tableSort={tableSort} onToggleSort={toggleSort} />
                                        <SortHead label="PE" sortKey={IND_IDX.PB} tableSort={tableSort} onToggleSort={toggleSort} />
                                        <SortHead label="RS" sortKey="rs" tableSort={tableSort} onToggleSort={toggleSort} />
                                        <SortHead label="所屬板塊" sortKey="sector" tableSort={tableSort} onToggleSort={toggleSort} />
                                        <SortHead label="成交額" sortKey={IND_IDX.BALANCE} tableSort={tableSort} onToggleSort={toggleSort} />
                                    </>
                                )}
                            </div>
                        </div>
                    </div>

                    {/* 主體：左固定欄 + 右純 X 水平滾動區 */}
                    <div className="flex min-w-0">
                        <div
                            ref={leftBodyRef}
                            data-scrolled-x="false"
                            style={isCompactLayout ? undefined : { width: leftPaneWidth }}
                            className={`${isCompactLayout ? 'flex-1 min-w-0' : 'flex-shrink-0'} border-r border-gray-100 dark:border-white/[0.05] relative z-10 ${LEFT_SHADOW_CLASS}`}
                        >
                            {topSpacerHeight > 0 && <div style={{ height: topSpacerHeight }} aria-hidden="true" />}

                            {visibleRows.map(({ stock, rowId, realRank, rawSym, displaySym, heatW, chg, isHighlighted, pct52 }) => {
                                const rowBg = getRowBgClass(isHighlighted, hoveredRowId === rowId);
                                return (
                                    <div
                                        key={rowId}
                                        data-ver={weekRange52Version}
                                        onClick={() => onSelectStock(stock)}
                                        onMouseEnter={() => setHoveredRowId(rowId)}
                                        style={{ height: rowHeight }}
                                        className={`flex items-center border-b border-gray-100 dark:border-white/[0.05] cursor-pointer transition-colors ${rowBg} ${isHighlighted ? 'ring-1 ring-inset ring-amber-400/70' : ''}`}
                                    >
                                        <div
                                            style={{ width: rankColWidth }}
                                            className="flex-shrink-0 h-full px-1 flex items-center justify-center border-r border-gray-100 dark:border-white/[0.05]"
                                        >
                                            {pct52 !== null ? (
                                                <WeekRangeRing rank={realRank} percent={pct52} size={ringSize} darkMode={darkMode} />
                                            ) : (
                                                <span className="text-[0.76rem] font-mono-num text-gray-400 dark:text-gray-500 animate-pulse">
                                                    {realRank}
                                                </span>
                                            )}
                                        </div>

                                        <div className="flex-1 min-w-0 h-full px-2.5 flex items-center relative overflow-hidden">
                                            <div
                                                className={`absolute inset-y-0 left-0 opacity-15 pointer-events-none ${chg >= 0 ? 'bg-quote-up' : 'bg-quote-down'}`}
                                                style={{ width: `${heatW}%` }}
                                            />
                                            <div className="relative w-full flex items-center gap-2 min-w-0">
                                                <TickerLogo counterId={stock.counter_id} symbol={rawSym} size={logoSize} />
                                                <span className="font-bold font-sans text-gray-900 dark:text-white truncate min-w-0 flex-1 text-left" title={stock.name}>
                                                    {stock.name}
                                                </span>
                                                <span className="text-[0.76rem] font-mono-num text-gray-400 flex-shrink-0 text-right">
                                                    {displaySym}
                                                </span>
                                            </div>
                                        </div>
                                    </div>
                                );
                            })}

                            {bottomSpacerHeight > 0 && <div style={{ height: bottomSpacerHeight }} aria-hidden="true" />}
                        </div>

                        <div
                            ref={bodyHorizontalRef}
                            style={isCompactLayout ? { width: compactRightWidth } : undefined}
                            className={isCompactLayout ? 'flex-shrink-0 overflow-hidden' : 'flex-1 min-w-0 overflow-x-auto overflow-y-hidden overscroll-x-none no-scrollbar'}
                        >
                            <div className="w-full" style={{ minWidth: rightMinWidth }}>
                                {topSpacerHeight > 0 && <div style={{ height: topSpacerHeight }} aria-hidden="true" />}

                                {visibleRows.map(({ stock, rowId, price, chg, volRate, pe, rs, industry, hasSec, secChg, isHighlighted }) => {
                                    const rowBg = getRowBgClass(isHighlighted, hoveredRowId === rowId);
                                    return (
                                        <div
                                            key={rowId}
                                            onClick={() => onSelectStock(stock)}
                                            onMouseEnter={() => setHoveredRowId(rowId)}
                                            style={{ height: rowHeight, gridTemplateColumns: rightGridCols }}
                                            className={`grid items-center border-b border-gray-100 dark:border-white/[0.05] cursor-pointer transition-colors ${rowBg} ${isHighlighted ? 'ring-1 ring-inset ring-amber-400/70' : ''}`}
                                        >
                                            <div className="px-2.5 text-right font-semibold text-gray-900 dark:text-white whitespace-nowrap">
                                                {formatNumber(price)}
                                            </div>

                                            <div className="px-2.5 text-right whitespace-nowrap">
                                                <span className={`inline-block px-1.5 py-0.5 rounded text-white font-bold text-[0.76rem] min-w-[4.5rem] text-center ${chg > 0 ? 'bg-quote-up' : chg < 0 ? 'bg-quote-down' : 'bg-quote-neutral'}`}>
                                                    {formatPercent(chg)}
                                                </span>
                                            </div>

                                            {!isCompactLayout && (
                                                <>
                                                    <div className={`px-2.5 text-right whitespace-nowrap ${getVolRateColor(volRate)}`}>
                                                        {formatNumber(volRate)}
                                                    </div>

                                                    <div className={`px-2.5 text-right whitespace-nowrap ${getPEColor(pe)}`}>
                                                        {formatNumber(pe)}
                                                    </div>

                                                    <div className={`px-2.5 text-right font-semibold whitespace-nowrap ${rs === null ? 'text-gray-400' : rs >= 0 ? 'text-quote-up' : 'text-quote-down'}`}>
                                                        {rs === null ? '-' : formatPercent(rs)}
                                                    </div>

                                                    <div className="px-2.5 text-right whitespace-nowrap min-w-0">
                                                        {hasSec ? (
                                                            <button
                                                                type="button"
                                                                onClick={(e) => { e.stopPropagation(); onSelectSector(industry); }}
                                                                className="px-2 py-0.5 rounded-lg bg-gray-100 dark:bg-white/[0.06] hover:bg-blue-500/15 font-sans text-[0.76rem] inline-flex items-center gap-1.5 max-w-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                                                            >
                                                                <span className="text-gray-700 dark:text-gray-200 max-w-[7rem] truncate">{industry}</span>
                                                                <span className={`font-mono-num font-bold ${secChg >= 0 ? 'text-quote-up' : 'text-quote-down'}`}>
                                                                    {formatPercent(secChg)}
                                                                </span>
                                                            </button>
                                                        ) : (
                                                            <span className="text-gray-400">-</span>
                                                        )}
                                                    </div>

                                                    <div className="px-2.5 text-right text-gray-500 dark:text-gray-400 whitespace-nowrap">
                                                        {formatLargeNumber(stock.indicators?.[IND_IDX.BALANCE])}
                                                    </div>
                                                </>
                                            )}
                                        </div>
                                    );
                                })}

                                {bottomSpacerHeight > 0 && <div style={{ height: bottomSpacerHeight }} aria-hidden="true" />}
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* 回到頂部浮動按鈕 */}
            {showScrollTop && (
                <button
                    type="button"
                    onClick={scrollToTop}
                    className="absolute right-4 bottom-4 z-30 w-10 h-10 rounded-full bg-gray-900/85 dark:bg-white/90 text-white dark:text-gray-900 flex items-center justify-center shadow-lg hover:scale-105 transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                    title="回到頂部"
                    aria-label="回到頂部"
                >
                    <Icons.ArrowUp className="w-4 h-4" />
                </button>
            )}
        </div>
    );
});
