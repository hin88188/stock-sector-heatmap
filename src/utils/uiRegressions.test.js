import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const readComponent = (relPath) => fs.readFileSync(path.join(rootDir, relPath), 'utf8');

test('StockChart tooltip guards against iOS Safari WebKit stale repaint and clears on data change', () => {
    const src = readComponent('src/components/StockChart.jsx');
    assert.match(src, /key=\{tooltipContent\.time\}/);
    assert.match(src, /useEffect\(\(\)\s*=>\s*\{\s*setTooltipData\(null\);\s*\},\s*\[data,\s*baseline\]\)/);

    const tooltipStart = src.indexOf('key={tooltipContent.time}');
    assert.notEqual(tooltipStart, -1);
    const tooltipTag = src.slice(tooltipStart, src.indexOf('>', tooltipStart));
    assert.equal(/backdrop-blur/.test(tooltipTag), false, 'Tooltip box must not use backdrop-blur-* on iOS Safari');
});

test('FearGreedModal clears hoveredPoint on fgRange switch, avoids recreating chart, and uses a single LineSeries', () => {
    const src = readComponent('src/components/FearGreedModal.jsx');
    assert.match(src, /useEffect\(\(\)\s*=>\s*\{\s*setHoveredPoint\(null\);\s*\},\s*\[fgRange\]\)/);
    assert.match(src, /\},\s*\[darkMode\]\);/);
    assert.equal(/\[darkMode,\s*onHoverPoint,\s*computeOverlays\]/.test(src), false);
    assert.equal(/removeSeries\(/.test(src), false, 'FearGreedHistoryChart must use a single persistent LineSeries');
    assert.equal(/segments\.forEach/.test(src), false, 'FearGreedHistoryChart must not split into per-segment series');
    assert.match(src, /lastCrosshairColorRef\.current\s*!==\s*nextColor/);
    assert.match(src, /cutoffStr/);
    assert.equal(/data\.filter\(\(d\)\s*=>\s*new Date/.test(src), false, 'rangeItems must filter by ISO date string');
});

test('Main views (TurnoverTable, SectorMatrix, SectorHeatmap) are memoized', () => {
    assert.match(readComponent('src/components/TurnoverTable.jsx'), /export const TurnoverTable = memo\(/);
    assert.match(readComponent('src/components/SectorMatrix.jsx'), /export const SectorMatrix = memo\(/);
    assert.match(readComponent('src/components/SectorHeatmap.jsx'), /export const SectorHeatmap = memo\(/);
});

test('TurnoverTable uses split-axis 1D scrolling, GPU header transform, compact flex-1 left pane, hoists SortHead, keeps opaque dark header hover, and non-pulsing flat 52W', () => {
    const hookSrc = readComponent('src/hooks/useTableScrollLock.js');
    assert.match(hookSrc, /translate3d\(/);
    assert.equal(/onHeaderScrollX/.test(hookSrc), false, 'Header sync must be unidirectional to avoid iOS Safari ping-pong jitter');

    const src = readComponent('src/components/TurnoverTable.jsx');
    const sortHeadIdx = src.indexOf('const SortHead =');
    const turnoverIdx = src.indexOf('export const TurnoverTable =');
    assert.ok(sortHeadIdx !== -1 && turnoverIdx !== -1 && sortHeadIdx < turnoverIdx, 'SortHead must be declared at module scope');
    assert.match(src, /useSplitTableScroll\(/);
    assert.match(src, /headerTrackRef/);
    assert.match(src, /will-change-transform/);
    assert.match(src, /overscroll-x-none/);
    assert.match(src, /isCompactLayout\s*\?\s*'flex-1 min-w-0'/);
    assert.match(src, /overflow-y-auto\s+overflow-x-hidden/);
    assert.match(src, /overflow-x-auto\s+overflow-y-hidden/);
    assert.equal(/\boverflow-auto\b/.test(src), false, 'TurnoverTable must not use a 2D overflow-auto scroll container');
    assert.match(src, /rankColWidth\s*=\s*Math\.max\(40/);
    const headerSlice = src.slice(sortHeadIdx, src.indexOf('左側固定欄') === -1 ? src.indexOf('主體：左固定欄') : src.indexOf('主體：左固定欄'));
    assert.equal(/dark:hover:bg-white\//.test(headerSlice), false, 'Header hover must stay opaque in dark mode');
    assert.equal(/dark:bg-amber-900\/35/.test(src), false, 'Highlighted row must stay opaque in dark mode');
    assert.match(src, /cached52\.yearHigh\s*!==\s*cached52\.yearLow[\s\S]*?:\s*0/);
});

test('SectorMatrix uses split-axis 1D scrolling, GPU header transform, and opaque sticky/selected cells', () => {
    const src = readComponent('src/components/SectorMatrix.jsx');
    assert.match(src, /useSplitTableScroll\(/);
    assert.match(src, /headerTrackRef/);
    assert.match(src, /will-change-transform/);
    assert.match(src, /overscroll-x-none/);
    assert.match(src, /overflow-y-auto\s+overflow-x-hidden/);
    assert.match(src, /overflow-x-auto\s+overflow-y-hidden/);
    assert.equal(/\boverflow-auto\b/.test(src), false, 'SectorMatrix must not use a 2D overflow-auto scroll container');
    assert.match(src, /bg-blue-50\s+dark:bg-\[#172338\]/);
});

test('SettingsPopover isolates sizing and typography in px from root fontSizePercent scaling', () => {
    const src = readComponent('src/components/SettingsPopover.jsx');
    for (const remClass of ['w-72', 'text-xs', 'text-sm', 'px-4', 'py-3', 'w-9', 'h-8']) {
        assert.equal(new RegExp(`\\b${remClass}\\b`).test(src), false, `SettingsPopover must not use rem-scaled ${remClass}`);
    }
});

test('Icons marks every decorative svg with aria-hidden and SearchModal syncs hover index', () => {
    const iconsSrc = readComponent('src/components/Icons.jsx');
    const svgTags = iconsSrc.match(/<svg\b[^>]*>/g) || [];
    assert.ok(svgTags.length >= 17);
    for (const tag of svgTags) {
        assert.match(tag, /aria-hidden="true"/);
    }

    const searchSrc = readComponent('src/components/SearchModal.jsx');
    assert.match(searchSrc, /onMouseEnter=\{\(\)\s*=>\s*setActiveIdx\(idx\)\}/);
});
