import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchLatestVersion, installChunkErrorReload } from './appUpdate';

describe('fetchLatestVersion', () => {
    it('reads the version from /version.json without cache', async () => {
        const fetchImpl = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ version: 'abc123' }) });
        await expect(fetchLatestVersion(fetchImpl as unknown as typeof fetch)).resolves.toBe('abc123');
        expect(fetchImpl).toHaveBeenCalledWith('/version.json', { cache: 'no-store' });
    });

    it('returns null when offline or the file is missing', async () => {
        await expect(fetchLatestVersion(vi.fn().mockRejectedValue(new Error('offline')) as unknown as typeof fetch)).resolves.toBeNull();
        await expect(fetchLatestVersion(vi.fn().mockResolvedValue({ ok: false }) as unknown as typeof fetch)).resolves.toBeNull();
    });
});

describe('installChunkErrorReload', () => {
    afterEach(() => sessionStorage.clear());

    it('reloads once when an old code chunk is gone, not again within a minute', () => {
        const reload = vi.fn();
        const fakeWindow = Object.assign(new EventTarget(), { sessionStorage, location: { reload } }) as unknown as Window;
        installChunkErrorReload(fakeWindow);

        const fire = () => {
            const event = new Event('vite:preloadError', { cancelable: true });
            fakeWindow.dispatchEvent(event);
            return event.defaultPrevented;
        };
        expect(fire()).toBe(true);
        expect(reload).toHaveBeenCalledTimes(1);
        expect(fire()).toBe(false);
        expect(reload).toHaveBeenCalledTimes(1);
    });
});
