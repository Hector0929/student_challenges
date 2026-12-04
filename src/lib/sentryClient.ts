/**
 * 只匯出監控用得到的幾個 Sentry 函式，讓打包工具把其他功能（錄影、效能追蹤、意見回饋）去掉。
 * 由 monitoring.ts 在畫面出來後動態載入。
 */
export { captureException, init, setTag, withScope } from '@sentry/react';
