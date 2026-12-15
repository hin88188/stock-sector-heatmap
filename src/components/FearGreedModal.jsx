import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { createChart, LineSeries, LineStyle } from 'lightweight-charts';
import { FG_RANGES, FG_LOOKBACK_RANGES, DEFAULT_FG_RANGE } from '../utils/constants.js';
import { getFGStatus } from '../utils/marketMath.js';
import { Icons } from './Icons.jsx';

/**
 * 5 段圓角彩虹弧形儀表
 */
const FearGreedArcGauge = ({ value, darkMode }) => {
    const cx = 90;
    const cy = 81;
    const r = 65;
    const strokeWidth = 9.5;
    const startBase = 165;
    const totalSpan = 210;
    const segStep = totalSpan / 5;
    const gap = 3;

    const polar = (deg) => {
        const rad = (deg * Math.PI) / 180;
        return {
            x: cx + r * Math.cos(rad),
            y: cy + r * Math.sin(rad),
        };
    };

    const clamped = Math.max(0, Math.min(100, value ?? 50));
    const status = getFGStatus(clamped);
    const dotAngle = (startBase + gap) + (clamped / 100) * (totalSpan - gap * 2);
    const dotPos = polar(dotAngle);

    return (
        <div className="relative w-[148px] h-[91px] min-[390px]:w-[158px] min-[390px]:h-[97px] sm:w-[176px] sm:h-[108px] flex-shrink-0 flex items-center justify-center select-none">
            <svg viewBox="0 0 180 110" className="w-full h-full overflow-visible">
                {FG_RANGES.map((seg) => {
                    const idx = FG_RANGES.indexOf(seg);
                    const a1 = startBase + idx * segStep + gap;
                    const a2 = startBase + (idx + 1) * segStep - gap;
                    const p1 = polar(a1);
                    const p2 = polar(a2);
                    return (
                        <path
                            key={seg.label}
                            d={`M ${p1.x} ${p1.y} A ${r} ${r} 0 0 1 ${p2.x} ${p2.y}`}
                            fill="none"
                            stroke={seg.color}
                            strokeWidth={strokeWidth}
                            strokeLinecap="round"
                        />
                    );
                })}
                <circle
                    cx={dotPos.x}
                    cy={dotPos.y}
                    r="7.2"
                    fill="#FFFFFF"
                    stroke={darkMode ? '#111318' : '#D1D5DB'}
                    strokeWidth="2.5"
                    style={{ filter: 'drop-shadow(0 1px 3px rgba(0,0,0,0.35))' }}
                    className="transition-all duration-300"
                />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center pt-5 sm:pt-6 pointer-events-none">
                <div className="text-[33px] sm:text-[36px] font-extrabold font-mono-num leading-none text-gray-900 dark:text-white">
                    {Math.round(clamped)}
                </div>
                <div className="text-xs sm:text-[13px] font-semibold mt-1 whitespace-nowrap" style={{ color: status.color }}>
                    {status.label}
                </div>
            </div>
        </div>
    );
};

const CHART_HEIGHT = 200;

/**
 * 純恐貪多色分段走勢圖（含 80–100 淡綠帶、0–20 淡紅帶與高低點水平標記）
 */
