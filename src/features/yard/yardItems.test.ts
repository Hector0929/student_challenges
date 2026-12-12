import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
    availableCount,
    cabinDoorFront,
    canPlace,
    CABIN_ROOFS,
    CABIN_WALLS,
    DEFAULT_CABIN,
    EMPTY_YARD,
    envOf,
    findSpot,
    itemProblem,
    MAX_YARD_ITEMS,
    moveItem,
    newItem,
    nodeToWorld,
    normalizeInventory,
    normalizeYard,
    resizeItem,
    worldToNode,
    yardBlocked,
    yardHomeNode,
    YARD_ITEMS,
    YARD_SIZES,
    yardPointKey,
    type CabinItem,
    type YardItem,
} from './yardModel';

const cabin = (over: Partial<CabinItem> = {}): CabinItem => ({ uid: 'c1', kind: 'cabin', ...DEFAULT_CABIN, ...over });
const prop = (kind: 'pine' | 'oak' | 'sakura' | 'rock' | 'flower', x: number, z: number, uid = `${kind}${x},${z}`): YardItem => ({ uid, kind, x, z, rot: 0 });
const pond = (x: number, z: number, w = 3, d = 2, uid = 'p1'): YardItem => ({ uid, kind: 'pond', x, z, w, d });
const blockedAt = (items: YardItem[], x: number, z: number, size = 24) => {
    const n = worldToNode(x, z, size);
    return yardBlocked(items, size).has(yardPointKey(n.x, n.z));
};

describe('院子小舖的商品', () => {
    it('每一種都有名字和價格；第一棟小木屋免費', () => {
        const kinds = YARD_ITEMS.map((i) => i.kind);
        expect(kinds).toEqual(['cabin', 'pine', 'oak', 'sakura', 'rock', 'flower', 'pond']);
        for (const item of YARD_ITEMS) {
            expect(item.name.length).toBeGreaterThan(0);
            expect(item.price).toBeGreaterThanOrEqual(10);
            expect(item.price).toBeLessThanOrEqual(300);
        }
        expect(YARD_ITEMS.find((i) => i.kind === 'cabin')!.free).toBe(1);
    });

    it('小木屋材質清單沒變', () => {
        expect(CABIN_WALLS.map((w) => w.id)).toEqual(['log', 'plank', 'white', 'stone']);
        expect(CABIN_ROOFS.map((r) => r.id)).toEqual(['shingle', 'thatch', 'redtile', 'moss']);
    });
});

describe('倉庫：買了幾個、放了幾個', () => {
    it('壞資料整理成空的倉庫；負數、小數、不認得的東西都不算', () => {
        for (const raw of [null, 3, 'x', [], { pine: -1, oak: 1.5, gold: 3 }]) expect(normalizeInventory(raw)).toEqual({});
        expect(normalizeInventory({ pine: 3, pond: 1 })).toEqual({ pine: 3, pond: 1 });
    });

    it('倉庫剩下的 = 買的 + 免費的 − 已經放的', () => {
        const items = [prop('pine', 3.5, 2.5), prop('pine', 5.5, 2.5)];
        expect(availableCount('pine', { pine: 3 }, items)).toBe(1);
        expect(availableCount('rock', {}, items)).toBe(0);
        expect(availableCount('cabin', {}, [])).toBe(1);
        expect(availableCount('cabin', {}, [cabin()])).toBe(0);
        expect(availableCount('cabin', { cabin: 1 }, [cabin()])).toBe(1);
    });
});

describe('normalizeYard：讀檔一律整理成合法的院子', () => {
    it('不是物件、舊版（v1 一棟小木屋）或沒有清單時，是空院子', () => {
        for (const raw of [null, undefined, 3, [], { v: 1, cabin: DEFAULT_CABIN }, { v: 2 }, { v: 2, items: 'x' }]) {
            expect(normalizeYard(raw)).toEqual(EMPTY_YARD);
        }
        expect(EMPTY_YARD).toEqual({ v: 2, items: [] });
    });

    it('合法的東西原封不動', () => {
        const items = [cabin({ x: 1, z: 3.5, w: 4, roof: 'moss', door: 'right' }), prop('pine', -6.5, 2.5), pond(-5, -2), { ...prop('rock', 8.5, 6.5), rot: 3 }];
        expect(normalizeYard({ v: 2, items })).toEqual({ v: 2, items });
    });

    it('不認得的種類丟掉；數字壞掉、超出範圍就修好；重複的編號換一個', () => {
        const out = normalizeYard({
            v: 2,
            items: [
                { uid: 'a', kind: 'dragon', x: 0, z: 0 },
                { uid: 'a', kind: 'cabin', x: 0.74, z: 3.26, w: 9, d: 0, wall: 'gold', roof: 1, door: 'up' },
                { uid: 'a', kind: 'pond', x: -6, z: -2, w: 1, d: 8 },
                { kind: 'oak', x: 8.5, z: 6.5, rot: 7 },
            ],
        }).items;
        expect(out.map((i) => i.kind)).toEqual(['cabin', 'pond', 'oak']);
        expect(out[0]).toMatchObject({ x: 0.5, z: 3.5, w: 5, d: 2, wall: 'log', roof: 'shingle', door: 'front' });
        expect(out[1]).toMatchObject({ w: 2, d: 5 });
        expect(out[2]).toMatchObject({ rot: 0 });
        expect(new Set(out.map((i) => i.uid)).size).toBe(3);
    });

    it('疊在一起的東西：後面那個搬到旁邊空地；最多留 MAX_YARD_ITEMS 個', () => {
        const out = normalizeYard({ v: 2, items: [prop('pine', 3.5, 2.5, 'a'), prop('rock', 3.5, 2.5, 'b')] }).items;
        expect(out).toHaveLength(2);
        expect(itemProblem([out[0]], out[1])).toBeNull();
        const many = Array.from({ length: MAX_YARD_ITEMS + 5 }, (_, i) => prop('flower', -11.5 + (i % 23), 11.5 - Math.floor(i / 23) * 1, `f${i}`));
        expect(normalizeYard({ v: 2, items: many }).items).toHaveLength(MAX_YARD_ITEMS);
    });
});

