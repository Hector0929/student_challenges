import { describe, expect, it } from 'vitest';
import { authErrorMessage } from '../authErrors';
import { isValidNewPin, pinFailureMessage } from '../pin';
import { formatStars } from '../formatStars';

describe('authErrorMessage', () => {
    it('把常見的 Supabase 英文錯誤轉成中文並附下一步', () => {
        expect(authErrorMessage(new Error('Invalid login credentials'))).toContain('忘記密碼');
        expect(authErrorMessage(new Error('Email not confirmed'))).toContain('驗證');
        expect(authErrorMessage(new Error('User already registered'))).toContain('已經註冊');
        expect(authErrorMessage(new Error('Password should be at least 6 characters'))).toContain('6 個字元');
        expect(authErrorMessage(new TypeError('Failed to fetch'))).toContain('網路');
    });
    it('中文訊息原樣顯示，其他未知錯誤給通用中文', () => {
        expect(authErrorMessage(new Error('註冊失敗，請重試'))).toBe('註冊失敗，請重試');
        expect(authErrorMessage(new Error('something odd'))).toBe('發生錯誤，請稍後再試。');
        expect(authErrorMessage(undefined)).toBe('發生錯誤，請稍後再試。');
    });
});

describe('isValidNewPin', () => {
    it('只接受 4 位數字，而且不能是 0000', () => {
        expect(isValidNewPin('4826')).toBe(true);
        expect(isValidNewPin(' 4826 ')).toBe(true);
        expect(isValidNewPin('0000')).toBe(false);
        expect(isValidNewPin('123')).toBe(false);
        expect(isValidNewPin('12a4')).toBe(false);
        expect(isValidNewPin('')).toBe(false);
    });
});

describe('pinFailureMessage', () => {
    it('告訴家長還能試幾次，或鎖到幾點', () => {
        expect(pinFailureMessage({ ok: false, attempts_left: 3 })).toBe('PIN 碼錯誤，還可以再試 3 次。');
        expect(pinFailureMessage({ ok: false, locked_until: '2026-12-03T06:15:00Z' })).toContain('14:15');
        expect(pinFailureMessage({ ok: false })).toBe('PIN 碼錯誤，請再試一次');
    });
});

describe('formatStars', () => {
    it('加千分位，空值當 0', () => {
        expect(formatStars(1424644979)).toBe('1,424,644,979');
        expect(formatStars(undefined)).toBe('0');
    });
});
