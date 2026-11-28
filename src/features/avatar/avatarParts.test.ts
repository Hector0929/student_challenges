import { describe, it, expect } from 'vitest';
import { AVATAR_CATEGORIES, DEFAULT_AVATAR, normalizeAvatar, randomAvatar, renderAvatarSvg, withPart, isSelected } from './avatarParts';

describe('normalizeAvatar', () => {
    it('沒捏過臉（null、字串、陣列）回傳 null', () => {
        expect(normalizeAvatar(null)).toBeNull();
        expect(normalizeAvatar('👦')).toBeNull();
        expect(normalizeAvatar([])).toBeNull();
    });

    it('不認識的部件和超出範圍的顏色換回預設值', () => {
        const c = normalizeAvatar({ face: 'alien', skin: 99, hair: 'bob', hairColor: -1, bg: 1.5 })!;
        expect(c.face).toBe(DEFAULT_AVATAR.face);
        expect(c.skin).toBe(DEFAULT_AVATAR.skin);
        expect(c.hair).toBe('bob');
        expect(c.hairColor).toBe(DEFAULT_AVATAR.hairColor);
        expect(c.bg).toBe(DEFAULT_AVATAR.bg);
    });
});

describe('renderAvatarSvg', () => {
    it('惡意的設定值不會出現在 SVG 裡', () => {
        const svg = renderAvatarSvg({ ...DEFAULT_AVATAR, hat: '"><script>alert(1)</script>' } as never);
        expect(svg).not.toContain('<script');
        expect(svg.startsWith('<svg')).toBe(true);
    });

    it('每一個可選的部件都畫得出來', () => {
        for (const cat of AVATAR_CATEGORIES) {
            for (const part of cat.parts) {
                const c = withPart(DEFAULT_AVATAR, cat.key, part.id);
                expect(isSelected(c, cat.key, part.id)).toBe(true);
                expect(renderAvatarSvg(c)).toMatch(/^<svg[\s\S]*<\/svg>$/);
            }
        }
    });
});

describe('randomAvatar', () => {
    it('隨機結果一定是合法設定，而且不會選到還沒解鎖的部件', () => {
        for (let i = 0; i < 50; i++) {
            const c = randomAvatar();
            expect(normalizeAvatar(c)).toEqual(c);
            for (const cat of AVATAR_CATEGORIES) {
                if (cat.key === 'bg') continue;
                expect(cat.parts.some((p) => p.id === c[cat.key])).toBe(true);
            }
        }
    });
});
