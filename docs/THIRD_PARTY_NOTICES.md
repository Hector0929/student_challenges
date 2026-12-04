# 第三方素材與套件授權

本專案為私有軟體（見 README「授權」）。以下第三方套件與素材依各自的授權條款使用，皆允許商業使用。

## 程式套件（打包進網站）

| 套件 | 授權 |
| --- | --- |
| React、React DOM | MIT |
| three.js（挑戰群島、怪獸塔 3D 畫面） | MIT |
| @supabase/supabase-js | MIT |
| @tanstack/react-query | MIT |
| lucide-react（圖示） | ISC |
| @sentry/react（錯誤回報，有設定 DSN 才載入） | MIT |

開發用工具（Vite、Vitest、Playwright、ESLint、Tailwind CSS 等）不會打包進網站。

## 小遊戲用的程式庫（放在 public/vendor/，由 `npm run vendor` 產生）

| 程式庫 | 授權 |
| --- | --- |
| Tailwind CSS（事先編譯好的 CSS，取代 Tailwind CDN） | MIT |
| SortableJS 1.15 | MIT |

## 字型（public/vendor/fonts/，來源為 Fontsource）

Fredoka、Nunito、Orbitron、Press Start 2P、DotGothic16、JetBrains Mono：皆為 SIL Open Font License 1.1。中文字使用裝置內建的系統字型，不另外下載。

## 美術與圖示

- 怪獸、角色、封面等圖片：專案自行製作（含 AI 輔助產生）。使用 AI 工具產生的圖片，請確認該工具當時的服務條款允許商業使用。
- 網頁小圖示（PWA 圖示，public/icons/app-icon.svg）：Lucide 的 gamepad-2 圖示（ISC）。
- 2048 合成：玩法參考開源遊戲 2048（Gabriele Cirulli，MIT），程式與美術為本專案自行製作。

## 已移除

- Kenney 3D 模型包（CC0）：程式沒有使用，已於 2026-12 從專案移除。
- 俄羅斯方塊、小朋友下樓梯：名稱與玩法屬於他人的商標或知名遊戲，已於 2026-12 移除。