const FearGreedHistoryChart = ({ chartData, darkMode, onHoverPoint }) => {
    const containerRef = useRef(null);
    const chartRef = useRef(null);
    const seriesListRef = useRef([]);
    const [overlays, setOverlays] = useState({ bands: null, maxPt: null, minPt: null, plotWidth: 0 });

    const getColor = (value) => getFGStatus(value).color;

    const segments = useMemo(() => {
        if (!chartData?.length) return [];
        const res = [];
        let cur = null;
        for (let i = 0; i < chartData.length; i++) {
            const pt = chartData[i];
            const color = getColor(pt.value);
            if (!cur || cur.color !== color) {
                if (cur && cur.data.length > 0) cur.data.push({ ...pt });
                cur = { color, data: [] };
                if (i > 0) cur.data.push({ ...chartData[i - 1] });
                cur.data.push({ ...pt });
                res.push(cur);
            } else {
                cur.data.push({ ...pt });
            }
        }
        return res;
    }, [chartData]);

    const extremes = useMemo(() => {
        if (!chartData?.length) return { min: null, max: null };
        let min = chartData[0];
        let max = chartData[0];
        for (const p of chartData) {
            if (p.value < min.value) min = p;
            if (p.value > max.value) max = p;
        }
        return { min, max };
    }, [chartData]);

    const computeOverlays = useCallback(() => {
        const chart = chartRef.current;
        const el = containerRef.current;
        const refSeries = seriesListRef.current[0];
        if (!chart || !el || !refSeries) return;

        const y100 = refSeries.priceToCoordinate(100);
        const y80 = refSeries.priceToCoordinate(80);
        const y20 = refSeries.priceToCoordinate(20);
        const y0 = refSeries.priceToCoordinate(0);

        const bands = (y100 !== null && y80 !== null && y20 !== null && y0 !== null)
            ? {
                greedTop: Math.min(y100, y80),
                greedHeight: Math.max(0, Math.abs(y80 - y100)),
                fearTop: Math.min(y20, y0),
                fearHeight: Math.max(0, Math.abs(y0 - y20)),
            }
            : null;

        const plotWidth = Math.max(0, el.clientWidth - 36);
        const maxPt = extremes.max
            ? {
                x: chart.timeScale().timeToCoordinate(extremes.max.time),
                y: refSeries.priceToCoordinate(extremes.max.value),
                val: Math.round(extremes.max.value),
            }
            : null;
        const minPt = extremes.min
            ? {
                x: chart.timeScale().timeToCoordinate(extremes.min.time),
                y: refSeries.priceToCoordinate(extremes.min.value),
                val: Math.round(extremes.min.value),
            }
            : null;

        setOverlays({
            bands,
            maxPt: maxPt && maxPt.x !== null && maxPt.y !== null ? maxPt : null,
            minPt: minPt && minPt.x !== null && minPt.y !== null ? minPt : null,
            plotWidth,
        });
    }, [extremes]);

    useEffect(() => {
        const el = containerRef.current;
        if (!el) return;

        const chart = createChart(el, {
            width: el.clientWidth || 360,
            height: CHART_HEIGHT,
            layout: {
                background: { type: 'solid', color: 'transparent' },
                textColor: darkMode ? '#9CA3AF' : '#6B7280',
                fontFamily: 'JetBrains Mono, monospace',
                fontSize: 11,
                attributionLogo: false,
            },
            grid: {
                vertLines: { visible: false },
                horzLines: { color: darkMode ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)' },
            },
            rightPriceScale: {
                borderVisible: false,
                visible: true,
                autoScale: false,
                scaleMargins: { top: 0.06, bottom: 0.06 },
            },
            timeScale: {
                borderVisible: false,
                fixLeftEdge: true,
                fixRightEdge: true,
            },
            handleScroll: false,
            handleScale: false,
            crosshair: {
                vertLine: { labelVisible: true, labelBackgroundColor: '#4B5563' },
                horzLine: { labelVisible: true, labelBackgroundColor: '#4B5563' },
            },
            localization: {
                priceFormatter: (price) => {
                    if (price < 0 || price > 100) return '';
                    return Math.round(price).toString();
                },
                dateFormat: 'yyyy/MM/dd',
            },
        });

        chart.priceScale('right').applyOptions({
            autoScale: false,
            minValue: 0,
            maxValue: 100,
        });

        chart.subscribeCrosshairMove((param) => {
            if (!param.point || !param.time || !param.seriesData?.size) {
                onHoverPoint?.(null);
                return;
            }
            let val = null;
            param.seriesData.forEach((d) => {
                if (d?.value !== undefined) val = d.value;
            });
            if (val === null) {
                onHoverPoint?.(null);
                return;
            }
            chart.applyOptions({
                crosshair: { horzLine: { labelBackgroundColor: getColor(val) } },
            });
            onHoverPoint?.({ date: String(param.time), value: val });
        });

        chartRef.current = chart;
        seriesListRef.current = [];

        const ro = new ResizeObserver((entries) => {
            for (const entry of entries) {
                if (entry.contentRect.width > 0 && chartRef.current) {
                    chartRef.current.resize(entry.contentRect.width, CHART_HEIGHT);
                    chartRef.current.timeScale().fitContent();
                    requestAnimationFrame(() => computeOverlays());
                }
            }
        });
        ro.observe(el);

        return () => {
            ro.disconnect();
            chart.remove();
            chartRef.current = null;
            seriesListRef.current = [];
        };
    }, [darkMode, onHoverPoint, computeOverlays]);

    useEffect(() => {
        const chart = chartRef.current;
        if (!chart) return;

        seriesListRef.current.forEach((s) => {
            try { chart.removeSeries(s); } catch { /* ignore */ }
        });
        seriesListRef.current = [];

        if (!segments.length) return;

        segments.forEach((seg) => {
            const s = chart.addSeries(LineSeries, {
                color: seg.color,
                lineWidth: 2,
                crosshairMarkerVisible: true,
                crosshairMarkerRadius: 4,
                priceScaleId: 'right',
                lastValueVisible: false,
                priceLineVisible: false,
                autoscaleInfoProvider: () => ({
                    priceRange: { minValue: 0, maxValue: 100 },
                }),
            });
            s.setData(seg.data);
            seriesListRef.current.push(s);
        });

        if (seriesListRef.current.length > 0) {
            const mainSeries = seriesListRef.current[0];
            const refOpts = { lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: false };
            mainSeries.createPriceLine({ price: 20, color: 'rgba(239, 68, 68, 0.35)', ...refOpts });
            mainSeries.createPriceLine({ price: 80, color: 'rgba(34, 197, 94, 0.35)', ...refOpts });
        }

        chart.timeScale().fitContent();
        const raf = requestAnimationFrame(() => computeOverlays());
        return () => cancelAnimationFrame(raf);
    }, [segments, computeOverlays]);

    const renderCallout = (pt, isMax) => {
        if (!pt || overlays.plotWidth <= 0) return null;
        const placeLeft = pt.x > overlays.plotWidth - 52;
        return (
            <div
                className="absolute z-20 pointer-events-none flex items-center"
                style={{
                    left: placeLeft ? Math.max(4, pt.x - 44) : pt.x,
                    top: pt.y,
                    transform: isMax ? 'translateY(-60%)' : 'translateY(-40%)',
                }}
            >
                {placeLeft ? (
                    <div className="flex items-center gap-1">
                        <span className="text-[11px] font-mono-num font-bold text-gray-800 dark:text-gray-100 leading-none">{pt.val}</span>
                        <span className="w-5 h-px bg-gray-400 dark:bg-gray-500" />
                    </div>
                ) : (
                    <div className="flex items-center gap-1">
                        <span className="w-5 h-px bg-gray-400 dark:bg-gray-500" />
                        <span className="text-[11px] font-mono-num font-bold text-gray-800 dark:text-gray-100 leading-none">{pt.val}</span>
                    </div>
                )}
            </div>
        );
    };

    return (
        <div className="relative w-full select-none" style={{ height: CHART_HEIGHT }}>
            {overlays.bands && (
                <div className="absolute inset-0 pointer-events-none overflow-hidden" style={{ right: '34px' }}>
                    <div
                        className="absolute left-0 right-0 bg-emerald-500/[0.09]"
                        style={{ top: overlays.bands.greedTop, height: overlays.bands.greedHeight }}
                    />
                    <div
                        className="absolute left-0 right-0 bg-rose-500/[0.09]"
                        style={{ top: overlays.bands.fearTop, height: overlays.bands.fearHeight }}
                    />
                </div>
            )}

            <div ref={containerRef} className="w-full h-full cursor-crosshair relative z-10" />

            {renderCallout(overlays.maxPt, true)}
            {overlays.minPt && (!overlays.maxPt || overlays.minPt.val !== overlays.maxPt.val) && renderCallout(overlays.minPt, false)}
        </div>
    );
};

