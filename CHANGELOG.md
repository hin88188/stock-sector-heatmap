# 更新日誌 (Changelog)

本文件記錄所有版本的更新內容。格式基於 [Keep a Changelog](https://keepachangelog.com/zh-TW/1.0.0/)。

## [v1.9.3] - 2026-12-16

### 變更
- 🏗️ **正規化個股資料擷取接縫並封裝 `IND_IDX`**：在 `src/utils/api.js` 新增 `normalizeStock` 並於 `fetchMarketStocks` 一次將上游 `lbkrs` 位置陣列轉為標準個股物件（將 `pb_ttm` 對應為 `peTtm`、`'-'`／缺值正規化為 `null`、保留 `0`、預先格式化港股 5 位數補零 `displaySymbol`），把 `LBKRS_IND_IDX` 封裝於模組內部並移除公開的 `IND_IDX`。
- 🧭 **語意化 `TIME_RANGES`、排序鍵與 `v2` 快取升級**：`TIME_RANGES`（保持既有陣列順序相容 `localStorage` 索引）與 `TurnoverTable` 排序鍵全面改用語意鍵（`'1D'–'YTD'` 與 `'price'`、`'peTtm'`、`'turnover'` 等），`getCacheKey` 升級為 `stockdata_v2_<market>_<lang>_<limit>` 以自動淘汰舊版原始陣列快取。
- 🧩 **單一市場快照（Market Snapshot）深模組**：於 `src/utils/marketMath.js` 新增 `buildMarketSnapshot`，一次產出板塊排行 `sectors`、查表 `sectorByName`、`maxAbsSectorChange`、9 級距 `breadth` 與成交額基準排名 `turnoverRankMap`；移除 `App.jsx` 重複的板塊映射表，並精簡 `TurnoverTable` 與 `StockDetailModal` 介面。
- 🧪 **領域詞彙、測試遷移與文件同步**：於 `GLOSSARY.md` 新增 **Market Snapshot** 並補齊 **52-Week Range** 夾限與平盤規則；更新 `api.test.js` 與 `marketMath.test.js`（單元測試擴充至 41 項）直接驗證正規化接縫、市場快照與 52 週計算，移除 `uiRegressions.test.js` 的 52 週公式原始碼正則檢查，並同步更新 `AGENTS.md`、`CLAUDE.md`、`README.md` 與 `CHANGELOG.md`。

### 修復
- 🎯 **統一全站 4 處 52 週區間計算**：抽離共用 `compute52WeekPosition`，讓 `TurnoverTable`、`SectorPanel`、`StockDetailModal` 與 `WeekRange52Gauge` 一致套用 `0–100` 夾限與平盤 `yearHigh === yearLow` 回傳 `0`。
- 🏷️ **修正 `SectorHeatmap` 港股代碼補零顯示**：板塊熱力圖領漲個股標籤改用標準 `displaySymbol`，修復港股 5 位數代碼未補零問題。

## [v1.9.2] - 2026-12-16

### 修復
- 📱 **修復 iOS Safari 走勢圖 Tooltip 數值不重繪與殘留狀態**：移除 `StockChart` 浮動 Tooltip 容器的 `backdrop-blur-md` 改用實色高不透明度背景（`bg-white/95 dark:bg-gray-800/95`）並還原 `key={tooltipContent.time}` 雙重防護，根除 WebKit 合成層快取導致不同日期顯示同一價格的問題；切換標的／週期時同步清空 `tooltipData`，`FearGreedModal` 切換區間同步清除 `hoveredPoint`。
- 🛟 **修復 `v1.9.0` 模組化重構遺失的多項歷史回歸**：
  - `SettingsPopover` 全面改回固定 `px` 尺寸與字級（含最大高度與內捲動），隔離根元素 `fontSizePercent`（`50%–200%`）縮放造成的裁切與溢位。
  - 切換至未快取市場／語言時先清空舊 `rawData`，確保載入骨架與失敗重試彈窗正常顯示；`resetAllSettings` 同步清除 `weekRange52FailedRef` 並重觸發可視區域 52 週預載；`yearHigh === yearLow` 時顯示 `0%` 圓環不再永久閃爍。
  - 表格表頭、高亮列與選取列於暗黑模式改採實色背景，並維持 `#` 欄固定 px 寬度（`≥ 40px`）避免縮小字級時與股票名稱重疊。
  - 補回 `Icons` 裝飾性 SVG 的 `aria-hidden="true"`、互動按鈕 `focus-visible:ring-2` 外框、`SearchModal` 滑鼠懸停同步選中、`App` 刷新鈕 `hover:rotate-180` 及 `StockDetailModal` 手機滾動錨點閾值下調至 `0.15`。

### 效能
- ⚡ **恐貪指數圖表區間切換降為毫秒級**：`FearGreedHistoryChart` 改用單一常駐 `LineSeries` 搭配 Lightweight Charts v5 原生逐點 `LineData.color`（消除多段 `addSeries`/`removeSeries` 在 `近2年`／`全部` 引發的 $O(K^2)$ 時間軸重算卡頓，並避免切換區間整張重建圖表），`rangeItems` 改以 ISO 字串比較、`subscribeCrosshairMove` 加入顏色快取節流。
- 🧠 **主視圖記憶化與表格標題抽離**：`TurnoverTable`、`SectorMatrix` 與 `SectorHeatmap` 包裝 `React.memo`，並將 `SortHead` 移出 `TurnoverTable` 元件外避免虛擬滾動每幀重建欄位標題。

### 變更
- 🧭 **表格重構為分軸 1D 巢狀原生滾動與單向 GPU 表頭同步**：`TurnoverTable` 與 `SectorMatrix` 放棄單一 2D `overflow-auto` 表格，改採外層純 Y（`overflow-y-auto overflow-x-hidden`）＋左固定欄＋內層右側純 X（`overflow-x-auto overflow-y-hidden`），由 `useSplitTableScroll` 單向透過 `translate3d` 驅動 `overflow-hidden` 表頭並附帶 1D 邊界防回彈，徹底解決 iOS Safari 斜滑雙向漂移與表頭抖動（決策詳見 `docs/adr/0005-split-axis-table-scrolling.md`）。
- 📐 **手機端成交排行預設「精簡看價」並優化欄寬比例**：`mobileCompactTable` 預設與重置值改為 `true`，精簡模式下右側 `現價`＋`漲跌` 採緊湊固定寬度、左側「股票標的」以 `flex-1 min-w-0` 吃滿剩餘空間。
- 🧪 **新增 UI 防回歸測試與文件同步**：新增 `src/utils/uiRegressions.test.js`（單元測試擴充至 40 項），同步更新 `AGENTS.md`、`CLAUDE.md`、`README.md` 與 `CHANGELOG.md`。

## [v1.9.1] - 2026-12-15

### 新增
- 📅 **恐貪指數擴充「近6月」與「近2年」區間**：`FearGreedModal` 時間區間按鈕擴充為 `近1月 / 近6月 / 近1年 / 近2年 / 全部`（5 欄響應式排列），並將使用者選擇持久化於 `localStorage`（`fgRange`，於「重設全部設定」同步還原為 `近1年`）。
- 📱 **手機端 Bottom Sheet 跟手下拉收起手勢**：抽離共用 `useBottomSheetDismiss` Hook 與純函式判斷模組（`src/utils/bottomSheet.js`），套用至 `StockDetailModal`（含手機端「同板塊」覆蓋清單）與 `SectorPanel`；擴大頂部橫條觸控熱區與按壓視覺回饋，內容區在 `scrollTop <= 1` 且垂直下拉位移達水平 `1.3` 倍時才接管為下拉關閉（保護 `lightweight-charts` 橫向查價）。
- 🔒 **手機端 2D 表格單軸鎖定與 iOS Safari 邊界防回彈**：抽離共用 `useTableScrollLock` Hook 與純函式判斷模組（`src/utils/tableScrollLock.js`），套用至 `SectorMatrix`（熱力矩陣）與 `TurnoverTable`（成交排行），於起手鎖定單軸並阻斷四向邊界外拉造成的橡皮筋露白。
- 🧪 **擴充單元測試套件（33 項測試）與文件紀錄**：新增 `src/utils/bottomSheet.test.js`、`src/utils/tableScrollLock.test.js` 並補齊 `api.test.js` / `worker/index.test.js` 恐貪解析與邊緣代理案例；新增 `docs/adr/0004-fear-greed-next-data-primary-source.md`、將 `ADR-0001` 標記為 `Superseded by 0004`，並於 `GLOSSARY.md` 新增 **Sentiment Lookback Range** 與更新 **Historical Lookback Points**。

### 變更
- 🔄 **恐貪指數主來源切換至 `feargreedmeter.com` SSR `__NEXT_DATA__`**：
  - `worker/index.js` 將 `/api/feargreed` 改為抓取 `https://feargreedmeter.com/fear-and-greed-index`（無 Next.js `buildId` 失效風險），於 Cloudflare Edge 解析 `__NEXT_DATA__` 並輸出精簡 JSON（約 32 KB、維持 1 小時快取；若上游回傳異常 HTML 則回傳 `502` 且 `Cache-Control: no-store`），`vite.config.js` 同步改指 `feargreedmeter.com`。
  - 前端 `parseFearGreedPrimaryPayload` 同時相容邊緣精簡 JSON 與本地 SSR HTML，優先採用上游官方 `previous_close`、`one_week_ago`、`one_month_ago` 對照值，失敗時自動 fallback 至原 GitHub CSV（`FEAR_GREED_DIRECT_URL`），並將快取鍵升級為 `stockdata_feargreed_v2`。

### 修復
- 📐 **修正手機瀏覽器 `X` 關閉按鈕溢位裁切**：`index.html` 加入 `viewport-fit=cover`，全站彈窗與底部抽屜（`StockDetailModal`、`SectorPanel`、`FearGreedModal`、`MarketBreadthModal`、`SearchModal`）改用 `dvh` 動態視口與頂部安全留白（`pt-[max(env(safe-area-inset-top),16px)]`），並收緊個股彈窗手機版標題列排版，避免長位數報價或字級放大把 `X` 擠出視口。
- 🚫 **停用手機瀏覽器誤觸 Pull-to-Refresh**：`src/index.css` 對 `html, body` 同時套用 `overscroll-behavior: none` 與 `100dvh`，主滾動區與各彈窗內部容器補上 `overscroll-y-contain`，`PulseCards` 橫向滑動列補上 `overscroll-x-contain`。

## [v1.9.0] - 2026-12-15

### 新增
- 🎨 **Pulse Hybrid 現代化混合介面改版**：
  - 桌面端左側導覽軌道支援收合為迷你圖示窄欄（`PanelLeft` 開關取代原漸層徽章，狀態持久化於 `localStorage`），提供高對比藍／紫 `🇺🇸 美股 / 🇭🇰 港股` 切換膠囊與底部迷你脈搏摘要。
  - 手機端導入固定雙層操作列（`1D–YTD` 週期切換列 + `成交排行 / 熱力矩陣 / 熱力圖` 三頁導覽）與緊湊頂部工具列；頂部三張脈搏卡片可切換展開／收合（純圖示 `PanelTop` 開關），整合領漲／領跌前 3 強、恐懼與貪婪即時弧形儀表與市場寬度 9 級距迷你直方圖。
  - 新增自適應板塊成分股面板（`SectorPanel`：`≥1440px` 右側停靠、`1024–1439px` 右側抽屜、`<1024px` 底部抽屜），支援 6 週期格網直接切換全球時間範圍與美港股統一上名下碼展示。
- 📡 **美股 3 頁並行分頁擴充至 900 檔**：突破上游 `lbkrs` 單次 300 筆上限，新增 `buildMarketRankPath`、`fetchMarketStocks` 與 `mergeMarketRankPages`，美股並行抓取 `offset=0/300/600` 並依 `counter_id` 跨頁去重（港股維持 300 檔），快取鍵升級為 `stockdata_<market>_<lang>_<limit>` 自動失效舊版 300 檔快取。
- 🧪 **擴充單元測試套件（22 項測試）**：新增 `src/utils/marketMath.test.js` 與 `src/utils/api.test.js`，連同 `worker/index.test.js` 共覆蓋排序、市值加權、市場寬度、Treemap 佈局、分級搜尋、5 位數港股代碼格式化、3 頁分頁抓取與 Worker 代理驗證。
- 📝 **領域詞彙表與架構決策紀錄**：新增 `GLOSSARY.md`（整併原 `CONTEXT.md`）與 `docs/adr/0003-modular-ui-architecture.md`。

### 變更
- 🏗️ **前端模組化架構重構**：將原本約 4,444 行的單體 `src/App.jsx` 拆分為 13 個獨立 UI 元件（`src/components/*`）與 3 個工具模組（`src/utils/constants.js`、`api.js`、`marketMath.js`）。
- 📊 **成交排行互動與閱讀體驗升級**：
  - 預設依成交額高到低排列，全欄位標題支援 3 態循環排序（`降序 ▼ → 升序 ▲ → 預設 ▼`）並保留原始流動性排名 `#`。
  - 名稱與代碼採用兩端對齊（左粗體名稱、右等寬灰字代碼），並於全站（排行、搜尋、板塊面板、個股彈窗與 `formatCode`）統一將港股數字代碼純顯示補零為 5 位數（如 `00700`、`00005`、`02800`）。
- 📈 **三大彈窗視覺重構**：
  - **個股詳情彈窗**：31 項財務資訊改為圓角格狀方塊卡片（桌面 2–3 欄、手機平板 2–4 欄）；週期切換按鈕選中時改為藍框高亮並保留紅綠漲跌幅配色；手機端維持圖表、主要指標與 31 項資訊單頁連續滾動與錨點同步。
  - **恐懼與貪婪指數彈窗**：上半部改為 50/50 水平置中對稱（左 5 段彩虹弧形儀表、右昨／上週／上月列表），更新時間移至標題列，走勢圖採用純恐貪多色折線搭配 80–100 / 0–20 區間背景帶與指數百分位計算。
  - **漲跌分佈彈窗**：改為「上 9 級距細柱圖（千分位＋漲跌同色數字）→ 下左跌／中平／右漲 3 段斜切比例條」，全站同步統一「下跌 → 平盤 → 上漲」顯示順序。
- 🖥️ **桌面版 3 段式響應式基準字級**：`<1024px` 手機／平板維持 `14.4px` 不動，`1024–1279px` 筆電採用 `16px`，`≥1280px` 桌面採用 `17.6px`，並同步等比放大表格列高、Logo、52 週進度環與介面微字。

### 修復
- 🔍 **搜尋排序邏輯與輸入體驗修復**：新增分級相關度計分引擎 `searchStocksList`（完全匹配 `1000` > 名稱完全 `800` > 前綴 `600/450` > 包含 `300/200` > 板塊 `100`），解決高成交額子字串擠滿前 20 名導致單字母代碼（如 `T`、`C`）搜不到的問題；支援港股去前導零與 5 位數補零匹配、空白切換標籤對應顯示、開啟搜尋立即預載跨市場、中文輸入法組字 `Enter` 防誤選及清除鈕。
- 🧮 **數值邊界與圖表溢出修復**：修正現價 `0`（falsy）排序錯誤、`computeBreadthStats` 極小漲跌幅與 `total` 重複計算、`FearGreedHistoryChart` 畫布高度不匹配（`220` vs `200`）導致 X 軸壓到圖例，以及 `JetBrains Mono` 將 `<-7%` 連字為 `←7%` 的顯示問題（改為 `≤-7%` / `≥7%`）。

### 移除
- 🗑️ 移除已整併至 `GLOSSARY.md` 的舊 `CONTEXT.md`，並將本機 `.agents/` 加入 `.gitignore`。

## [v1.8.1] - 2026-12-14

### 變更
- ⬆️ **核心技術棧大版本升級**：
  - `react` / `react-dom` 升級至 `19.3.1`、`vite` 升級至 `8.4.3`（Rolldown 建置）、`@vitejs/plugin-react` 升級至 `6.3.1`、`agentation` 升級至 `3.1.2`、`tailwindcss` / `@tailwindcss/vite` 升級至 `4.3.5`。
  - `lightweight-charts` 升級至 `5.4.0`，並將 `src/App.jsx`（`StockChart`、`FearGreedChart`）遷移至 v5 具名匯入、`chart.addSeries(BaselineSeries / LineSeries, ...)` 與 `createSeriesMarkers` 外掛 API。
- 🔒 **鎖定 Wrangler 版本**：將 `wrangler`（`^4.173.1`）加入 `devDependencies`，`preview:worker` 改為直接執行本地 `wrangler dev`。

### 修復
- 🛡️ **修補 7 項開發依賴資安漏洞**：透過 `npm audit fix` 與工具鏈升級修補 `vite`、`postcss`、`source-map-js`、`nanoid`、`browserslist`、`baseline-browser-mapping`、`esbuild` 已知漏洞（`npm audit` 0 漏洞）。

### 移除
- 🧹 **清理未使用依賴與忽略目錄**：移除未使用的 `lucide-react` 與 `@playwright/test`，並於 `.gitignore` 新增忽略 `graphify-out/`。

## [v1.8.0] - 2026-12-13

### 變更
- ☁️ **託管與 API 反向代理遷移至 Cloudflare Workers + Static Assets**：
  - 正式環境從本機 Nginx Proxy Manager (NPM) 遷移至 Cloudflare Workers + Static Assets（`wrangler.jsonc`、`worker/index.js`），切斷本機 IP 暴露並實現 GitHub push 自動建置與部署。
  - 改用標準 Vite 切分帶 hash 靜態資源建置（移除 `vite-plugin-singlefile` 與 `base: './'`），提升瀏覽器快取與載入效率。

### 新增
- 🛡️ **Cloudflare Worker 邊緣代理與安全防護**（`worker/index.js`）：
  - 僅放行 `GET` 請求（其餘方法回傳 `405` + `Allow: GET`）。
  - 驗證同源請求標頭（`Sec-Fetch-Site`、`Origin`、`Referer`），阻擋跨站盜連與無標頭爬蟲（回傳 `403`）。
  - 限制僅轉發 6 條精確白名單 API 路徑，移除 `Accept-Language`、`Cookie`、`Authorization` 等敏感標頭，並於所有 Worker 回應加上 `X-Content-Type-Options: nosniff`。
  - `/api/lbkrs/*` 維持即時不快取（`Cache-Control: no-store`）；`/api/feargreed/*` 去除 query string 並對 `2xx` 回應啟用 1 小時邊緣快取（`cacheTtlByStatus` 對錯誤回應不快取）。
- 🧪 **Worker 單元測試與本機模擬**：新增 `worker/index.test.js`（`npm test`）與 `npm run preview:worker` 指令。
- 📝 **架構文件**：新增 `docs/adr/0002-cloudflare-workers-hosting.md`，並同步更新 `README.md`、`AGENTS.md`、`CLAUDE.md`。

### 移除
- 🗑️ 移除舊本機單檔部署產物與設定：`sector_heatmap.html`、`deploy.sh`、`.env.deploy.example`、`nginx/custom-locations.conf`。

## [v1.7.0] - 2026-09-19

### 修復
- 🐛 **修復 Fear & Greed 指數端點 404 故障**：
  - 根因：原本使用的 `feargreedmeter.com` Next.js 靜態資料端點因上游重新 Build 導致 `buildId` hash 變更而回傳 404。
  - 修正：資料來源遷移至 `whit3rabbit/fear-greed-data`（`datasets/cnn_fear_greed.csv`），由 GitHub Actions 每個美股交易日盤後自動抓取 CNN 官方資料更新。
  - 韌性：前端加入代理優先與直連 Fallback 容錯機制，即使正式環境尚未更新 Nginx 設定也能由用戶端直連 `raw.githubusercontent.com` 正常運作。
  - 去重與相容：前端自動去除盤後重複日期記錄並排序，並由時間序列動態回溯計算「昨日、上週、上月」比較值。
  - 文件：新增 `docs/adr/0001-fear-greed-datasource-migration.md` 與根目錄 `CONTEXT.md`。

## [v1.6.9] - 2026-06-10

### 變更
- 🏗️ **移除第三方 CORS Proxy 依賴，改用反向代理架構**：
  - 正式環境：透過 nginx-proxy-manager (NPM) Custom Locations 將 `/api/lbkrs`、`/api/feargreed` 反向代理至對應 API 伺服器。
  - 開發環境：透過 Vite `server.proxy` 內建代理功能，無需任何 CORS proxy。
  - 前端程式碼統一使用相對路徑 (`/api/lbkrs/...`)，不再依賴 `api.codetabs.com`，提升穩定性與回應速度。
  - `MARKETS` 常數從 `.url` (完整 URL) 改為 `.path` (相對路徑)。
  - 移除 `isDev` 環境判斷、`CORS_PROXY` 常數與 `encodeURIComponent` 編碼邏輯。
  - `CHART_APIS` 與 `DETAIL_API` 改為回傳相對路徑。
  - 新增 `API` 路由物件，統一管理 `/api/lbkrs` 與 `/api/feargreed` 路徑。

### 修復
- 🐛 **修復語言切換（繁/簡/Eng）功能失效**：
  - 根因：lbkrs.com API 以瀏覽器 `Accept-Language` header 覆蓋 `locale` query parameter，導致不管切換什麼語言都回傳繁體中文。
  - 修正：在 nginx proxy 與 Vite proxy 中清除 `Accept-Language` header，確保 API 僅依據 `locale` 參數回傳對應語言資料。

### 新增
- 📁 新增 `nginx/custom-locations.conf`：NPM Custom Locations 設定參考檔案，供部署時手動套用。

## [v1.6.8] - 2026-02-26

### 優化
- ⚡ **52 週進度指示器快取持久化**：
  - 將 `weekRange52Cache` 持久化至 `localStorage` (TTL 24小時)，頁面重整後進度條瞬間載入，免除重新發送請求的等待時間。
  - 將 `localStorage` 讀取邏輯改寫為 Lazy Initialization (延遲初始化) 模式，避免 React 每次重繪時重複解析 JSON 帶來的效能浪費。
  - 優化預載啟動延遲，從 500ms 縮短至 300ms，提升首屏載入反應速度。
  - 調整批次抓取參數 (Batch Size 提升至 10、Delay 縮短至 50ms)，進一步加快圓環批量渲染速度。
- 🎨 **載入回饋與失敗處理機制**：
  - **脈衝動畫提示**：資料尚未抓取完畢前，排名數字將顯示 `animate-pulse` 脈衝動畫，提供直觀的「載入中」體驗。
  - **自動重試機制**：新增 `weekRange52FailedRef` 追蹤機制，針對因網路波動而失敗的 API 請求自動重試 1 次，降低因載入異常卡住的機率。

### 新增
- 💾 **設定重置聯動**：在「重置所有設定」功能中，新增同步清除 52 週快取 (`weekRange52Cache`)，確保資料環境純淨。

## [v1.6.7] - 2026-02-26

### 新增
- ✨ **TurnoverList 52 週進度指示器**：
  - 在成交排行列表的排名欄位新增 SVG 圓環進度條。
  - **自動漸層顏色**：延續儀表板風格，紅色表低位、黃色中位、綠色高位，提供極佳的視覺判斷。
  - **響應式尺寸**：針對展開模式 (22px) 與收起模式 (30px) 自動調整大小。
- ⚡ **可視區域智慧預載 (Lazy Batch Fetching)**：
  - 實作可視區域偵測，僅針對目前螢幕顯示的股票分批（每批 3 個、間隔 200ms）抓取 52 週高低點數據。
  - 使用 `AbortController` 處理取消機制，有效降低捲動時的無效 API 請求與系統負載。

### 修復
- 🐛 **修復 React Hooks 順序報錯**：將 `useEffect` 移至 early return 之前，解決組件在無數據狀態切換時的崩潰問題。
- 🐛 **優化預載刷新邏輯**：補齊 `useEffect` 依賴項，確保市場切換或字型縮放時能精確重新偵測並更新可視區域。

## [v1.6.6] - 2026-02-26

### 新增
- ✨ **股票詳情頁新增「主要」指標 Tab**：
  - 在「圖表」與「資訊」之間新增熱門指標分頁，提供更直觀的關鍵數據概覽。
  - 支援 Tab 點擊平滑捲動 (Smooth Scroll) 與捲動時自動高亮同步。
- 📊 **52 週區間半圓儀表板卡片**：
  - 實作 SVG 動態儀表板，即時呈現目前價格在全年度高低點的相對位置。
  - **恐貪風格漸層色**：儀表板進度條隨百分比自動變色（低點紅色 → 中性黃色 → 高點綠色），輔助視覺判斷。
  - 置中顯示四捨五入整數百分比，底部標示準確的 52 週最高與最低價。
- 📱 **水平滑動指標容器 (KeyMetricsPanel)**：
  - 在直式 (Portrait) 與橫式 (Landscape) 模式下皆可查看，支援原生水平滑動手勢，為未來擴充更多指標卡片預留空間。

### 變更
- 🎨 **Landscape 佈局優化**：在橫屏模式下，將「主要指標」方塊置於左側資訊欄位上方，最大化利用桌面空間。

## [v1.6.5] - 2026-02-20

### 優化
- ⚡ **首頁載入效能大幅提升**：
  - 實作 `localStorage` 資料緩存機制（TTL 5 分鐘）：重新整理頁面時立即顯示上次資料，背景靜默更新最新數據，再次開啟幾乎無需等待。
  - 恐貪指數（F&G）緩存同步套用：F&G Widget 與主資料同步瞬間顯示，不再從無到有閃爍。
  - 使用 `Promise.all` 並行呼叫主資料 API 與恐貪指數 API，節省一次 Proxy 往返時間。
  - 延遲預載另一市場資料（主資料完成後等待 3 秒），避免啟動時競爭網路頻寬。
- 🔄 **重新整理按鈕體驗改善**：
  - 新增 `isRefreshing` 狀態，點擊後圖示立即旋轉，刷新完成後停止，與緩存機制同步運作。
  - 未刷新時，hover 有 180° 旋轉動畫提示，增添互動感。

### 修復
- 🐛 **修復快速切換市場時資料閃爍問題（Race Condition）**：
  - 為 `fetchData` 加入 `fetchIdRef` 版本號守衛，若有更新的請求發出，舊請求結果自動丟棄，不再污染畫面。
  - 為 `fetchOtherMarketData` 加入獨立的 `fetchOtherMarketIdRef` 守衛，修復快速切換語言時搜尋資料出現舊語言內容的問題。
- 🐛 **修復 API 失敗時有緩存仍顯示錯誤訊息的問題**：緩存資料存在時改為靜默降級，顯示上次資料而非錯誤頁面。

### 新增
- 💾 **重置所有設定同時清除緩存**：點擊設定面板的「重置所有設定」按鈕，現在會一併清除所有 `stockdata_` 前綴的本地緩存，確保下次重整強制取得最新資料。

---

## [v1.6.4] - 2026-02-19

### 變更
- 🎨 **FearGreedModal UI 佈局重構**：
  - 歷史數據 (Yesterday/Week/Month) 從下方 3 欄改為右側垂直列表。
  - 儀表板與歷史數據改為左右並排，空間利用更精簡且視覺更平衡。
- 🎨 **UI 微調與優化**：
  - 加大恐貪指數數值與儀表板的重疊度 (`-mt-16`)，減少空白。
  - 移除恐貪指數狀態標籤的多餘邊距 (`mt-1`)。
  - 為漲跌分佈 Widget (MarketBreadth) 加入與恐貪指數一致的按鈕外框風格（背景、邊框、Hover 效果），提升可點擊感。

### 修復與優化
- 📈 **FearGreedChart 專業化調整**：
  - 移除圖表右下角的 TradingView 品牌標識。
  - 優化 Y 軸刻度，改為精確的 100/80/60/40/20/0 分佈。
  - 實作 Y 軸 Crosshair 標籤顏色動態化：標籤底色會隨當前數值自動變換為對應的區間顏色（如極度恐懼顯示紅色）。

---

## [v1.6.3] - 2026-02-19

### 新增
- ✨ **漲跌分佈 Modal (MarketBreadthModal)**：
  - 點擊 Header 的 MarketBreadth 元件可開啟詳細視窗。
  - 顯示 9 個漲跌幅級距的水平直方圖（<-7%、-7~-5%、-5~-3%、-3~0%、0%、0~+3%、+3~+5%、+5~+7%、>+7%）。
  - 總結進度條以三色顯示下跌（紅）、持平（灰）、上漲（綠）比例。
  - 支援 ESC 鍵與點擊背景關閉。
  - 完整支援深色模式。

### 變更
- 🎨 **MarketBreadth 元件重新設計**：
  - 改為 2 行垂直佈局：上行顯示下跌/上漲數字，下行顯示進度條。
  - 移除「下跌」「上漲」中文字標籤，僅保留數字，更簡潔。
  - 新增響應式寬度（w-24 sm:w-32 md:w-40 lg:w-48）。
  - 新增點擊互動與 hover 效果。

### 優化
- ⚡ **breadthStats 計算邏輯擴展**：
  - 正確處理 API 回傳的小數格式（乘以 100 轉換為百分比）。
  - 新增持平（flat）計數與 9 級距分佈計算。
- 🎨 **Header 響應式佈局優化**：
  - 360px 以下寬度隱藏 MarketBreadth 元件。
  - 分隔線條件顯示（僅在兩個元素都顯示時出現）。
  - FearGreedWidget 按鈕移除右側 margin，正確水平置中。

---

## [v1.6.2] - 2026-02-16

### 修復
- 🐛 **移除 Lightweight Charts 品牌標識**：
  - 在圖表配置中添加 `attributionLogo: false`，移除右下角的 TradingView logo。
- 🐛 **修復 Tooltip 價格更新問題**：
  - 使用 `useMemo` 替代 JSX 中的 IIFE，解決 React 狀態追蹤問題。
  - 在 Tooltip Box 添加 `key` 屬性，解決手機瀏覽器 DOM 緩存導致價格不更新的問題。

---

## [v1.6.1] - 2026-02-15

### 優化
- ⚡ **API 請求優化**：
  - 股票詳情頁 API 請求數從 6 個減少至 3 個，大幅降低伺服器負載與網路傳輸。
  - 重構 `CHART_APIS` 架構，保留 1D/5D 端點，將 1M/3M/6M/1Y K線請求合併為單一 1Y (260筆) 請求。
  - 實作前端 K 線切片邏輯 (`KLINE_SLICE_MAP`)，準確擷取所需時間範圍數據。
  - 升級資料獲取機制，使用 `Promise.allSettled` 並行處理 API 請求，提升圖表載入速度。

## [v1.6.0] - 2026-02-15

### 新增
- 🔄 **架構重構：遷移至 Vite + React 專案結構**：
  - 從單一 `sector_heatmap.html` 重構為現代化專案結構
  - 新增 `package.json` 管理專案依賴
  - 新增 `vite.config.js` 配置 Vite 建置工具
  - 新增 `index.html` 作為 Vite 入口
  - 新增 `src/` 目錄，包含 `main.jsx`、`App.jsx`、`index.css`
  - 保留原始 `sector_heatmap.html` 作為備份
- 🛠️ **開發工具整合**：
  - 整合 **Agentation.dev** 作為開發工具（僅開發環境載入）
  - 支援**熱模組替換 (HMR)**，修改程式碼後自動更新頁面
  - 新增開發/正式環境區分機制（透過 `import.meta.env.DEV`）
- 📦 **依賴管理現代化**：
  - React 18 從 CDN 遷移至 npm (`react`, `react-dom`)
  - Tailwind CSS 從 CDN 遷移至 npm (`tailwindcss`, `@tailwindcss/vite`)
  - Lightweight Charts 從 CDN 遷移至 npm (`lightweight-charts`)
  - Lucide Icons 從 CDN 遷移至 npm (`lucide-react`)
  - 新增 `agentation` 作為 devDependency

### 變更
- ⚡ **建置流程升級**：
  - 從瀏覽器端 Babel 即時轉譯改為 Vite 建置時轉譯（效能大幅提升）
  - 從 CDN 載入改為 npm 套件管理（更穩定、可離線開發）
  - 正式環境建置時自動排除 Agentation（減少 bundle 體積）
- 📝 **文件更新**：
  - 更新 README.md：新增開發環境安裝步驟與使用說明
  - 更新檔案結構說明，反映新專案架構
  - 更新技術架構說明，列出所有 npm 套件版本

### 技術細節
- 🔧 JSX 轉譯從 Babel Standalone 改為 Vite + @vitejs/plugin-react
- 🔧 Tailwind CSS 整合透過 `@tailwindcss/vite` 插件
- 🔧 Agentation 使用 `React.lazy` 與 `Suspense` 條件載入
- 🔧 新增 npm scripts：`dev`、`build`、`preview`

---

## [v1.5.6] - 2026-02-07

### 新增
- ✨ **恐懼與貪婪指數 (Fear & Greed Index)**：
  - **Header 迷你儀表**：新增環形儀表板至頁面頂部，即時顯示當前恐貪數值與趨勢，與市場寬度 (Market Breadth) 並列置中。
  - **詳細分析視窗 (Modal)**：點擊儀表可開啟詳情，包含大型儀表、歷史數據回顧 (昨/週/月) 與指數百分位。
  - **多色歷史走勢圖**：
    - **動態著色**：走勢線根據 5 個區間 (極度恐懼/恐懼/中性/貪婪/極度貪婪) 自動變換顏色 (紅/橘/黃/萊姆綠/綠)。
    - **極值標記**：自動標示畫面範圍內的歷史最高點 (▼) 與最低點 (▲)。
    - **區間參考線**：新增 20/40/60/80 四條水平虛線，清晰劃分恐懼與貪婪程度。
    - **視覺優化**：固定 Y 軸刻度為 0/20/40/60/80/100，並優化可視範圍 (-20~120) 避免線條貼邊。

### 優化
- 🎨 **Header 佈局調整**：將恐貪指數與市場寬度整合為置中群組，提升視覺平衡感。
- 🎨 **儀表板設計**：移除文字標籤，改用更直觀的顏色圓點與數值顯示，節省空間並提升現代感。
- 🐛 **修復顯示問題**：修復 Market Breadth 條形圖在特定寬度下可能消失的問題。

---

## [v1.5.5] - 2026-02-06

### 新增
- ✨ **氣象風格 Tooltip (Weather-Style Tooltip)**：
  - **極簡設計**：捨棄傳統十字線，改用單一垂直線搭配白色圓點 (White Dot) 定位數據點。
  - **懸浮標籤**：價格與漲跌幅顯示於圓點上方，不再遮擋圖表內容。
  - **智慧定位 (Smart Anchoring)**：Tooltip 固定於圖表頂部 (Top Fixed)，僅隨滑鼠水平移動，徹底解決遮擋 K 線的問題。
  - **邊界吸附 (Smooth Clamping)**：當游標接近圖表左右邊緣時，Tooltip 會平滑吸附於邊界，防止內容被裁切。
- ✨ **關鍵點標記 (Chart Indicators)**：
  - **極值標記**：自動計算並標示畫面中的最高價 (綠色箭頭) 與最低價 (紅色箭頭)。
  - **輔助虛線**：新增延伸自最高/最低點的水平虛線，以及標示最新成交價的灰色虛線，提供更強的視覺參考。

### 優化
- 🎨 **資訊佈局優化**：
  - **空間節省**：將「日期」與「時間」合併於單行顯示 (Date Time)，減少垂直空間佔用。
  - **視覺層級**：重新調整字體大小與顏色，強調時間與價格資訊。
- 🐛 **修復與優化**：
  - **邊界裁切修復**：解決了在手機或窄螢幕上，Tooltip 容易被螢幕邊緣裁切的問題。
  - **效能提升**：改用 React Portal Overlay 取代舊版 Tooltip 實作，大幅提升渲染效能與跟隨流暢度。
  - **視覺對比**：增強了價格與漲跌幅文字的對比度，在深色/淺色模式下皆清晰可見。

---

## [v1.5.4] - 2026-02-05

### 新增
- 📱 **手機版橫向模式優化**：
  - 實作「左右分欄」佈局 (Split View)：左側顯示詳細資訊，右側顯示走勢圖，解決垂直空間不足問題。
  - 圖表高度自動最大化，確保 K 線圖完整顯示且不會被裁切。
- ✨ **垂直時間切換按鈕**：
  - 手機橫向模式下，時間範圍按鈕 (1D/5D...) 自動移至圖表右側垂直排列。
  - 按鈕寬度優化 (104px)，確保長文字 (如漲跌幅) 完整顯示並自動換行。

### 優化
- 🎨 **圖表響應式體驗**：
  - 修復 `StockChart` 在視窗縮放時的重繪邏輯，確保畫布大小即時適應容器變化。
- 🎨 **捲動體驗改善**：
  - 為時間按鈕列表加入 `overscroll-y-contain`，消除捲動到底部時的頁面回彈效果 (Rubber-band effect)。

---

## [v1.5.3] - 2026-02-04

### 新增
- ✨ **Tab 導航與資訊區塊**：
  - 在股票詳情頁新增「圖表」與「資訊」Tab，支援點擊平滑滾動定位。
  - 滾動內容時 Tab 狀態會自動同步更新。
  - **資訊區塊**：按規範順序顯示 30+ 項股票詳細數據（包括市盈率、市淨率、換手率、振幅等）。
- ✨ **API 整合**：
  - 新增 `stock/detail` API 呼叫，獲取更完整的股票即時數據。
  - 實作數據解析與衍生欄位計算（如 PE TTM/動/靜、總市值、漲跌額等）。

### 優化
- 🎨 **詳情頁 Header 重構**：
  - 價格區域重新設計：顯示漲跌箭頭 (↑/↓)。
  - 數據格式優化：漲跌額顯示正負號 (`+`/`-`)，漲跌幅加括號。
  - 視覺統一：整體色系根據漲跌統一為綠色或紅色。
- 🎨 **資訊區塊顯示優化**：
  - **智能配色**：今開、最高、最低價格與昨收比較，高於昨收顯示綠色，低於顯示紅色。
  - **市場適配**：總市值單位自動根據市場顯示 `USD` 或 `HKD`。
  - **代碼格式**：港股代碼保留完整 5 位數格式 (如 `00700.HK`)。
  - **格式微調**：振幅與換手率百分比不顯示正負號。
- 📱 **行業成分股列表優化**：
  - 改為 **覆蓋層 (Overlay)** 模式展開，解決手機版空間不足問題。
  - 修復列表標題列 (Sticky Header) 在滾動時無法鎖定的問題。

---

## [v1.5.2] - 2026-02-04

### 新增
- ✨ 股票詳情頁 (StockDetailModal) 新增行業板塊 (SectorCard) 顯示：
  - 位於 Header 區域，顯示行業名稱、成分股數量與漲跌幅
  - 點擊行業板塊可展開/收合該行業的所有成分股明細 (StockTable)
  - 方便使用者快速查看同板塊其他股票的表現

### 優化
- 🎨 優化股票詳情頁佈局：
  - 將時間範圍選擇器 (TimeRangeSwitcher) 移至走勢圖下方，符合視覺動線
  - 將行業板塊整合至 Header 區域 (分隔線上方)，提升資訊層級
  - 調整 Header 內部結構，確保 Logo、名稱、價格與行業板塊排列整齊

---

## [v1.5.1] - 2026-02-03

### 修復
- 🐛 修復股票走勢圖 X 軸可被左右拖曳移動的問題：
  - 禁用 `handleScroll` 與 `handleScale` 防止用戶拖曳或縮放圖表
- 🐛 修復窄螢幕下 5D 等長時間範圍數據無法完整顯示的問題：
  - 設定 `minBarSpacing: 0.001` 允許極高數據密度
  - 設定 `fixLeftEdge: true` 與 `fixRightEdge: true` 固定顯示範圍邊界
  - 使用 `setVisibleRange()` 取代 `fitContent()` 強制顯示完整時間範圍
  - 新增 `dataRef` 供 ResizeObserver 在視窗調整時重新設定可視範圍

---

## [v1.5.0] - 2026-02-03

### 新增
- ✨ 新增股票詳情視窗 (StockDetailModal)：
  - 點擊成交排行中的任意股票列即可開啟詳情視窗
  - 顯示股票名稱、代號、當前價格與漲跌幅
  - 支援 ESC 鍵或點擊背景關閉視窗
- ✨ 新增互動式走勢圖 (StockChart)：
  - 使用 TradingView lightweight-charts 4.2 Baseline Series
  - 支援 1D / 5D / 1M / 3M / 6M / 1Y 六個時間範圍切換
  - 綠色區域表示高於基準價，紅色區域表示低於基準價
  - 支援滑鼠滾輪縮放與拖曳平移
- ✨ 新增浮動提示框 (Floating Tooltip)：
  - 滑鼠移動時 tooltip 浮動於數據點上方
  - 顯示股票名稱、價格、漲跌幅（基於 baseline）、時間
  - 自動適應深色/淺色模式
- ✨ 新增時間範圍切換器 (TimeRangeSwitcher)：
  - 響應式 Grid 佈局：小螢幕 3×2、大螢幕 6×1
  - 每個按鈕顯示時間範圍與該期間漲跌幅
  - 當前選中範圍以藍色背景標示

### 優化
- 🌐 圖表時區與瀏覽器一致：
  - X 軸刻度使用 `tickMarkFormatter` 搭配 `toLocaleTimeString()`
  - Crosshair 標籤使用 `localization.timeFormatter`
  - Tooltip 時間使用瀏覽器本地時區格式化
- 📊 改進 baseline 計算邏輯（參考官方 MiniTimesharesSparklineWidget）：
  - 1D：baseline = 昨收價 (pre_close)
  - 5D：baseline = 第一個交易日的昨收價
  - 1M/3M/6M/1Y：baseline = 第一筆 K 線收盤價

### 技術實作
- 🔧 新增 `parseChartData()` 函數，返回 `{ points, baseline }` 結構
- 🔧 新增 `StockChart` 元件，支援 `data`、`baseline`、`stockName` props
- 🔧 新增 `TimeRangeSwitcher` 元件，支援響應式 Grid 佈局
- 🔧 新增 `StockDetailModal` 元件，整合走勢圖與時間切換
- 🔧 新增 `CHART_APIS` 常數定義各時間範圍的 API 端點
- 🔧 使用 `line_type=1000` 作為日 K 線參數（修正原先錯誤的 `line_type=1`）

---

## [v1.4.4] - 2026-02-02

### 新增
- ✨ 新增語言切換功能，支援繁體中文、簡體中文、英文：
  - 在設定面板新增語言選擇區塊（位於外觀模式下方）
  - 透過 `locale` URL 參數控制 API 回傳的股票名稱語言
  - 預設語言為繁體中文 (zh-HK)
  - 語言設定自動保存至 localStorage
  - 切換語言後自動重新載入資料

### 優化
- ⚡ 簡化 CORS Proxy 設定，僅使用單一 proxy 服務
- 🎨 語言選擇 UI 採用與外觀模式一致的按鈕群組設計

### 技術實作
- 🔧 新增 `LANGUAGES` 常數定義 (zh-HK, zh-CN, en)
- 🔧 新增 `language` state 與 localStorage 持久化
- 🔧 修改 `fetchData()` 與 `fetchOtherMarketData()` 加入 `locale` 參數
- 🔧 新增語言切換時自動重新抓取資料的 useEffect

---

## [v1.4.3] - 2026-01-27

### 新增
- ✨ 實作動態凍結表頭功能：
  - 向下滾動時 Header 隱藏，表頭凍結於螢幕頂部
  - 向上滾動時 Header 顯示，表頭凍結於 Header 下方
  - 使用 ResizeObserver 動態測量 Header 高度（支援字型縮放 50%-200%）
  - 適用於「成交排行」和「強弱勢排行」兩種視圖

### 優化
- 🎨 全面重構「成交排行（TurnoverList）」顯示樣式：
  - **展開模式 (Expanded Mode)**：
    - 價格與漲跌幅改為單行並排顯示，提升閱讀效率
    - 價格欄位設定固定寬度並靠右對齊，確保垂直視覺整齊劃一
    - 移除彈性寬度限制，釋放更多空間予左側股票名稱與代號
  - **收起模式 (Collapsed Mode)**：
    - 價格字型大小調整為與展開模式一致 (`text-sm`)
    - 價格顏色統一改為預設文字顏色（明亮/暗黑模式適應），不再隨漲跌變色
    - 移除右側數據區最小寬度限制，最大化股票資訊顯示空間
  - **漲跌幅顯示升級**：
    - 改為圓角色塊（Pill）樣式，白字配深色背景
    - 使用全新的專屬配色：綠(`#06A870`) / 紅(`#F03A55`) / 灰(`#646F85`)
    - 標籤內文字水平與垂直完全置中

---

## [v1.4.2] - 2026-01-22

### 修復
- 🐛 修復暗黑模式下成交排行股票列 hover 時，因背景透明度導致表頭欄位（Vol、PE、RS、Industry）文字透出的問題

---

## [v1.4.1] - 2026-01-22

### 新增
- ♿ 無障礙性支援：
  - 為所有 icon-only 按鈕添加 `aria-label`
  - 為搜尋輸入框添加關聯的 `<label>`
  - 添加 `focus-visible` 樣式提供清晰的鍵盤焦點指示
  - 支援 `prefers-reduced-motion` 尊重使用者動態偏好
- ✨ 新增 Skeleton Loading 元件，提升初次載入視覺體驗
- ✨ 新增 `.sr-only` 類別支援螢幕閱讀器

### 優化
- ⚡ React 效能優化：
  - 為 `MarketBreadth`、`SectorCard`、`MiniSectorCard` 添加 `React.memo`
  - 使用 `useCallback` 優化 `handleSectorClick` 等 event handlers
  - 使用 functional updates 優化 setState 呼叫
- 🎨 替換設定面板中的 Emoji（☀️、🌙、🔄）為 SVG 圖示

### 修復
- 🐛 移除 viewport 的 `user-scalable=no` 限制，允許使用者縮放頁面

---

## [v1.4.0] - 2026-01-22

### 新增
- ✨ 新增用戶偏好記憶功能，自動保存以下設定：
  - 市場選擇（美股/港股）
  - 排行模式（成交/強勢/弱勢）
  - 時間週期（1D/5D/10D/1M/6M/YTD）
- ✨ 新增「重置所有設定」按鈕於設定面板
- ✨ 實作動態字型縮放系統（混合方案）：
  - 字型 ≤100%：維持固定行高和欄位寬度
  - 字型 >100%：行高和欄位寬度隨字型自動縮放

### 優化
- 🎨 改善 TurnoverList UI/UX 設計（參考現代設計規範）：
  - 優化 Sticky 欄位陰影效果
  - 改善 Hover 和 Active 互動狀態
  - 統一明亮/暗黑模式的邊框顏色
- 🎨 VOL、PE、RS、Industry 標題和數據改為靠右對齊
- 🎨 INDUSTRY 欄位內容卡片自動填滿欄位寬度
- 📐 標題列與數據列欄位寬度完美同步對齊

### 修復
- 🐛 修復標題列與資料之間的空白問題
- 🐛 修復虛擬滾動初始化時底部空白問題
- 🐛 修復字型放大時文字重疊問題
- 🐛 修復字型放大時 VOL、PE、RS 數據擠壓問題

---

## [v1.3.0] - 2026-01-15

### 新增
- ✨ 新增設定面板（齒輪圖示），整合外觀模式與字型大小設定
- ✨ 新增字型大小調整功能 (50%-200%)，支援 +/- 按鈕操作
- ✨ 新增回到頂部浮動按鈕，滾動時顯示，5秒自動隱藏
- ✨ 成交排行展開/收起模式狀態自動保存
- 💾 所有設定自動保存至 localStorage

### 優化
- 🎨 展開模式名稱欄位響應式寬度，優先縮小以保持固定欄位完整
- 🎨 強勢/弱勢排行板塊欄位改為響應式寬度 (140px ~ 50vw)
- 🎨 回到頂部按鈕位置隨導航欄顯示/隱藏動態調整

### 修復
- 🐛 修正展開模式下搜尋高亮效果未正確顯示的問題

---

## [v1.2.0] - 2026-01-14

### 新增
- ✨ 新增搜尋股票功能，支援跨市場模糊搜尋
- ✨ 點擊搜尋結果自動滾動定位並高亮顯示股票
- ✨ 支援鍵盤導航 (↑↓ 選擇, Enter 確認, Esc 關閉)

### 優化
- 🎨 搜尋框搭配毛玻璃效果，符合現有 UI 風格
- 🎨 成交排行中股價顏色改為跟隨漲跌幅顏色

---

## [v1.1.0] - 2025-12-13

### 新增
- ✨ 新增成交排行視圖作為預設首頁
- ✨ 新增滾動隱藏/顯示導航列功能
- ✨ Split View 高度自適應（成份股少時占用較少空間）

### 優化
- 🎨 添加毛玉璃效果增強視覺體驗

### 修復
- 🐛 修復載入更多股票後 sticky 欄位位移問題

---

## [v1.0.0] - 2025-12-03

### 新增
- 🎉 首次發布
- 實作美股/港股板塊熱力圖
- 實作市值加權漲跌幅計算
- 整合深色/淺色模式切換
