import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DEFAULT_ROOM, GRID, ORIGIN_X, ORIGIN_Y, canPlace, drawOrder, findFreeTile, normalizeRoom, pointToTile, roomScale, roomSummary, sizeOf, tileCenter, unscalePoint, type RoomConfig } from './roomModel';
import { WORD_QUEST_MONSTERS, mergeMonsters, monstersFromTower, monstersFromWordQuest } from './roomMonsters';

describe('normalizeRoom', () => {
    it('沒佈置過（null、字串、陣列）回傳 null', () => {
        expect(normalizeRoom(null)).toBeNull();
        expect(normalizeRoom('room')).toBeNull();
        expect(normalizeRoom([])).toBeNull();
    });

    it('預設房間本身是合法的', () => {
        expect(normalizeRoom(DEFAULT_ROOM)).toEqual(DEFAULT_ROOM);
    });

    it('丟掉不認識的東西、房間外的格子、重疊的家具和重複的怪獸', () => {
        const r = normalizeRoom({
            wall: 99,
            floor: 2,
            me: [9, 9],
            items: [
                { k: 'bed', x: 0, y: 0 },
                { k: 'chair', x: 0, y: 0 }, // 和床同一格
                { k: '<script>', x: 1, y: 1 },
                { k: 'plant', x: GRID, y: 0 }, // 房間外
                { k: 'wq:moon_bunny', x: 2, y: 2, f: 1 },
                { k: 'wq:moon_bunny', x: 4, y: 4 }, // 同一隻怪獸
                { k: 'rug_round', x: GRID - 1, y: 0 }, // 地毯要 2×2，超出去
                { k: 'rug_round', x: 0, y: 0 }, // 地毯可以和床疊在一起
                { k: 'lamp', x: 3, y: 3 }, // 預設的自己站在 (3,3)
            ],
        })!;
        expect(r.wall).toBe(DEFAULT_ROOM.wall);
        expect(r.floor).toBe(2);
        expect(r.me).toEqual(DEFAULT_ROOM.me);
        expect(r.items).toEqual([
            { k: 'bed', x: 0, y: 0 },
            { k: 'wq:moon_bunny', x: 2, y: 2, f: 1 },
            { k: 'rug_round', x: 0, y: 0 },
        ]);
    });
});

describe('擺放規則', () => {
    const room: RoomConfig = { v: 1, wall: 0, floor: 0, me: [1, 1], items: [{ k: 'bed', x: 0, y: 0 }, { k: 'rug_round', x: 2, y: 2 }] };

    it('立著的東西不能疊在一起，地毯可以', () => {
        expect(canPlace(room, 'plant', 0, 0)).toBe(false);
        expect(canPlace(room, 'plant', 1, 1)).toBe(false); // 自己站的格子
        expect(canPlace(room, 'plant', 2, 2)).toBe(true); // 地毯上
        expect(canPlace(room, 'rug_stripe', 0, 0)).toBe(true);
        expect(canPlace(room, 'rug_stripe', GRID - 1, 0)).toBe(false);
        expect(canPlace(room, 'bed', 0, 0, 0)).toBe(true); // 搬床時不算自己原本的格子
    });

    it('新東西從中間開始找空位，房間滿了回傳 null', () => {
        expect(findFreeTile(room, 'plant')).toEqual([3, 3]);
        const full: RoomConfig = { ...room, items: [] };
        for (let x = 0; x < GRID; x++) for (let y = 0; y < GRID; y++) if (x !== 1 || y !== 1) full.items.push({ k: 'plant', x, y });
        expect(findFreeTile(full, 'plant')).toBeNull();
    });

    it('越裡面的越先畫，地毯不參與排序', () => {
        const order = drawOrder({ ...room, items: [{ k: 'plant', x: 4, y: 4 }, { k: 'rug_round', x: 0, y: 0 }, { k: 'bed', x: 0, y: 0 }] });
        expect(order).toEqual([2, 'me', 0]);
    });

    it('格子中心換算回來是同一格', () => {
        for (let x = 0; x < GRID; x++)
            for (let y = 0; y < GRID; y++) {
                const [px, py] = tileCenter(x, y);
                expect(pointToTile(px, py)).toEqual([x, y]);
            }
    });
});

