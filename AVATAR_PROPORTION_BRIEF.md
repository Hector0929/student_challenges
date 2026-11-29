# 頭像人物比例：比較圖製作說明

> 給 Antigravity（Gemini 產圖）使用。目的是**決定新的頭身比例**，產出的圖只當設計參考，不會直接放進 App。

## 背景

- 現在的頭像是 App 用 SVG 即時畫的：臉型、髮型、眼睛、衣服、頭飾等部件分開畫、分開解鎖（部分要用星幣買或打倒魔王）。
- 房間裡的小人頭身比大約 **1：2**（頭佔一半），很可愛，但衣服只看得到一小塊，斗篷、彩虹毛衣這類商品不夠搶眼。
- 想比較 1：2、1：3、1：4 三種比例，挑一個之後再把頭像改成全身的 SVG 部件。
- 參考範例（Pikmin Bloom 的 Mii）只拿來參考「衣服的份量」，**不要模仿它的角色長相或畫風**。

## 要附上的參考圖

1. **必附**：App 房間裡現在的小人截圖（戴圓眼鏡的男孩，站在藍色地板上），當作風格參考。
2. 不要附 Pikmin／Mii 的截圖，避免產出來像那個遊戲。

## 風格規格（照 App 現有的畫法）

| 項目 | 規格 |
|---|---|
| 畫風 | 扁平向量插畫、粉彩色、沒有漸層、沒有材質 |
| 外框 | 粗、圓角的深咖啡色線 `#5D4037` |
| 臉 | 小圓點眼睛、粉紅腮紅、簡單的微笑 |
| 背景 | 奶油色 `#FFF8EE`，一條細地平線 |
| 膚色 | `#F9CDA8` |
| 髮色 | 咖啡色 `#6B4430` |
| 衣服色票 | `#FF7A6B` `#FFB547` `#6CC56E` `#4FA3E0` `#9C7BE6` `#FF8FB8` `#46557A` `#F7F3FF` |

## 第一張：比例比較圖（3×3）

- **欄**（左到右）：頭身比 `1 : 2`、`1 : 3`、`1 : 4`，每欄上方標示，旁邊有淡淡的橫線標出每一個頭的高度。
- **列**（上到下）：同一個角色穿
  1. 藍色 T 恤＋深色長褲
  2. 紫色魔法師斗篷，胸前黃色星星扣
  3. 奶油色毛衣，胸前一道彩虹弧線
- 九個人物的**臉完全一樣**，只有身體比例不同；看得到手臂、手和簡單的運動鞋。
- 解析度 2K，正面、站立。

### Prompt（英文，直接貼上）

```text
Character proportion comparison sheet for a children's learning app avatar.
Match the art style of the attached reference image exactly: flat vector
illustration, soft pastel colors, thick rounded dark-brown (#5D4037) outlines,
simple dot eyes, pink blush cheeks, no gradients, no texture.

Same boy character (brown side-swept hair #6B4430, round glasses, light skin
#F9CDA8) shown full-body, front view, standing, on a plain cream (#FFF8EE)
background with a thin ground line.

Three columns, left to right, labeled at the top "1 : 2", "1 : 3", "1 : 4"
(head-to-body height ratio), with faint horizontal guide lines marking each
head height.

Three rows, the same character in each column wearing:
row 1 – a simple blue (#4FA3E0) T-shirt and dark pants;
row 2 – a purple (#9C7BE6) wizard cape with a yellow star clasp;
row 3 – a cream sweater with rainbow arcs across the chest.

Arms and hands visible, simple sneakers. Keep the face identical across all
nine figures so only the body proportion changes. Clean, evenly spaced grid,
no other text.
```

## 第二張（選做）：放進房間的樣子

挑出比較喜歡的比例後，再產一張看看在等角房間裡的效果：

```text
Using the same character and art style, show the "1 : 3" version (replace with
the chosen ratio) standing in a small isometric bedroom: wooden floor, cream
walls, a bed, a desk, a round orange rug. The character should be small,
about one floor tile wide, viewed from the same isometric angle as the
reference image. Flat vector style, #5D4037 outlines, no gradients.
```

## 檢查清單（挑圖時看這幾點）

- [ ] 畫風和 App 現在的小人是同一套（外框粗細、顏色、眼睛畫法）
- [ ] 九個人的臉真的一樣，差別只在身體
- [ ] 斗篷和彩虹毛衣在哪個比例下最搶眼
- [ ] 縮小到約 50 像素高（房間裡的大小）時，臉還認得出來
- [ ] 不像任何現成遊戲的角色

## 產出之後

1. 把圖存成 `docs/design/avatar-proportion-sheet.png`（或貼到對話裡）。
2. 告訴 Claude 選哪個比例，Claude 會把頭像改成全身 SVG 部件：加手臂、腿、鞋子，衣服改成整件。
3. 存檔格式（`avatar_config`）不變，現有的頭像和買過的東西都會保留。