describe('itemProblem：東西可以放在哪裡', () => {
    it('空院子哪裡都可以放，除了房子和院子外面', () => {
        expect(itemProblem([], cabin())).toBeNull();
        expect(itemProblem([], prop('pine', 3.5, 2.5))).toBeNull();
        expect(itemProblem([], prop('pine', 0.5, -7))).toBe('house');
        expect(itemProblem([], prop('rock', 12.5, 0))).toBe('outside');
        expect(itemProblem([], cabin({ x: 11.5, w: 2 }))).toBe('outside');
    });

    it('不能疊在別的東西上面，會說碰到了什麼', () => {
        const items = [prop('pine', 3.5, 2.5), pond(-5, 2), prop('rock', 7.5, -2.5), prop('flower', 6.5, 6.5), cabin({ x: 0.5, z: 6 })];
        expect(itemProblem(items, prop('oak', 3.5, 3))).toBe('tree');
        expect(itemProblem(items, prop('rock', -5, 2))).toBe('pond');
        expect(itemProblem(items, prop('flower', 7.5, -2.5))).toBe('rock');
        expect(itemProblem(items, prop('pine', 6.5, 6.5))).toBe('flower');
        expect(itemProblem(items, prop('sakura', 0.5, 6))).toBe('cabin');
        // 旁邊一格就可以
        expect(itemProblem(items, prop('oak', 4.5, 2.5))).toBeNull();
        // 拖的是自己：不算疊到自己
        expect(itemProblem(items, { ...items[0], x: 3.5, z: 3 })).toBeNull();
    });

    it('小木屋的門口要走得到：門對著院子邊界不行；放樹擋住別人的門口也不行', () => {
        const edge = cabin({ x: -11, z: -2.5, w: 2, d: 2, door: 'left' });
        expect(itemProblem([], edge)).toBe('door');
        expect(itemProblem([], { ...edge, door: 'front' })).toBeNull();

        const home = cabin({ x: 0.5, z: 2, w: 3, d: 3 });
        const [fx, fz] = nodeToWorld(cabinDoorFront(home));
        expect(itemProblem([home], prop('pine', fx, fz))).toBe('path');
        // 花叢可以踩過去，不會擋路
        expect(itemProblem([home], prop('flower', fx, fz))).toBeNull();
    });

    it('canPlace 和 itemProblem 一致', () => {
        expect(canPlace([], cabin())).toBe(true);
        expect(canPlace([], prop('pine', 0.5, -7))).toBe(false);
    });
});

describe('擋路', () => {
    it('樹、石頭、池塘、小木屋擋路；花叢不擋；小木屋的門口可以走', () => {
        const c = cabin();
        const items = [prop('pine', 3.5, 6.5), prop('rock', 5.5, 6.5), pond(-5, 2), prop('flower', 7.5, 6.5), c];
        expect(blockedAt(items, 3.5, 6.5)).toBe(true);
        expect(blockedAt(items, 5.5, 6.5)).toBe(true);
        expect(blockedAt(items, -5, 2)).toBe(true);
        expect(blockedAt(items, 7.5, 6.5)).toBe(false);
        expect(blockedAt(items, c.x, c.z)).toBe(true);
        const front = cabinDoorFront(c);
        expect(yardBlocked(items).has(yardPointKey(front.x, front.z))).toBe(false);
        expect(blockedAt([], 3.5, 6.5)).toBe(false);
    });
});

