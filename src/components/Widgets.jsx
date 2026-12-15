import { memo, useState, useEffect } from 'react';
import { formatNumber, getGaugeColor, getTickerColor } from '../utils/marketMath.js';

/**
 * 股票 Logo：優先載入 lbkrs 真實圖標，失敗時無縫降級為品牌色縮寫徽章
 */
export const TickerLogo = memo(({ counterId, symbol, size = 24, className = '' }) => {
    const [imgFailed, setImgFailed] = useState(false);

    useEffect(() => {
        setImgFailed(false);
    }, [counterId]);

    const cleanLabel = (symbol || '').replace(/\.(HK|US)$/i, '').slice(0, 2) || 'ST';
    const bgColor = getTickerColor(symbol || counterId);

    if (!counterId || imgFailed) {
        return (
            <div
                className={`flex-shrink-0 flex items-center justify-center font-bold text-white select-none font-mono-num ${className}`}
                style={{
                    width: size,
                    height: size,
                    backgroundColor: bgColor,
                    fontSize: Math.max(9, Math.round(size * 0.36)),
                    borderRadius: Math.round(size * 0.28),
                }}
            >
                {cleanLabel}
            </div>
        );
    }

    return (
        <img
            src={`https://assets.lbkrs.com/ticker/${counterId}.png`}
            alt=""
            width={size}
            height={size}
            loading="lazy"
            onError={() => setImgFailed(true)}
            className={`flex-shrink-0 object-cover bg-gray-100 dark:bg-gray-800 ${className}`}
            style={{
                width: size,
                height: size,
                borderRadius: Math.round(size * 0.28),
            }}
        />
    );
});

/**
 * 52 週區間圓形進度環
 */
export const WeekRangeRing = memo(({ rank, percent, size = 24, darkMode = true }) => {
    const clamped = Math.max(0, Math.min(100, percent ?? 50));
    const sw = size <= 24 ? 2.2 : 2.6;
    const r = (size - sw) / 2;
    const circ = 2 * Math.PI * r;
    const offset = circ - (clamped / 100) * circ;
    const color = getGaugeColor(clamped);

    const fontSize = rank >= 1000
        ? Math.max(7, size * 0.28)
        : rank >= 100
            ? Math.max(7.5, size * 0.31)
            : rank >= 10
                ? Math.max(8, size * 0.35)
                : Math.max(9, size * 0.41);

    return (
        <div
            className="relative inline-flex items-center justify-center flex-shrink-0"
            style={{ width: size, height: size }}
            title={`52 週區間位置: ${clamped}%`}
        >
            <svg width={size} height={size} className="-rotate-90">
                <circle
                    cx={size / 2}
                    cy={size / 2}
                    r={r}
                    fill="none"
                    stroke={darkMode ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.1)'}
                    strokeWidth={sw}
                />
                <circle
                    cx={size / 2}
                    cy={size / 2}
                    r={r}
                    fill="none"
                    stroke={color}
                    strokeWidth={sw}
                    strokeDasharray={circ}
                    strokeDashoffset={offset}
                    strokeLinecap="round"
                />
            </svg>
            <span
                className="absolute font-mono-num font-bold leading-none text-gray-700 dark:text-gray-200"
                style={{ fontSize }}
            >
                {rank}
            </span>
        </div>
    );
});

/**
 * 52 週區間半圓儀表卡片
 */
export const WeekRange52Gauge = ({ yearHigh, yearLow, currentPrice, compact = false }) => {
    const hasValues = yearHigh != null && yearLow != null && currentPrice != null && !isNaN(yearHigh) && !isNaN(yearLow) && !isNaN(currentPrice) && yearHigh !== yearLow;
    const percent = hasValues
        ? Math.max(0, Math.min(100, Math.round(((currentPrice - yearLow) / (yearHigh - yearLow)) * 100)))
        : null;
    const clamped = percent ?? 0;

    const cx = 70;
    const cy = 62;
    const r = 48;
    const arc = (a1, a2) => {
        const x1 = cx + r * Math.cos(a1);
        const y1 = cy - r * Math.sin(a1);
        const x2 = cx + r * Math.cos(a2);
        const y2 = cy - r * Math.sin(a2);
        return `M ${x1} ${y1} A ${r} ${r} 0 0 1 ${x2} ${y2}`;
    };
    const progressAngle = Math.PI - (clamped / 100) * Math.PI;
    const gaugeColor = getGaugeColor(clamped);

    return (
        <div className={`flex flex-col items-center ${compact ? 'w-[140px]' : 'w-[164px]'}`}>
            <svg viewBox="0 0 140 72" className="w-full">
                <path
                    d={arc(Math.PI, 0)}
                    fill="none"
                    stroke="currentColor"
                    className="text-gray-200 dark:text-gray-700"
                    strokeWidth="8"
                    strokeLinecap="round"
                />
                {percent !== null && clamped > 0 && (
                    <path
                        d={arc(Math.PI, progressAngle)}
                        fill="none"
                        stroke={gaugeColor}
                        strokeWidth="8"
                        strokeLinecap="round"
                    />
                )}
                <text
                    x={cx}
                    y={cy - 6}
                    textAnchor="middle"
                    dominantBaseline="middle"
                    className="font-mono-num font-bold"
                    style={{ fill: percent !== null ? gaugeColor : '#9CA3AF', fontSize: '20px' }}
                >
                    {percent !== null ? `${clamped}%` : '-'}
                </text>
            </svg>
            <div className="flex justify-between w-full text-[11px] font-mono-num text-gray-500 dark:text-gray-400 px-1">
                <span>低 {formatNumber(yearLow)}</span>
                <span>高 {formatNumber(yearHigh)}</span>
            </div>
        </div>
    );
};

export const TurnoverTableSkeleton = ({ count = 14 }) => (
    <div className="flex-1 rounded-2xl bg-white dark:bg-[#121822] border border-gray-200/80 dark:border-white/[0.07] p-3 space-y-2.5 overflow-hidden">
        <div className="h-6 w-56 rounded bg-gray-200 dark:bg-gray-800 animate-pulse" />
        <div className="space-y-2 pt-1">
            {Array.from({ length: count }).map((_, i) => (
                <div key={i} className="flex items-center justify-between gap-3 py-1.5">
                    <div className="flex items-center gap-2.5 flex-1">
                        <div className="w-6 h-6 rounded-full bg-gray-200 dark:bg-gray-800 animate-pulse" />
                        <div className="w-6 h-6 rounded-md bg-gray-200 dark:bg-gray-800 animate-pulse" />
                        <div className="h-4 w-36 rounded bg-gray-200 dark:bg-gray-800 animate-pulse" />
                    </div>
                    <div className="h-5 w-20 rounded bg-gray-200 dark:bg-gray-800 animate-pulse" />
                </div>
            ))}
        </div>
    </div>
);

export const MatrixSkeleton = ({ count = 12 }) => (
    <div className="flex-1 rounded-2xl bg-white dark:bg-[#121822] border border-gray-200/80 dark:border-white/[0.07] p-3 space-y-2.5 overflow-hidden">
        {Array.from({ length: count }).map((_, i) => (
            <div key={i} className="grid grid-cols-7 gap-2 items-center py-1">
                <div className="col-span-2 h-6 rounded-lg bg-gray-200 dark:bg-gray-800 animate-pulse" />
                {Array.from({ length: 5 }).map((__, j) => (
                    <div key={j} className="h-6 rounded-lg bg-gray-100 dark:bg-gray-800/70 animate-pulse" />
                ))}
            </div>
        ))}
    </div>
);
