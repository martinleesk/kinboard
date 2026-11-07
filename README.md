# 神裔棋盤 Kinboard

古地中海風格的戰棋＋卡牌。單人、本地、靜態網頁。沒有帳號、沒有後端、沒有付款。

## 這一版

- 開局選擇血脈。四種被動都會生效。
- 十二張牌洗成牌庫，起手三張，每回合打出一張，下回合補回三張。棄牌在牌庫用盡時洗回。
- 哨衛・維瑞克固定是惡魔，攻擊造成傷害時會吸血。

名稱（阿斯托、維瑞克、神裔棋盤）是原創占位，用來避開現代作品的角色與商標。類型方向借用古典戰棋與神話題材，不引用受保護的原文或角色。

## 現在能玩什麼

首頁先選血脈，然後可以連打數回合：

1. **擲骰**：一顆六面骰，點數等於移動點。半人神額外 +1。
2. **移動／攻擊**：點亮格，一次走一格。和哨衛上下左右相鄰時可攻擊。
3. **出牌**：手牌三張，每回合最多一張。武器、防具、技能各四張。
4. **結束回合**：哨衛擲骰、直線靠近，相鄰就攻擊。若造成傷害，惡魔被動會讓它回復 1 點生命。下回合把手牌補回三張。

血脈：

| 血脈 | 被動 | 時機 |
| --- | --- | --- |
| 凡人 | 擊倒對手時回復 2 點生命 | 擊倒 |
| 半人神 | 自己的回合額外 1 點移動 | 回合開始 |
| 神 | 本局第一次受到的傷害完全抵消 | 受傷 |
| 惡魔 | 攻擊造成傷害時回復 1 點生命 | 攻擊 |

起始位置隔一格，所以任何骰面都能在第一回合靠近並攻擊。生命歸零會結束這一局。重新開始可以換血脈。

還沒做的：地形效果、複數單位、存檔、連線。遺跡和林地仍是裝飾。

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
js/cards.js         十二張牌與洗牌
js/races.js         四種血脈與被動
js/state.js         開局狀態
js/render.js        畫面更新
test/rules.test.js  回合規則測試
```

## 路線圖

### MVP（仍是單人、本地）

- 四種血脈的被動、十二張牌、抽牌與棄牌洗回，已經接上。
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

A warm, static Mediterranean-flavored tactics-and-cards game. Single-player and local. There are no accounts, no backend, and no payments.

## This version

- Pick a bloodline before the bout. All four passives are live.
- Twelve cards are shuffled. You draw a hand of three, play one per turn, and refill to three on the next turn. An empty deck reshuffles the discard.
- Warden Verek is a demon. Landing a hit heals him for 1.

Names (Astor, Verek, Kinboard) are original placeholders so the prototype does not borrow characters or marks from modern works. The theme only borrows the genre: an ancient board, a die, and a few divine bloodlines.

## What you can play

Pick a bloodline, then play several turns:

1. **Roll.** A d6. That is your movement. A demigod adds 1.
2. **Move or attack.** Click a lit cell to step one square. Attack when you share an edge with the warden.
3. **Play a card.** Hand of three, one card a turn. Four weapons, four armors, four skills.
4. **End the turn.** The warden rolls, walks straight toward you, and strikes if adjacent. A damaging hit heals the demon by 1. Your next turn refills the hand to three.

Bloodlines:

| Bloodline | Passive | When |
| --- | --- | --- |
| Mortal | Heal 2 on a kill | Kill |
| Demigod | +1 movement on your turn | Turn start |
| Deity | The first hit you take this bout is negated | Damaged |
| Demon | Heal 1 when your attack deals damage | Attack |

The units start one square apart, so every roll can close and attack on turn one. At 0 HP the bout ends. Restart to pick a different bloodline.

Still ahead: terrain rules, extra units, saves, and networking. Ruins and groves are still decoration.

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
js/cards.js         twelve cards and shuffle
js/races.js         four bloodlines and passives
js/state.js         opening state
js/render.js        DOM updates
test/rules.test.js  rule tests
```

## Roadmap

### MVP (still local, single-player)

- The four passives, the twelve-card deck, and discard recycling are in.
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
