# mic-cam-check 專案交接

> **狀態：本機已驗收提交，待 GH 發布員單線建倉與 Pages 發布**

## 目標與使用情境

- 產品名稱：**視訊會議鏡頭與麥克風快測 / Cam & Mic Check**（9 人陪審團公投榜 #038｜工具程式與開發隱私）。
- 對標產品：WebcamTests / MicTests（80/20 純淨版：零廣告、零登入、零上傳、開箱即互動）。
- 核心場景：開會前 10 秒快速確認鏡頭畫質／FPS／光線／鏡像格線、麥克風波形／峰值／5 秒回放、以及耳機左右聲道分離是否正常。
- 地區分類：**(C) 可泛化工具**（無硬地區限定，公開清單不加 `data-region`）。
- 預定公開網址與儲存庫：`https://github.com/peterkuo/mic-cam-check`、`https://peterkuo.github.io/mic-cam-check/`（`main` 分支根目錄 Pages，尚未建倉與推送）。

## 施工前查核與適用條件

- 查核日期：2026-12-26（台灣時間）。
- 已讀規範：`C:\projects\AGENTS.md`、`webApp/AGENTS.md`、`webapp-kit/AGENTS.md`、`START.md`、`publishing.md`、`docs/TASTE.md`、`languages.md`、`legal.md`。
- 本機範本基準：已保留 `.webapp-kit` 與 `docs/WEBAPP-RULES.md`。
- 使用者授權：當次明確授權一次完成實作、自動化測試驗收、本機 Git 首次提交、填妥 18 語系 `tools/directory-names.json`、寫好交接並登記 Local `catalog.mjs` 後釋放鎖；**嚴禁**本對話執行 `gh repo create`、空等冷卻、推送 GitHub 或改動 `webApps`。
- 適用裝置：全裝置（桌面 `1280×800` 雙欄工作台、手機 `390×844` 單欄大拇指操作區、手機橫向 `844×390`）。

## 使用者已確認的偏好、專案例外及原因

- **試作版標記**：`version.js` 維持標準格式 `const RELEASE = 'v001';`，介面頁首低調顯示 `v001 · Beta` 與純文字 `by TaiOne`（無大型品牌橫幅、無 emoji 圖示）。
- **分享二分（R053）**：屬個人即時檢測工具，分享連結按鈕置於「？」說明頁頂端（`#shareBtn`），守住主頁極簡。
- **Beta 雙語策略**：工具功能字串（`appText`）於 `v001 · Beta` 完整提供 `en` 與 `zh-TW`；共用更新／說明字串（`messages`）維持全 18 語系，其他 16 語系工具按鈕暫時退回英文（待轉正前補齊全 18 語系並過 5 角色 Persona QA）。
- **目錄名稱**：`tools/directory-names.json` 已填妥全 18 語系當地簡短名稱並通過 `validateDirectoryNames`。

## 檔案分工、資料保存、版本與快取機制

- `index.html` / `style.css` / `app.js`：主介面、響應式 Muji/Braun 風格排版、範例訊號引擎、WebRTC 鏡頭、Web Audio 麥克風波形與 5 秒 PCM WAV 錄音回放、左右聲道測試、就緒狀態與 JSON 匯出／還原。
- `locales.js`：18 語系共用 `messages` + `en`/`zh-TW` 工具 `appText` + `detectLanguage`。
- `version.js`：`const RELEASE = 'v001';`。
- `site.js`：Service Worker 雙快取隔離（`manual` / `browser`）與 `isSessionBusy()` 防中斷更新保護；GoatCounter 僅限正式站 `/mic-cam-check/`。
- `download.js` / `versions.js` / `sw.js` / `manifest.webmanifest`：離線單檔下載、按需歷史版本（`history/index.json` 為 `[]`）、離線安裝快取。
- `localStorage`：僅存非敏感偏好與最多 10 筆數值檢測摘要（鍵名 `mic-cam-check.state.v1`、`mic-cam-check.language`），損毀時自動清除回復預設。
- `offline.html`：由 `node tools/prepare-preview.mjs` 建置，內嵌 CSS／JS 與 MIT 授權全文，保留白名單內 `#feedback` 連結。

## 單檔離線版產生與驗收、授權和素材來源

- 自製幾何鏡頭＋聲波圖示：`tools/icons.mjs`（純 Node `zlib` 產出 `icons/app-180.png`、`192.png`、`512.png`）。
- 零外部 CDN、零第三方套件、零字型下載、零 40MB+ AI 模型、零 COOP/COEP 依賴。
- 授權：MIT License（`© 2026 TaiOne`），詳細權利紀錄見 `docs/RIGHTS.md`。

## 本次更新的通用偏好與範本同步狀態

- 依 `webapp-kit` 最新範本建立，`tools/verify.mjs` 同步配合 `isSessionBusy()` 調整更新保護測試；其餘標準驗證契約全數保留。
- 修正範本 `locales.js` 葡萄牙文 `pt.close` 誤植（`"Cerrar"` → `"Fechar"`）。

## 共用測試清單與 GitHub 公開目錄狀態

- **Local 測試清單（`webapp-kit/catalog.local`）**：已透過 `node tools/catalog.mjs --add mic-cam-check "Cam & Mic Check"` 與 `--refresh` 登記完成。
- **GitHub 公開目錄（`webApps`）**：**待 GH 發布員處理**（本對話依解耦鐵律未修改 `webApps`、未投遞佇列、未建倉推送）。

