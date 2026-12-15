# Split-Axis 1D Nested Scrolling for Financial Data Tables

Single 2D `overflow: auto` `<table>` containers cannot enforce strict single-axis touch locking on iOS Safari because WebKit's `UIScrollView` GPU compositor pans both X and Y axes simultaneously before JavaScript `scroll`/`touchmove` handlers can clamp the orthogonal axis back. Both `TurnoverTable` and `SectorMatrix` are therefore structured as split-axis nested 1D scrollers—an outer vertical-only scroller (`overflow-y-auto overflow-x-hidden`) wrapping a fixed left identifier pane and an inner horizontal-only scroller (`overflow-x-auto overflow-y-hidden`) whose clamped `scrollLeft` unidirectionally drives an `overflow-hidden` header track via GPU `translate3d(-clampedLeft, 0, 0)` in `useSplitTableScroll`.

## Status
Accepted

## Considered Options
- **Single 2D `overflow: auto` `<table>` with JS Orthogonal Clamping (`scrollLeft`/`scrollTop` reset)**: Rejected. Even with `touchmove` axis detection, native GPU-composited momentum in a 2D `UIScrollView` drifts diagonally on iOS Safari while JS post-scroll resets lag behind compositor frames.
- **Outer 1D-Y Scroller + JS-Driven Horizontal `preventDefault()` Drag & Momentum**: Rejected. Reimplementing horizontal touch inertia and desktop trackpad panning in JS degrades native 120Hz iOS responsiveness and adds gesture-arbitration fragility.
- **Split-Axis 1D-Y Outer + Bidirectionally Synced `scrollLeft` Header Scroller**: Rejected. Listening to `scroll` on both an `overflow-x: auto` header and body scroller creates a ping-pong feedback loop on iOS Safari's asynchronous 120Hz compositor, causing visible header jitter.
- **Split-Axis 1D-Y Outer + Fixed Left Pane + 1D-X Inner Scroller with Unidirectional GPU `translate3d` Header**: Chosen. WebKit's native nested-1D `UIScrollView` arbitration locks each gesture to strictly one axis at touch start, preserves native 120Hz momentum on both axes, eliminates header ping-pong jitter and `position: sticky` horizontal bleed-through/border glitches, and keeps 1D boundary rubber-band prevention via `useSplitTableScroll`.

## Consequences
- **No Horizontal Swipe from Left Fixed Pane or Top Header**: Touching the fixed left identifier column (`#` + stock name or sector name) scrolls vertically only, and the top right header (`overflow-hidden`) focuses on tap-to-sort; horizontal panning starts on the right metrics area, with a `data-scrolled-x="true"` shadow indicating horizontal offset.
- **Compact Mobile Layout Balance**: When `mobileCompactTable` is active on narrow viewports (`<640px`), the right 2 columns (`現價` and `漲跌`) use compact fixed pixel widths while the left stock-name pane expands with `flex-1 min-w-0` to eliminate dead whitespace.
- **Synchronized Row Heights & Header Viewport**: Left and right panes render outside a single `<table>` using synchronized fixed pixel row heights (`rowHeight` in `TurnoverTable`, `42px` in `SectorMatrix`) and matching CSS grid tracks inside the sticky top header row so desktop scrollbars do not misalign columns.
- **Regression Guards**: `src/utils/uiRegressions.test.js` enforces unidirectional `translate3d` sync (banning bidirectional `onHeaderScrollX`), forbids 2D `overflow-auto` containers, and verifies compact mobile width allocation; `src/utils/tableScrollLock.test.js` covers the 1D boundary-bounce predicates.
