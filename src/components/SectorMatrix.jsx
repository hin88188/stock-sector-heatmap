import { useState, useMemo, useRef, memo } from 'react';
import { TIME_RANGES } from '../utils/constants.js';
import { formatPercent, getHeatTileStyle } from '../utils/marketMath.js';
import { useSplitTableScroll } from '../hooks/useTableScrollLock.js';

const RIGHT_GRID_COLS = 'repeat(6, minmax(78px, 1fr))';
const RIGHT_MIN_WIDTH = 468;
const LEFT_SHADOW_CLASS = 'transition-shadow data-[scrolled-x=true]:shadow-[4px_0_8px_-4px_rgba(0,0,0,0.22)] dark:data-[scrolled-x=true]:shadow-[4px_0_10px_-3px_rgba(0,0,0,0.65)]';

export const SectorMatrix = memo(({
    processedSectors,
    timeRange,
    selectedSector,
    onSelectSector,
    colorScheme,
    darkMode,
}) => {
    const [matrixDir, setMatrixDir] = useState('strong'); // 'strong' | 'weak'
    const [hoveredSector, setHoveredSector] = useState(null);

    const verticalScrollRef = useRef(null);
    const headerTrackRef = useRef(null);
    const bodyHorizontalRef = useRef(null);
    const leftHeaderRef = useRef(null);
    const leftBodyRef = useRef(null);

    const matrixSectors = useMemo(
        () => (matrixDir === 'weak' ? [...processedSectors].reverse() : processedSectors),
        [processedSectors, matrixDir]
    );

    useSplitTableScroll({
        verticalRef: verticalScrollRef,
        headerTrackRef,
        bodyHorizontalRef,
        leftShadowRefs: [leftHeaderRef, leftBodyRef],
        enabled: matrixSectors.length > 0,
    });

    const getRowBgClass = (isSel, isHovered) => {
        if (isSel) return 'bg-blue-50 dark:bg-[#172338]';
        if (isHovered) return 'bg-gray-50 dark:bg-[#171F2E]';
        return 'bg-white dark:bg-[#121822]';
    };

    return (
        <div className="flex-1 min-h-0 rounded-2xl bg-white dark:bg-[#121822] border border-gray-200/80 dark:border-white/[0.07] flex flex-col overflow-hidden">
            <div className="px-3.5 py-2 border-b border-gray-100 dark:border-white/[0.06] flex items-center justify-between flex-shrink-0">
                <span className="text-xs font-semibold text-gray-600 dark:text-gray-300">
                    多週期熱力矩陣 ({matrixSectors.length} 板塊) · 依 {timeRange.label} 排序
                </span>
                <div className="inline-flex p-0.5 rounded-lg bg-gray-100 dark:bg-white/[0.06] text-xs">
                    <button
                        type="button"
                        onClick={() => setMatrixDir('strong')}
                        className={`px-2.5 py-1 rounded-md font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${matrixDir === 'strong' ? 'bg-quote-up text-white' : 'text-gray-500'}`}
                    >
                        強勢排行
                    </button>
                    <button
                        type="button"
                        onClick={() => setMatrixDir('weak')}
                        className={`px-2.5 py-1 rounded-md font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${matrixDir === 'weak' ? 'bg-quote-down text-white' : 'text-gray-500'}`}
                    >
                        弱勢排行
                    </button>
                </div>
            </div>

            {matrixSectors.length === 0 ? (
                <div className="py-16 text-center text-sm text-gray-400">無數據</div>
            ) : (
                <div
                    ref={verticalScrollRef}
                    onMouseLeave={() => setHoveredSector(null)}
                    className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden overscroll-none font-mono-num text-xs"
                >
                    {/* 頂部凍結表頭 */}
                    <div className="sticky top-0 z-20 flex bg-gray-50 dark:bg-[#161D2A] border-b border-gray-200 dark:border-white/[0.08]">
                        <div
                            ref={leftHeaderRef}
                            data-scrolled-x="false"
                            className={`w-[155px] sm:w-[180px] flex-shrink-0 px-3 py-2.5 text-left font-sans font-semibold text-gray-500 bg-gray-50 dark:bg-[#161D2A] border-r border-gray-200 dark:border-white/[0.08] relative z-10 ${LEFT_SHADOW_CLASS}`}
                        >
                            板塊名稱
                        </div>

                        <div className="flex-1 min-w-0 overflow-hidden">
                            <div
                                ref={headerTrackRef}
                                className="grid w-full will-change-transform"
                                style={{ gridTemplateColumns: RIGHT_GRID_COLS, minWidth: RIGHT_MIN_WIDTH }}
                            >
                                {TIME_RANGES.map((r) => (
                                    <div
                                        key={r.key}
                                        className={`text-right px-3 py-2.5 ${r.key === timeRange.key ? 'text-blue-500 font-bold' : 'text-gray-400 font-semibold'}`}
                                    >
                                        {r.label}
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>

                    {/* 主體：左固定欄 + 右純 X 水平滾動區 */}
                    <div className="flex min-w-0">
                        <div
                            ref={leftBodyRef}
                            data-scrolled-x="false"
                            className={`w-[155px] sm:w-[180px] flex-shrink-0 border-r border-gray-100 dark:border-white/[0.05] relative z-10 ${LEFT_SHADOW_CLASS}`}
                        >
                            {matrixSectors.map((sec) => {
                                const isSel = selectedSector === sec.name;
                                const rowBg = getRowBgClass(isSel, hoveredSector === sec.name);
                                return (
                                    <div
                                        key={sec.name}
                                        onClick={() => onSelectSector(sec.name)}
                                        onMouseEnter={() => setHoveredSector(sec.name)}
                                        className={`h-[42px] px-3 flex items-center justify-between gap-2 font-sans font-bold text-gray-800 dark:text-gray-100 border-b border-gray-100 dark:border-white/[0.05] cursor-pointer transition-colors ${rowBg}`}
                                    >
                                        <span className="truncate">{sec.name}</span>
                                        <span className="text-[0.7rem] font-mono-num px-1.5 py-0.5 rounded bg-gray-100 dark:bg-white/[0.07] text-gray-400 flex-shrink-0">
                                            {sec.stocks.length}
                                        </span>
                                    </div>
                                );
                            })}
                        </div>

                        <div
                            ref={bodyHorizontalRef}
                            className="flex-1 min-w-0 overflow-x-auto overflow-y-hidden overscroll-x-none no-scrollbar"
                        >
                            <div className="w-full" style={{ minWidth: RIGHT_MIN_WIDTH }}>
                                {matrixSectors.map((sec) => {
                                    const isSel = selectedSector === sec.name;
                                    const rowBg = getRowBgClass(isSel, hoveredSector === sec.name);
                                    return (
                                        <div
                                            key={sec.name}
                                            onClick={() => onSelectSector(sec.name)}
                                            onMouseEnter={() => setHoveredSector(sec.name)}
                                            style={{ gridTemplateColumns: RIGHT_GRID_COLS }}
                                            className={`h-[42px] grid items-center border-b border-gray-100 dark:border-white/[0.05] cursor-pointer transition-colors ${rowBg}`}
                                        >
                                            {TIME_RANGES.map((r) => {
                                                const v = sec.changes[r.key] || 0;
                                                const tileStyle = getHeatTileStyle(v, colorScheme, darkMode);
                                                return (
                                                    <div key={r.key} className="p-1">
                                                        <div
                                                            className={`px-2 py-1.5 rounded-lg font-bold text-center ${r.key === timeRange.key ? 'ring-1 ring-blue-400/60' : ''}`}
                                                            style={{ backgroundColor: tileStyle.bg, color: tileStyle.text }}
                                                        >
                                                            {formatPercent(v)}
                                                        </div>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
});
