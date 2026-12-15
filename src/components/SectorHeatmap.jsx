import { useState, useMemo, memo } from 'react';
import { computeTreemapLayout, formatPercent, getHeatTileStyle } from '../utils/marketMath.js';

export const SectorHeatmap = memo(({
    processedSectors,
    timeRange,
    selectedSector,
    onSelectSector,
    onSelectStock,
    colorScheme,
    darkMode,
}) => {
    // 預設顯示總市值前 24 大板塊避免上百個細分板塊擠碎，並可切換檢視全部
    const [scope, setScope] = useState('top24'); // 'top24' | 'all'

    const treemapTiles = useMemo(() => {
        const byMcap = [...processedSectors].sort((a, b) => b.totalMcap - a.totalMcap);
        const list = scope === 'top24' ? byMcap.slice(0, 24) : byMcap;
        return computeTreemapLayout(list.map((s) => ({ ...s, value: s.totalMcap })), 100, 100);
    }, [processedSectors, scope]);

    return (
        <div className="flex-1 min-h-[420px] rounded-2xl bg-white dark:bg-[#121822] border border-gray-200/80 dark:border-white/[0.07] p-2.5 sm:p-3 flex flex-col">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2 px-1 text-[0.76rem] text-gray-500 dark:text-gray-400">
                <span>板塊熱力圖 · 面積依市值 · 顏色依 {timeRange.label} 加權漲跌</span>
                <div className="inline-flex p-0.5 rounded-lg bg-gray-100 dark:bg-white/[0.06] text-[0.76rem]">
                    <button
                        onClick={() => setScope('top24')}
                        className={`px-2 py-0.5 rounded-md font-semibold transition-colors ${scope === 'top24'
                            ? 'bg-blue-600 text-white'
                            : 'text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white'
                            }`}
                    >
                        前 24 大板塊
                    </button>
                    <button
                        onClick={() => setScope('all')}
                        className={`px-2 py-0.5 rounded-md font-semibold transition-colors ${scope === 'all'
                            ? 'bg-blue-600 text-white'
                            : 'text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white'
                            }`}
                    >
                        全部 ({processedSectors.length})
                    </button>
                </div>
            </div>

            <div className="relative flex-1 min-h-[390px] rounded-xl overflow-hidden bg-gray-200 dark:bg-gray-950">
                {treemapTiles.map((tile) => {
                    const style = getHeatTileStyle(tile.avgChange, colorScheme, darkMode);
                    const isSelected = selectedSector === tile.name;
                    const isLarge = tile.w > 19 && tile.h > 20;
                    const isMedium = tile.w > 11 && tile.h > 11;
                    return (
                        <div
                            key={tile.name}
                            onClick={() => onSelectSector(tile.name)}
                            style={{
                                left: `${tile.x}%`,
                                top: `${tile.y}%`,
                                width: `${tile.w}%`,
                                height: `${tile.h}%`,
                                backgroundColor: style.bg,
                                color: style.text,
                            }}
                            className={`absolute ${isLarge ? 'p-2.5' : 'p-1.5'} border cursor-pointer flex flex-col justify-between overflow-hidden transition-all hover:brightness-110 hover:z-10 ${isSelected
                                ? 'border-2 border-white ring-2 ring-blue-500 z-20'
                                : 'border-white/30 dark:border-black/40'
                                }`}
                        >
                            <div className="min-w-0">
                                <div className="flex items-center justify-between gap-1">
                                    <span className={`font-bold leading-tight truncate ${isLarge ? 'text-sm sm:text-base' : isMedium ? 'text-xs' : 'text-[10px]'}`}>
                                        {tile.name}
                                    </span>
                                    {isLarge && (
                                        <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-black/20 font-mono-num flex-shrink-0">
                                            {tile.stocks.length}
                                        </span>
                                    )}
                                </div>
                                {isMedium && (
                                    <div className={`font-mono-num font-extrabold mt-0.5 ${isLarge ? 'text-base sm:text-lg' : 'text-xs'}`}>
                                        {formatPercent(tile.avgChange)}
                                    </div>
                                )}
                            </div>

                            {isLarge && (
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 mt-1">
                                    {tile.topStocks.slice(0, 2).map((ts) => {
                                        const sc = parseFloat(ts.indicators?.[timeRange.idx]) || 0;
                                        const labelSym = (ts.symbol || ts.code || '').replace('.HK', '');
                                        return (
                                            <button
                                                key={ts.counter_id || ts.code}
                                                onClick={(e) => { e.stopPropagation(); onSelectStock(ts); }}
                                                className="px-1.5 py-1 rounded bg-black/25 hover:bg-black/45 backdrop-blur-2xs flex items-center justify-between text-[0.76rem] font-mono-num transition-colors"
                                                title={`打開 ${ts.name} 個股詳情`}
                                            >
                                                <span className="font-bold truncate">{labelSym}</span>
                                                <span className="font-semibold ml-1">{formatPercent(sc)}</span>
                                            </button>
                                        );
                                    })}
                                </div>
                            )}
                        </div>
                    );
                })}
            </div>
        </div>
    );
});
