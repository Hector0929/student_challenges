import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
import { describe, expect, it } from 'vitest';
import { DEFAULT_AVATAR, randomAvatar } from '../avatar/avatarParts';
import { FURNITURE, TROPHY_COLORS } from '../room/roomModel';
import { FurnitureArt } from '../room/roomArt';
import { CABIN_ROOFS, CABIN_WALLS, YARD_SIZES } from '../yard/yardModel';
import { BOSS_REWARDS, COSMETICS, cabinOptionLocked, nextYardUpgrade, yardSizeFromOwned, SEASONS, WORLD_BOSSES, currentSeason, isHiddenNow, isOnSale, nextSeason, seasonById, taipeiMonth, bossRewardsFromSave, bossesBeatenFromSave, buyBlock, cosmeticId, nextRoomUpgrade, roomSizeFromOwned, isLocked, lockedRewardsInAvatar, normalizeOwned, totalPrice, unownedInAvatar, weekStartTaipei, weeklyRemaining } from './cosmetics';

const sql = readFileSync(resolve(__dirname, '../../../supabase/add_cosmetics_shop.sql'), 'utf8');
const sqlRows = [...sql.matchAll(/\('([a-zA-Z]+:[a-z0-9_]+)', '[^']*', (\d+), (NULL(?:::INT\[\])?|ARRAY\[([\d, ]+)\])\)/g)];
const sqlCatalog = new Map(sqlRows.map((m) => [m[1], Number(m[2])]));
const sqlMonths = new Map(sqlRows.map((m) => [m[1], m[4] ? m[4].split(',').map(Number) : null]));

describe('裝扮小舖商品', () => {
    it('每一件 later 部件都有價格，而且和 SQL 的價目表一模一樣', () => {
        expect(COSMETICS.length).toBeGreaterThan(0);
        expect(new Map(COSMETICS.map((c) => [c.id, c.price]))).toEqual(sqlCatalog);
        for (const c of COSMETICS) expect(c.price).toBeGreaterThan(0);
    });

    it('商品 id 不重複', () => {
        expect(new Set(COSMETICS.map((c) => c.id)).size).toBe(COSMETICS.length);
    });

    it('每件家具都畫得出來（包含要買的）', () => {
        for (const f of FURNITURE) {
            const html = renderToStaticMarkup(createElement('svg', null, createElement(FurnitureArt, { id: f.id })));
            expect(html, f.id).toMatch(/<(polygon|path|ellipse|circle|rect)/);
        }
    });

    it('隨機捏臉不會抽到還沒買的部件', () => {
        let seed = 1;
        const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
        for (let i = 0; i < 300; i++) {
            const a = randomAvatar(rand);
            expect(unownedInAvatar(a, new Set())).toEqual([]);
            expect(lockedRewardsInAvatar(a, new Set())).toEqual([]);
        }
    });
});

describe('擁有的東西', () => {
    it('normalizeOwned 只留下認得的 id', () => {
        expect(normalizeOwned(null).size).toBe(0);
        expect(normalizeOwned('hat:crown').size).toBe(0);
        expect([...normalizeOwned(['hat:crown', 'hat:cap', 42, 'nope', 'furniture:tent'])]).toEqual(['hat:crown', 'furniture:tent']);
    });

    it('只有 later 的部件會上鎖，買過就解鎖', () => {
        const owned = normalizeOwned(['hat:crown']);
        expect(isLocked('hat', { id: 'cap' }, owned)).toBe(false);
        expect(isLocked('hat', { id: 'crown', later: true }, owned)).toBe(false);
        expect(isLocked('hat', { id: 'horn', later: true }, owned)).toBe(true);
        expect(isLocked('furniture', { id: 'tent', later: true }, owned)).toBe(true);
    });

    it('unownedInAvatar 列出試穿中還沒買的東西和總價', () => {
        const config = { ...DEFAULT_AVATAR, hat: 'crown', faceAcc: 'shades', outfit: 'cape' };
        const trying = unownedInAvatar(config, normalizeOwned(['outfit:cape']));
        expect(trying.map((c) => c.id).sort()).toEqual([cosmeticId('faceAcc', 'shades'), cosmeticId('hat', 'crown')]);
        expect(totalPrice(trying)).toBe(30 + 60);
        expect(unownedInAvatar(DEFAULT_AVATAR, new Set())).toEqual([]);
    });
});

const game = readFileSync(resolve(__dirname, '../../../public/games/word_quest.html'), 'utf8');

describe('魔王寶物', () => {
    it('六個世界各一件，和遊戲裡的魔王、寶物名字一致', () => {
        const treasure = JSON.parse(game.match(/const BOSS_TREASURE = (\{[^}]*\});/)![1].replace(/(\w+):/g, '"$1":'));
        expect(Object.fromEntries(BOSS_REWARDS.map((r) => [r.world, r.name]))).toEqual(treasure);
        for (const [world, boss] of Object.entries(WORLD_BOSSES)) {
            expect(game, world).toMatch(new RegExp(`${world}: W_\\(.*B_\\("boss_\\w+", "${boss}"`));
        }
        expect(game).toMatch(/const BOSS_GATE = 2;/);
        expect(game).toMatch(/const STAGE_KIND = \[[^\]]*\];/);
        expect(game.match(/const STAGE_KIND = \[([^\]]*)\]/)![1].split(',').map((x) => x.trim())).toEqual(['"word"', '"word"', '"word"', '"sentence"', '"mix"', '"boss"']);
    });

    it('寶物買不到（不在商品清單、SQL 也沒有）', () => {
        for (const r of BOSS_REWARDS) {
            expect(COSMETICS.some((c) => c.id === r.id)).toBe(false);
            expect(sqlCatalog.has(r.id)).toBe(false);
        }
    });

    it('從存檔讀：魔王關拿到騎士（2）以上才算打倒', () => {
        expect(bossRewardsFromSave(null)).toEqual([]);
        expect(bossRewardsFromSave({ stages: [] })).toEqual([]);
        expect(bossRewardsFromSave({ stages: { 'meadow-6': 1, 'lake-6': 2, 'lava-5': 3, 'star-6': 3 } }).sort()).toEqual(['faceAcc:goggles', 'furniture:rocket']);
    });

    it('打倒了哪些世界的魔王（照世界順序）', () => {
        expect(bossesBeatenFromSave(undefined)).toEqual([]);
        expect(bossesBeatenFromSave({ stages: { 'star-6': 2, 'meadow-6': 4, 'lake-6': 1, 'lava-3': 3 } })).toEqual(['meadow', 'star']);
    });

    it('房間獎盃的顏色和遊戲裡每個世界的顏色一樣', () => {
        for (const w of Object.keys(WORLD_BOSSES)) {
            const acc = game.match(new RegExp(`\\{ id: "${w}",[^}]*acc: "(#[0-9a-f]{6})"`))?.[1];
            expect(TROPHY_COLORS[w], w).toBe(acc);
        }
        expect(Object.keys(TROPHY_COLORS).sort()).toEqual(Object.keys(WORLD_BOSSES).sort());
    });

    it('打倒前上鎖，打倒後可以用', () => {
        const owned = normalizeOwned(bossRewardsFromSave({ stages: { 'meadow-6': 2 } }));
        expect(isLocked('hat', { id: 'leafcrown', boss: 'meadow' }, owned)).toBe(false);
        expect(isLocked('hat', { id: 'thunder', boss: 'storm' }, owned)).toBe(true);
        const config = { ...DEFAULT_AVATAR, hat: 'thunder', outfit: 'rainbow' };
        expect(lockedRewardsInAvatar(config, owned).map((r) => r.bossName).sort()).toEqual(['彩虹飛龍', '雷霆烏雲王'].sort());
    });
});

