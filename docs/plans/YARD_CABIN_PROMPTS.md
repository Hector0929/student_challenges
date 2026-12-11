# 院子與小木屋：開發提示詞

把「我的房間」延伸到戶外：小朋友從房間的門走出去，在院子裡蓋一棟自己的小木屋。
分三個階段，每段都能獨立上線。每次開工時，把「共用背景」加上該階段的提示詞，一起貼給 AI 助手。

---

## 共用背景（每個階段都先貼這段）

```
你是這個專案的資深前端工程師，熟悉 React 19、TypeScript、three.js 和 Supabase。
請用繁體中文和我溝通，程式註解也用繁體中文，風格跟現有程式一致。

【專案】
Daily QuestMon（repo：student_challenges），給國小學生的每日任務與學習遊戲網站。
技術：Vite + React 19 + TypeScript + Tailwind + three.js 0.183 + Supabase + TanStack Query；
單元測試 vitest，端對端測試 Playwright（tests/e2e，要本機 Supabase 測試資料庫）。

【已經完成的部分】
「我的房間」已經從 SVG 改成 three.js，程式在 src/features/room/：
- three/kit.ts：積木工具（GEO 單位幾何、mat/glow 共用材質、part/box 擺積木、seeded 亂數、disposeTree）
- three/furniture3d.ts：23 件家具的 3D 模型（1 = 一格，原點在格子中心地板，正面朝 +z）
- three/RoomWorld.ts：房間引擎（草地、牆、地板、家具、怪獸與頭像立牌、拖拉、鏡頭）
  - 正交鏡頭、俯角 30°（2:1 等角），世界座標可和舊 SVG viewBox 一對一換算
  - 鏡頭沿用 roomCamera.ts 的純函式（zoomAt、gestureCamera、clampCamera）
  - 頭像用 renderAvatarSvg() 畫到 320×320 畫布做成立牌；點選時會略過圖片透明處
- three/FurnitureThumb3D.tsx：選單小圖由同一份 3D 模型算出
- RoomScene.tsx：React 外殼，props 和舊版一樣
- roomModel.ts：房間資料格式、canPlace、normalizeRoom（存在 profiles.room_config）
- supabase/add_room_config.sql：set_room_config RPC（同家庭可存、JSON 上限 8192 bytes）

另外有一份做好的「積木風神社世界」可以參考，放在 docs/reference/shrine-world/main.js：
地形、池塘、稻田、尖錐樹、櫻花、四季日夜、0.5 格 8 方向 BFS 尋路、小人走路動畫、
依環境（水邊、林間、田邊、草地）改變造型的建築、拖拉改大小的把手。
請參考它的做法，改寫成 TypeScript 並沿用 kit.ts，不要整份複製。

【一定要遵守】
1. 先寫測試再寫程式（TDD）。純資料邏輯（資料格式、規則、尋路）放在不碰 three.js 的檔案，好測試。
2. 遵守 docs/specs/DEVELOPMENT_GUIDELINES.md 的家庭資料隔離：
   讀寫都限制在同一個 family_id，新增資料要填 created_by。
3. 存檔資料要能向後相容：加 v 版本欄位，讀檔一律經過 normalize 函式，壞資料要能回到預設值。
4. three.js 物件在元件卸載時要釋放（dispose），共用的 GEO 和材質不要釋放。
5. 觸控優先：按鈕至少 44px，一指拖曳、兩指縮放；尊重 prefers-reduced-motion。
6. 不能開 WebGL 時要有退路（參考 RoomScene 的 canUseWebGL）。
7. 不要改到房間現有的存檔格式（room_config）。
8. 每個階段結束時跑 npm run lint、npx vitest run、npm run build，全部通過才算完成。
9. 完成後停下來給我看，列出改了哪些檔案、怎麼手動測試；不要自動 commit 或 push。
```

> 註：repo 裡的 `.agent/rules/auto_push.md` 規定改完要自動推到 main。上面第 9 點會跟它衝突；如果你想維持自動推送，把第 9 點拿掉即可。

---

## 階段一：房間開門，走到院子

```
【任務】讓小朋友從房間走到戶外的院子，再走回房間。這一階段還不能蓋東西。

【要做的事】
1. 共用 3D 模組
   - 把 src/features/room/three/kit.ts 搬到 src/features/world3d/kit.ts，房間改成從新位置 import。
   - 從 RoomWorld.ts 抽出「頭像立牌」（billboard、drawAvatar、alphaAt）到 world3d/avatarBillboard.ts，
     房間和院子共用。房間的行為和畫面不能改變。

2. 房間的門
   - 在左牆靠前方（沿牆第 5～6 格附近，不要跟風景畫和獎盃架重疊）加一扇木門，擴建到 8×8、9×9 也要在對的位置。
   - 點門（或把自己拖到門前那一格）→ 畫面淡出 → 進到院子。
   - 門要有無障礙標籤「出門到院子」，鍵盤也能按。

3. 院子（src/features/yard/）
   - YardWorld.ts：three.js 引擎，同樣是正交等角鏡頭，風格與房間一致（草地切面、尖錐樹、岩石、水岸）。
   - 地圖約 24×24 格：中間偏後是「自己的房子」外觀（就是房間的外殼，門的位置要和房間內對上），
     四周有池塘、一小塊稻田、樹林。
   - 小人從房子門口出現；點地面就用 BFS 尋路走過去（參考 shrine-world 的 route），
     池塘、樹、房子擋路。
   - 走回房子門口 → 淡出 → 回到房間。
   - 四季和日、暮、夜：季節跟著網站現有的季節設定（features/cosmetics 的 SEASONS），
     時間跟著台灣現在的時間（參考 challengeIsland/model.ts 的 toTaipei）。
   - YardFullScreen.tsx：全螢幕畫面，左上「回房間」按鈕、右上放大縮小，版面跟 RoomFullScreen 一致。
   - 拜訪別人時（RoomVisit）也可以出門看對方的院子，但不能改任何東西。

4. 測試
   - yardModel.test.ts：尋路（繞過障礙、走不到時回傳 null）、門的位置在 7/8/9 格房間都正確。
   - RoomScene 開門的 e2e：tests/e2e/room-door.spec.ts（點門 → 看到院子 → 點房子門口 → 回到房間）。

【完成的標準】
- 房間原本的功能和 tests/e2e/room-*.spec.ts 都不受影響。
- 手機直式（412×880）院子完整可見，按鈕不擋住房子。
- 進出房間的轉場在 1 秒內，來回 10 次不會越來越卡（確認有 dispose）。
```

