import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { createChart, BaselineSeries, createSeriesMarkers, CrosshairMode, LineStyle } from 'lightweight-charts';
import { CHART_RANGES } from '../utils/constants.js';
import { formatPercent, getQuoteHex } from '../utils/marketMath.js';

/**
 * 股票走勢圖 (lightweight-charts v5 BaselineSeries)
 * 含最高/最低標記、虛線價位線、發光游標圓點與頂部防裁切浮動資訊卡
 */
export const StockChart = ({ data, baseline, loading = false, height = 220, fillHeight = false, darkMode = true, colorScheme = 'green-up' }) => {
    const containerRef = useRef(null);
    const chartRef = useRef(null);
    const seriesRef = useRef(null);
    const markersPluginRef = useRef(null);
    const priceLinesRef = useRef([]);
    const [tooltipData, setTooltipData] = useState(null);
    const quoteHex = getQuoteHex(colorScheme);

    const getChangeInfo = useCallback((price) => {
        if (baseline == null || price == null || baseline === 0) return { change: 0, isPositive: true };
        const change = (price - baseline) / baseline;
        return { change, isPositive: change >= 0 };
    }, [baseline]);

    const tooltipContent = useMemo(() => {
        if (!tooltipData || tooltipData.x == null) return null;
        const { change, isPositive } = getChangeInfo(tooltipData.price);
        const d = new Date(tooltipData.time * 1000);
        const dateStr = d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
        const timeStr = d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', hour12: false });

        const TOOLTIP_WIDTH = 124;
        const containerW = tooltipData.containerWidth || 300;
        const clampedLeft = Math.max(4, Math.min(tooltipData.x - TOOLTIP_WIDTH / 2, containerW - TOOLTIP_WIDTH - 4));

        return {
            ...tooltipData,
            change,
            isPositive,
            dateStr,
            timeStr,
            clampedLeft,
        };
    }, [tooltipData, getChangeInfo]);

    // 初始化圖表實例
    useEffect(() => {
        const el = containerRef.current;
        if (!el) return;

        const initH = fillHeight ? Math.max(220, el.clientHeight || 280) : height;
        const chart = createChart(el, {
            width: el.clientWidth || 320,
            height: initH,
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
                scaleMargins: { top: 0.20, bottom: 0.20 },
            },
            timeScale: {
                borderVisible: false,
                timeVisible: true,
                secondsVisible: false,
                minBarSpacing: 0.001,
                fixLeftEdge: true,
                fixRightEdge: true,
                tickMarkFormatter: (timestamp, tickMarkType) => {
                    const date = new Date(timestamp * 1000);
                    if (tickMarkType <= 2) {
                        return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
                    }
                    return date.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', hour12: false });
                },
            },
            localization: {
                timeFormatter: (timestamp) => {
                    const date = new Date(timestamp * 1000);
                    return date.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', hour12: false });
                },
            },
            crosshair: {
                mode: CrosshairMode.Normal,
                vertLine: {
                    visible: true,
                    labelVisible: false,
                    style: LineStyle.Solid,
                    color: darkMode ? 'rgba(255,255,255,0.22)' : 'rgba(0,0,0,0.22)',
                },
                horzLine: { visible: false, labelVisible: false },
            },
            handleScroll: false,
            handleScale: false,
        });

        const series = chart.addSeries(BaselineSeries, {
            baseValue: { type: 'price', price: 0 },
            topLineColor: quoteHex.up,
            topFillColor1: `${quoteHex.up}42`,
            topFillColor2: `${quoteHex.up}06`,
            bottomLineColor: quoteHex.down,
            bottomFillColor1: `${quoteHex.down}06`,
            bottomFillColor2: `${quoteHex.down}42`,
            lineWidth: 2,
            priceLineVisible: false,
            lastValueVisible: false,
            crosshairMarkerVisible: false,
        });

        chartRef.current = chart;
        seriesRef.current = series;
        markersPluginRef.current = createSeriesMarkers(series, []);
        priceLinesRef.current = [];

        chart.subscribeCrosshairMove((param) => {
            if (
                !param.point ||
                !param.time ||
                param.point.x < 0 ||
                param.point.x > el.clientWidth ||
                param.point.y < 0 ||
                param.point.y > el.clientHeight
            ) {
                setTooltipData(null);
                return;
            }
            const pt = param.seriesData.get(series);
            if (!pt || pt.value === undefined) {
                setTooltipData(null);
                return;
            }
            const x = chart.timeScale().timeToCoordinate(param.time);
            const y = series.priceToCoordinate(pt.value);
            if (x === null || y === null) {
                setTooltipData(null);
                return;
            }
            setTooltipData({
                x,
                y,
                price: pt.value,
                time: param.time,
                containerWidth: el.clientWidth,
            });
        });

        const ro = new ResizeObserver((entries) => {
            for (const entry of entries) {
                const { width, height: h } = entry.contentRect;
                if (width > 0 && chartRef.current) {
                    chartRef.current.resize(width, fillHeight ? Math.max(200, h) : height);
                    chartRef.current.timeScale().fitContent();
                }
            }
        });
        ro.observe(el);

        return () => {
            ro.disconnect();
            chart.remove();
            chartRef.current = null;
            seriesRef.current = null;
            markersPluginRef.current = null;
            priceLinesRef.current = [];
        };
    }, [height, fillHeight, darkMode, quoteHex.up, quoteHex.down]);

    // 資料或基準線切換時立即清除殘留的觸控 Tooltip
    useEffect(() => {
        setTooltipData(null);
    }, [data, baseline]);

    // 更新數據、高低點標記與價位線
    useEffect(() => {
        const series = seriesRef.current;
        const chart = chartRef.current;
        if (!series || !chart) return;

        // 清除舊價位線
        priceLinesRef.current.forEach((pl) => {
            try { series.removePriceLine(pl); } catch { /* ignore */ }
        });
        priceLinesRef.current = [];

        if (!data?.length) {
            series.setData([]);
            markersPluginRef.current?.setMarkers([]);
            return;
        }

        const basePrice = baseline ?? data[0].value;
        series.applyOptions({
            baseValue: { type: 'price', price: basePrice },
        });
        series.setData(data);

        let minVal = Infinity;
        let maxVal = -Infinity;
        let minTime = null;
        let maxTime = null;
        data.forEach((d) => {
            if (d.value < minVal) { minVal = d.value; minTime = d.time; }
            if (d.value > maxVal) { maxVal = d.value; maxTime = d.time; }
        });

        const markers = [];
        if (maxTime !== null) {
            markers.push({
                time: maxTime,
                position: 'aboveBar',
                color: quoteHex.up,
                shape: 'arrowDown',
                text: '最高',
                size: 0.6,
            });
        }
        if (minTime !== null) {
            markers.push({
                time: minTime,
                position: 'belowBar',
                color: quoteHex.down,
                shape: 'arrowUp',
                text: '最低',
                size: 0.6,
            });
        }
        markers.sort((a, b) => a.time - b.time);
        markersPluginRef.current?.setMarkers(markers);

        priceLinesRef.current.push(
            series.createPriceLine({
                price: basePrice,
                color: darkMode ? 'rgba(156,163,175,0.38)' : 'rgba(107,114,128,0.38)',
                lineWidth: 1,
                lineStyle: LineStyle.Dotted,
                axisLabelVisible: false,
            })
        );
        if (maxVal > -Infinity) {
            priceLinesRef.current.push(
                series.createPriceLine({
                    price: maxVal,
                    color: quoteHex.up,
                    lineWidth: 1,
                    lineStyle: LineStyle.Dashed,
                    axisLabelVisible: true,
                    title: '',
                })
            );
        }
        if (minVal < Infinity) {
            priceLinesRef.current.push(
                series.createPriceLine({
                    price: minVal,
                    color: quoteHex.down,
                    lineWidth: 1,
                    lineStyle: LineStyle.Dashed,
                    axisLabelVisible: true,
                    title: '',
                })
            );
        }
        const lastData = data[data.length - 1];
        if (lastData) {
            priceLinesRef.current.push(
                series.createPriceLine({
                    price: lastData.value,
                    color: '#9CA3AF',
                    lineWidth: 1,
                    lineStyle: LineStyle.Dashed,
                    axisLabelVisible: true,
                    title: '',
                })
            );
        }

        chart.timeScale().fitContent();
    }, [data, baseline, darkMode, quoteHex.up, quoteHex.down]);

    return (
        <div className={`relative w-full ${fillHeight ? 'h-full min-h-[240px]' : ''}`}>
            {loading && (
                <div className="absolute inset-0 flex items-center justify-center bg-white/75 dark:bg-[#0B0F16]/75 z-30 rounded-xl">
                    <div className="animate-spin rounded-full h-7 w-7 border-b-2 border-blue-500" />
                </div>
            )}
            {!loading && (!data || data.length === 0) && (
                <div className="absolute inset-0 flex items-center justify-center text-gray-400 dark:text-gray-500 z-10 text-xs">
                    暫無走勢數據
                </div>
            )}
            <div ref={containerRef} style={fillHeight ? undefined : { height }} className="w-full h-full cursor-crosshair" />

            {tooltipContent && (
                <>
                    <div
                        className="absolute w-3 h-3 bg-white rounded-full shadow-[0_0_10px_rgba(255,255,255,0.85)] border-2 border-blue-500 z-20 pointer-events-none"
                        style={{
                            left: tooltipContent.x,
                            top: tooltipContent.y,
                            transform: 'translate(-50%, -50%)',
                        }}
                    />
                    {/* iOS Safari/WebKit 會對 backdrop-filter 合成層快取而跳過等寬純文字節點重繪，改用實色高不透明度背景並保留 key={tooltipContent.time}（v1.6.2 bfb5724）強制重建 DOM */}
                    <div
                        key={tooltipContent.time}
                        className="absolute top-2 z-30 pointer-events-none px-3 py-1.5 rounded-xl shadow-xl bg-white/95 dark:bg-gray-800/95 border border-gray-200 dark:border-gray-700 flex flex-col items-center"
                        style={{ left: `${tooltipContent.clampedLeft}px`, width: '124px' }}
                    >
                        <div className="text-[10px] text-gray-500 dark:text-gray-400 font-mono-num leading-tight">
                            {tooltipContent.dateStr} <span className="opacity-75">{tooltipContent.timeStr}</span>
                        </div>
                        <div className="text-base font-bold text-gray-900 dark:text-white font-mono-num leading-tight mt-0.5">
                            {tooltipContent.price?.toFixed(2)}
                        </div>
                        <div className={`text-[11px] font-bold font-mono-num ${tooltipContent.isPositive ? 'text-quote-up' : 'text-quote-down'}`}>
                            {formatPercent(tooltipContent.change)}
                        </div>
                    </div>
                </>
            )}
        </div>
    );
};

