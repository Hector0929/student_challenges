import { useEffect, useState } from 'react';
import { CURRENT_VERSION, fetchLatestVersion } from '../lib/appUpdate';

const CHECK_EVERY_MS = 10 * 60 * 1000;

/**
 * 有新版本上線時回傳 true：每 10 分鐘、以及回到這個分頁時檢查一次。
 * 開發模式（沒有 version.json）不檢查。
 */
export function useAppUpdate(enabled = import.meta.env.PROD): boolean {
    const [hasUpdate, setHasUpdate] = useState(false);

    useEffect(() => {
        if (!enabled || hasUpdate) return;
        let cancelled = false;
        const check = async () => {
            const latest = await fetchLatestVersion();
            if (!cancelled && latest && latest !== CURRENT_VERSION) setHasUpdate(true);
        };
        const onVisible = () => {
            if (document.visibilityState === 'visible') void check();
        };
        void check();
        const timer = window.setInterval(check, CHECK_EVERY_MS);
        document.addEventListener('visibilitychange', onVisible);
        return () => {
            cancelled = true;
            window.clearInterval(timer);
            document.removeEventListener('visibilitychange', onVisible);
        };
    }, [enabled, hasUpdate]);

    return hasUpdate;
}
