/**
 * App 內建的瀏覽器（LINE、Facebook、Instagram 等）：Google 不允許在裡面登入，
 * 會顯示「disallowed_useragent」錯誤，所以要先換到 Safari / Chrome。
 */
export type InAppBrowser = 'line' | 'other' | null;

export function detectInAppBrowser(userAgent: string = typeof navigator === 'undefined' ? '' : navigator.userAgent): InAppBrowser {
    if (/\bLine\//i.test(userAgent)) return 'line';
    if (/FBAN|FBAV|FB_IAB|Instagram|MicroMessenger|Threads|KAKAOTALK|; wv\)/i.test(userAgent)) return 'other';
    return null;
}

/** LINE 的網址加上 openExternalBrowser=1，就會改用手機的預設瀏覽器打開 */
export function lineExternalBrowserUrl(href: string): string {
    const url = new URL(href);
    url.searchParams.set('openExternalBrowser', '1');
    return url.toString();
}
