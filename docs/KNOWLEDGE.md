# mic-cam-check 專案知識庫

> 最後壓縮日期：2026-12-26（初始建立）
> 本檔為 `mic-cam-check` 專案專屬知識（純標準 Markdown、隨專案 Git 保存；壓縮後建議 ≤ 150 行）。完整規則見 `../webapp-kit/docs/KNOWLEDGE.md`。

## ⚠️ 待裁決衝突／待確認是否過時

（目前無）

## 🎯 第一層：願景、憲法與真人原話（神聖不可動區）

### 專案願景與「為什麼要做」
- 開會前 10 秒確認鏡頭畫質／FPS、麥克風波形／5 秒回放與耳機左右聲道分離，100% 純本機零上傳、零廣告、零登入，打開即可互動測試。

### 🏛️ 不可動憲法原則
- 嚴守零後端、零外部 CDN、零 40MB+ AI 模型與零 COOP/COEP 依賴；所有影像幀、錄音與截圖僅留裝置記憶體，絕不上傳。
- 開箱即有可互動的範例測試訊號（無權限／無硬體也能完整操作），耳機左右聲道測試免權限即可播放。
- 分享按鈕收進「？」說明頁頂端（R053），維持主畫面極簡。

### 🗣️ 真人關鍵原話摘錄（原汁原味保留）
- `2026-12-26`：「視訊會議鏡頭與麥克風快測 Cam & Mic Check（9 人陪審團公投榜 #038），開會前才發現麥克風沒聲音或鏡頭糊掉超尷尬 → 本地預覽相機畫質/FPS、即時波形監聽麥克風回放與左右聲道耳機音頻測試。」
- `2026-12-26`：「嚴防 iOS Safari 記憶體與相容性坑（無 40MB+ AI 模型、無需 COOP/COEP 的 FFmpeg.wasm；若屬紀錄型工具必附一鍵 JSON 備份與 PWA 加入主畫面引導）。」

## 💡 第二層：給人看的技術真相與決策依據（消滅 AI 黑盒）

- `2026-12-26`｜**為何用 PCM WAV（ScriptProcessorNode）取代 MediaRecorder**：不同瀏覽器（特別是 iOS Safari vs Chrome）對 `audio/webm` / `audio/mp4` 支援差異大；改以 Web Audio 直接錄取最多 5 秒單聲道 PCM 並封裝標準 WAV（上限約 480KB Int16），跨瀏覽器 100% 可回放且記憶體極小、零外部編解碼器。代價：無壓縮故刻意限制最長 5 秒。
- `2026-12-26`｜**區網 HTTP 預覽無法開真實鏡頭**：瀏覽器規定 `navigator.mediaDevices.getUserMedia` 僅在 `https://` 或 `localhost`/`127.0.0.1` 開放。因此內建互動式「範例訊號」模式，讓手機掃區網 QR 或無頭測試環境仍可完整操作體驗；真實硬體需待 GitHub Pages HTTPS 上線後實測。
- `2026-12-26`｜**Beta 雙語與 `messages` 結構**：`verify.mjs` 要求 `messages` 維持 18 語系且覆蓋所有 `data-text`。故共用介面維持 18 語系，工具專屬字串（`appText`）以 `data-i18n` 管理，Beta 期先提供完整 `en` + `zh-TW`，其餘 16 語系自動退回英文，轉正前補齊不重工。

## ⭐ 第三層：核心決策與踩坑解法（按重要度排序）

### 關鍵決策
- `2026-12-26`｜立體聲相容雙軌｜優先使用 `StereoPannerNode`，缺席時自動退回 `ChannelMergerNode(2)` 左右分流，避免舊版 WebKit 無法分離左右聲道。
- `2026-12-26`｜更新防中斷｜`site.js` 的 `canApplyUpdate()` 委派給 `isSessionBusy()`，只要鏡頭、麥克風開啟或錄音中就絕不強制重載。
- `2026-12-26`｜無外部依賴圖示｜`tools/icons.mjs` 以純 Node `zlib` SDF 反鋸齒繪製鏡頭光圈＋聲波圖示。

### 踩坑與解法
- `2026-12-26`｜`offline.html` 嚴格禁止 `fetch(` 字串｜若 `app.js` 含任何 `fetch(` 會導致 `verify.mjs` 失敗；全工具採純本機 Web API 與 JSON FileReader，零網路請求。
- `2026-12-26`｜範本 `locales.js` 葡萄牙文 `pt.close` 誤植為 `"Cerrar"`（西班牙文）｜已在專案中修正為 `"Fechar"`（`[promote:global]` 建議回饋 `webapp-kit` 範本）。

### 🚫 故意不做／已否決方案（Anti-Patterns）
- `2026-12-26`｜不導入虛擬背景／AI 美顏模型或 FFmpeg.wasm｜體積龐大、需 COOP/COEP 並容易在 iOS Safari 記憶體崩潰。
- `2026-12-26`｜不在主畫面放行銷標語、假評分或分享按鈕｜違背 TASTE.md 與 R053 分享二分。

## 📥 第四層：近期討論收件區（待壓縮）

（目前無）
