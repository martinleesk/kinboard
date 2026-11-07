# 神裔棋盤 Kinboard

古地中海風格的戰棋＋卡牌，目前只是**可玩的空殼**。單人、本地、靜態網頁，之後才能長成可上架的產品。這一版沒有帳號、沒有後端、沒有付款。

名稱（阿斯托、維瑞克、神裔棋盤）是原創占位，用來避開現代作品的角色與商標。類型方向借用古典戰棋與神話題材，不引用受保護的原文或角色。

## 現在能玩什麼

打開首頁就能走完一回合：

1. **擲骰**：一顆六面骰，點數等於移動點。
2. **移動／攻擊**：點亮格，一次走一格。和哨衛上下左右相鄰時可攻擊（按鈕或直接點單位）。
3. **出牌**：武器、防具、技能各一張樣卡，每回合最多打出一張。
4. **結束回合**：哨衛會擲骰、朝你直線靠近，相鄰就攻擊。

起始位置隔一格，所以任何骰面都能在第一回合靠近並攻擊。生命歸零會結束這一局，可重新開始。

尚未實作、只留資料或掛鉤：

- 種族：凡人、半人神、神、惡魔。被動會在回合開始、攻擊、受傷、擊倒時被呼叫，但效果是空的。
- 地形（遺跡、林地）只是裝飾。
- 沒有抽牌、牌庫、複數單位、存檔、連線。

## 本地執行

需要一個靜態檔案伺服器。ES modules 無法用 `file://` 直接打開。

```bash
python3 -m http.server 47321 --bind 127.0.0.1
```

瀏覽器打開 <http://127.0.0.1:47321>。手機與電腦同一網路時，把位址換成電腦的區網 IP 即可預覽。

若已安裝 Node.js，也可以：

```bash
npm start
```

規則測試（不需要瀏覽器）：

```bash
node --test
```

## 部署到 GitHub Pages

專案是零建置的靜態站，檔案就在儲存庫根目錄。

1. 把 `main` 推上 GitHub。
2. 儲存庫 **Settings → Pages**。
3. **Build and deployment** 選 **Deploy from a branch**。
4. Branch 選 `main`，資料夾選 **`/ (root)`**。
5. 儲存後等站點網址出現。不需要 build 指令。

已附上 `.nojekyll`，避免 Jekyll 忽略底線開頭的檔案。若將來放到子路徑，頁面裡的 `./css` 與 `./js` 相對路徑仍可用。

Origin 或同類的靜態頁面服務也一樣：把這個目錄當網站根目錄即可。本任務不負責替儲存庫命名、改公開範圍或按下發布。

## 專案結構

```
index.html          頁面
css/styles.css      奶油色、可在手機上讀的介面
js/main.js          畫面事件、骰子動畫、哨衛行動播放
js/rules.js         回合規則
js/ai.js            哨衛的直線假人
js/cards.js         三種樣卡
js/races.js         四種種族與空白被動
js/state.js         開局狀態
js/render.js        畫面更新
test/rules.test.js  回合規則測試
```

## 路線圖

### MVP（仍是單人、本地）

- 把四種種族的被動寫成真正效果。
- 牌庫、抽牌、棄牌，以及更多原創卡。
- 地形開始影響移動或掩護。
- 複數單位、勝敗以外的目標、本地存檔（`localStorage` 即可）。
- 仍不加入帳號與伺服器。規則函式保持純資料輸入，方便以後搬到多人。

### 多人

- 先做房間代碼的回合轉送，不必先做帳號。
- 規則模組可改由主持端執行，客戶端只送「擲骰、移動、攻擊、出牌、結束」。
- 斷線、重連、觀戰之後再說。

### 上架（Steam／手機）

- 網頁版先成為規則與內容的來源。
- Steam 用桌面殼包同一套靜態遊戲；手機延續現在的窄螢幕排版，再補觸控手感與離線包裝。
- 商店帳號、付費與平台服務留到這個階段，不提前做。

---

# Kinboard

A warm, static prototype of a Mediterranean-flavored tactics-and-cards game. This repository is a **playable shell**, not the shipped product. It is single-player and local. There are no accounts, no backend, and no payments.

Names (Astor, Verek, Kinboard) are original placeholders so the prototype does not borrow characters or marks from modern works. The theme only borrows the genre: an ancient board, a die, and a few divine bloodlines.

## What you can play

One round on the home page:

1. **Roll.** A d6. The face is your movement.
2. **Move or attack.** Click a lit cell to step one square. Attack when you share an edge with the warden — use the button, or click the unit.
3. **Play a card.** One sample weapon, armor, and skill. One card per turn.
4. **End the turn.** The warden rolls, walks straight toward you, and strikes if it is adjacent.

The two units start one square apart, so every roll can close and attack on turn one. At 0 HP the bout ends and you can restart.

Stubs only:

- Races: mortal, demigod, deity, demon. Passive hooks run on turn start, attack, damage, and kill, and apply nothing.
- Ruins and groves are decoration.
- No draw pile, extra units, saves, or networking.

## Run locally

ES modules need a static server. Do not open `index.html` via `file://`.

```bash
python3 -m http.server 47321 --bind 127.0.0.1
```

Open <http://127.0.0.1:47321>. On a phone, use the computer's LAN address.

With Node.js:

```bash
npm start
npm test
```

`npm test` runs `node --test` against the turn rules.

## GitHub Pages

The site is zero-build. Pages should serve the repository root.

1. Push `main`.
2. **Settings → Pages**.
3. **Deploy from a branch**.
4. Branch `main`, folder **`/ (root)`**.
5. Save and wait for the site URL. There is no build command.

`.nojekyll` is included so Jekyll will not drop underscored files. Relative `./css` and `./js` URLs also work if the site is hosted under a project path.

An Origin Pages–style static host can serve this same directory as the site root. Naming, visibility, and publishing are intentionally left for a later decision.

## Layout

```
index.html          page
css/styles.css      cream UI, readable on a phone
js/main.js          input, die animation, warden playback
js/rules.js         turn rules
js/ai.js            straight-line dummy opponent
js/cards.js         three sample cards
js/races.js         four races and empty passives
js/state.js         opening state
js/render.js        DOM updates
test/rules.test.js  rule tests
```

## Roadmap

### MVP (still local, single-player)

- Real passive effects for all four races.
- A deck, draw, discard, and more original cards.
- Terrain that changes movement or cover.
- More units, goals beyond last one standing, and a `localStorage` save.
- Still no accounts or server. Keep the rules as plain data in, plain data out, so multiplayer can reuse them.

### Multiplayer

- Relay turns with a room code before adding accounts.
- Run the same rules on a host. Clients send roll, move, attack, play, and end.
- Disconnects, reconnects, and spectating come after that.

### Store (Steam / mobile)

- The web build stays the source of rules and content.
- Steam can wrap that static build in a desktop shell. Mobile keeps the narrow layout and later adds touch feel and offline packaging.
- Store accounts, payments, and platform services belong to this stage, not earlier.
