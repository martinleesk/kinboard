# 神裔棋盤 Kinboard

古地中海風格的戰棋＋卡牌。單人、本地、靜態網頁。沒有帳號、沒有後端、沒有付款。

## 畫面順序

1. 登入：沒有人物圖。右上角係「系統設定」。未開用戶端時用本機登入。
2. 主畫面：玩家、人物圖鑑、骰仔設定、系統設定、開始遊戲。
3. 模式：先選「單人遊戲」或「多人連線」，再選這一局的故事。人數固定六席，沒有 4／5／6 人選擇。
4. 選人：六位英雄不可重複，電腦補位也不可重複。右側係大肖像、五維同專屬被動。
5. 海圖：步數等於速度，不再為走路擲骰。揭開新板塊會抽一張牌並結束回合。預兆滿 6 時，由當前回合玩家擲睿智。
6. 結算：看當局故事的勝敗。

## 這一版

每場固定六席。空位由電腦補上，英雄不重複。沒有第七位英雄。

英雄：赫拉克勒斯、珀爾修斯、宙斯、哈迪斯、波塞冬、雅典娜。

波塞冬是力量 5／護體 4／速度 3／靈魄 6／睿智 4。雅典娜是力量 4／護體 5／速度 3／靈魄 4／睿智 6。

- 盤面仍是線網同四方形景色，棋子站在景色上。開局只揭天界、人界、冥界起點。不使用海洋板塊，也不使用渡海或船隻。
- 步數等於該角色的速度。沿已開的路可以走相應步數。揭開新板塊並踏入之後，餘下步數作廢，這一回合不能再交戰。
- 翻開板塊有 30% 機率出現路障，封鎖路線。卡牌或波塞冬的潮湧可以清掉。
- 預兆滿 6，並且由**當前回合玩家**擲睿智、總點達到 6，才作祟。作祟就是啟動故事，不是另外揭叛徒。故事未啟動，沒有任何對戰。睿智沒擲中時，預兆維持，下一個回合再由當時的當前回合玩家擲。這是規格未寫死時的最小預設。
- 交戰要雙方站在同一塊板塊上。一般比拼用力量，骰數等於該維。卡牌可以改用其他維，也可以直接加減擲骰總點。超出的點由敗方自己分到五維上扣。任一維到 0 就死亡，手牌全部進棄牌區。
- 沒有手牌上限。揭開新板塊隨機抽道具、事件或詛咒，回合中或對戰中都可以出。
- 血脈不再共用被動。六個人各有專屬被動，而且會在移動或交戰裡結算。

### 六則故事

人數跟故事走：歸航、斬怪、冥途、金羊毛是好人 5、叛徒 1；圍城、神戰是好人 4、叛徒 2。

歸航可以選「點燃烽火」或「航向怪物海峽」。金羊毛與神戰已經接上。

小惡魔不佔六席。每一則 2 隻，五維順序是力量、護體、速度、靈魄、睿智。5 對 1 由那名叛徒操控；4 對 2 由兩名叛徒分派，並且兩人都可以下令。歸航的海怪殘影是 4／3／3／2／1，出在已經開通、不是歸鄉格的歸航路上，否則等該格揭開。斬怪的幫手是 3／2／4／3／2，出在指定怪物的已開鄰格。圍城守軍是 3／4／2／2／1，出在城門格。冥途陰魂是 2／2／3／5／3，出在冥界起點或已開鄰格。金羊毛守衛是 4／4／2／3／1，出在羊毛格。神戰殘軍是 5／4／2／3／2，出在泰坦格。斬怪要擊倒的怪物仍是故事目標，沒有另外一組五維。

## 現在能玩什麼

1. **選英雄**：六張肖像，席位不可重複。
2. **移動**：步數等於速度。揭開新板塊會停下。
3. **交戰**：故事啟動後，走到敵人同一塊板塊上再打。
4. **出牌**：手牌不設上限。
5. **故事**：六則都可以用新的勝法走完。

## 本地執行

需要一個靜態檔案伺服器。ES modules 無法用 `file://` 直接打開。

```bash
python3 -m http.server 47321 --bind 127.0.0.1
```

瀏覽器打開 <http://127.0.0.1:47321>。

若已安裝 Node.js：

```bash
npm start
npm test
```

## 部署到 GitHub Pages

專案是零建置的靜態站，檔案就在儲存庫根目錄。

1. 把 `main` 推上 GitHub。
2. 儲存庫 **Settings → Pages**。
3. **Build and deployment** 選 **Deploy from a branch**。
4. Branch 選 `main`，資料夾選 **`/ (root)`**。
5. 儲存後等站點網址出現。不需要 build 指令。

已附上 `.nojekyll`。Origin 或同類的靜態頁面服務也一樣：把這個目錄當網站根目錄即可。

## 專案結構

```
index.html          頁面
css/styles.css      介面
js/main.js          畫面事件與電腦回合
js/table.js         六席對局、移動、交戰、作祟
js/stories.js       六則故事與小惡魔數值
js/demons.js        小惡魔出場與操控
js/goals.js         各則勝敗
js/heroes.js        六位英雄與專屬被動
js/flow.js          選角與開局
js/table-ai.js      電腦行動
test/table.test.js  對局規則
```

`js/rules.js`、`js/cards.js`、`js/map.js` 是舊的單人切片，主畫面不再用它們決定勝敗。

---

# Kinboard

A local, static tactics-and-cards page. No accounts, no backend, no payments.

## This version

Every match has six seats. Empty seats are filled by the computer, and heroes are never repeated. There is no seventh hero.

Heroes: Heracles, Perseus, Zeus, Hades, Poseidon, Athena.

Poseidon is might 5 / guard 4 / speed 3 / spirit 6 / mind 4. Athena is might 4 / guard 5 / speed 3 / spirit 4 / mind 6.

- The board is still a line net of square scenes, with pieces standing on the scenes. Only the heaven, mortal, and underworld starts are open at the beginning. Sea tiles and ship crossing are not used.
- Steps equal the speed stat. Revealing a tile and stepping onto it ends the remaining steps, and that turn cannot then fight.
- A revealed tile has a 30% chance of a roadblock. A card or Poseidon's tide can clear one.
- At 6 omens, the **current player** rolls mind. The story starts only if the total is at least 6. Until then there is no combat. A failed roll leaves the omen in place; the player whose turn it is tries again later. That roller is a minimal default, not a locked rule.
- Combat requires both fighters on the same tile. The usual contest is might. The loser assigns the margin across the five axes. Any axis at 0 is death, and that hand is discarded.
- There is no hand limit. A new tile draws an item, an event, or a curse.
- Passives belong to each hero, not to a shared bloodline.

Stories: homecoming, monster, siege, underworld, fleece, and titan war. Each story fields two lesser demons with locked axes. They do not take a hero seat. A 5-versus-1 demon is controlled by that traitor; a 4-versus-2 demon is assigned between the traitors and either may command it. The monster in the slayer story is still only an objective.

## Run locally

```bash
python3 -m http.server 47321 --bind 127.0.0.1
npm test
```

Open <http://127.0.0.1:47321>. `npm test` runs `node --test`.

## Pages

Serve the repository root. `.nojekyll` is included. No build step.
