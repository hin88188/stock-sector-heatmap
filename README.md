# Stock Sector Heatmap (板塊強弱勢排行)

![Version](https://img.shields.io/badge/version-1.9.3-blue.svg)
![License](https://img.shields.io/badge/license-MIT-green.svg)

一個基於 Web 的即時股市板塊熱力圖工具，專為分析美股 (US) 與港股 (HK) 的板塊強弱勢而設計。透過視覺化的方式，快速掌握市場資金流向與板塊輪動。

## 📸 介面預覽

| 成交排行 | 多週期熱力矩陣 | 板塊熱力圖 |
|:---:|:---:|:---:|
| ![成交排行](https://github.com/hin88188/stock-sector-heatmap/blob/main/screenshots/turnover_ranking.png) | ![熱力矩陣](https://github.com/hin88188/stock-sector-heatmap/blob/main/screenshots/sector_matrix.png) | ![熱力圖](https://github.com/hin88188/stock-sector-heatmap/blob/main/screenshots/sector_heatmap.png) |

## ✨ 特色功能

- **多市場支援（900 美股 + 300 港股）**：即時切換 **🇺🇸 美股 (US)**（3 頁並行分頁抓取 900 檔與跨頁去重）與 **🇭🇰 港股 (HK)**（300 檔，全站統一 5 位數補零代碼顯示）。
- **現代化 Pulse Hybrid 介面**：桌面可收合側欄（展開／迷你圖示窄軌記憶狀態）與 3 段式響應式基準字級；手機端雙層底部操作列＋頂部工具列；可展開／收合的頂部 3 張脈搏卡片（領漲跌前 3 強、恐懼與貪婪即時儀表、市場寬度 9 級距直方圖）。
- **多維視圖與互動排序**：
  - **成交排行**：虛擬滾動清單支援全欄位 3 態循環排序（`降序 → 升序 → 預設`）、左名稱右代碼兩端對齊與 52 週圓形進度環。
  - **多週期矩陣與板塊熱力圖**：1D/5D/10D/1M/6M/YTD 熱力著色、總市值加權平均、前 24 大／全部板塊切換，搭配自適應右側停靠／抽屜式板塊成分股面板。
- **分級相關度搜尋**：跨市場模糊搜尋（代碼完全匹配優先、`700`/`007`/`00700` 自動對應、中文組字防誤選、開啟即預載另一市場）。
- **專業化彈窗儀表**：
  - **個股詳情視窗**：`lightweight-charts` v5 分時／K 線圖（週期鈕保留紅綠漲跌幅配色）與格狀卡片式 31 項完整財務數據。
  - **恐懼與貪婪指數**：50/50 對稱弧形儀表與昨／週／月回溯、純多色歷史走勢圖、5 段區間切換（`近1月 / 近6月 / 近1年 / 近2年 / 全部`，偏好持久化）及指數百分位。
  - **市場寬度分佈**：9 級距細柱直方圖（`≤-7%` 至 `≥7%`）搭配下緣左跌／中平／右漲 3 段斜切比例條。
- **個人化偏好持久化**：深淺色模式、美式（綠漲紅跌）／港台（紅漲綠跌）配色、API 語言（繁／簡／Eng）、字型縮放（50%–200%）與介面折疊狀態自動保存於 `localStorage`。

## 🚀 快速開始

### 開發環境（推薦給開發者）

#### 前置需求
- Node.js 20.19+ 或 22.12+ (建議使用 LTS 版本)
- npm 或 yarn

#### 安裝步驟

1. Clone 專案：
   ```bash
   git clone https://github.com/hin88188/stock-sector-heatmap.git
   cd stock-sector-heatmap
   ```

2. 安裝依賴：
   ```bash
   npm install
   ```

3. 啟動開發伺服器：
   ```bash
   npm run dev
   ```
   瀏覽器會自動開啟 `http://localhost:5173`。Vite 內建 proxy 會自動轉發 API 請求，無需額外設定。

4. 測試與建置：
   ```bash
   npm test            # 執行 41 項單元測試（worker / marketMath / api / bottomSheet / tableScrollLock / uiRegressions）
   npm run build       # 建置標準靜態資源至 dist/ 目錄
   npm run preview     # 預覽 Vite 建置產物
   npm run preview:worker  # 建置並以 Wrangler 在本機模擬 Cloudflare Worker 環境
   ```

## 🚢 部署（Cloudflare Workers + Static Assets）

本專案使用 **Cloudflare Workers + Static Assets** 託管靜態檔案與 API 反向代理，不再需要本機伺服器或 Nginx Proxy Manager。

### 架構說明

```
瀏覽器 → Cloudflare Worker → /api/lbkrs/*      → m-gl.lbkrs.com（市場 API，即時不快取）
                          → /api/feargreed/*  → feargreedmeter.com（恐貪指數 SSR 精簡 JSON，邊緣快取 1 小時＋GitHub CSV 備援）
                          → /*                → Static Assets（dist/ 靜態資源）
```

- **開發環境**：Vite `server.proxy` 內建代理（見 `vite.config.js`）
- **正式環境**：`worker/index.js` + `wrangler.jsonc` 處理反向代理與靜態資源路由
- **安全防護**：Worker 僅放行 `GET` 請求、同源來源（`Sec-Fetch-Site` / `Origin` / `Referer`）與白名單內的 6 個 API 路徑，並主動清除 `Accept-Language`、`Cookie` 等標頭以防語系覆蓋與開放代理濫用
- **前端程式碼**：統一使用相對路徑 (`/api/lbkrs/...`, `/api/feargreed/...`)，無環境判斷，且恐貪指數具備直連 Fallback 容錯

### 自動部署與綁定自訂網域

1. **連結 GitHub Repository**：在 Cloudflare Dashboard → **Workers & Pages** → **Create** → **Import a repository**，選擇此 repo。
2. **設定建置指令**：
   - Build command：`npm run build`
   - Deploy command：`npx wrangler deploy`
3. **驗證預覽網址**：推送至 `main` 後，先開啟 `*.workers.dev` 預覽網址確認美股/港股報價、K 線、52 週進度與恐貪指數正常運作。
4. **綁定自訂網域**：確認無誤後，在 Worker 的 **Settings → Domains & Routes → Add → Custom Domain** 綁定網域（例如 `topstock.kkh.qzz.io`），即可透過 `git push` 自動更新網站。

## 🛠️ 技術架構

- **框架**：React 19 + Vite 8
- **樣式**：Tailwind CSS 4
- **圖表**：TradingView Lightweight Charts 5
- **託管與代理**：Vite server.proxy (dev) / Cloudflare Workers + Static Assets (prod)
- **開發工具**：Agentation (僅開發環境)

## 📂 檔案結構

```
stock-sector-heatmap/
├── index.html              # Vite 入口 HTML
├── package.json            # 專案配置與依賴
├── vite.config.js          # Vite 配置（含 server.proxy）
├── wrangler.jsonc          # Cloudflare Workers + Static Assets 配置
├── GLOSSARY.md             # 領域詞彙表
├── worker/
│   ├── index.js            # Cloudflare Worker API 代理與安全防護
│   └── index.test.js       # Worker 單元測試（node:test）
├── src/
│   ├── main.jsx            # React 進入點
│   ├── App.jsx             # 主應用編排層（狀態管理、持久化、分頁抓取與預載）
│   ├── index.css           # 全域 Tailwind v4 樣式與紅漲綠跌覆寫
│   ├── components/         # 模組化 UI 元件（TurnoverTable、SectorMatrix、彈窗等 13 個元件）
│   ├── hooks/              # 共用觸控與手勢 Hooks（useBottomSheetDismiss、useTableScrollLock）
│   └── utils/              # 常數、API 分頁與解析、市場運算、手勢與滾動鎖定純函式及單元測試
├── assets/                 # 靜態資源圖檔
├── docs/                   # 專案文件與 ADR（0001–0005）
├── tools/                  # 輔助工具腳本
├── screenshots/            # 截圖
├── CHANGELOG.md            # 更新日誌
├── CLAUDE.md               # AI 開發指引
├── AGENTS.md               # 專案知識索引
└── README.md               # 專案說明文件
```

## 📝 版本紀錄

**最新版本: v1.9.3** (2026-12-16)
- 🏗️ 在 `src/utils/api.js` 擷取接縫正規化個股模型並封裝 `LBKRS_IND_IDX`（移除公開 `IND_IDX`），`TIME_RANGES` 與排行排序全面改用語意鍵並升級 `stockdata_v2_` 快取
- 🧩 新增 `buildMarketSnapshot` 單次產出板塊排行、查表、市場寬度與成交額排名，精簡 `App.jsx`、`TurnoverTable` 與 `StockDetailModal` 介面
- 🎯 全站 4 處統一改用 `compute52WeekPosition`（一致夾限與平盤回傳 `0`）並修正 `SectorHeatmap` 港股代碼補零顯示（共 41 項單元測試）

👉 [查看完整更新日誌](CHANGELOG.md)

## 🤝 貢獻

歡迎提交 Issue 或 Pull Request 來協助改進這個專案！

## 📄 授權

MIT License