describe('家長設定', () => {
    const rules = { open: true, weeklyLimit: null, spentThisWeek: 0, balance: 100 };

    it('這週從台灣時間星期一 00:00 開始', () => {
        // 2026-11-30 是星期一；台灣 00:00 = UTC 前一天 16:00
        expect(weekStartTaipei(new Date('2026-11-30T03:00:00Z')).toISOString()).toBe('2026-11-29T16:00:00.000Z');
        expect(weekStartTaipei(new Date('2026-12-06T15:59:59Z')).toISOString()).toBe('2026-11-29T16:00:00.000Z'); // 星期日 23:59 台灣
        expect(weekStartTaipei(new Date('2026-12-06T16:00:00Z')).toISOString()).toBe('2026-12-06T16:00:00.000Z'); // 下週一 00:00 台灣
        expect(weekStartTaipei(new Date('2026-11-29T15:30:00Z')).toISOString()).toBe('2026-11-22T16:00:00.000Z'); // 星期日 23:30 台灣
    });

    it('SQL 用一樣的週一和台灣時間', () => {
        expect(sql).toContain("date_trunc('week', now() AT TIME ZONE 'Asia/Taipei') AT TIME ZONE 'Asia/Taipei'");
        expect(sql).toContain("game_id LIKE 'cosmetics:%'");
    });

    it('沒有限制時都可以買（只看星幣）', () => {
        expect(weeklyRemaining(rules)).toBe(Infinity);
        expect(buyBlock(rules, 100)).toBeNull();
        expect(buyBlock(rules, 101)?.code).toBe('stars');
        expect(buyBlock(rules, 130)?.message).toContain('還差 30 星幣');
        expect(buyBlock({ ...rules, open: false, balance: 0 }, 0)).toBeNull();
    });

    it('商店關了最優先，再來是每週上限，最後才是星幣', () => {
        expect(buyBlock({ ...rules, open: false }, 30)?.code).toBe('closed');
        const limited = { ...rules, weeklyLimit: 100, spentThisWeek: 70, balance: 10 };
        expect(weeklyRemaining(limited)).toBe(30);
        expect(buyBlock(limited, 40)?.code).toBe('weekly');
        expect(buyBlock(limited, 30)?.code).toBe('stars');
        expect(buyBlock({ ...limited, balance: 500 }, 30)).toBeNull();
        expect(buyBlock({ ...limited, spentThisWeek: 120 }, 30)?.message).toContain('用完了');
    });
});

