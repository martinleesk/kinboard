# 神裔對決 Kinboard Duel

希臘神話主題 **1v1 橫向戰術卡牌對戰（CCG）**，採零建置原生 ES Modules 開發，直接部署於 GitHub Pages（並面向 Steam 商業化持續打磨）。

- 線上遊玩：https://martinleesk.github.io/kinboard/
- 舊版 6 席 3D《神裔棋盤》歷史封存：`git checkout archive/kinboard-boardgame-v1`

## 核心特色
- **4 位神域領袖與 5 套預設牌組**：雅典娜《聖壁防陣》、宙斯《雷霆強攻》、哈迪斯《幽冥侵蝕》、波塞冬《深海怒潮》、跨陣營《雙界盟約》，並支援 20 張自訂牌組構築、法力曲線分析與 `KBD1:` 代碼分享。
- **16:9 爐石式拖曳對戰桌**：滿版角色卡面、長按（300ms）／右鍵高清技能檢視、物理衝鋒撲擊＋斬擊軌跡特效、每回合 45 秒倒數計時（最後 15 秒燒繩警告）。
- **高精度 Web Audio 管弦合成＋立體混響音訊**：大廳／戰鬥動態背景音樂（BGM）、重製金屬衝擊／盾擊攻擊音效、以及交響凱旋勝利樂章。
- **Firebase 免費層跨裝置好友與即時 1v1 開房**：內建最小權限 `firestore.rules`，零設定時優雅降級為單機 AI 模式。

## 本機開發與測試
```bash
npm test   # 執行全套自動化測試（node --test）
npm start  # 啟動本機預覽伺服器 http://localhost:47321/
```
