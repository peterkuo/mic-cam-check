# mic-cam-check 專案規則

此為獨立的 GitHub Pages Web App（**Cam & Mic Check｜鏡頭麥克風快測**，9 人陪審團公投榜 #038）。先讀全域指示指定的共用庫，或相鄰的 `../webapp-kit/AGENTS.md` 及其共用章節。無法存取時，讀 [完整規則快照](docs/WEBAPP-RULES.md)。本專案的具體例外優先。用繁體中文溝通。

- 每次施工先依共用開工流程檢查規範更新。已登記時從共用庫執行 `node tools/audit.mjs changes mic-cam-check`，核對收件匣和適用範圍。再按固定順序查本專案的 `README.md`、`docs/HANDOFF.md`、`docs/KNOWLEDGE.md`、`docs/RIGHTS.md` 和 Git 工作區；預設嚴格隔離不讀其他專案。討論定案、出現隱性技術取捨、解坑或換題時依共用庫 `docs/KNOWLEDGE.md` 自動記錄重點；使用者說「`收尾`」時依共用庫標準收尾 SOP 辦理。
- App 交付內容修改後先核對 `origin/main`，第一次預覽前執行 `node tools/prepare-preview.mjs` 編下一版並建置離線單檔，再跑 `node --test tools/verify.mjs` 及無頭瀏覽器驗收。用 `node tools/preview.mjs` 預覽。
- **新 App 首發 GH 單線解耦**：本機完成驗收、乾淨 `git commit`、填妥 `tools/directory-names.json` 與 `docs/HANDOFF.md`（標註「待 GH 發布」）、登記 Local `catalog.mjs` 並釋放鎖，後續由常駐窗口「**GH 發布員**」單線排隊建倉與啟用 Pages。

## 新舊 App 交付重點

- 版號格式：`version.js` 維持 `const RELEASE = 'v001';`，試作期介面顯示 `v001 · Beta`（轉正前須通過 [5 角色黑盒假人驗貨](../webapp-kit/docs/PERSONA-QA.md) 再移除 `Beta` 標記）。
- 瀏覽器／清單開啟自動查版，主畫面獨立安裝版只在「？」按「檢查更新並安裝」才更新（且 `isSessionBusy()` 於鏡頭、麥克風開啟或錄音中擋下重載）。離線 HTML 單檔固定版本。
- 保留「？」歷史版本機制（首發 `history/index.json` 為 `[]`）、頂部安全區留白（`--top-gap`）與 `by TaiOne` 純文字署名。
- `tools/directory-names.json` 須維持 18 語系完整簡短當地名稱。

## 本專案特有需求與類別

- **地區分類**：**(C) 可泛化工具**（無硬地區限定，公開清單不加 `data-region`）。
- **分享二分（R053）**：個人即時檢測工具，分享按鈕收進「？」說明頁頂端（`#shareBtn`），維持主畫面極簡。
- **Beta 語系策略**：`v001 · Beta` 提供完整 `en` + `zh-TW` 雙語工具介面；`messages` 保留全 18 語系共用說明／更新文字，其他 16 語系的工具按鈕暫時退回英文，待轉正前補齊全 18 語系。
- **純前端與 iOS Safari 防護**：零後端、零 CDN、零 40MB+ AI 模型、零 COOP/COEP 依賴；錄音採用 Web Audio PCM WAV 封裝（上限 5 秒 Mono、立即 `URL.revokeObjectURL`），聲道分離具 `StereoPannerNode` / `ChannelMergerNode` 雙重相容，`<video>` 強制 `playsinline muted autoplay`，離頁／重置必 `track.stop()` 釋放硬體燈號。
- **開箱即用範例模式**：無權限／無硬體／HTTP 區網環境自動維持互動式範例測試畫面、範例波形與範例回放音檔，且耳機左右聲道測試完全免權限即可播放。
- **紀錄與備份**：僅於 `localStorage` 保存非敏感偏好與最多 10 筆數值檢測摘要，支援一鍵匯出／還原 JSON 備份（絕不保存或上傳任何影像、音訊或截圖）。