describe('房間擴建', () => {
    it('8×8 要 500、9×9 要 1000 星幣，和 SQL 一樣', () => {
        expect(sqlCatalog.get('room:size8')).toBe(500);
        expect(sqlCatalog.get('room:size9')).toBe(1000);
        expect(sql).toContain("RAISE EXCEPTION 'room size8 first'");
    });

    it('房間大小照買過的擴建，要照順序買', () => {
        expect(roomSizeFromOwned(new Set())).toBe(7);
        expect(nextRoomUpgrade(new Set())?.id).toBe('room:size8');
        expect(roomSizeFromOwned(normalizeOwned(['room:size8']))).toBe(8);
        expect(nextRoomUpgrade(normalizeOwned(['room:size8']))?.id).toBe('room:size9');
        // 只有 9×9（不照順序）不算，還是 7×7
        expect(roomSizeFromOwned(normalizeOwned(['room:size9']))).toBe(7);
        expect(roomSizeFromOwned(normalizeOwned(['room:size8', 'room:size9']))).toBe(9);
        expect(nextRoomUpgrade(normalizeOwned(['room:size8', 'room:size9']))).toBeNull();
    });
});

describe('小木屋', () => {
    const cabinItems = COSMETICS.filter((c) => c.slot === 'cabinWall' || c.slot === 'cabinRoof');

    it('要買的牆面、屋頂都在商品清單，免費的不在', () => {
        const paid = [...CABIN_WALLS.map((o) => ['cabinWall', o] as const), ...CABIN_ROOFS.map((o) => ['cabinRoof', o] as const)];
        for (const [slot, o] of paid) {
            const listed = COSMETICS.some((c) => c.id === cosmeticId(slot, o.id));
            expect(listed, o.id).toBe(!!('later' in o && o.later));
        }
        expect(cabinItems.length).toBeGreaterThanOrEqual(4);
    });

    it('每個商品都對得到小木屋的樣子，價格合理（比房間擴建便宜）', () => {
        for (const c of cabinItems) {
            const list: readonly { id: string }[] = c.slot === 'cabinWall' ? CABIN_WALLS : CABIN_ROOFS;
            expect(list.some((o) => o.id === c.partId), c.id).toBe(true);
            expect(c.price, c.id).toBeGreaterThanOrEqual(30);
            expect(c.price, c.id).toBeLessThan(500);
        }
    });

    it('預設的原木牆、木瓦屋頂不用買；要買的沒買前上鎖', () => {
        expect(cabinOptionLocked('cabinWall', 'log', new Set())).toBe(false);
        expect(cabinOptionLocked('cabinRoof', 'shingle', new Set())).toBe(false);
        expect(cabinOptionLocked('cabinRoof', 'redtile', new Set())).toBe(true);
        expect(cabinOptionLocked('cabinRoof', 'redtile', normalizeOwned(['cabinRoof:redtile']))).toBe(false);
    });
});