describe('房間的怪獸', () => {
    it('單字闖關：初始三隻＋收服的，進化的換圖；碎片還沒集滿的不算', () => {
        const list = monstersFromWordQuest({
            mons: { comet_fox: { star: 2, evo: true }, magma_blob: { star: 0, shards: 3 }, moon_bunny: { star: 1 }, not_a_monster: { star: 3 } },
        });
        expect(list.map((m) => m.key)).toEqual(['wq:penguin_knight', 'wq:phoenix_chick', 'wq:moon_bunny', 'wq:comet_fox']);
        expect(list[3]).toMatchObject({ name: '星座天狐', img: '/images/monsters/evo/comet_fox.png' });
        expect(monstersFromWordQuest(null)).toEqual([]);
    });

    it('怪獸塔：跳過蛋和不認識的 id；兩邊同一張圖只留一隻', () => {
        const catalog = { nian_beast: { name: '可愛年獸', image: '/images/monsters/new/nian_beast.png' }, slime: { name: '小綠球', image: '/images/monsters/slime_new.png' } };
        const tower = monstersFromTower(['egg:slime', 'slime', 'nian_beast', 'ghost', 'slime'], catalog);
        expect(tower.map((m) => m.key)).toEqual(['tw:slime', 'tw:nian_beast']);
        const wq = monstersFromWordQuest({ mons: { nian_beast: { star: 1 } } });
        expect(mergeMonsters(wq, tower).filter((m) => m.img.endsWith('nian_beast.png')).map((m) => m.key)).toEqual(['wq:nian_beast']);
    });

    it('和 word_quest.html 的怪獸目錄一致（遊戲新增怪獸時要補到 roomMonsters.ts）', () => {
        const html = readFileSync(resolve(__dirname, '../../../public/games/word_quest.html'), 'utf8');
        const ids = [...html.matchAll(/\b[PEB]_\("(\w+)", "([^"]+)"/g)].map((m) => `${m[1]}:${m[2]}`);
        expect(ids.length).toBeGreaterThan(30);
        expect(WORD_QUEST_MONSTERS.map((m) => `${m.id}:${m.name}`).sort()).toEqual(ids.sort());
    });
});

describe('roomSummary', () => {
    it('分開算家具和怪獸，不認得的東西不算', () => {
        const room: RoomConfig = { ...DEFAULT_ROOM, items: [{ k: 'bed', x: 0, y: 0 }, { k: 'wq:moon_bunny', x: 2, y: 2 }, { k: 'tw:slime', x: 3, y: 3 }, { k: 'plant', x: 4, y: 4 }] };
        expect(roomSummary(room)).toEqual({ furniture: 2, monsters: 2 });
        expect(roomSummary({ ...DEFAULT_ROOM, items: [] })).toEqual({ furniture: 0, monsters: 0 });
    });
});

describe('房間擴建', () => {
    const big = { ...DEFAULT_ROOM, items: [{ k: 'bed', x: 8, y: 8 }, { k: 'rug_round', x: 7, y: 7 }, { k: 'desk', x: 7, y: 0 }] };

    it('7×7 的房間放不下 (8,8)，9×9 的放得下；房間大小不信任存檔裡的 n', () => {
        expect(normalizeRoom(big)!.items).toEqual([]);
        expect(normalizeRoom({ ...big, n: 9 })!.items).toEqual([]);
        const nine = normalizeRoom(big, 9)!;
        expect(sizeOf(nine)).toBe(9);
        expect(nine.items.map((it) => it.k)).toEqual(['bed', 'rug_round', 'desk']);
        expect(sizeOf(normalizeRoom(big, 8)!)).toBe(8);
        expect(normalizeRoom(big, 8)!.items.map((it) => it.k)).toEqual(['desk']);
        expect(sizeOf(normalizeRoom(big, 99)!)).toBe(9);
    });

    it('7×7 存檔不多寫 n，舊的房間資料完全不變', () => {
        expect(normalizeRoom(DEFAULT_ROOM, 7)).toEqual(DEFAULT_ROOM);
        expect(normalizeRoom(DEFAULT_ROOM, 8)).toEqual({ ...DEFAULT_ROOM, n: 8 });
    });

    it('放東西、找空位都照房間大小', () => {
        const nine = { ...DEFAULT_ROOM, items: [], n: 9 };
        expect(canPlace(nine, 'bed', 8, 8)).toBe(true);
        expect(canPlace({ ...nine, n: 7 }, 'bed', 8, 8)).toBe(false);
        expect(canPlace(nine, 'rug_round', 7, 7)).toBe(true);
        expect(canPlace(nine, 'rug_round', 8, 7)).toBe(false);
        expect(findFreeTile({ ...nine, me: [0, 0] }, 'bed')).toEqual([4, 4]);
    });

    it('縮放後點到的位置換回格子不會跑掉', () => {
        for (const n of [7, 8, 9]) {
            const s = roomScale(n);
            for (const [x, y] of [[0, 0], [n - 1, n - 1], [3, 5]] as const) {
                const [cx, cy] = tileCenter(x, y);
                // 畫面上（縮放後）的位置
                const px = ORIGIN_X + (cx - ORIGIN_X) * s;
                const py = ORIGIN_Y + (cy - ORIGIN_Y) * s;
                expect(pointToTile(...unscalePoint(px, py, n)), `${n}:${x},${y}`).toEqual([x, y]);
            }
        }
        expect(roomScale(9) * 9).toBeCloseTo(7);
    });
});