/**
 * 圖表週期切換器：每個按鈕同時顯示週期與該區間漲跌幅
 */
export const ChartRangeSwitcher = ({ selectedRange, onRangeChange, rangeData, className = '' }) => (
    <div className={className || 'grid grid-cols-3 sm:grid-cols-6 gap-1.5'}>
        {CHART_RANGES.map((r) => {
            const isActive = selectedRange === r;
            const chg = rangeData?.[r]?.change;
            const hasChg = chg !== undefined && chg !== null && !isNaN(chg);
            const chgColor = !hasChg
                ? 'text-gray-400 dark:text-gray-500'
                : chg > 0
                    ? 'text-quote-up'
                    : chg < 0
                        ? 'text-quote-down'
                        : 'text-quote-neutral';

            return (
                <button
                    key={r}
                    type="button"
                    aria-pressed={isActive}
                    onClick={() => onRangeChange(r)}
                    className={`py-1.5 px-2 rounded-xl text-center transition-all leading-tight border ${isActive
                        ? 'bg-white dark:bg-[#1A2333] border-blue-500 dark:border-blue-400 ring-1 ring-blue-500/35 dark:ring-blue-400/40 shadow-sm'
                        : 'bg-gray-100/75 dark:bg-white/[0.03] border-gray-200/75 dark:border-white/[0.07] hover:bg-gray-200/60 dark:hover:bg-white/[0.07]'
                        }`}
                >
                    <div className={`text-[11px] ${isActive ? 'text-blue-600 dark:text-blue-400 font-bold' : 'text-gray-500 dark:text-gray-400 font-semibold'}`}>
                        {r}
                    </div>
                    <div className={`text-[11px] font-mono-num font-bold mt-0.5 ${chgColor}`}>
                        {hasChg ? formatPercent(chg) : '-'}
                    </div>
                </button>
            );
        })}
    </div>
);
