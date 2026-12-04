/**
 * 錯誤監控（Sentry）。只有設定了 VITE_SENTRY_DSN 才會啟用，而且是在畫面出來之後才另外載入，
 * 不會拖慢開啟速度。
 *
 * 隱私：使用者是孩子，所以只送「哪裡出錯」需要的資訊。
 * - 不送 IP、Cookie、標頭、姓名、Email（dataCollection 全關，並在送出前再清一次）
 * - 不錄畫面（不開 Session Replay）、不收效能資料
 * - 網址只留路徑，去掉 ? 後面的參數
 */
type SentryModule = typeof import('./sentryClient');

const DSN = import.meta.env.VITE_SENTRY_DSN as string | undefined;

let sentry: Promise<SentryModule | null> | null = null;

/** 去掉網址裡 ? 和 # 後面的內容（可能帶著 id 或登入資訊） */
export const stripQuery = (url: string) => url.split(/[?#]/)[0];

export function initMonitoring(): Promise<SentryModule | null> {
    if (sentry) return sentry;
    if (!DSN || !import.meta.env.PROD) {
        sentry = Promise.resolve(null);
        return sentry;
    }
    sentry = import('./sentryClient')
        .then((Sentry) => {
            Sentry.init({
                dsn: DSN,
                release: import.meta.env.VITE_APP_VERSION,
                environment: import.meta.env.MODE,
                // 不收使用者資訊、Cookie、標頭、網址參數、請求內容
                dataCollection: {
                    userInfo: false,
                    cookies: false,
                    httpHeaders: false,
                    httpBodies: [],
                    urlQueryParams: false,
                },
                tracesSampleRate: 0,
                maxBreadcrumbs: 30,
                ignoreErrors: [
                    // 網路斷線、瀏覽器外掛造成的雜訊
                    'ResizeObserver loop limit exceeded',
                    'ResizeObserver loop completed with undelivered notifications',
                    'Failed to fetch',
                    'NetworkError when attempting to fetch resource.',
                    'Load failed',
                ],
                beforeBreadcrumb(crumb) {
                    // console 訊息可能帶著孩子的名字或資料內容，不送
                    if (crumb.category === 'console') return null;
                    if (crumb.data && typeof crumb.data.url === 'string') crumb.data.url = stripQuery(crumb.data.url);
                    return crumb;
                },
                beforeSend(event) {
                    delete event.user;
                    if (event.request) {
                        delete event.request.cookies;
                        delete event.request.headers;
                        delete event.request.query_string;
                        if (event.request.url) event.request.url = stripQuery(event.request.url);
                    }
                    return event;
                },
            });
            return Sentry;
        })
        .catch(() => null);
    return sentry;
}

/** 回報一個錯誤（沒有啟用監控時什麼都不做） */
export function reportError(error: unknown, context?: Record<string, string>): void {
    void initMonitoring().then((Sentry) => {
        if (!Sentry) return;
        Sentry.withScope((scope) => {
            if (context) for (const [k, v] of Object.entries(context)) scope.setTag(k, v);
            Sentry.captureException(error);
        });
    });
}

/** 目前是家長還是孩子在用（只記角色，不記是誰） */
export function setMonitoringRole(role: 'parent' | 'child' | null): void {
    void initMonitoring().then((Sentry) => Sentry?.setTag('role', role ?? 'none'));
}
