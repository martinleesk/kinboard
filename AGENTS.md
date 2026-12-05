# AGENTS.md — 神裔棋盤 Kinboard 開發與協作規範

本文件為所有 AI 開發代理與人類貢獻者的唯一開發規範。開始修改任何程式碼前，請先閱讀本文件。

---

## 1. 專案技術棧與架構原則

- **執行環境**：純靜態網頁（Vanilla ES Modules + HTML5 + CSS3），透過 `importmap` 載入本地 vendored `vendor/three`（Three.js `^0.170.0`），**零建置（No Bundler）**，直接部署於 GitHub Pages（根目錄 `/` + `.nojekyll`）。
- **測試框架**：Node.js 內建 `node --test`（`npm test`），目前共 80 個自動化測試案例。
- **目錄職責**：
  - `index.html` / `js/main.js` / `css/styles.css`：主模式《神裔棋盤》入口、事件綁定與樣式。
  - `arena.html` / `js/arena-engine.js` / `js/arena-ui.js` / `js/arena-audio.js` / `css/arena.css`：方案 A 原型《神裔對決 Kinboard Arena》。
  - `js/table.js`、`js/rules.js`、`js/flow.js`、`js/state.js`：核心規則與純狀態機（**禁止直接操作 DOM**）。
  - `js/boss.js`、`js/tactics.js`、`js/vote.js`、`js/trials.js`、`js/view.js`、`js/passives.js`、`js/demons.js`、`js/goals.js`：獨立玩法子系統（純函式／資料驅動）。
  - `js/render.js`、`js/board-view.js`、`js/hero-stage.js`、`js/scenery-stage.js`、`js/diorama.js`、`js/map-pan.js`：2D HUD 與 Three.js 3D 視覺層。
  - `test/*.test.js`：單元測試與回歸測試。
  - `tools/`：Python 資產建置與匯入腳本（非瀏覽器執行期檔案）。

---

## 2. 程式風格規範

1. **ES Modules 與零相依原則**：
   - 使用標準相對路徑匯入（附 `.js` 副檔名），不引入需要 Vite / Webpack / Babel 轉譯的語法。
   - 新增任何第三方函式庫必須先經製作人同意，且需確保 GitHub Pages 零建置可運作。
2. **邏輯與視圖分離（Pure State vs. UI）**：
   - 所有遊戲規則、數值結算、AI 決策必須寫在純 JS 模組中（不依賴 `window` / `document`），確保可由 `node --test` 直接驗證。
   - 切勿繼續將新玩法邏輯塞進已過於龐大的 `js/render.js`（2,039 行）或 `js/table.js`（1,555 行）；新功能應拆分為獨立模組並透過明確介面呼叫。
3. **命名與註解**：
   - 檔名採 `kebab-case.js`；函式與變數採 `camelCase`；常數表採 `UPPER_SNAKE_CASE`。
   - 保留既有檔案的註解與 docstring，除非對應邏輯已修改。
   - 使用者可見文案一律使用**繁體中文**。
4. **樣式與響應式設計**：
   - `css/styles.css` 與 `css/arena.css` 均須維護行動裝置斷點（至少涵蓋 `<= 640px` 手機直向／橫向與 `<= 980px` 平板），按鈕觸控區建議不小於 `44x44px`。

---

## 3. 絕對不能動的核心規則與禁區（Do-Not-Touch）

未經製作人明確書面指示，**嚴禁修改或破壞以下項目**：

1. **六席與角色制度鎖定**：
   - 主模式固定六席、英雄不可重複、空位由 AI 補齊。
   - 血脈僅作圖鑑分類，**不得恢復共用種族被動**（英雄被動歸屬個人），種族不綁定好人／叛徒。
   - 40 位英雄名單與前 6 位核心英雄（赫拉克勒斯、珀爾修斯、宙斯、哈迪斯、波塞冬、雅典娜）的鎖定五維不可隨意改動。
2. **六則故事鎖定規則**：
   - 歸航、斬怪、圍城、冥途、金羊毛、神戰的陣營比（5v1 / 4v2）、前 6 種小惡魔數值與勝敗條件受 `test/roster.test.js`、`test/table.test.js` 等測試鎖定，不得破壞。
   - 走路不擲骰（步數＝速度）；開局一次攤開專用地圖；無手牌上限。
3. **既有自動化測試保護**：
   - 嚴禁刪除、跳過（`skip`）或放寬既有 `test/*.test.js` 的斷言來「讓測試通過」。
   - 每次提交前必須執行 `npm test` 並確保 **100% 通過**。
4. **部署與基礎設定檔案**：
   - 不得刪除 `.nojekyll` 或破壞 `index.html` 的 `importmap` 路徑，避免 GitHub Pages 失效。
   - 不得未經同意刪除或覆寫 `assets/heroes/fal/` 等原始 3D 資產（若要壓縮或移至 Git LFS，須另開獨立 Issue 與 PR 審核）。
5. **分支保護原則**：
   - **禁止直接 commit / push 至 `main` 分支**。

---

## 4. 開發與 Pull Request 工作流程

所有開發工作（包含文件、功能、修復、重構）皆須遵守以下流程：

1. **建立 Issue**：先在 GitHub Issues 確認或建立對應任務，並標記優先順序（`P0-critical` / `P1-high` / `P2-medium` / `P3-low`）。
2. **從 `main` 開獨立分支**：
   - 命名規則：`feat/<short-name>`、`fix/<short-name>`、`docs/<short-name>`、`refactor/<short-name>`。
3. **開發與自我驗證**：
   - 實作變更並補齊對應單元測試。
   - 執行 `npm test` 確認全數通過。
   - 如有介面變動，須確認桌面與手機螢幕寬度（如 390×844）版面正常且無 Console 報錯。
4. **發起 Pull Request**：
   - PR 標題清楚說明變更內容，內文附上關聯 Issue（如 `Closes #1`）、變更摘要與測試結果。
   - **等待製作人審核核准後才合併至 `main`**，代理不得自行合併。
5. **同步工作室紀錄**：
   - 重要里程碑、設計決策與版本進展同步記錄於 Google Drive `AI-Agents/Game/`。
