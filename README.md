# 神裔棋盤 Kinboard

古地中海風格的戰棋＋卡牌。單人、本地、靜態網頁。沒有帳號、沒有後端、沒有付款。

## 五個畫面

1. 開始：左上角係遊戲名。正中係 Steam 登入盒，「開始遊戲」喺盒入面。未開用戶端時用本機登入。正式包裝可設定 `KinboardSteam.login`、`KinboardSteam.invite` 同 `KinboardSteam.addFriend`，見 `js/steam.js`。
2. 選人：先選血脈，再選該血脈裡的人物。選定後睇五角同被動，按「確定」先去對局。
3. 對局：單人亦經此畫面。4–6 席，空位由電腦補上。「邀請好友」有 Steam 就送出，未開用戶端就說明。
4. 海圖：沿路翻板、自行轉方向、門同角仔。
5. 結算：勝敗、揭開叛徒、讚、加好友。對局中可按「結束對局」直接進入。

底欄可以去玩家、人物圖鑑、系統設定。玩家頁可以改顯示名同稱號，紀錄同最近對局記喺本機。圖鑑用血脈篩選，圖像大小可調，詳情有力量、防禦、速度、精神、智力同被動。設定裡音效同語言先記低，全螢幕會呼叫瀏覽器。

宙斯另外有一隻 **AI 草模**（`assets/models/zeus-draft.glb`）。本機冇 GPU、亦冇 Meshy／Tripo API key，所以用開源 **TripoSR**（Stability AI／Tripo）喺 CPU 由插畫裁出嘅單人圖重建。選角、圖鑑詳情可以拖轉，棋盤角仔會慢轉。畫面標住「AI 草模 · 非正式美術」。2D 插畫仍然係卡面同其他英雄。

## 這一版

本地可玩的垂直切片，四人到六人，缺席由電腦補上。聯機留到之後。

- 碼頭選人數同角色。同一界可以坐在一起。赫拉克勒斯、珀爾修斯在人界，宙斯在天界，哈迪斯在地獄。血脈被動仍在。
- 開局只露出三界起點。門、路形同海洋都要翻開先出現。跨界要等門翻出來，再站在門上走過去。
- 海洋擋路。`canCrossSea` 是之後船或技能的入口，這一版不會發船。
- 板塊不標地名。陸地有直行、轉彎、分叉、掘頭（另有十字）。開發之後要自己轉 0/90/180/270，路對路先確認落地。左下角印記抽出同一印記的牌。
- 牌分三類：道具（武器、防具）、事件（擲骰，有機會打開歸航）、詛咒（預兆。擲骰有賞有罰，累積到 3 觸發作祟）。
- 開局身份保密。作祟時揭開至少一名叛徒；六人時兩名。忠魂要擊倒叛徒。叛徒要擊倒忠魂，或站上天界起點。

名稱用的是公有領域的古典神話人物，不取現代作品裡的角色。

## 現在能玩什麼

1. **選英雄**：四張肖像。被動跟血脈走，不跟故事走。
2. **擲骰**：點數是腳程。半人神額外 +1。每回合還能沿相連陸地揭開一塊。
3. **移動／攻擊**：走到相鄰的陸地。海洋不能踏，也不能從海上繼續揭開。和敵人相鄰就可以打。
4. **出牌**：手牌三張，每回合一張。下回合補回三張。
5. **探索**：揭開板塊時，抽與左下角印記相同的探索牌。道具進手牌或加狀態，詛咒扣生命、移動或攻擊，會講故事的事件才打開選擇。

血脈：

| 血脈 | 被動 | 時機 |
| --- | --- | --- |
| 人類 | 擊倒對手時回復 2 點生命 | 擊倒 |
| 半人神 | 自己的回合額外 1 點移動 | 回合開始 |
| 神 | 本局第一次受到的傷害完全抵消 | 受傷 |
| 惡魔 | 攻擊造成傷害時回復 1 點生命 | 攻擊 |

生命歸零會結束這一局。返回碼頭可以換英雄。

還沒做的：另外三則神話的選項、複數單位、存檔、連線。陸地與海洋、三界分帶已經接上。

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
js/heroes.js        四位英雄與血脈綁定
js/tiles.js         三界板塊：陸地、海洋、印記
js/map.js           沿陸地擴張、海洋阻隔、回合收束
js/stories.js       四條神話，歸航可玩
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

A local vertical slice for four to six seats. Empty seats are filled by the computer. Online play is later.

- Pick a count and a hero per seat. Two heroes may share a realm. Heracles and Perseus start in the mortal world, Zeus in heaven, Hades in hell.
- Each realm has a start and at least one gate. Crossing realms happens only while standing on a gate.
- Sea blocks movement. `canCrossSea` is the later hook for a ship or skill. This slice never grants one.
- Tiles have no place names. Developing land draws the card with the same bottom-left mark.
- Cards are items, events, and curses. An event may open the homecoming story. Curses are omens; at three, the haunt reveals at least one traitor.
- Loyal seats win by defeating every traitor. Traitors win by defeating the loyal seats or by standing on heaven's start.
- Stories open from event cards, not from a tile id. In this slice the first exploration card is the homecoming event, with two choices. The monster, siege, and underworld events are stubs and do not open a choice.
- The turn is still roll, expand or move, fight if someone is there, play one card, end. The deck and passives are unchanged.

Names (Astor, Verek, Kinboard) are original placeholders so the prototype does not borrow characters or marks from modern works. The theme only borrows the genre: an ancient board, a die, and a few divine bloodlines.

## What you can play

1. **Pick a hero.** Four portraits. The passive follows the bloodline.
2. **Roll.** The face is movement. A demigod adds 1. Each turn can also reveal one tile that touches land.
3. **Move or attack.** Step onto neighboring land. Sea cannot be entered, and it does not extend the chart. Attack when an enemy shares an edge.
4. **Play a card.** Hand of three, one a turn, refill next turn.
5. **Explore.** Revealing a tile draws the exploration card with the same mark. Only a story-capable event opens the choice.

Bloodlines:

| Bloodline | Passive | When |
| --- | --- | --- |
| Mortal | Heal 2 on a kill | Kill |
| Demigod | +1 movement on your turn | Turn start |
| Deity | The first hit you take this bout is negated | Damaged |
| Demon | Heal 1 when your attack deals damage | Attack |

At 0 HP the voyage ends. Return to the harbor to pick another hero.

Still ahead: the other three myths, extra units, saves, and networking. Land, sea, and the three realms are in this version.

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
js/heroes.js        four heroes bound to bloodlines
js/tiles.js         twelve chart tiles
js/map.js           adjacent expansion and turn end
js/stories.js       four myths; homecoming is playable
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
