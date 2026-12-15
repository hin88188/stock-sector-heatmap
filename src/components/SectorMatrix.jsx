import { useState, useMemo, useRef } from 'react';
import { TIME_RANGES } from '../utils/constants.js';
import { formatPercent, getHeatTileStyle } from '../utils/marketMath.js';
import { useTableScrollLock } from '../hooks/useTableScrollLock.js';

export const SectorMatrix = ({
    processedSectors,
    timeRange,
    selectedSector,
    onSelectSector,
    colorScheme,
    darkMode,
}) => {
    const [matrixDir, setMatrixDir] = useState('strong'); // 'strong' | 'weak'
    const scrollContainerRef = useRef(null);

    const matrixSectors = useMemo(
        () => (matrixDir === 'weak' ? [...processedSectors].reverse() : processedSectors),
        [processedSectors, matrixDir]
    );

    useTableScrollLock(scrollContainerRef, { enabled: matrixSectors.length > 0 });

    return (
        <div className="flex-1 min-h-0 rounded-2xl bg-white dark:bg-[#121822] border border-gray-200/80 dark:border-white/[0.07] flex flex-col overflow-hidden">
            <div className="px-3.5 py-2 border-b border-gray-100 dark:border-white/[0.06] flex items-center justify-between flex-shrink-0">
                <span className="text-xs font-semibold text-gray-600 dark:text-gray-300">
                    多週期熱力矩陣 ({matrixSectors.length} 板塊) · 依 {timeRange.label} 排序
                </span>
                <div className="inline-flex p-0.5 rounded-lg bg-gray-100 dark:bg-white/[0.06] text-xs">
                    <button
                        onClick={() => setMatrixDir('strong')}
                        className={`px-2.5 py-1 rounded-md font-bold ${matrixDir === 'strong' ? 'bg-quote-up text-white' : 'text-gray-500'}`}
                    >
                        強勢排行
                    </button>
                    <button
                        onClick={() => setMatrixDir('weak')}
                        className={`px-2.5 py-1 rounded-md font-bold ${matrixDir === 'weak' ? 'bg-quote-down text-white' : 'text-gray-500'}`}
                    >
                        弱勢排行
                    </button>
                </div>
            </div>

            <div ref={scrollContainerRef} className="flex-1 overflow-auto overscroll-none">
                {matrixSectors.length === 0 ? (
                    <div className="py-16 text-center text-sm text-gray-400">無數據</div>
                ) : (
                    <table className="w-full text-xs border-collapse font-mono-num">
                        <thead className="sticky top-0 z-20 bg-gray-50 dark:bg-[#161D2A]">
                            <tr>
                                <th className="sticky left-0 z-30 bg-gray-50 dark:bg-[#161D2A] text-left px-3 py-2.5 border-b border-gray-200 dark:border-white/[0.08] min-w-[165px] font-sans text-gray-500">
                                    板塊名稱
                                </th>
                                {TIME_RANGES.map((r) => (
                                    <th key={r.key} className={`text-right px-3 py-2.5 border-b border-gray-200 dark:border-white/[0.08] min-w-[78px] ${r.key === timeRange.key ? 'text-blue-500 font-bold' : 'text-gray-400'}`}>
                                        {r.label}
                                    </th>
                                ))}
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100 dark:divide-white/[0.05]">
                            {matrixSectors.map((sec) => {
                                const isSel = selectedSector === sec.name;
                                return (
                                    <tr
                                        key={sec.name}
                                        onClick={() => onSelectSector(sec.name)}
                                        className={`cursor-pointer transition-colors ${isSel ? 'bg-blue-500/10' : 'hover:bg-gray-50 dark:hover:bg-white/[0.03]'}`}
                                    >
                                        <td className="sticky left-0 z-10 bg-white dark:bg-[#121822] px-3 py-2 font-sans font-bold text-gray-800 dark:text-gray-100 border-r border-gray-100 dark:border-white/[0.05]">
                                            <div className="flex items-center justify-between gap-2">
                                                <span className="truncate">{sec.name}</span>
                                                <span className="text-[0.7rem] font-mono-num px-1.5 py-0.5 rounded bg-gray-100 dark:bg-white/[0.07] text-gray-400">
                                                    {sec.stocks.length}
                                                </span>
                                            </div>
                                        </td>
                                        {TIME_RANGES.map((r) => {
                                            const v = sec.changes[r.key] || 0;
                                            const tileStyle = getHeatTileStyle(v, colorScheme, darkMode);
                                            return (
                                                <td key={r.key} className="p-1">
                                                    <div
                                                        className={`px-2 py-1.5 rounded-lg font-bold text-center ${r.key === timeRange.key ? 'ring-1 ring-blue-400/60' : ''}`}
                                                        style={{ backgroundColor: tileStyle.bg, color: tileStyle.text }}
                                                    >
                                                        {formatPercent(v)}
                                                    </div>
                                                </td>
                                            );
                                        })}
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                )}
            </div>
        </div>
    );
};
