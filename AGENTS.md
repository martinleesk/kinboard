# AGENTS.md — 神裔對決 Kinboard Duel 開發與協作規範

本文件為所有 AI 開發代理與人類貢獻者的唯一開發規範。開始修改任何程式碼前，請先閱讀本文件。

> 歷史封存備註：早期 6 席 3D《神裔棋盤》原型已依製作人書面決議封存於 Git Tag `archive/kinboard-boardgame-v1`，本專案現行唯一主力產品為 **《神裔對決 Kinboard Duel》**（目標面向 Web 與 Steam 付費商業發行）。

---

## 1. 專案技術棧與架構原則

- **執行環境**：純靜態網頁（Vanilla ES Modules + HTML5 + CSS3 + Web Audio API + Canvas 2D），**零建置（No Bundler）**，直接部署於 GitHub Pages（根目錄 `/` + `.nojekyll`），並保持與 Electron / Tauri Steam 封裝完全相容。
- **測試框架**：Node.js 內建 `node --test`（`npm test`）。
- **目錄職責**：
  - `index.html` / `duel.html`（自動導向 `index.html`）：《神裔對決 Kinboard Duel》主入口。
  - `js/duel-cards.js`、`js/duel-engine.js`、`js/duel-ai.js`、`js/duel-meta.js`、`js/firebase-config.js`、`js/duel-online.js`：核心規則、牌組、存檔與線上同步純邏輯層（**禁止直接依賴 DOM**，必須可由 `node --test` 驗證）。
  - `js/duel-audio.js`：高精度 Web Audio 管弦合成＋立體聲卷積混響引擎（大廳／對戰動態 BGM、利刃重擊／盾擊 Foley 音效、回合倒數滴答與華麗交響凱旋樂章）。
  - `js/duel-fx.js`、`js/duel-icons.js`、`js/duel-hub.js`、`js/duel-ui.js`、`css/duel.css`：日韓商業級 UI、物理衝鋒／斬擊 VFX、60fps 勝方粒子演出與互動事件層。
  - `firestore.rules`、`firebase.json`：Firebase Spark 免費層最小權限安全規則與託管設定。
  - `assets/duel/`：統一高水準日韓賽璐璐 SSR 角色立繪與場景背景圖。
  - `test/*.test.js`：單元測試與回歸測試。

---

## 2. 程式風格規範

1. **ES Modules 與零相依原則**：
   - 使用標準相對路徑匯入（附 `.js` 副檔名），不引入需要 Vite / Webpack / Babel 轉譯的語法。
   - 新增任何第三方函式庫必須先經製作人同意，且需確保 GitHub Pages 零建置可運作。
2. **邏輯與視圖分離（Pure State vs. UI）**：
   - 所有遊戲規則、數值結算、AI 決策、牌組驗證、回合倒數規則與狀態序列化必須寫在純 JS 模組中（不依賴 `window` / `document`），確保可由 `node --test` 直接驗證。
   - 新子系統應拆分為獨立模組，避免單檔過度膨脹。
3. **命名與文案**：
   - 檔名採 `kebab-case.js`；函式與變數採 `camelCase`；常數表採 `UPPER_SNAKE_CASE`。
   - 保留既有檔案的註解與 docstring，除非對應邏輯已修改。
   - 使用者可見文案一律使用**繁體中文**。
4. **樣式與響應式設計**：
   - `css/duel.css` 須維護桌面（`1440×900`）、平板（`<= 980px`）、手機橫向（`844×390`）與直向（`<= 640px`）斷點，互動按鈕／下拉選單觸控高度不小於 `44px`。

---

## 3. 核心保護原則（Do-Not-Touch）

1. **自動化測試保護**：
   - 嚴禁刪除、跳過（`skip`）或放寬既有 `test/*.test.js` 的斷言來「讓測試通過」。
   - 每次提交前必須執行 `npm test` 並確保 **100% 通過**。
2. **部署與安全規則保護**：
   - 不得刪除 `.nojekyll`。
   - 修改 `firestore.rules` 時必須遵循最小權限原則（Default Deny-All、禁止無限制 `list` 查詢、嚴格欄位與狀態機驗證）。
3. **分支保護原則**：
   - **禁止直接 commit / push 至 `main` 分支**。

---

## 4. 開發與 Pull Request 工作流程

1. **建立 Issue**：先在 GitHub Issues 確認或建立對應任務，並標記優先順序（`P0-critical` / `P1-high` / `P2-medium` / `P3-low`）。
2. **從 `main` 開獨立分支**：命名規則 `feat/<short-name>`、`fix/<short-name>`、`docs/<short-name>`、`refactor/<short-name>`。
3. **開發與自我驗證**：補齊單元測試、執行 `npm test` 100% 通過，並驗證桌面與手機版面且無 Console 報錯。
4. **發起 Pull Request**：附上關聯 Issue（如 `Closes #27`）、變更摘要與測試結果，**等待製作人審核核准後才合併至 `main`**，代理不得自行合併。
