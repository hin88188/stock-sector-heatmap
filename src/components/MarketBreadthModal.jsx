import { useEffect } from 'react';
import { getQuoteHex } from '../utils/marketMath.js';
import { Icons } from './Icons.jsx';

const BREADTH_LABELS = ['≤-7%', '-7~-5%', '-5~-3%', '-3~0%', '0', '0~3%', '3~5%', '5~7%', '≥7%'];
const MAX_BAR_HEIGHT = 124;

export const MarketBreadthModal = ({ isOpen, onClose, stats, timeRangeLabel, colorScheme }) => {
    useEffect(() => {
        if (!isOpen) return;
        const onKey = (e) => {
            if (e.key === 'Escape') onClose();
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [isOpen, onClose]);

    if (!isOpen || !stats) return null;

    const maxCount = Math.max(1, ...stats.distribution);
    const total = stats.up + stats.flat + stats.down;
    const downRound = total > 0 ? Math.round((stats.down / total) * 100) : 0;
    const upRound = total > 0 ? Math.round((stats.up / total) * 100) : 0;
    const quoteHex = getQuoteHex(colorScheme);

    const ratioSegments = [
        { key: 'down', val: stats.down, color: quoteHex.down },
        { key: 'flat', val: stats.flat, color: quoteHex.neutral },
        { key: 'up', val: stats.up, color: quoteHex.up },
    ].filter((seg) => seg.val > 0);

    return (
        <div
            className="fixed inset-0 z-[80] h-[100dvh] flex items-center justify-center p-4 bg-black/65 backdrop-blur-xs overscroll-none"
            onClick={onClose}
            role="dialog"
            aria-modal="true"
            aria-label="市場寬度分佈"
        >
            <div
                className="w-full max-w-lg max-h-[92dvh] overflow-y-auto overscroll-y-contain rounded-2xl bg-white dark:bg-[#111318] border border-gray-200 dark:border-white/10 shadow-2xl"
                onClick={(e) => e.stopPropagation()}
            >
                <div className="px-5 py-3.5 border-b border-gray-200 dark:border-white/[0.08] flex items-center justify-between">
                    <div>
                        <h3 className="font-bold text-base text-gray-900 dark:text-white">漲跌分佈</h3>
                        <p className="text-xs text-gray-500 dark:text-gray-400">統計週期：{timeRangeLabel}</p>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-white/10 text-gray-500 dark:text-gray-400"
                        aria-label="關閉"
                    >
                        <Icons.Close />
                    </button>
                </div>

                <div className="px-4 sm:px-5 py-5 space-y-4">
                    {/* 上半部：9 級距細柱狀分佈圖 */}
                    <div>
                        <div className="flex items-end justify-between gap-1 sm:gap-2 h-[154px]">
                            {stats.distribution.map((count, i) => {
                                const barPx = count === 0 ? 0 : Math.max(3, Math.round((count / maxCount) * MAX_BAR_HEIGHT));
                                const barColor = i < 4 ? quoteHex.down : i === 4 ? quoteHex.neutral : quoteHex.up;
                                return (
                                    <div key={BREADTH_LABELS[i]} className="flex-1 min-w-0 flex flex-col items-center justify-end h-full">
                                        <span
                                            className="text-[11px] sm:text-xs font-mono-num font-semibold mb-1.5 leading-none"
                                            style={{ color: count === 0 ? '#6B7280' : barColor }}
                                        >
                                            {count.toLocaleString('en-US')}
                                        </span>
                                        <div
                                            className="w-3 sm:w-3.5 rounded-t-[3px] transition-all duration-300"
                                            style={{
                                                height: `${barPx}px`,
                                                backgroundColor: barColor,
                                            }}
                                        />
                                    </div>
                                );
                            })}
                        </div>

                        <div className="flex justify-between gap-1 sm:gap-2 border-t border-gray-200 dark:border-white/[0.08] pt-2">
                            {BREADTH_LABELS.map((lb) => (
                                <span
                                    key={lb}
                                    className="flex-1 min-w-0 text-center text-[9.5px] sm:text-[11px] font-mono-num tracking-tighter sm:tracking-normal whitespace-nowrap text-gray-500 dark:text-gray-400"
                                >
                                    {lb}
                                </span>
                            ))}
                        </div>
                    </div>

                    {/* 下半部：左跌 → 中平 → 右漲 三段斜切比例條與家數統計 */}
                    <div className="space-y-2.5 pt-1">
                        <div className="h-2 w-full rounded-full overflow-hidden bg-gray-200 dark:bg-white/[0.08]">
                            {ratioSegments.length > 0 && (
                                <div className="flex h-full w-[calc(100%+8px)] -ml-1 gap-[3px]">
                                    {ratioSegments.map((seg) => (
                                        <div
                                            key={seg.key}
                                            className="h-full -skew-x-[25deg] transition-all duration-300"
                                            style={{
                                                flexGrow: seg.val,
                                                flexBasis: 0,
                                                backgroundColor: seg.color,
                                            }}
                                        />
                                    ))}
                                </div>
                            )}
                        </div>

                        <div className="flex items-center justify-between text-xs sm:text-[13px] font-mono-num font-bold">
                            <span className="text-quote-down">
                                下跌 {stats.down.toLocaleString('en-US')} ({downRound}%)
                            </span>
                            <span className="text-gray-500 dark:text-gray-400">
                                平盤 {stats.flat.toLocaleString('en-US')}
                            </span>
                            <span className="text-quote-up">
                                上漲 {stats.up.toLocaleString('en-US')} ({upRound}%)
                            </span>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};