export const FearGreedModal = ({
    isOpen,
    onClose,
    data,
    darkMode,
    fgRange: controlledFgRange,
    setFgRange: setControlledFgRange,
}) => {
    const [internalFgRange, setInternalFgRange] = useState(DEFAULT_FG_RANGE);
    const fgRange = controlledFgRange ?? internalFgRange;
    const setFgRange = setControlledFgRange ?? setInternalFgRange;
    const [hoveredPoint, setHoveredPoint] = useState(null);

    useEffect(() => {
        if (!isOpen) return;
        setHoveredPoint(null);
        const onKey = (e) => {
            if (e.key === 'Escape') onClose();
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [isOpen, onClose]);

    const latest = data?.length ? data[data.length - 1] : null;

    const rangeItems = useMemo(() => {
        if (!data?.length || !latest) return [];
        const anchor = new Date(`${latest.date}T00:00:00Z`);
        let cutoff = new Date(0);
        if (fgRange === '1M') {
            cutoff = new Date(anchor);
            cutoff.setUTCMonth(cutoff.getUTCMonth() - 1);
        } else if (fgRange === '6M') {
            cutoff = new Date(anchor);
            cutoff.setUTCMonth(cutoff.getUTCMonth() - 6);
        } else if (fgRange === '1Y') {
            cutoff = new Date(anchor);
            cutoff.setUTCFullYear(cutoff.getUTCFullYear() - 1);
        } else if (fgRange === '2Y') {
            cutoff = new Date(anchor);
            cutoff.setUTCFullYear(cutoff.getUTCFullYear() - 2);
        }
        return data.filter((d) => new Date(`${d.date}T00:00:00Z`) >= cutoff);
    }, [data, latest, fgRange]);

    const chartData = useMemo(
        () => rangeItems.map((d) => ({ time: d.date, value: d.now })),
        [rangeItems]
    );

    const displayVal = Math.round(hoveredPoint ? hoveredPoint.value : (latest?.now ?? 50));
    const displayStatus = getFGStatus(displayVal);

    const displayPercentile = useMemo(() => {
        if (!rangeItems.length) return 0;
        const lowerCount = rangeItems.filter((d) => d.now < displayVal).length;
        return Math.round((lowerCount / rangeItems.length) * 100);
    }, [rangeItems, displayVal]);

    if (!isOpen || !latest) return null;

    const latestStatus = getFGStatus(latest.now);
    const historyRows = [
        { label: '昨天', val: latest.previous_close },
        { label: '上週', val: latest.one_week_ago },
        { label: '上月', val: latest.one_month_ago },
    ].filter((r) => r.val !== undefined && r.val !== null && !isNaN(r.val));

    return (
        <div
            className="fixed inset-0 z-[80] h-[100dvh] flex items-center justify-center p-3 sm:p-4 bg-black/65 backdrop-blur-xs overscroll-none"
            onClick={onClose}
            role="dialog"
            aria-modal="true"
            aria-label="恐懼與貪婪指數"
        >
            <div
                className="w-full max-w-[440px] lg:max-w-[480px] max-h-[92dvh] rounded-2xl bg-white dark:bg-[#111318] border border-gray-200 dark:border-white/10 shadow-2xl flex flex-col overflow-hidden"
                onClick={(e) => e.stopPropagation()}
            >
                <div className="px-4 sm:px-5 py-2.5 flex items-center justify-between border-b border-gray-100 dark:border-white/[0.06] flex-shrink-0">
                    <div className="flex items-baseline gap-2 min-w-0">
                        <span className="font-bold text-sm text-gray-900 dark:text-white whitespace-nowrap">恐懼與貪婪指數</span>
                        <span className="text-[11px] font-mono-num text-gray-400 dark:text-gray-500 whitespace-nowrap">
                            更新 {latest.date}
                        </span>
                    </div>
                    <button
                        onClick={onClose}
                        className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-white/10 text-gray-500 dark:text-gray-400"
                        aria-label="關閉"
                    >
                        <Icons.Close />
                    </button>
                </div>

                <div className="flex-1 overflow-y-auto overscroll-y-contain px-4 sm:px-5 py-3 space-y-3">
                    <div className="grid grid-cols-2 items-center">
                        <div className="flex items-center justify-center pr-2 sm:pr-3">
                            <FearGreedArcGauge value={latest.now} darkMode={darkMode} />
                        </div>
                        <div className="flex items-center justify-center pl-2 sm:pl-3 border-l border-gray-100 dark:border-white/[0.06]">
                            <div className="w-[126px] sm:w-[142px] space-y-2.5">
                                {historyRows.map((row) => {
                                    const st = getFGStatus(row.val);
                                    return (
                                        <div key={row.label} className="flex items-center justify-between gap-2 text-xs sm:text-[13px] whitespace-nowrap">
                                            <span className="text-gray-500 dark:text-gray-400">{row.label}</span>
                                            <div className="flex items-center gap-1.5">
                                                <span className="w-[3px] h-3 rounded-full flex-shrink-0" style={{ backgroundColor: st.color }} />
                                                <span className="font-semibold text-gray-800 dark:text-gray-100">{st.label}</span>
                                                <span className="font-mono-num font-bold text-gray-900 dark:text-white min-w-[22px] text-right">
                                                    {Math.round(row.val)}
                                                </span>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    </div>

                    <div className="grid grid-cols-5 gap-1.5">
                        {FG_LOOKBACK_RANGES.map((r) => {
                            const active = fgRange === r.id;
                            return (
                                <button
                                    key={r.id}
                                    onClick={() => setFgRange(r.id)}
                                    className={`py-1.5 px-1 text-center whitespace-nowrap rounded-lg text-xs font-semibold border transition-colors ${active
                                        ? 'border-gray-900 dark:border-white/80 text-gray-900 dark:text-white bg-gray-100/60 dark:bg-white/[0.06]'
                                        : 'border-gray-200 dark:border-white/15 text-gray-500 dark:text-gray-400 hover:border-gray-400 dark:hover:border-white/35'
                                        }`}
                                >
                                    {r.label}
                                </button>
                            );
                        })}
                    </div>

                    <div className="flex items-center justify-center py-0.5">
                        <div className="flex-1 text-center px-2">
                            <div className="text-xs text-gray-500 dark:text-gray-400">
                                恐貪指數{hoveredPoint ? ` (${hoveredPoint.date})` : ''}
                            </div>
                            <div className="text-lg sm:text-xl font-extrabold mt-0.5 font-mono-num text-gray-900 dark:text-white">
                                <span style={{ color: displayStatus.color }}>{displayStatus.label}</span>{' '}
                                <span>{displayVal}</span>
                            </div>
                        </div>
                        <div className="w-px h-9 bg-gray-200 dark:bg-white/10" />
                        <div className="flex-1 text-center px-2">
                            <div className="text-xs text-gray-500 dark:text-gray-400">指數百分位</div>
                            <div className="text-lg sm:text-xl font-extrabold mt-0.5 font-mono-num text-gray-900 dark:text-white">
                                {displayPercentile}%
                            </div>
                        </div>
                    </div>

                    <div className="space-y-1">
                        <FearGreedHistoryChart
                            chartData={chartData}
                            darkMode={darkMode}
                            onHoverPoint={setHoveredPoint}
                        />
                        <div className="flex items-center justify-center gap-2 text-xs text-gray-500 dark:text-gray-400 pt-2.5 pb-0.5">
                            <span className="w-2 h-2 rounded-full inline-block" style={{ backgroundColor: latestStatus.color }} />
                            <span>恐貪指數</span>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};
