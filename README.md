# Stock Sector Heatmap (板塊強弱勢排行)

![Version](https://img.shields.io/badge/version-1.8.0-blue.svg)
![License](https://img.shields.io/badge/license-MIT-green.svg)

一個基於 Web 的即時股市板塊熱力圖工具，專為分析美股 (US) 與港股 (HK) 的板塊強弱勢而設計。透過視覺化的方式，快速掌握市場資金流向與板塊輪動。

## 📸 介面預覽

| 成交排行 | 成交排行（詳細） | 強勢排行 |
|:---:|:---:|:---:|
| ![成交排行](https://github.com/hin88188/stock-sector-heatmap/blob/main/screenshots/turnover_list.png) | ![成交排行（詳細）](https://github.com/hin88188/stock-sector-heatmap/blob/main/screenshots/turnover_list_detail.png) | ![強勢排行](https://github.com/hin88188/stock-sector-heatmap/blob/main/screenshots/strong_ranking.png) |

## ✨ 特色功能

- **多市場支援**：即時切換 **美股 (US)** 與 **港股 (HK)** 數據。
- **多重時間範圍**：支援 1日 (1D)、5日 (5D)、10日 (10D)、1月 (1M)、6月 (6M) 及 年初至今 (YTD) 的漲跌幅分析。
- **加權算法**：採用 **市值加權平均 (Market-Cap Weighted Average)** 計算板塊漲跌幅，更真實反映市場狀況。
- **搜尋股票**：支援跨市場模糊搜尋，快速定位到特定股票。
- **互動式介面**：
  - **板塊熱力圖**：以紅綠色塊直觀顯示板塊漲跌，色塊寬度代表相對強弱幅度。
  - **詳細成分股**：點擊板塊即可展開查看該板塊的所有成分股。
  - **市場寬度 (Market Breadth)**：顯示上漲/下跌家數比例。
  - **恐懼與貪婪指數 (Fear & Greed Index)**：即時顯示市場情緒指標，含歷史走勢圖與極值標記。
  - **52 週進度指示器**：在成交排行列表中，以漸層圓環顯示股票現價在 52 週高低點的相對位置，支援智慧預載與本地快取秒開。
  - **股票詳情視窗**：點擊任一股票可開啟詳情頁，包含互動式走勢圖、完整財務數據與主要指標儀表板。
- **現代化設計**：
  - **響應式佈局 (Responsive)**：完美支援桌機與行動裝置。
  - **深色模式 (Dark Mode)**：預設深色主題，並可一鍵切換淺色模式，適合長時間看盤。
  - **語言切換**：支援繁體中文、簡體中文、英文三種語言，自動記憶使用者偏好。
  - **設定面板**：可調整字型大小 (50%-200%)、外觀模式及語言，設定自動保存。

## 🚀 快速開始

### 開發環境（推薦給開發者）

#### 前置需求
- Node.js 18+ (建議使用 LTS 版本)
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
   npm test            # 執行 Cloudflare Worker 代理單元測試
   npm run build       # 建置標準靜態資源至 dist/ 目錄
   npm run preview     # 預覽 Vite 建置產物
   npm run preview:worker  # 建置並以 Wrangler 在本機模擬 Cloudflare Worker 環境
   ```

## 🚢 部署（Cloudflare Workers + Static Assets）

本專案使用 **Cloudflare Workers + Static Assets** 託管靜態檔案與 API 反向代理，不再需要本機伺服器或 Nginx Proxy Manager。

### 架構說明

```
瀏覽器 → Cloudflare Worker → /api/lbkrs/*      → m-gl.lbkrs.com（市場 API，即時不快取）
                          → /api/feargreed/*  → raw.githubusercontent.com（恐貪指數，邊緣快取 1 小時）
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

- **框架**：React 18 + Vite 7
- **樣式**：Tailwind CSS 4
- **圖表**：TradingView Lightweight Charts 4.2
- **託管與代理**：Vite server.proxy (dev) / Cloudflare Workers + Static Assets (prod)
- **開發工具**：Agentation (僅開發環境)

## 📂 檔案結構

```
stock-sector-heatmap/
├── index.html              # Vite 入口 HTML
├── package.json            # 專案配置與依賴
├── vite.config.js          # Vite 配置（含 server.proxy）
├── wrangler.jsonc          # Cloudflare Workers + Static Assets 配置
├── worker/
│   ├── index.js            # Cloudflare Worker API 代理與安全防護
│   └── index.test.js       # Worker 單元測試（node:test）
├── src/
│   ├── main.jsx            # React 進入點
│   ├── App.jsx             # 主要應用元件
│   └── index.css           # 全域樣式
├── assets/                 # 靜態資源圖檔
├── docs/                   # 專案文件與 ADR
├── tools/                  # 輔助工具腳本
├── screenshots/            # 截圖
├── CHANGELOG.md            # 更新日誌
├── CLAUDE.md               # AI 開發指引
└── README.md               # 專案說明文件
```

## 📝 版本紀錄

**最新版本: v1.8.0** (2026-12-13)
- ☁️ 託管與 API 反向代理遷移至 Cloudflare Workers + Static Assets，脫離本機 NPM 與單檔打包流程
- 🛡️ 新增 Worker 代理防護（僅放行 `GET`、同源驗證、6 路徑白名單、移除敏感標頭）與 `node:test` 單元測試

👉 [查看完整更新日誌](CHANGELOG.md)

## 🤝 貢獻

歡迎提交 Issue 或 Pull Request 來協助改進這個專案！

## 📄 授權

MIT License
