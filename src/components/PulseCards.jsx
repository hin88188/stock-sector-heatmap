import { formatPercent, getFGStatus, getQuoteHex } from '../utils/marketMath.js';

export const PulseCards = ({
    processedSectors,
    timeRangeLabel,
    selectedSector,
    onSelectSector,
    fearGreedLatest,
    breadthStats,
    darkMode,
    colorScheme,
    onOpenFG,
    onOpenBreadth,
}) => {
    const top3Leaders = processedSectors.slice(0, 3);
    const top3Laggards = [...processedSectors].reverse().slice(0, 3);
    const hasFG = fearGreedLatest && fearGreedLatest.now != null;
    const fgVal = hasFG ? Math.round(fearGreedLatest.now) : null;
    const fgStatus = getFGStatus(fgVal ?? 50);
    const quoteHex = getQuoteHex(colorScheme);
    const maxBreadthBar = Math.max(1, ...(breadthStats?.distribution || [1]));

    return (
        <div className="px-2.5 sm:px-4 pt-2.5 flex-shrink-0">
            <section className="flex lg:grid lg:grid-cols-[minmax(0,1.45fr)_minmax(0,0.9fr)_minmax(0,1fr)] gap-2.5 overflow-x-auto overscroll-x-contain no-scrollbar snap-x">
                {/* 卡 1：領漲前 3 強 & 領跌前 3 強 */}
                <div className="min-w-[330px] lg:min-w-0 snap-start rounded-2xl bg-white dark:bg-[#121822] border border-gray-200/80 dark:border-white/[0.07] px-3.5 py-2.5 grid grid-cols-2 gap-3">
                    <div className="min-w-0 space-y-1">
                        <div className="text-[0.7rem] font-bold text-quote-up uppercase tracking-wide">
                            領漲前 3 強 ({timeRangeLabel})
                        </div>
                        {top3Leaders.length > 0 ? top3Leaders.map((sec, idx) => (
                            <button
                                key={sec.name}
                                onClick={() => onSelectSector(sec.name)}
                                className={`w-full flex items-center justify-between gap-1.5 px-1.5 py-0.5 rounded-md text-xs transition-colors ${selectedSector === sec.name
                                    ? 'bg-blue-500/15 ring-1 ring-blue-500/40'
                                    : 'hover:bg-gray-100 dark:hover:bg-white/[0.06]'
                                    }`}
                            >
                                <span className="truncate text-gray-700 dark:text-gray-200 font-medium">
                                    <span className="font-mono-num text-[0.7rem] text-gray-400 mr-1">{idx + 1}.</span>
                                    {sec.name}
                                </span>
                                <span className={`font-mono-num font-bold flex-shrink-0 ${sec.avgChange >= 0 ? 'text-quote-up' : 'text-quote-down'}`}>
                                    {formatPercent(sec.avgChange)}
                                </span>
                            </button>
                        )) : (
                            <div className="text-xs text-gray-400 py-2">載入中...</div>
                        )}
                    </div>

                    <div className="min-w-0 space-y-1 border-l border-gray-100 dark:border-white/[0.06] pl-3">
                        <div className="text-[0.7rem] font-bold text-quote-down uppercase tracking-wide">
                            領跌前 3 強 ({timeRangeLabel})
                        </div>
                        {top3Laggards.length > 0 ? top3Laggards.map((sec, idx) => (
                            <button
                                key={sec.name}
                                onClick={() => onSelectSector(sec.name)}
                                className={`w-full flex items-center justify-between gap-1.5 px-1.5 py-0.5 rounded-md text-xs transition-colors ${selectedSector === sec.name
                                    ? 'bg-blue-500/15 ring-1 ring-blue-500/40'
                                    : 'hover:bg-gray-100 dark:hover:bg-white/[0.06]'
                                    }`}
                            >
                                <span className="truncate text-gray-700 dark:text-gray-200 font-medium">
                                    <span className="font-mono-num text-[0.7rem] text-gray-400 mr-1">{idx + 1}.</span>
                                    {sec.name}
                                </span>
                                <span className={`font-mono-num font-bold flex-shrink-0 ${sec.avgChange >= 0 ? 'text-quote-up' : 'text-quote-down'}`}>
                                    {formatPercent(sec.avgChange)}
                                </span>
                            </button>
                        )) : (
                            <div className="text-xs text-gray-400 py-2">載入中...</div>
                        )}
                    </div>
                </div>

                {/* 卡 2：恐懼與貪婪即時儀表 */}
                <button
                    onClick={onOpenFG}
                    disabled={!hasFG}
                    className="min-w-[215px] lg:min-w-0 snap-start rounded-2xl bg-white dark:bg-[#121822] border border-gray-200/80 dark:border-white/[0.07] px-3.5 py-2.5 text-left flex items-center justify-between hover:border-blue-500/40 transition-colors disabled:opacity-60"
                >
                    <div>
                        <div className="text-[0.76rem] text-gray-500 dark:text-gray-400">恐懼與貪婪指數</div>
                        {hasFG ? (
                            <div className="flex items-baseline gap-1.5 mt-0.5">
                                <span className="text-xl font-extrabold font-mono-num" style={{ color: fgStatus.color }}>{fgVal}</span>
                                <span className="text-xs font-bold" style={{ color: fgStatus.color }}>{fgStatus.label}</span>
                            </div>
                        ) : (
                            <div className="text-sm font-mono-num text-gray-400 mt-1">--</div>
                        )}
                        <div className="text-[0.7rem] text-gray-400 mt-0.5">歷史走勢 →</div>
                    </div>
                    <svg viewBox="0 0 76 44" className="w-16 h-10 flex-shrink-0">
                        <path d="M 8 38 A 30 30 0 0 1 68 38" fill="none" stroke={darkMode ? '#1F2937' : '#E5E7EB'} strokeWidth="6.5" strokeLinecap="round" />
                        {hasFG && (
                            <path
                                d="M 8 38 A 30 30 0 0 1 68 38"
                                fill="none"
                                stroke={fgStatus.color}
                                strokeWidth="6.5"
                                strokeLinecap="round"
                                strokeDasharray="94"
                                strokeDashoffset={94 - (fgVal / 100) * 94}
                            />
                        )}
                    </svg>
                </button>

                {/* 卡 3：市場寬度 9 級距即時直方圖 */}
                <button
                    onClick={onOpenBreadth}
                    disabled={!breadthStats?.total}
                    className="min-w-[235px] lg:min-w-0 snap-start rounded-2xl bg-white dark:bg-[#121822] border border-gray-200/80 dark:border-white/[0.07] px-3.5 py-2.5 text-left flex items-center justify-between gap-2 hover:border-blue-500/40 transition-colors disabled:opacity-60"
                >
                    <div>
                        <div className="text-[0.76rem] text-gray-500 dark:text-gray-400">市場寬度 ({timeRangeLabel})</div>
                        <div className="flex items-baseline gap-2 mt-0.5 font-mono-num">
                            <span className="text-base font-extrabold text-quote-down">↓{breadthStats?.down ?? 0}</span>
                            <span className="text-[0.76rem] text-gray-400">{breadthStats?.flat ?? 0}平</span>
                            <span className="text-base font-extrabold text-quote-up">↑{breadthStats?.up ?? 0}</span>
                        </div>
                        <div className="text-[0.7rem] text-gray-400 mt-0.5">9 級距分佈 →</div>
                    </div>
                    <div className="flex items-end gap-0.5 h-10 flex-shrink-0">
                        {(breadthStats?.distribution || []).map((cnt, i) => {
                            const barPct = cnt === 0 ? 0 : Math.max(6, Math.round((cnt / maxBreadthBar) * 100));
                            return (
                                <div
                                    key={i}
                                    className="w-1.5 rounded-t"
                                    style={{
                                        height: `${barPct}%`,
                                        minHeight: cnt === 0 ? '2px' : undefined,
                                        backgroundColor: i < 4 ? quoteHex.down : i === 4 ? quoteHex.neutral : quoteHex.up,
                                        opacity: cnt === 0 ? 0.25 : 0.9,
                                    }}
                                />
                            );
                        })}
                    </div>
                </button>
            </section>
        </div>
    );
};
