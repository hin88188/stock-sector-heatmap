import { useState, useMemo, useRef } from 'react';
import { TIME_RANGES, IND_IDX } from '../utils/constants.js';
import {
    formatPercent,
    formatNumber,
    formatLargeNumber,
    formatDisplaySymbol,
    getVolRateColor,
    getPEColor,
    getStockId,
} from '../utils/marketMath.js';
import { Icons } from './Icons.jsx';
import { TickerLogo, WeekRangeRing } from './Widgets.jsx';
import { useBottomSheetDismiss } from '../hooks/useBottomSheetDismiss.js';

export const SectorPanel = ({
    activeSectorObj,
    timeRange,
    setTimeRange,
    onClose,
    onNavigate,
    onSelectStock,
    weekRange52Cache,
    darkMode,
}) => {
    const [sortDir, setSortDir] = useState('desc');
    const sheetRef = useRef(null);
    const backdropRef = useRef(null);
    const mobileScrollRef = useRef(null);

    const { isHandlePressed } = useBottomSheetDismiss({
        enabled: Boolean(activeSectorObj),
        sheetRef,
        backdropRef,
        getScrollElement: () => mobileScrollRef.current,
        onClose,
    });

    const sortedStocks = useMemo(() => {
        if (!activeSectorObj) return [];
        return [...activeSectorObj.stocks].sort((a, b) => {
            const va = parseFloat(a.indicators?.[timeRange.idx]) || 0;
            const vb = parseFloat(b.indicators?.[timeRange.idx]) || 0;
            return sortDir === 'asc' ? va - vb : vb - va;
        });
    }, [activeSectorObj, timeRange.idx, sortDir]);

    if (!activeSectorObj) return null;

    const renderPanelBody = (scrollRef, isMobileSheet) => (
        <>
            <div
                data-sheet-drag-handle={isMobileSheet ? 'true' : undefined}
                className="px-4 py-3 border-b border-gray-200 dark:border-white/[0.08] flex items-center justify-between gap-2 flex-shrink-0"
            >
                <div className="min-w-0">
                    <div className="flex items-center gap-2">
                        <h3 className="font-bold text-sm sm:text-base text-gray-900 dark:text-white truncate">{activeSectorObj.name}</h3>
                        <span className="text-[11px] font-mono-num px-1.5 py-0.5 rounded-full bg-blue-500/12 text-blue-600 dark:text-blue-400 font-semibold">
                            {activeSectorObj.stocks.length} 檔
                        </span>
                    </div>
                    <div className="flex items-center gap-2.5 mt-1 text-xs font-mono-num">
                        <span className="text-gray-400">{timeRange.label} 加權</span>
                        <span className={`font-bold ${activeSectorObj.avgChange >= 0 ? 'text-quote-up' : 'text-quote-down'}`}>
                            {formatPercent(activeSectorObj.avgChange)}
                        </span>
                        <span className="text-gray-400">·</span>
                        <span className="text-gray-500 dark:text-gray-400">成交 {formatLargeNumber(activeSectorObj.totalTurnover)}</span>
                    </div>
                </div>

                <div className="flex items-center gap-1 flex-shrink-0">
                    <button
                        onClick={() => onNavigate(-1)}
                        className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-white/10 text-gray-500"
                        title="上一個板塊"
                        aria-label="上一個板塊"
                    >
                        <Icons.ChevronUp className="w-4 h-4" />
                    </button>
                    <button
                        onClick={() => onNavigate(1)}
                        className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-white/10 text-gray-500"
                        title="下一個板塊"
                        aria-label="下一個板塊"
                    >
                        <Icons.ChevronDown className="w-4 h-4" />
                    </button>
                    <button
                        onClick={onClose}
                        className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-white/10 text-gray-500"
                        title="關閉板塊面板"
                        aria-label="關閉板塊面板"
                    >
                        <Icons.Close className="w-4 h-4" />
                    </button>
                </div>
            </div>

            {/* 可點擊的多週期切換條 */}
            <div className="grid grid-cols-6 gap-1 px-3 py-2 border-b border-gray-100 dark:border-white/[0.06] bg-gray-50/60 dark:bg-white/[0.02] flex-shrink-0">
                {TIME_RANGES.map((r) => {
                    const v = activeSectorObj.changes[r.key];
                    const isCur = r.key === timeRange.key;
                    return (
                        <button
                            key={r.key}
                            type="button"
                            onClick={() => setTimeRange(r)}
                            aria-pressed={isCur}
                            className={`text-center py-1 rounded-lg cursor-pointer transition-colors ${isCur
                                ? 'bg-blue-500/15 ring-1 ring-blue-500/50'
                                : 'hover:bg-gray-200/70 dark:hover:bg-white/[0.08]'
                                }`}
                        >
                            <div className={`text-[10px] ${isCur ? 'text-blue-600 dark:text-blue-400 font-bold' : 'text-gray-400'}`}>
                                {r.label}
                            </div>
                            <div className={`text-[11px] font-mono-num font-bold ${v >= 0 ? 'text-quote-up' : 'text-quote-down'}`}>
                                {formatPercent(v)}
                            </div>
                        </button>
                    );
                })}
            </div>

            <div className="px-4 py-1.5 border-b border-gray-100 dark:border-white/[0.05] flex items-center justify-between text-[11px] text-gray-500 flex-shrink-0">
                <span>點擊個股打開走勢與 31 項數據</span>
                <button
                    onClick={() => setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'))}
                    className="px-2 py-0.5 rounded bg-gray-100 dark:bg-white/[0.06] font-mono-num font-semibold text-gray-700 dark:text-gray-300"
                >
                    {timeRange.label} {sortDir === 'desc' ? '降序 ↓' : '升序 ↑'}
                </button>
            </div>

            <div
                ref={scrollRef || undefined}
                className={`flex-1 overflow-y-auto overscroll-y-contain divide-y divide-gray-100 dark:divide-white/[0.05] ${isMobileSheet ? 'pb-[env(safe-area-inset-bottom)]' : ''}`}
            >
                {sortedStocks.map((s, idx) => {
                    const chg = parseFloat(s.indicators?.[timeRange.idx]) || 0;
                    const price = parseFloat(s.indicators?.[IND_IDX.PRICE]);
                    const rs = chg - activeSectorObj.avgChange;
                    const pe = s.indicators?.[IND_IDX.PB];
                    const volRate = s.indicators?.[IND_IDX.VOL_RATE];
                    const sym = s.symbol || s.code;
                    const displaySym = formatDisplaySymbol(s);
                    const cached52 = weekRange52Cache?.get(s.counter_id);
                    const pct52 = cached52 && cached52.yearHigh !== cached52.yearLow
                        ? Math.round(((price - cached52.yearLow) / (cached52.yearHigh - cached52.yearLow)) * 100)
                        : null;

                    return (
                        <button
                            key={getStockId(s) || idx}
                            onClick={() => onSelectStock(s)}
                            className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 hover:bg-gray-50 dark:hover:bg-white/[0.04] text-left transition-colors"
                        >
                            <div className="flex items-center gap-2.5 min-w-0">
                                {pct52 !== null ? (
                                    <WeekRangeRing rank={idx + 1} percent={pct52} size={24} darkMode={darkMode} />
                                ) : (
                                    <span className="w-6 text-center text-xs font-mono-num text-gray-400">{idx + 1}</span>
                                )}
                                <TickerLogo counterId={s.counter_id} symbol={sym} size={26} />
                                <div className="min-w-0">
                                    <div className="font-sans font-bold text-xs text-gray-900 dark:text-white truncate">{s.name}</div>
                                    <div className="text-[0.76rem] font-mono-num text-gray-500 dark:text-gray-400 truncate">{displaySym}</div>
                                    <div className="flex items-center gap-2 text-[10px] font-mono-num text-gray-400 mt-0.5">
                                        <span>量 <b className={getVolRateColor(volRate)}>{formatNumber(volRate)}</b></span>
                                        <span>PE <b className={getPEColor(pe)}>{formatNumber(pe)}</b></span>
                                        <span>RS <b className={rs >= 0 ? 'text-quote-up' : 'text-quote-down'}>{formatPercent(rs)}</b></span>
                                    </div>
                                </div>
                            </div>
                            <div className="text-right font-mono-num flex-shrink-0">
                                <div className="text-xs font-bold text-gray-900 dark:text-white">{formatNumber(price)}</div>
                                <div className={`text-xs font-bold px-1.5 py-0.5 rounded text-white inline-block mt-0.5 ${chg > 0 ? 'bg-quote-up' : chg < 0 ? 'bg-quote-down' : 'bg-quote-neutral'}`}>
                                    {formatPercent(chg)}
                                </div>
                            </div>
                        </button>
                    );
                })}
            </div>
        </>
    );

    return (
        <>
            {/* 超寬桌面端 (≥1440px)：右側並排停靠 */}
            <aside className="hidden min-[1440px]:flex min-[1440px]:flex-col w-[360px] flex-shrink-0 bg-white dark:bg-[#0F141D] border-l border-gray-200 dark:border-white/[0.07] min-h-0">
                {renderPanelBody(null, false)}
            </aside>

            {/* 中寬度桌面 (1024–1439px) 右側抽屜 + 手機端 Bottom Sheet */}
            <div
                ref={backdropRef}
                className="min-[1440px]:hidden fixed inset-0 z-[75] h-[100dvh] flex flex-col justify-end lg:flex-row lg:justify-end pt-[max(env(safe-area-inset-top),16px)] lg:pt-0 bg-black/55 backdrop-blur-xs overscroll-none"
                onClick={onClose}
            >
                <div
                    ref={sheetRef}
                    onClick={(e) => e.stopPropagation()}
                    className="h-[82dvh] max-h-full w-full lg:h-full lg:w-[400px] rounded-t-2xl lg:rounded-none lg:rounded-l-2xl bg-white dark:bg-[#11161F] border-t lg:border-t-0 lg:border-l border-gray-200 dark:border-white/10 flex flex-col overflow-hidden shadow-2xl"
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
                    {renderPanelBody(mobileScrollRef, true)}
                </div>
            </div>
        </>
    );
};
