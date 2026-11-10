# 神裔棋盤 Kinboard

古地中海風格的戰棋＋卡牌。單人、本地、靜態網頁。沒有帳號、沒有後端、沒有付款。

## 畫面順序

1. 登入：沒有人物圖。右上角係「系統設定」。底欄不再放「玩家」「人物圖鑑」。未開用戶端時用本機登入。登入成功直接進入主畫面，中間沒有開局頁。正式包裝可設定 `KinboardSteam.login`、`KinboardSteam.invite` 同 `KinboardSteam.addFriend`，見 `js/steam.js`。
2. 主畫面：玩家、人物圖鑑、骰仔設定、系統設定、開始遊戲。底下另有好友、郵箱、戰績、教學、活動、商店。商店標明即將推出。
3. 模式：按開始遊戲後先選「單一」或「多人連線」，再選人數。
4. 選人：先選血脈，該血脈的人物在下方。右側係大肖像、五角、技能同被動。右下角「確定」，確定之後先出現「準備並開始」。多人連線可以「邀請好友」；單人這顆鈕是停用的，空位由電腦補上。
5. 海圖：輪到誰有橫幅同倒數（預設 30 秒，可在系統設定改）。銀河骰只在該次擲骰出現，擲完收起。五角基礎值是 2 到 6；任一屬性被打到 0 就倒下。步行骰數等於速度，點數和就是步數。事件同詛咒骰數等於精神，總點對照門檻或單雙。戰鬥骰數等於力量，總點要高過對方防禦才命中。武器、防具各一件，再抽到可以替換或棄置。詛咒可以疊。抽出的牌在底欄。頂欄係「申請投降」（過半數才通過）同「系統設定」。
6. 結算：勝敗、揭開叛徒、讚、加好友。

玩家頁可以改顯示名同稱號，紀錄同最近對局記喺本機。圖鑑用血脈篩選，圖像大小可調。設定裡音效、語言、回合秒數先記低，全螢幕會呼叫瀏覽器。

## 這一版

本地可玩的垂直切片，四人到六人，缺席由電腦補上。聯機留到之後。

- 海圖是一塊全螢幕的透明玻璃六角格，不再用三界盒子。在席的天界、凡人、冥界各鎖一個起點，起點可以交錯封路。只可沿相連的邊翻開；翻開後先以 60° 轉好方向再落地。封邊或技能／詛咒閘要有對應旗標才過得去。
- 門、路形同海洋都要翻開先出現。跨界可以站在已翻開的門上走過去。封住的邊不會當步數。
- 海洋擋路。`canCrossSea` 是之後船或技能的入口，這一版不會發船。
- 板塊不標地名。翻開的是厚六角柱，上面是程序生成的小景（天界雲石神殿、凡人港城、冥界熔岩與紫門）。有事件、道具或詛咒的格子會發出不同色的光。開發之後要自己轉 60° 的倍數，路對路先確認落地。
- 牌分三類：道具（武器、防具）、事件（擲骰，有機會打開歸航）、詛咒（預兆。擲骰有賞有罰，累積到 3 觸發作祟）。
- 開局身份保密。作祟時揭開至少一名叛徒；六人時兩名。忠魂要擊倒叛徒。叛徒要擊倒忠魂，或站上天界起點。

名稱用的是公有領域的古典神話人物，不取現代作品裡的角色。

## 現在能玩什麼

1. **選英雄**：四張肖像。被動跟血脈走，不跟故事走。
2. **擲骰**：一顆骰的點數是本回合速度，亦即步行數目。半人神額外 +1。揭開事件或詛咒會立刻停下，餘下步數作廢。道具不會停步。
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

- The chart is one fullscreen glass hex grid. Each realm seated in the match locks a start hex (heaven, mortal, underworld). Starts can sit against each other and seal the shared edges. Only a connected neighbor can be flipped, and the player turns it in 60° steps before it lands. A sealed edge or a skill/curse gate stays shut until that flag is granted.
- Gates, roads, and sea appear only when flipped. Crossing realms still means standing on a revealed gate. Sealed neighbors are not legal steps, so the AI does not spend movement on them.
- Sea blocks movement. `canCrossSea` is the later hook for a ship or skill. This slice never grants one.
- Tiles have no place names. A revealed cell is a thick hex prism with procedural mini-scenery: marble and cloud for heaven, harbour and plaza for the mortal world, lava and a violet portal for the underworld. Event, item, and curse tiles cast different rays. The player rotates in 60° steps and confirms only when the roads meet.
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