describe('院子擴建', () => {
    it('28×28、32×32 都有價格，和 SQL 一樣，要照順序買', () => {
        expect(YARD_SIZES).toEqual([24, 28, 32]);
        expect(sqlCatalog.get('yard:size28')).toBeGreaterThan(0);
        expect(sqlCatalog.get('yard:size32')).toBeGreaterThan(sqlCatalog.get('yard:size28')!);
        expect(sql).toContain("RAISE EXCEPTION 'yard size28 first'");
    });

    it('院子大小照買過的擴建算，中間缺一級就停', () => {
        expect(yardSizeFromOwned(new Set())).toBe(24);
        expect(nextYardUpgrade(new Set())?.id).toBe('yard:size28');
        expect(yardSizeFromOwned(normalizeOwned(['yard:size28']))).toBe(28);
        expect(nextYardUpgrade(normalizeOwned(['yard:size28']))?.id).toBe('yard:size32');
        expect(yardSizeFromOwned(normalizeOwned(['yard:size32']))).toBe(24);
        expect(yardSizeFromOwned(normalizeOwned(['yard:size28', 'yard:size32']))).toBe(32);
        expect(nextYardUpgrade(normalizeOwned(['yard:size28', 'yard:size32']))).toBeNull();
    });
});

describe('季節限定', () => {
    const at = (iso: string) => new Date(iso);

    it('每個季節都有商品，月份和 SQL 價目表一致', () => {
        for (const s of SEASONS) expect(COSMETICS.filter((c) => c.season === s.id).length, s.id).toBeGreaterThan(0);
        expect(new Map(COSMETICS.map((c) => [c.id, c.season ? seasonById(c.season).months : null]))).toEqual(sqlMonths);
    });

    it('季節商品都是要買的（later），不會被隨機捏臉抽到', () => {
        for (const f of FURNITURE.filter((x) => x.season)) expect(f.later, f.id).toBe(true);
        for (const c of COSMETICS.filter((x) => x.season)) expect(c.price).toBeGreaterThan(0);
    });

    it('月份照台灣時間算', () => {
        // 台灣 12/1 00:30 ＝ UTC 11/30 16:30
        expect(taipeiMonth(at('2026-11-30T16:30:00Z'))).toBe(12);
        expect(taipeiMonth(at('2026-11-30T15:30:00Z'))).toBe(11);
        expect(currentSeason(at('2026-12-03T04:00:00Z'))?.id).toBe('xmas');
        expect(currentSeason(at('2027-02-28T10:00:00Z'))?.id).toBe('newyear');
        expect(currentSeason(at('2026-06-10T04:00:00Z'))).toBeNull();
    });

    it('下一個檔期', () => {
        expect(nextSeason(at('2026-06-10T04:00:00Z')).id).toBe('midautumn');
        expect(nextSeason(at('2026-12-10T04:00:00Z')).id).toBe('newyear');
        expect(nextSeason(at('2027-01-10T04:00:00Z')).id).toBe('midautumn');
        expect(nextSeason(at('2026-09-10T04:00:00Z')).id).toBe('halloween');
    });

    it('過了檔期：買不到、沒買過的會從選單藏起來，買過的照樣能用', () => {
        const santa = COSMETICS.find((c) => c.id === 'hat:santa')!;
        const dec = at('2026-12-15T04:00:00Z');
        const jan = at('2027-01-15T04:00:00Z');
        expect(isOnSale(santa, dec)).toBe(true);
        expect(isOnSale(santa, jan)).toBe(false);
        expect(isOnSale(COSMETICS.find((c) => c.id === 'hat:crown')!, jan)).toBe(true);
        expect(isHiddenNow('hat', { id: 'santa', season: 'xmas' }, new Set(), dec)).toBe(false);
        expect(isHiddenNow('hat', { id: 'santa', season: 'xmas' }, new Set(), jan)).toBe(true);
        expect(isHiddenNow('hat', { id: 'santa', season: 'xmas' }, new Set(['hat:santa']), jan)).toBe(false);
        expect(isHiddenNow('hat', { id: 'crown' }, new Set(), jan)).toBe(false);
    });
});