---

## 階段二：蓋小木屋並存檔

```
【任務】在院子裡蓋一棟自己的小木屋：拖拉決定位置、拉把手改大小、選材質，存進資料庫。

【資料】
1. 新增 supabase/add_yard_config.sql：
   - profiles 加 yard_config JSONB 欄位。
   - set_yard_config(p_profile_id, p_config) RPC，權限照 set_room_config：
     自己或同家庭的人可以存，JSON 必須是物件且小於 8192 bytes。
2. src/features/yard/yardModel.ts（純資料、不碰 three.js）：
   - YardConfig = { v: 1, cabin: { x, z, w, d, wall, roof, door } | null }
     - x、z：小木屋中心（格子座標，對齊半格）
     - w：寬 2～5 格，d：深 2～6 格
     - wall：牆面材質 id（原木、白漆、石頭…），roof：屋頂 id（木瓦、紅瓦、茅草、青苔）
     - door：門朝哪一邊（'front' | 'left' | 'right'）
   - normalizeYard(raw)：任何壞資料都整理成合法的；超出範圍就夾回範圍內，不合法就回到預設。
   - canBuild(config, cabin)：不能壓到池塘、樹、稻田、自己的房子，不能超出院子。
   - envOf(cabin)：水邊／林間／田邊／草地（照 shrine-world 的判斷方式）。
   - 先寫 yardModel.test.ts：每條規則各至少一個通過、一個不通過的案例。
3. useYardData.ts：讀寫 yard_config，照 useRoomData.ts 的寫法（TanStack Query、RPC、樂觀更新）。

【畫面】
1. 小木屋模型 world3d/cabin3d.ts：buildCabin(cabin, env, season) 回傳 Group。
   - 依 w、d 長出來：圓木牆或木板牆、門、窗、屋頂、煙囪、門前台階。
   - 環境配件：水邊加木棧台、林間屋頂長青苔、田邊加稻草堆、草地加小花圃。
   - 季節：冬天屋頂積雪、夏天門口掛燈籠。
   - 同樣的參數一定長出同樣的屋子（用 seeded 亂數）。
2. 建造模式（YardFullScreen 加「蓋小木屋」按鈕）：
   - 拖小木屋搬家，半格對齊；兩個把手改寬和深（參考 shrine-world 的 #hw、#hd）。
   - 不能蓋的位置整棟變紅，放手就回到上一個合法位置。
   - 下方面板選牆面、屋頂、門的方向。
   - 每次放手就自動存檔（照房間「已自動儲存」的提示）。
3. 小木屋的門可以走進去：進去後先顯示一個空房間（之後可以擺家具，這一階段不用做）。

【完成的標準】
- 重新整理頁面後，小木屋的位置、大小、材質都還在。
- 換成同家庭的另一個小孩，看到的是他自己的院子。
- e2e：tests/e2e/yard-cabin.spec.ts（蓋屋 → 改大小 → 換屋頂 → 重新整理後還在）。
```

---

## 階段三：星幣商店與拜訪

```
【任務】把小木屋接上現有的星幣經濟和拜訪功能。

【要做的事】
1. 裝扮小舖（features/cosmetics）新增「小木屋」分類：
   - 部分牆面、屋頂要用星幣買（照現有 later 家具的做法，cosmeticId('cabin-wall', id) 之類）。
   - 院子擴建（24×24 → 28×28 → 32×32），照房間擴建 RoomSizeUpgrade 的模式和價格邏輯。
   - 買東西一律走現有的星幣交易流程，不要另外扣款。
2. 拜訪：在 RoomVisit 出門可以看到對方的院子和小木屋，只能看不能改；
   院子上方顯示「○○ 的院子」，和房間拜訪的介紹句風格一致。
3. 測試：
   - cosmetics.test.ts 補上新分類（每個 id 都有模型、價格合理）。
   - e2e：用星幣買屋頂 → 套用 → 星幣餘額正確。

【完成的標準】
- 星幣不足時不能買，畫面說明還差多少。
- 拜訪時對方院子的資料讀取符合家庭資料隔離。
```

---

## 使用建議

- 一次只做一個階段；每個階段開一個新分支（feat/yard-door、feat/yard-cabin、feat/yard-shop）。
- AI 助手寫完後，先在本機 `npm run dev` 用手機尺寸看過，再用 Vercel 預覽網址在真的手機上試。
- 改到 Supabase 的 SQL 時，先在測試資料庫跑過，確認 RLS／RPC 權限正確，再到正式資料庫執行。
