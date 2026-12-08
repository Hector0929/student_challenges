import { describe, expect, it } from 'vitest';
import { detectInAppBrowser, lineExternalBrowserUrl } from './inAppBrowser';

describe('detectInAppBrowser', () => {
    it.each([
        ['Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari Line/13.1.0', 'line'],
        ['Mozilla/5.0 (Linux; Android 14; Pixel 8 Build/AP1A; wv) AppleWebKit/537.36 Chrome/120.0 Mobile Safari/537.36 Line/14.0.0/IAB', 'line'],
        ['Mozilla/5.0 (iPhone) AppleWebKit/605.1.15 [FBAN/FBIOS;FBAV/400.0.0]', 'other'],
        ['Mozilla/5.0 (iPhone) AppleWebKit/605.1.15 Instagram 300.0', 'other'],
        ['Mozilla/5.0 (Linux; Android 14; Pixel 8; wv) AppleWebKit/537.36 Version/4.0 Chrome/120.0 Mobile Safari/537.36', 'other'],
        ['Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1', null],
        ['Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/120.0 Mobile Safari/537.36', null],
        ['Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/120.0 Safari/537.36', null],
    ])('%s → %s', (ua, expected) => {
        expect(detectInAppBrowser(ua)).toBe(expected);
    });
});

describe('lineExternalBrowserUrl', () => {
    it('加上 openExternalBrowser=1，保留原本的參數', () => {
        expect(lineExternalBrowserUrl('https://example.com/?a=1')).toBe('https://example.com/?a=1&openExternalBrowser=1');
        expect(lineExternalBrowserUrl('https://example.com/?openExternalBrowser=1')).toBe('https://example.com/?openExternalBrowser=1');
    });
});
