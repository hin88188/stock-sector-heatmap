# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## 專案概覽

Stock Sector Heatmap（行業板塊）— React SPA，視覺化美股（900 檔）/港股（300 檔）流動性排行、板塊輪動與市場情緒指標。採用 React 19 + Vite 8 + Tailwind CSS v4 + TradingView Lightweight Charts 5，並透過 Cloudflare Workers + Static Assets（`worker/index.js`、`wrangler.jsonc`）託管靜態資源與 API 反向代理。

## 開發指令

```bash
npm run dev             # 啟動開發伺服器 http://localhost:5173（Vite proxy 自動轉發 API）
npm run build           # 正式建置 → dist/（標準切分帶 hash 的靜態資源）
npm run preview         # 本地預覽正式建置結果
npm run preview:worker  # 建置並以 Wrangler 在本地模擬 Cloudflare Worker
npm test                # 執行 22 項單元測試（worker / marketMath / api）
npm run check           # 執行測試與正式建置
```

專案無額外 lint/format 設定；單元測試涵蓋 `worker/index.test.js`、`src/utils/marketMath.test.js` 與 `src/utils/api.test.js`（使用 Node 內建 `node:test`）。

## 架構

**模組化 UI 與純函式分層設計**（決策紀錄見 `docs/adr/0003-modular-ui-architecture.md`，領域詞彙見 `GLOSSARY.md`）：
- `src/App.jsx`：頂層狀態編排、3 段式響應式基準字級（`14.4px` 手機 / `16px` 小筆電 / `17.6px` 桌面）、`localStorage` 偏好持久化、競態守衛（`fetchIdRef` / `fetchOtherMarketIdRef`）、52 週可視區域批次預載。
- `src/utils/`：
  - `constants.js`：`MARKETS`（US limit 900 / HK limit 300）、`RANK_API_PAGE_SIZE = 300`、`buildMarketRankPath`、`TIME_RANGES`、`IND_IDX`、`CHART_APIS`、`FG_RANGES`。
  - `api.js`：`fetchMarketStocks`（美股 3 頁並行分頁抓取與跨頁去重）、`parseChartData`、`parseDetailData`、`parseFearGreedCSV`、`fetchFearGreedData` 與快取讀寫工具。
  - `marketMath.js`：`computeProcessedSectors`、`computeBreadthStats`、`computeTreemapLayout`、`sortStocksList`（3 態排序）、`searchStocksList`（分級相關度搜尋）、`formatDisplaySymbol`（港股 5 位數補零純顯示）。
- `src/components/`：`PulseCards`、`TurnoverTable`、`SectorMatrix`、`SectorHeatmap`、`SectorPanel`、`StockDetailModal`、`StockChart`、`FearGreedModal`、`MarketBreadthModal`、`SearchModal`、`SettingsPopover`、`Widgets`、`Icons`。

**API 代理架構：**
- 開發環境：Vite `server.proxy`（`vite.config.js`）將 `/api/lbkrs`、`/api/feargreed` 轉發至對應 API。
- 正式環境：Cloudflare Worker（`worker/index.js`、`wrangler.jsonc`）處理 `/api/*` 反向代理，其餘靜態資源由 `ASSETS` binding 提供。
- 安全與快取：Worker 強制 `GET`、同源驗證（`Sec-Fetch-Site` / `Origin` / `Referer`）與 6 條精確路徑白名單；`/api/lbkrs` 不快取，`/api/feargreed` 邊緣快取 1 小時。
- **重要**：代理不可轉發 `Accept-Language` header，否則 lbkrs.com API 會以此覆蓋 `locale` 參數。

**資料流：**
1. `fetchMarketStocks(market, language)` 透過 `/api/lbkrs/` 並行分頁呼叫市場 API（上游單次上限 300 筆；美股 `offset=0/300/600` 合併去重至最多 900 檔，港股單次 300 檔）。
2. 回應快取於 `localStorage`，TTL 5 分鐘（key: `stockdata_<market>_<language>_<limit>`）。
3. `processedSectors` 依產業分群並計算市值加權平均漲跌幅。
4. 主要市場載入後延遲 3 秒預載另一市場資料；開啟搜尋框時若尚未載入則立即預載。

## 重要常數與慣例

- `IND_IDX.PB`：上游參數名為 `pb_ttm`，實際回傳 **P/E (TTM)**，UI 統一顯示 `PE`。
- `LANGUAGES`：`zh-HK`（預設）、`zh-CN`、`en` — 控制 API 資料語言。
- 程式碼註解與 UI 文字使用繁體中文；版本更新同步修改 `package.json`、`package-lock.json`、`CHANGELOG.md`、`README.md` 與相關指引文件。
- 52 週圓環功能：可視區域偵測、批次預載（每批 10 筆、間隔 50ms）、`localStorage` 快取（24 小時 TTL）、失敗重試機制。
- `agentation` 開發工具僅在 dev 模式載入（見 `src/main.jsx`）。
