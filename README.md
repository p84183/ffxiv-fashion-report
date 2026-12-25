# FFXIV 小幫手

FF14 繁中服（台港澳）的小工具網站：每週時尚品鑑的 80 分／滿分搭配與每件裝備、染劑的取得方式，另有市場稅率與價格、職業技能、奇談遊記求解器、仙人微彩期望值、天書奇談顧問、官方公告。純靜態網頁，放在 Cloudflare Pages。

## 資料來源

- 搭配：[游玩C哩醬 FF14 時尚品鑑工具](https://www.youwanc.com/)（游玩C哩醬等人整理維護）的公開資料快照 [public-fashion-snapshot.json](https://www.youwanc.com/data/public-fashion-snapshot.json)。快照每週列出各部位的提示關鍵字和拿過金牌的裝備；原本的騰訊文件表格已停更，資料改由此站提供。
- 裝備、染劑與取得方式：[FFXIV Teamcraft](https://github.com/ffxiv-teamcraft/ffxiv-teamcraft) 和 [ffxiv-datamining-cn](https://github.com/thewakingsands/ffxiv-datamining-cn)。

## 推算方式

1. `scripts/fetch_youwanc.py` 從 youwanc.com 抓公開快照，驗證期數連續、最新期與 metadata 一致、部位名稱都在已知範圍內，才存成 `data/youwanc/public-fashion-snapshot.json`；驗證不過或抓不到時保留上次正確的資料，更新流程的其他步驟照跑，並在測試頻道提醒。抓到的最新期比已存的舊（CDN 回滾）時也不覆寫。
2. `scripts/build_weeks.py` 把快照裡每週每個部位的答案文字（`rawAnswers`）（像「隆卡XX战甲/铠甲/长衣」「半熊革御敌/制敌衬裤」）展開、比對道具資料庫的簡中名稱，得到道具 ID。
   - 快照有答案就用快照的（「攻略站答案」）。
   - 快照還沒填的部位，沿用最近一次同部位、同提示那週的答案（「沿用同提示」；舊週可能沿用之後某週的）。
   - 都沒有的話，找名稱含提示關鍵字的道具（「名稱推測」，準確度較低）。
   - `scripts/check_weeks.py` 再把期數和快照的 metadata／最新一期、B 站影片標題上的期數對一次，並檢查最新一期有沒有落後日曆上的本週（來源停更）；對不上時網站維持上次正確的資料、不發 Discord，下次排程（12 小時後）自動重試，不需要人處理；連續 3 天都對不上才在 Discord 提醒一次。
3. 80 分搭配：依得分規則（基本分 68，有首飾提示時 70；防具金牌 +8、首飾 +6），挑最好拿的部位湊到 80 分。最好拿的順序是金幣商店、製作、其他貨幣商店、任務／雇員、副本、成就、商城。
4. 染色推測（染色答案公布前）：色系看往期同部位、同提示那幾週的答案（約 98% 相同）。精準色則是遊戲每週固定輪替：每個色系的染劑依編號排好（`build_weeks.py` 的 `DYE_FAMILIES`），每過一期往下一格、到底再從頭，同一週同色系的部位都是同一色，所以從最近一次出現的顏色往後推算即可。第 400 期以後的答案全部吻合；資料來自國服，台港澳服尚未驗證。
5. 期數換算日期：國服第 16 期是 2018-05-15，之後每週一期。

## 部署與自動更新

- Cloudflare Pages 連結這個 repo（建置指令留空，輸出目錄 `site`，正式分支為 repo 的預設分支），每次 push 都會自動部署。
- 快取版本：`site/index.html` 引用的 `style.css`、`app.js`、`faux-solver.js`、`faux.js`、`cactpot.js`、`tails.js` 帶 `?v=YYYYMMDD` 版本參數；改了其中任一檔案，就把參數更新成當天日期（同一天再改就加後綴，如 `20261222b`、`20261222c`），避免瀏覽器拿舊版。
- `.github/workflows/update.yml` 每 12 小時重抓 youwanc 快照與 B 站攻略、重建資料（該週 6 個部位的染色答案都出來並通知後就停，等下週二換期再開始），有變動就 commit，Cloudflare 隨之重新部署；每週二另外重建道具資料。
- Discord 通知：在 repo 的 Settings → Secrets and variables → Actions 新增 secret `DISCORD_WEBHOOK_URL`（頻道的 Webhook 網址），可另加 variable `SITE_URL`（網站網址）。新一期提示出來時通知一次，染色答案出來時再通知一次。另加 secret `DISCORD_WEBHOOK_URL_DEV`（測試用頻道）：只有排程和手動執行時選 `discord: prod` 才發正式頻道，其他手動執行（測試、除錯）都發到測試頻道，每次都發成新訊息，而且不會記成「已通知」，正式頻道照樣會收到。手動執行勾 `resend` 會把最新一期當新訊息重發一次。
- 市場稅率通知：`scripts/notify_tax.py` 每次排程（每 12 小時）向 Universalis 查利維坦、奧汀的市場稅率，和上次記在 `data/tax-state.json` 的不同才發一則 Discord。某個伺服器抓不到或沒人上傳（全部 0%）時那次跳過，不會誤報。要看別的伺服器，可加 variable `TAX_WORLDS`（Universalis 的伺服器編號，逗號分隔，例如 `4030,4032`）。
- 官網公告：`scripts/notify_news.py` 跟稅率同一個排程，讀[台港澳官網](https://www.ffxiv.com.tw/web/news/news_list.aspx)最新公告前兩頁和「維護」分類，維護公告會打開內文讀「維護時間」。結果寫進 `site/data/news.json`（網站的「官方公告」分頁，以及一週內遊戲維護的預告橫幅；內容沒變就不寫）。Discord：有沒看過的公告發一則摘要，遊戲維護開始前 24 小時內再提醒一次（官網維護不提醒）。已通知過的公告記在 `data/news-state.json`；第一次執行不重發整頁，只列還沒結束的遊戲維護。
- 商店來源：`scripts/build_items.py` 把同一件道具「價格、對話選單名稱都相同」的商店併成一筆並列出所有商人，三大主城的商人排前面並附頭銜（武器商、防具商…）。選單名稱（`name`，例如「購買武器（30～39級）」）來自 Teamcraft 的繁中商店名稱，三大主城和伊修加爾德裝備商的選單帶有等級範圍。野外各據點的「雜用商人」會賣裝備，三大主城裡的雜用商人不賣，網站會標明。
- 市場價格：網站在台港澳模式下，從 Universalis 讀「陸行鳥」資料中心的最低價（繁中服只有這一個資料中心，所以就是繁中服 8 個伺服器裡的最低價），顯示在裝備旁和道具詳細資料裡。價格是玩家最後一次上傳時的數字、不是即時的，所以旁邊會寫幾小時（幾天）前更新（用最低價那個伺服器的上傳時間，不是整個資料中心最近一次上傳），超過 3 天的標灰並註明「可能過時」。Universalis 只收錄最新國際版還能交易的道具，台港澳還在用的各色染劑查不到價格。
- 製作計算機：`scripts/build_craft.py` 在每週二重建道具資料時一起跑，輸出 `site/data/craft.json`（約 1.7 MB，壓縮後約 300 KB，只在打開「製作計算」分頁時才載入）。NPC 商店用 7.45 的 `shops.json`（跟 `build_items.py` 一樣，繁中服還在 7.5 前）。配方用 Teamcraft 的 `tw/tw-recipes.json`，這是繁中客戶端自己的配方表，只有繁中服已有的配方，不用另外判斷版本；另外附採集點（每個道具最多 3 個，不限時的排前面）、釣場，和 NPC 金幣商店的最低價（部族商人：名稱是「某某族商人／傭人」或頭銜是「貿易人員」，要聲望才買得到；有別的商人賣時不用它，只有它賣時會標明，而且網站只在市場也查不到價格時才拿它來算）。網站在瀏覽器即時向 Universalis 查陸行鳥最低價，每種材料依整棵樹合計的需要量，以整批製作的實際成本比較「直接買」或「自己做」，選便宜的（有材料查不到價格時預設直接買），使用者可以逐項切換。材料清單照取得地點分組（市場、各 NPC 所在地、採集地點），可以勾選、每項可填「已有」數量（只算還缺的，中間材料填了已有，它的材料也跟著少；兩者都存在瀏覽器 localStorage，各保留最近 20 份）、複製成純文字或複製分享連結；勾「能採集的材料都自己採」時能採的材料不算錢、改列在採集地點。網址 `#craft-<道具編號>[x<數量>][g][.<材料編號>b|c…]` 直接打開某個道具的計算（g＝自己採集，b／c＝該材料改成直接買／自己做）。測試：`tests/craft-list-browser.mjs`。
- 職業技能：`scripts/build_jobs.py` 在每週二重建道具資料時一起跑。技能名稱和說明用 Teamcraft 的繁中資料（台港澳客戶端）；習得等級、連擊、詠唱、冷卻和累積次數用 ffxiv-datamining-cn 同一個版本的 `Action.csv`（國服比台港澳快約一年，所以不能用最新的）：該 repo 的 commit 訊息標有「patch 7.3」等版本，程式比對每個版本的技能說明數字，和繁中說明最吻合的就是台港澳資料的版本，再跟前一個版本比較出「改版變動」。特性（Trait）寫著「X变为Y」的，表示 X 到高等級會被 Y 取代，連擊圖和練習題只用滿級還會用到的技能。輸出 `site/data/jobs/`（`index.json` 加每個職業一個檔）。`scripts/notify_jobs.py` 在台港澳資料換版本時發一次 Discord，列出各職業有幾個技能調整，並從官網維護公告判斷何時生效（`data/jobs-state.json` 記已通知的版本）。
- 仙人微彩（`site/cactpot.js`）：輸入刮刮樂上看到的數字，窮舉剩下數字的所有排法，還能刮時標出刮哪一格期望獎金最高（照最佳打法往下算），刮滿 4 格時列出 8 條線各自的期望獎金。獎金表（總和 6～24 → 金碟幣）各版本相同，已對照英文 wiki、國服灰機 wiki 和台灣玩家的計算器；照最佳打法每張平均約 1,485 金碟幣。網址 `#cactpot` 可直接打開。測試：`tests/cactpot-browser.mjs`。
- 天書奇談顧問（`site/tails.js`）：標出已貼印花的格子、選奇想點和目標（1～3 條故事線），精確算出「不重新貼」和「現在重新貼」各自達成目標的機率並給建議。沒有算「再想想」和之後才拿到的奇想點。網址 `#tails` 可直接打開。測試：`tests/tails-browser.mjs`。
- 奇談遊記求解器（`site/faux.js`＋`site/faux-solver.js`）：求解邏輯與社群盤面資料移植自 JoshuaEN 的 [Faux Hollows Solver](https://faux.joshuaen.com/)（[原始碼](https://github.com/JoshuaEN/ffxiv-faux-hollows)，AGPL-3.0），社群資料來自 u/Ylandah 的 Community Data Spreadsheet。`faux-solver.js` 是 `vendor/faux-hollows/` 內上游原始碼（commit `ff0918de32043dd623f8f4f919507235d92eac52`，`src/game/`＋`src/helpers.ts`，community-data-recursive-fast 求解模組）以 esbuild 打包的產物，重建指令見 `scripts/build_faux_solver.sh` 與 `vendor/faux-hollows/README.md`；`faux.js` 是繁中介面。點 1～3 格封鎖就能辨識盤面、其餘封鎖格自動補齊；操作與格子圖示（雙劍／盒子／狐狸／封鎖／空／建議問號／目標，移植自上游 `src/components/`，原始檔 vendor 在 `vendor/faux-hollows/src/components/`）同原站：點格子跳出貼著格子的選項、主要選項依求解階段放大顯示，自動判定的格子點了只顯示說明。目標圖示是建議翻的格子，淡色雙劍／盒子圖示是圖案可能佔據的範圍（照遊戲畫面翻圖案格），淡色狐狸圖示是狐狸可能的位置；實線框是自己記錄的、虛線框是自動判定的。狀態存在瀏覽器 localStorage，可復原／重置；網址 `#faux` 可直接打開這個分頁。

## 本機建置

```sh
pip install opencc-python-reimplemented
python scripts/fetch_youwanc.py data/youwanc
python scripts/build_weeks.py data/youwanc site/data
cd site && python -m http.server
```

## 測試

每個 PR 由 `.github/workflows/test.yml` 自動跑。本機執行：

```sh
python -m unittest discover tests
npm i --no-save playwright-core && npx playwright-core install chromium
for t in tests/*.mjs; do node "$t" || break; done
```

## 授權

本專案以 [GNU Affero General Public License v3.0](LICENSE) 授權，不提供任何擔保（無擔保）。其中奇談遊記求解器衍生自 JoshuaEN 的 [ffxiv-faux-hollows](https://github.com/JoshuaEN/ffxiv-faux-hollows)（AGPL-3.0），社群盤面資料由 u/Ylandah 整理。原始碼：https://github.com/p84183/ffxiv-fashion-report