## 本機預覽、測試、建置及發布指令

```sh
node tools/prepare-preview.mjs
node --test tools/verify.mjs
node tools/preview.mjs
```

- 本機預覽：`http://127.0.0.1:4173/`（或透過 `webapp-kit` 共用清單 4417）。
- 後續由 GH 發布員單線執行：建立 `peterkuo/mic-cam-check`（Public）、推送 `main`、啟用 GitHub Pages（`main` 根目錄）、驗證正式站與 GoatCounter 請求、投遞 `directory-queue`（並確認 `webApps` 收錄新列與 18 語名稱）。

## GitHub 儲存庫、分支、Pages 來源、正式網址

- 分支：`main`（本機獨立 Git 儲存庫，尚未設定遠端 `origin`）。
- 待建遠端：`https://github.com/peterkuo/mic-cam-check`（Public）。
- 預定 Pages：`https://peterkuo.github.io/mic-cam-check/`（`main` 根目錄，含 `.nojekyll`）。
- 建議 GitHub About：`Private offline-ready camera FPS, microphone waveform/loopback & stereo L/R speaker test in your browser.`
- 建議公開清單 `webApps` 一行簡介草稿（待發布前與作者確認）：
  - `en`: `Check camera FPS, live mic waveform, 5s playback & stereo L/R headphones locally.`
  - `zh-TW`: `開會前本機快測鏡頭畫質 FPS、麥克風波形回放與左右聲道耳機，零上傳。`

## 統計、搜尋驗證及索引狀態

- GoatCounter 端點：`https://taione.goatcounter.com/count`，固定路徑 `/mic-cam-check/`、固定標題 `mic-cam-check`（本機／離線不觸發，待正式站上線後驗證）。
- Google Search Console：尚未設定（需待正式站上線後逐案處理）。

## 已測項目與結果、實機待測項目

### 已通過自動化驗證（2026-12-26）
- `node tools/prepare-preview.mjs`：`v001` 離線單檔建置成功。
- `node --test tools/verify.mjs`：全數通過（含 18 語系 `messages`、18 語系 `directory-names.json`、單檔無外連、SW 隔離、GoatCounter 隱私隔離、歷史索引、preview 放行、零孤兒互動控件）。
- `webapp-kit/tools/stability-lint.mjs mic-cam-check`：通過（詳見最終執行摘要）。
- 無頭瀏覽器（Microsoft Edge CDP）自動化驗收：
  - 零 `console.error` / `pageerror` / 失敗請求；
  - 桌面 `1280×800`、手機直向 `390×844`、手機橫向 `844×390` 無水平溢位，主按鈕可見、無遮擋、觸控 ≥ 44px；
  - `en` / `zh-TW` / `de` / `ar`（RTL）版面與切換正常；
  - 核心互動流程（範例畫面與波形動畫、鏡像／格線切換、範例錄音回放與清除、左／右／雙聲道／掃描音階、就緒狀態切換、JSON 匯出寫入歷史、重置、開啟「？」說明頁與分享複製、`offline.html` `file://` 實開互動、損毀 `localStorage` 自癒重載）全數通過。

### 待實機驗證（需真實硬體／HTTPS）
- iPhone / iPad Safari（HTTPS 正式站）：真實前後鏡頭切換、FPS/亮度讀數、`playsinline` 不全螢幕強制跳轉、5 秒真實麥克風 PCM WAV 錄音回放、即時監聽耳機防回授、加入主畫面圖示名稱與離線手動更新。
- Android Chrome（HTTPS 正式站）：鏡頭／麥克風授權與裝置切換、耳機左右聲道分離、PWA 安裝與更新。
- 桌面 Chrome / Edge / Safari：外接 USB 視訊鏡頭與麥克風熱插拔、1080p/720p/480p 切換。
- 正式站上線後：GoatCounter 實際請求送達與 `webApps` 公開目錄同步驗收。

## 已知限制與下一步

- **限制**：真實鏡頭與麥克風須在 `https://` 或 `localhost` 才能呼叫 `getUserMedia`；一般區網 HTTP IP 預覽時僅範例訊號與免權限耳機聲道測試可操作。
- **Beta 階段**：其餘 16 語系工具介面標籤暫以英文回退；轉正版前須補齊全 18 語系工具翻譯並通過 5 角色黑盒假人驗貨（Persona QA）。
- **下一步**：交由「GH 發布員」單線建立 GitHub 遠端儲存庫、推送 `main`、啟用 Pages 與投遞 `directory-queue`。

## GitHub 發布紀錄（GH 發布員）
- **發布時間**：2026-12-26T13:03:57.881Z
- **GitHub 儲存庫**：https://github.com/peterkuo/mic-cam-check（Public，分支 `main`）
- **Pages 來源**：`main` 根目錄（`/`）
- **正式網址**：https://peterkuo.github.io/mic-cam-check/
- **發布版號**：v001
- **公關佇列**：已透過 `publish-app.mjs mic-cam-check --sync --queue` 投遞至 `webApps` 待合批收錄。

- 2026-12-27 (v002): 依 R105/R154 補齊 `[hidden] { display: none !important; }` / `#toast:not(:popover-open):not(.show)` 防護，`stability-lint` 0 錯誤與 `stability-smoke` 8/8 通過。
