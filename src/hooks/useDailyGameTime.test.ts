import { describe, expect, it } from 'vitest';
import { formatGameTime, gameTimeLeft } from './useDailyGameTime';

describe('每天的遊戲時間', () => {
    it('沒設上限就不限制', () => {
        expect(gameTimeLeft(null, 9999)).toEqual({ limited: false, remainingSeconds: Infinity, exhausted: false });
        expect(gameTimeLeft(undefined, 0).limited).toBe(false);
    });

    it('算出還剩幾秒，用完就是 exhausted', () => {
        expect(gameTimeLeft(20, 0)).toEqual({ limited: true, remainingSeconds: 1200, exhausted: false });
        expect(gameTimeLeft(20, 1199.5).exhausted).toBe(false);
        expect(gameTimeLeft(20, 1200)).toEqual({ limited: true, remainingSeconds: 0, exhausted: true });
        expect(gameTimeLeft(20, 5000).remainingSeconds).toBe(0);
    });

    it('顯示成小孩看得懂的時間', () => {
        expect(formatGameTime(1200)).toBe('20 分鐘');
        expect(formatGameTime(80)).toBe('1 分 20 秒');
        expect(formatGameTime(39.2)).toBe('40 秒');
        expect(formatGameTime(-3)).toBe('0 秒');
    });
});