describe('envOf：小木屋旁邊放了什麼', () => {
    const c = cabin({ x: 0.5, z: 2, w: 2, d: 2 });
    it('靠近池塘是水邊', () => expect(envOf(c, [pond(-2.5, 2, 2, 2)])).toBe('water'));
    it('靠近樹是林間', () => {
        expect(envOf(c, [prop('pine', 2.5, 1.5)])).toBe('wood');
        expect(envOf(c, [prop('sakura', -1.5, 2.5)])).toBe('wood');
    });
    it('什麼都不靠近是草地', () => {
        expect(envOf(c, [])).toBe('open');
        expect(envOf(c, [prop('pine', 8.5, 8.5), prop('rock', 2.5, 1.5)])).toBe('open');
    });
});

describe('搬家、改大小、找空地', () => {
    it('搬家對齊半格', () => {
        expect(moveItem(prop('pine', 0, 0), 1.26, -0.74)).toMatchObject({ x: 1.5, z: -0.5 });
    });

    it('小木屋 2～5 × 2～6、池塘 2～5 × 2～5；拉的那一邊動，另一邊不動', () => {
        const c = cabin({ x: 0, z: 0, w: 3, d: 3 });
        expect(resizeItem(c, 'w', 4)).toMatchObject({ w: 4, x: 0.5 });
        expect(resizeItem(c, 'w', 99)).toMatchObject({ w: 5 });
        expect(resizeItem(c, 'd', 6)).toMatchObject({ d: 6, z: 1.5 });
        const p = pond(0, 0, 3, 3);
        expect(resizeItem(p, 'd', 9)).toMatchObject({ d: 5 });
        expect(resizeItem(p, 'w', 1)).toMatchObject({ w: 2 });
        const tree = prop('pine', 0, 0);
        expect(resizeItem(tree, 'w', 4)).toBe(tree);
    });

    it('newItem 在空地放一個新的，編號不重複', () => {
        const first = newItem([], 'cabin')!;
        expect(first).toMatchObject({ kind: 'cabin', w: DEFAULT_CABIN.w, d: DEFAULT_CABIN.d, wall: 'log' });
        expect(canPlace([], first)).toBe(true);
        const tree = newItem([first], 'pine')!;
        expect(tree.uid).not.toBe(first.uid);
        expect(canPlace([first], tree)).toBe(true);
        expect(newItem([], 'pond')).toMatchObject({ w: 2, d: 2 });
    });

    it('findSpot 從原本的位置往外找最近的空地', () => {
        const items = [prop('pine', 3.5, 2.5)];
        const spot = findSpot(items, prop('rock', 3.5, 2.5, 'r'))!;
        expect(canPlace(items, spot)).toBe(true);
        expect(Math.hypot(spot.x - 3.5, spot.z - 2.5)).toBeLessThanOrEqual(1.5);
    });
});

describe('院子擴建：24 → 28 → 32', () => {
    it('格子座標跟著院子大小換算，房子門口的位置不變', () => {
        for (const size of YARD_SIZES) {
            expect(nodeToWorld(worldToNode(3.25, -2.25, size), size)).toEqual([3.25, -2.25]);
            expect(nodeToWorld(yardHomeNode(7, size), size)).toEqual(nodeToWorld(yardHomeNode(7, 24), 24));
        }
    });

    it('24×24 放不下的東邊，擴建後就可以；讀檔要用自己院子的大小', () => {
        const east = cabin({ x: 13, z: 0, w: 2, d: 2 });
        expect(itemProblem([], east, 7, 24)).toBe('outside');
        expect(itemProblem([], east, 7, 28)).toBeNull();
        expect(normalizeYard({ v: 2, items: [east] }, 28).items).toEqual([east]);
        expect(normalizeYard({ v: 2, items: [east] }).items[0].x).toBeLessThan(12);
    });
});

describe('院子小舖的價格和資料庫一致', () => {
    const sql = readFileSync(resolve(__dirname, '../../../supabase/add_yard_items.sql'), 'utf8');
    const config = readFileSync(resolve(__dirname, '../../../supabase/add_yard_config.sql'), 'utf8');

    it('每一種東西在 buy_yard_items 的價格表裡，價格一樣', () => {
        const rows = [...sql.matchAll(/\('([a-z]+)', '([^']+)', (\d+), \d+\)/g)].map((m) => [m[1], Number(m[3])]);
        expect(Object.fromEntries(rows)).toEqual(Object.fromEntries(YARD_ITEMS.map((i) => [i.kind, i.price])));
    });

    it('存檔時檢查放的數量不能超過倉庫，第一棟小木屋免費；最多 80 個', () => {
        expect(config).toContain("CASE WHEN placed.kind = 'cabin' THEN 1 ELSE 0 END");
        expect(config).toContain(`> ${MAX_YARD_ITEMS}`);
    });

    it('舊資料只清一次', () => {
        expect(sql).toContain("IF NOT EXISTS (SELECT 1 FROM public.app_migrations WHERE name = 'yard_v2_reset')");
    });
});
