/** 目前這個網頁是哪一版（打包時寫進去，見 vite.config.ts） */
export const CURRENT_VERSION: string = import.meta.env.VITE_APP_VERSION ?? 'dev';

const RELOAD_FLAG = 'chunk-error-reloaded-at';

/**
 * 新版上線後，還開著的舊畫面去載入某個頁面時，舊的程式檔已經不在了。
 * Vite 會發出 vite:preloadError：這時重新整理一次就會拿到新版。
 * 一分鐘內只自動重整一次，避免網路真的斷掉時一直重整。
 */
export function installChunkErrorReload(win: Window = window): void {
    win.addEventListener('vite:preloadError', (event) => {
        const last = Number(win.sessionStorage.getItem(RELOAD_FLAG) || 0);
        if (Date.now() - last < 60_000) return;
        event.preventDefault();
        win.sessionStorage.setItem(RELOAD_FLAG, String(Date.now()));
        win.location.reload();
    });
}

/** 抓伺服器上最新的版本號；抓不到回傳 null */
export async function fetchLatestVersion(fetchImpl: typeof fetch = fetch): Promise<string | null> {
    try {
        const res = await fetchImpl('/version.json', { cache: 'no-store' });
        if (!res.ok) return null;
        const body = (await res.json()) as { version?: unknown };
        return typeof body.version === 'string' ? body.version : null;
    } catch {
        return null;
    }
}
