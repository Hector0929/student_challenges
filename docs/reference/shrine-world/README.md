# 山中小社 積木風

three.js 低多邊形等角世界：山中參道（生長動畫、小人尋路）與造一座神社（拖拉、改大小、依環境變化），含四季與日暮夜。

## 執行

```bash
npm install
npm run build     # 產生 dist/index.html，單一檔案
```

`demo.html` 是已打包好的成品，直接用瀏覽器開啟即可。

## 檔案

| 檔案 | 內容 |
|---|---|
| `src/main.js` | 全部程式（約 300 行），依區塊分段 |
| `src/index.html` | 頁面外殼與 UI；`/*APP*/` 會被替換成打包後的程式 |
| `build.mjs` | 打包腳本 |

## `src/main.js` 區塊

| 區塊 | 用途 |
|---|---|
| 積木與材質 | 單位幾何、`P()`／`B()` 擺積木、季節會變色的共用材質 `M` |
| 物件 | `torii`、`lantern`、`fox`、`banner`、`coneTree`、`sakura`、`rock`、`hall`、`kid` |
| 地面與水 | `ground`、`pond`、`riceField` |
| 季節與時間 | `SEA`、`HRS` 調色表，`look()` 每幀漸變 |
| 共用：生長、行走 | `piece()` 生長動畫、`route()` 網格尋路（0.5 格、8 方向、高差 > 0.45 不可走） |
| 場景 A／B | `buildA()`、`buildB()`、`buildShrine()` |
| 引擎、觸控、每一幀 | 正交鏡頭、拖曳／雙指縮放、DOM 把手位置 |

## 整合到其他專案時要注意

- **掛載點**：程式找 `#c`（canvas）、`#hint`、`#env`、`#hw`、`#hd`、`#zi`、`#zo`、`#re` 與 `button[name=mode|season|hour]`。換版面時保留這些 id，或改 `main.js` 裡的 `$()` 選擇器。
- **畫布尺寸**：`fit()` 讀 canvas 的 `clientWidth/clientHeight`，所以 canvas 可以放在任意大小的容器裡，不一定要全螢幕。把手位置用 `getBoundingClientRect()` 換算，容器不在左上角也能對齊。
- **存檔**：`localStorage` 鍵為 `shrine-blocks-v2`，存季節、時間、模式與神社尺寸位置。要接後端時改 `save()` 與開頭讀取 `S` 的那段。
- **框架**：程式是一次性初始化（模組頂層執行）。若放進 React／Vue 的元件，請包成 `init(container)` 函式，在 mount 時呼叫，並在 unmount 時 `cancelAnimationFrame`、`renderer.dispose()`、移除事件。目前沒有提供這個清理函式。
- **除錯**：`window.__dbg` 可在 console 切場景、調時鐘、改神社，正式上線前可移除。
- **three 版本**：鎖定 0.170.0，升級時先確認 `ExtrudeGeometry`、`PointsMaterial` 的行為沒變。
