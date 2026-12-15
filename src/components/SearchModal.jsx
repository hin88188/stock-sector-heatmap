import { useState, useEffect, useMemo, useRef } from 'react';
import { IND_IDX } from '../utils/constants.js';
import { formatPercent, formatNumber, formatDisplaySymbol, searchStocksList } from '../utils/marketMath.js';
import { Icons } from './Icons.jsx';
import { TickerLogo } from './Widgets.jsx';

export const SearchModal = ({ isOpen, onClose, allStocksData, currentMarket, timeRangeIdx, onSelectStock }) => {
    const [query, setQuery] = useState('');
    const [scope, setScope] = useState('ALL'); // 'ALL' | 'US' | 'HK'
    const [activeIdx, setActiveIdx] = useState(0);
    const inputRef = useRef(null);
    const resultsContainerRef = useRef(null);

    useEffect(() => {
        if (isOpen) {
            setQuery('');
            setActiveIdx(0);
            setTimeout(() => inputRef.current?.focus(), 40);
        }
    }, [isOpen]);

    const { items: results, total } = useMemo(
        () => searchStocksList({ allStocksData, query, scope, currentMarket, limit: 30 }),
        [allStocksData, query, scope, currentMarket]
    );

    useEffect(() => {
        setActiveIdx(0);
    }, [results.length, query, scope]);

    useEffect(() => {
        const container = resultsContainerRef.current;
        if (!container || activeIdx < 0) return;
        const item = container.children[activeIdx];
        item?.scrollIntoView?.({ block: 'nearest' });
    }, [activeIdx]);

    const handleKeyDown = (e) => {
        if (e.nativeEvent?.isComposing || e.keyCode === 229) return;
        if (e.key === 'Escape') {
            onClose();
        } else if (e.key === 'ArrowDown') {
            e.preventDefault();
            if (results.length > 0) {
                setActiveIdx((i) => Math.min(results.length - 1, i + 1));
            }
        } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            if (results.length > 0) {
                setActiveIdx((i) => Math.max(0, i - 1));
            }
        } else if (e.key === 'Enter' && results.length > 0 && results[activeIdx]) {
            e.preventDefault();
            const picked = results[activeIdx];
            onSelectStock(picked, picked._market);
            onClose();
        }
    };

    const scopePoolCount = scope === 'US'
        ? (allStocksData?.US?.length || 0)
        : scope === 'HK'
            ? (allStocksData?.HK?.length || 0)
            : ((allStocksData?.US?.length || 0) + (allStocksData?.HK?.length || 0));

    if (!isOpen) return null;

    return (
        <div
            className="fixed inset-0 z-[90] h-[100dvh] flex items-start justify-center pt-[10dvh] px-4 bg-black/60 backdrop-blur-xs overscroll-none"
            onClick={onClose}
            role="dialog"
            aria-modal="true"
            aria-label="搜尋股票"
        >
            <div
                className="w-full max-w-lg rounded-2xl bg-white dark:bg-[#11161F] border border-gray-200 dark:border-white/10 shadow-2xl overflow-hidden"
                onClick={(e) => e.stopPropagation()}
                onKeyDown={handleKeyDown}
            >
                <div className="flex items-center gap-2.5 px-4 py-3 border-b border-gray-200 dark:border-white/[0.08]">
                    <Icons.Search className="w-5 h-5 text-gray-400" />
                    <label htmlFor="stock-search-input" className="sr-only">搜尋代碼、名稱或板塊</label>
                    <input
                        id="stock-search-input"
                        ref={inputRef}
                        type="text"
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        placeholder="搜尋代碼、名稱或板塊（例如 NVDA、騰訊、半導體）"
                        className="flex-1 bg-transparent text-sm text-gray-900 dark:text-white placeholder-gray-400 focus:outline-none"
                    />
                    {query && (
                        <button
                            type="button"
                            onClick={() => {
                                setQuery('');
                                inputRef.current?.focus();
                            }}
                            className="p-1 rounded-md text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-white/10 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                            aria-label="清除搜尋文字"
                        >
                            <Icons.Close className="w-3.5 h-3.5" />
                        </button>
                    )}
                    <kbd className="hidden sm:inline-block px-1.5 py-0.5 text-[10px] font-mono-num rounded bg-gray-100 dark:bg-gray-800 text-gray-500">ESC</kbd>
                </div>

                <div className="flex items-center gap-1.5 px-4 py-2 border-b border-gray-100 dark:border-white/[0.06] text-xs">
                    {[
                        { id: 'ALL', label: '全市場' },
                        { id: 'US', label: '🇺🇸 美股' },
                        { id: 'HK', label: '🇭🇰 港股' },
                    ].map((s) => (
                        <button
                            key={s.id}
                            onClick={() => setScope(s.id)}
                            className={`px-2.5 py-1 rounded-md font-medium transition-colors ${scope === s.id
                                ? 'bg-blue-600 text-white'
                                : 'text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-white/[0.06]'
                                }`}
                        >
                            {s.label}
                        </button>
                    ))}
                </div>

                <div ref={resultsContainerRef} className="max-h-[340px] overflow-y-auto overscroll-y-contain divide-y divide-gray-100 dark:divide-white/[0.05]">
                    {results.length === 0 ? (
                        <div className="py-10 text-center text-sm text-gray-400">
                            {scopePoolCount === 0 ? '正在載入市場資料...' : '找不到符合的標的'}
                        </div>
                    ) : results.map((s, idx) => {
                        const chg = parseFloat(s.indicators?.[timeRangeIdx]) || 0;
                        const industry = s.indicators?.[IND_IDX.INDUSTRY];
                        const sym = s.symbol || s.code;
                        const displaySym = formatDisplaySymbol(s, s._market);
                        return (
                            <button
                                key={`${s._market}-${s.counter_id || sym}`}
                                onMouseEnter={() => setActiveIdx(idx)}
                                onClick={() => { onSelectStock(s, s._market); onClose(); }}
                                className={`w-full flex items-center justify-between px-4 py-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500 ${idx === activeIdx
                                    ? 'bg-blue-50 dark:bg-blue-900/20'
                                    : 'hover:bg-gray-50 dark:hover:bg-white/[0.04]'
                                    }`}
                            >
                                <div className="flex items-center gap-3 min-w-0">
                                    <TickerLogo counterId={s.counter_id} symbol={sym} size={30} />
                                    <div className="min-w-0">
                                        <div className="flex items-center gap-2">
                                            <span className="font-mono-num font-bold text-sm text-gray-900 dark:text-white">{displaySym}</span>
                                            <span className="text-[10px] px-1.5 py-0.2 rounded bg-gray-100 dark:bg-white/10 text-gray-500 dark:text-gray-300">
                                                {s._market}
                                            </span>
                                            {industry && industry !== '-' && (
                                                <span className="text-[11px] text-gray-400 truncate">{industry}</span>
                                            )}
                                        </div>
                                        <div className="text-xs text-gray-500 dark:text-gray-400 truncate">{s.name}</div>
                                    </div>
                                </div>
                                <div className="text-right font-mono-num flex-shrink-0 ml-2">
                                    <div className="text-sm font-bold text-gray-900 dark:text-white">{formatNumber(s.indicators?.[IND_IDX.PRICE])}</div>
                                    <div className={`text-xs font-semibold ${chg >= 0 ? 'text-quote-up' : 'text-quote-down'}`}>{formatPercent(chg)}</div>
                                </div>
                            </button>
                        );
                    })}
                </div>
                {query.trim() && total > results.length && (
                    <div className="px-4 py-1.5 border-t border-gray-100 dark:border-white/[0.06] bg-gray-50/70 dark:bg-white/[0.02] text-[11px] text-gray-400 text-center">
                        已依相關度顯示前 {results.length} 筆（共 {total} 筆符合）
                    </div>
                )}
            </div>
        </div>
    );
};
