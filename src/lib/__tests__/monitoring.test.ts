import { describe, expect, it } from 'vitest';
import { initMonitoring, reportError, stripQuery } from '../monitoring';

describe('monitoring', () => {
    it('網址只留路徑', () => {
        expect(stripQuery('https://x.supabase.co/rest/v1/profiles?id=eq.123&select=*')).toBe('https://x.supabase.co/rest/v1/profiles');
        expect(stripQuery('/#access_token=abc')).toBe('/');
        expect(stripQuery('/games/a.html')).toBe('/games/a.html');
    });

    it('沒有設定 DSN（或在開發／測試環境）時不會載入 Sentry', async () => {
        await expect(initMonitoring()).resolves.toBeNull();
        expect(() => reportError(new Error('x'))).not.toThrow();
    });
});
