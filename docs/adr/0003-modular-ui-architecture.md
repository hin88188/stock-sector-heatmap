# Refactor Monolithic App into Modular Responsive Hybrid Architecture

The previous `src/App.jsx` had grown into a 4,444-line single-file monolith coupling mobile-first three-tier bottom navigation to desktop screens, which constrained multi-panel desktop productivity and made UI iteration brittle. After prototyping four structural UI variants (`A`–`D` archived on branch `prototype/ui-redesign-variants`), we selected **Variant D (Pulse Hybrid)** and refactored the application into modular pure-logic utilities (`src/utils/`) and presentation/data-fetching components (`src/components/`) while keeping `src/App.jsx` as a thin state and API orchestrator.

## Status
Accepted

## Considered Options
- **Keep Single-File `App.jsx` and Patch CSS Responsively**: Fast short-term, but leaves data math, API parsing, charts, modals, and layout tightly interleaved in one >200 KB file and preserves the mobile-only 3-layer bottom bar on desktop.
- **Full State-Management Library Migration (Zustand / Redux) + Router**: Unnecessary overhead for a single-page market dashboard with straightforward top-level preferences and cached fetch flows.
- **Modular `src/utils/` + `src/components/` with Variant D Responsive Shell**: Chosen. Separates pure domain calculations (`marketMath.js`, covered by `node:test` unit tests) and API parsers (`api.js`) from focused React components while keeping React hooks in `App.jsx` with zero new runtime dependencies.

## Consequences
- **Responsive Layout Split**: Desktop (`lg:`+) uses a left navigation rail, top command bar, full-width collapsible pulse cards (Top 3 Leaders/Laggards, Fear & Greed dial, 9-bucket Breadth histogram), and an adaptive sector constituents panel (docked side-by-side at `≥1440px`, slide-over drawer at `1024–1439px` to prevent card/table squishing). Mobile (`<1024px`) uses a compact top header and a 2-layer bottom dock (`Time Range` strip + 3-tab main navigation).
- **Scale & Data Parity**: `TurnoverTable` uses HTML table virtual scrolling with 3-state sorting (including `IND_IDX.PRICE === 0` handling, nulls-last, positive-first P/E ascending, and fixed original turnover rank `#`) plus 52-week visible-range batch prefetching; `SectorHeatmap` defaults to the top 24 sectors by market cap with a toggle for all sectors; `StockDetailModal` and `FearGreedModal` preserve full `lightweight-charts` v5 features and real API endpoints.
- **Domain Terminology**: Core concepts (`Time Range` vs `Chart Range`, `Index Percentile`, `P/E (TTM)` vs upstream `pb_ttm` parameter naming) are documented in `GLOSSARY.md`.
