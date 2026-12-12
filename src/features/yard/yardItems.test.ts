import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
    availableCount,
    baseHeight,
    cabinDoorFront,
    findPath,
    fallsIntoPond,
    fenceLinks,
    hasLoad,
    hidingTargets,
    hillsHiding,
    sunDirection,
    tileLinks,
    playerTargets,
    loadProblem,
    waterfallDrop,
    itemRect,
    nodeHeights,
    settle,
    terrainHeight,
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
        expect(kinds).toEqual(['cabin', 'pine', 'oak', 'sakura', 'rock', 'flower', 'pond', 'hill', 'stairs', 'waterfall', 'lantern', 'path', 'fence', 'bush', 'barrel', 'crate', 'bench', 'stall']);
        for (const item of YARD_ITEMS.filter((i) => !('bundled' in i))) {
            expect(item.name.length).toBeGreaterThan(0);
            expect(item.price).toBeGreaterThanOrEqual(10);
            expect(item.price).toBeLessThanOrEqual(300);
        }
        expect(YARD_ITEMS.find((i) => i.kind === 'cabin')!.free).toBe(1);
        // 階梯不單獨賣：每買一塊高地送一組
        expect(YARD_ITEMS.find((i) => i.kind === 'stairs')).toMatchObject({ bundled: 'hill', price: 0 });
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
        expect(Object.fromEntries(rows)).toEqual(Object.fromEntries(YARD_ITEMS.filter((i) => !('bundled' in i)).map((i) => [i.kind, i.price])));
    });

    it('存檔時檢查放的數量不能超過倉庫，第一棟小木屋免費、階梯跟著高地；最多 80 個', () => {
        expect(config).toContain("WHEN placed.kind = 'cabin' THEN 1 + ");
        expect(config).toContain("WHEN placed.kind = 'stairs' THEN COALESCE((v_inventory->>'hill')::int, 0)");
        expect(config).toContain(`> ${MAX_YARD_ITEMS}`);
    });

    it('舊資料只清一次', () => {
        expect(sql).toContain("IF NOT EXISTS (SELECT 1 FROM public.app_migrations WHERE name = 'yard_v2_reset')");
    });
});

describe('高地與階梯', () => {
    const hill = (x: number, z: number, uid = `h${x},${z}`, level = 1): YardItem => ({ uid, kind: 'hill', x, z, level });
    const stairs = (x: number, z: number, rot = 0, uid = `s${x},${z}`): YardItem => ({ uid, kind: 'stairs', x, z, rot });
    /** 4 塊高地拼成 4×4 的平台：x -2～2、z -1～3 */
    const platform = [hill(-1, 0, 'a'), hill(1, 0, 'b'), hill(-1, 2, 'c'), hill(1, 2, 'd')];

    it('高地 2×2，對齊整格；階梯一格，對齊格子中心', () => {
        expect(itemRect(hill(0, 0))).toEqual({ x0: -1, x1: 1, z0: -1, z1: 1 });
        expect(moveItem(hill(0, 0), 0.6, -0.4)).toMatchObject({ x: 1, z: 0 });
        expect(moveItem(stairs(0.5, 0.5), 1.1, -0.2)).toMatchObject({ x: 1.5, z: -0.5 });
    });

    it('疊高地：放在哪一層自動算好，最多 3 層；要整塊放在同一層上', () => {
        const one = hill(3, 3, 'one');
        expect(settle([], one)).toMatchObject({ level: 1 });
        expect(itemProblem([], one)).toBeNull();
        const two = settle([one], hill(3, 3, 'two'));
        expect(two).toMatchObject({ level: 2 });
        const three = settle([one, two], hill(3, 3, 'three'));
        expect(three).toMatchObject({ level: 3 });
        expect(itemProblem([one, two, three], hill(3, 3, 'four'))).toBe('tooHigh');
        // 一半在高地上、一半在地上：不平
        expect(itemProblem([one], hill(4, 3, 'half'))).toBe('uneven');
        // 兩塊一樣高的並排，上面可以橫跨
        const side = hill(5, 3, 'side');
        expect(itemProblem([one, side], hill(4, 3, 'bridge'))).toBeNull();
        expect(terrainHeight([one, two], 3.5, 3.5)).toBe(2);
        expect(terrainHeight([one, two], 6.5, 3.5)).toBe(0);
    });

    it('東西可以放在高地上，但不能跨在懸崖邊；高地不能蓋在東西上', () => {
        const h = hill(3, 3);
        expect(itemProblem([h], prop('pine', 2.5, 2.5))).toBeNull();
        expect(itemProblem([h], prop('pine', 4, 2.5))).toBe('uneven');
        expect(itemProblem([prop('rock', 3.5, 3.5)], h)).toBe('rock');
        expect(baseHeight([h], prop('pine', 2.5, 2.5))).toBe(1);
        const top = settle([h], hill(3, 3, 'top'));
        expect(baseHeight([h, top], top)).toBe(1);
    });

    it('上面有東西的高地不能搬、不能收', () => {
        const h = hill(3, 3, 'h');
        const tree = prop('pine', 2.5, 2.5, 't');
        expect(hasLoad([h, tree], h)).toBe(true);
        expect(hasLoad([h], h)).toBe(false);
        expect(itemProblem([h, tree], { ...h, x: 6 })).toBe('onTop');
        const upper = settle([h], hill(3, 3, 'u'));
        expect(hasLoad([h, upper], h)).toBe(true);
        expect(hasLoad([h, upper], upper)).toBe(false);
    });

    it('階梯要靠在高一層的高地旁邊，自動轉向高地', () => {
        const h = hill(3, 3);
        // 高地 x 2～4、z 2～4；階梯放在前面（z 4～5）要往 -z 爬
        expect(settle([h], stairs(2.5, 4.5, 0))).toMatchObject({ rot: 2 });
        expect(settle([h], stairs(4.5, 2.5, 0))).toMatchObject({ rot: 3 });
        expect(itemProblem([h], stairs(2.5, 4.5))).toBeNull();
        expect(itemProblem([h], stairs(8.5, 8.5))).toBe('stairs');
        // 高地上面也可以放階梯，接到第二層
        const top = settle([h], hill(3, 3, 'top'));
        expect(itemProblem([h], stairs(2.5, 2.5))).toBe('stairs');
        expect(baseHeight([h, top], stairs(2.5, 4.5))).toBe(0);
    });

    it('走路：高低差一層走不上去，要靠階梯', () => {
        const blocked = new Set<string>();
        const heights = new Map([[yardPointKey(1, 0), 1], [yardPointKey(2, 0), 1]]);
        expect(findPath({ x: 0, z: 0 }, { x: 2, z: 0 }, blocked, 3)).not.toBeNull();
        expect(findPath({ x: 0, z: 0 }, { x: 2, z: 0 }, blocked, 3, new Map([...heights, [yardPointKey(1, 1), 1], [yardPointKey(1, 2), 1]]))).toBeNull();
        const ramp = new Map([[yardPointKey(1, 0), 0.5], [yardPointKey(2, 0), 1]]);
        expect(findPath({ x: 0, z: 0 }, { x: 2, z: 0 }, blocked, 3, ramp)).not.toBeNull();
    });

    it('高台上的小木屋：沒有階梯走不到門口，放了階梯就可以', () => {
        const house = cabin({ uid: 'cab', x: 0, z: 0.5, w: 2, d: 2 });
        expect(baseHeight(platform, house)).toBe(1);
        expect(itemProblem(platform, house)).toBe('door');
        const steps = settle(platform, stairs(0.5, 3.5));
        expect(steps).toMatchObject({ rot: 2 });
        expect(itemProblem([...platform, steps], house)).toBeNull();
        // 階梯收掉會擋住小木屋的路
        expect(itemProblem([...platform, house], { ...steps, x: 8.5, z: 8.5 })).toBe('stairs');
        expect(nodeHeights([...platform, steps]).get(yardPointKey(worldToNode(0.25, 3.25).x, worldToNode(0.25, 3.25).z))).toBe(0.75);
    });

    it('新拿出來的高地先放平地，不會自動疊上去', () => {
        const first = newItem([], 'hill')!;
        expect(first).toMatchObject({ kind: 'hill', level: 1 });
        const second = newItem([first], 'hill')!;
        expect(second).toMatchObject({ level: 1 });
        expect(itemProblem([first], second)).toBeNull();
    });

    it('倉庫：每買一塊高地送一組階梯', () => {
        expect(availableCount('stairs', { hill: 2 }, [])).toBe(2);
        expect(availableCount('stairs', { hill: 2 }, [stairs(0.5, 0.5)])).toBe(1);
        expect(availableCount('stairs', {}, [])).toBe(0);
    });

    it('讀檔：高地先放（低的在前），壞掉的層數重算', () => {
        const out = normalizeYard({ v: 2, items: [prop('pine', 2.5, 2.5, 't'), { ...hill(3, 3, 'up'), level: 7 }, { ...hill(3, 3, 'low'), level: 1 }] }).items;
        expect(out.map((i) => i.uid)).toEqual(['low', 'up', 't']);
        expect(out.map((i) => ('level' in i ? i.level : null))).toEqual([1, 2, null]);
    });
});

describe('瀑布與小裝飾', () => {
    const hill = (x: number, z: number, uid = `h${x},${z}`, level = 1): YardItem => ({ uid, kind: 'hill', x, z, level });
    const tile = (kind: 'waterfall' | 'lantern' | 'path' | 'fence' | 'stairs', x: number, z: number, rot = 0, uid = `${kind}${x},${z}`): YardItem => ({ uid, kind, x, z, rot });
    // 高地 x 2～4、z 2～4
    const h = hill(3, 3, 'h');

    it('瀑布只能靠在懸崖旁邊，自動轉向高的那邊；平地上不行', () => {
        expect(moveItem(tile('waterfall', 0.5, 0.5), 2.2, 4.9)).toMatchObject({ x: 2.5, z: 4.5 });
        expect(settle([h], tile('waterfall', 2.5, 4.5))).toMatchObject({ rot: 2 });
        expect(settle([h], tile('waterfall', 1.5, 2.5))).toMatchObject({ rot: 1 });
        expect(itemProblem([h], tile('waterfall', 2.5, 4.5))).toBeNull();
        expect(itemProblem([h], tile('waterfall', 8.5, 8.5))).toBe('waterfall');
        expect(itemProblem([], tile('waterfall', 0.5, 0.5))).toBe('waterfall');
        // 斜對角不算靠著
        expect(itemProblem([h], tile('waterfall', 4.5, 4.5))).toBe('waterfall');
    });

    it('瀑布的落差：從懸崖頂一路流到腳下的地', () => {
        const top = settle([h], hill(3, 3, 'top'));
        const fall = settle([h, top], tile('waterfall', 2.5, 4.5));
        expect(waterfallDrop([h, top, fall], fall)).toBe(2);
        expect(waterfallDrop([h, fall], fall)).toBe(1);
        // 放在第一層上、靠著第二層：落差一層，底部在第一層
        const wide = [hill(3, 3, 'a'), hill(3, 5, 'b')];
        const upper = settle(wide, hill(3, 3, 'up'));
        const mid = settle([...wide, upper], tile('waterfall', 2.5, 4.5));
        expect(itemProblem([...wide, upper], mid)).toBeNull();
        expect(baseHeight([...wide, upper, mid], mid)).toBe(1);
        expect(waterfallDrop([...wide, upper, mid], mid)).toBe(1);
    });

    it('瀑布前面那一格是水，不能走；下面可以是池塘', () => {
        const fall = settle([h], tile('waterfall', 2.5, 4.5));
        expect(blockedAt([h, fall], 2.5, 4.5)).toBe(true);
        expect(blockedAt([h, fall], 2.5, 5.5)).toBe(false);
        const p = pond(3, 5.5, 2, 2);
        expect(itemProblem([h, p], fall)).toBeNull();
        expect(itemProblem([h, fall], p)).toBeNull();
        expect(fallsIntoPond([h, fall, p], fall)).toBe(true);
        expect(fallsIntoPond([h, fall], fall)).toBe(false);
        expect(itemProblem([h, fall], prop('rock', 2.5, 4.5))).toBe('onWaterfall');
    });

    it('有階梯或瀑布靠著的高地不能搬、不能收；疊高也不能讓階梯接不上', () => {
        const fall = settle([h], tile('waterfall', 2.5, 4.5));
        expect(hasLoad([h, fall], h)).toBe(true);
        expect(loadProblem([h, fall], h)).toBe('leaning');
        expect(itemProblem([h, fall], { ...h, x: 7 })).toBe('leaning');
        const steps = settle([h], tile('stairs', 2.5, 4.5));
        expect(loadProblem([h, steps], h)).toBe('leaning');
        // 在階梯靠著的地方再疊一層，階梯就不是剛好高一層了
        expect(itemProblem([h, steps], hill(3, 3, 'up'))).toBe('leaning');
        // 瀑布不怕變高
        expect(itemProblem([h, fall], hill(3, 3, 'up'))).toBeNull();
        expect(loadProblem([h, prop('pine', 2.5, 2.5, 't')], h)).toBe('onTop');
        expect(loadProblem([h], h)).toBeNull();
    });

    it('灌木叢、木桶、木箱、長椅：一格、對齊半格、擋路，碰到會說是什麼', () => {
        for (const kind of ['bush', 'barrel', 'crate', 'bench'] as const) {
            const item: YardItem = { uid: kind, kind, x: 0.5, z: 0.5, rot: 0 };
            expect(itemRect(item)).toEqual({ x0: 0, x1: 1, z0: 0, z1: 1 });
            expect(moveItem(item, 1.1, 1.9)).toMatchObject({ x: 1, z: 2 });
            expect(blockedAt([item], 0.5, 0.5)).toBe(true);
        }
        expect(itemProblem([{ uid: 'b', kind: 'bush', x: 0.5, z: 0.5, rot: 0 }], prop('rock', 0.5, 0.5))).toBe('bush');
        expect(itemProblem([{ uid: 'k', kind: 'barrel', x: 0.5, z: 0.5, rot: 0 }], prop('rock', 0.5, 0.5))).toBe('decor');
    });

    it('燈籠、圍籬擋路；步道可以走；都要整個放在同一層', () => {
        expect(blockedAt([tile('lantern', 0.5, 0.5)], 0.5, 0.5)).toBe(true);
        expect(blockedAt([tile('fence', 0.5, 0.5)], 0.5, 0.5)).toBe(true);
        expect(blockedAt([tile('path', 0.5, 0.5)], 0.5, 0.5)).toBe(false);
        expect(moveItem(tile('path', 0.5, 0.5), 1.1, 1.9)).toMatchObject({ x: 1.5, z: 1.5 });
        expect(moveItem(tile('fence', 0.5, 0.5), -0.2, 0.3)).toMatchObject({ x: -0.5, z: 0.5 });
        expect(moveItem(tile('lantern', 0.5, 0.5), 1.1, 1.9)).toMatchObject({ x: 1, z: 2 });
        expect(itemProblem([h], tile('path', 2.5, 2.5))).toBeNull();
        expect(itemProblem([tile('path', 0.5, 0.5, 0, 'p')], tile('fence', 0.5, 0.5))).toBe('onPath');
        expect(itemProblem([tile('fence', 0.5, 0.5, 0, 'f')], tile('lantern', 0.5, 0.5))).toBe('fence');
    });

    it('圍籬會連起來：四個方向有沒有同一層的圍籬', () => {
        const a = tile('fence', 0.5, 0.5, 0, 'a');
        const b = tile('fence', 1.5, 0.5, 0, 'b');
        const c = tile('fence', 0.5, 1.5, 0, 'c');
        // [+z, +x, -z, -x]
        expect(fenceLinks([a, b, c], a)).toEqual([true, true, false, false]);
        expect(fenceLinks([a, b, c], b)).toEqual([false, false, false, true]);
        expect(fenceLinks([a], a)).toEqual([false, false, false, false]);
        // 高地上的圍籬不會和地上的連
        const up = tile('fence', 2.5, 3.5, 0, 'up');
        expect(fenceLinks([h, up, tile('fence', 1.5, 3.5, 0, 'down')], up)).toEqual([false, false, false, false]);
    });

    it('瀑布旁邊的小木屋算水邊', () => {
        const fall = settle([h], tile('waterfall', 2.5, 4.5));
        expect(envOf(cabin({ x: 0.5, z: 6, w: 2, d: 2 }), [h, fall])).toBe('water');
    });

    it('讀檔：瀑布、步道、圍籬對齊格子中心；沒有懸崖的瀑布搬到懸崖旁邊', () => {
        const out = normalizeYard({ v: 2, items: [{ uid: 'w', kind: 'waterfall', x: 9, z: 9, rot: 0 }, h, { uid: 'f', kind: 'fence', x: 0.2, z: 0.7, rot: 5 }] }).items;
        const fall = out.find((i) => i.uid === 'w')!;
        expect(itemProblem(out, fall)).toBeNull();
        expect(out.find((i) => i.uid === 'f')).toMatchObject({ x: 0.5, z: 0.5, rot: 0 });
    });
});

describe('hillsHiding：哪些高地擋住後面的東西（鏡頭從 +x、+z 的斜上方看）', () => {
    const hill = (x: number, z: number, uid: string, level = 1): YardItem => ({ uid, kind: 'hill', x, z, level });

    it('在鏡頭和東西之間的高地才算擋住；後面的、旁邊的不算', () => {
        // 小人站在 (-0.5, -0.5)，看的是身體中間（高 0.5）
        const me = { x: -0.5, y: 0.5, z: -0.5 };
        const front = hill(1, 1, 'front');
        const back = hill(-3, -3, 'back');
        const side = hill(6, -6, 'side');
        expect([...hillsHiding([front, back, side], [me])]).toEqual(['front']);
        // 離得遠、只有一層的高地不擋（視線越過它的頂）
        expect(hillsHiding([hill(3, 3, 'far')], [me]).size).toBe(0);
        // 疊到第三層就擋得到
        const tall = [hill(3, 3, 'a'), hill(3, 3, 'b', 2), hill(3, 3, 'c', 3)];
        expect([...hillsHiding(tall, [me])]).toEqual(['c']);
    });

    it('小人站在高地邊角後面也算被擋住（看身上好幾個點）', () => {
        const tall = [hill(3, 3, 'a'), hill(3, 3, 'b', 2)];
        // 只看身體正中間一點：視線剛好擦過高地的角
        expect(hillsHiding(tall, [{ x: 3.25, y: 0.5, z: 1.25 }]).size).toBe(0);
        expect(hillsHiding(tall, playerTargets(3.25, 0, 1.25)).size).toBeGreaterThan(0);
        expect(playerTargets(0, 1, 0)).toHaveLength(6);
    });

    it('站在高地上面的東西不會被腳下的高地擋住', () => {
        const h = hill(0, 0, 'h');
        expect(hillsHiding([h], [{ x: 0.5, y: 1.4, z: 0.5 }]).size).toBe(0);
    });

    it('目標點：小人或東西的位置加上腳下的高度', () => {
        const h = hill(2, 2, 'h');
        const tree = prop('pine', 0.5, 0.5, 't');
        expect(hidingTargets([h, tree]).length).toBe(1);
        expect(hidingTargets([h, tree])[0]).toMatchObject({ x: 0.5, z: 0.5 });
    });
});

describe('第二批：小攤子、會連起來的步道、太陽', () => {
    const tile = (kind: 'path' | 'fence', x: number, z: number, uid = `${kind}${x},${z}`): YardItem => ({ uid, kind, x, z, rot: 0 });

    it('小攤子 2×1，轉 90 度變 1×2；擋路；轉了會碰到東西就不行', () => {
        const stall: YardItem = { uid: 's', kind: 'stall', x: 1, z: 0.5, rot: 0 };
        expect(itemRect(stall)).toEqual({ x0: 0, x1: 2, z0: 0, z1: 1 });
        expect(itemRect({ ...stall, rot: 1 })).toEqual({ x0: 0.5, x1: 1.5, z0: -0.5, z1: 1.5 });
        expect(blockedAt([stall], 0.25, 0.5)).toBe(true);
        expect(blockedAt([stall], 1.75, 0.5)).toBe(true);
        const rock = prop('rock', 1, 1.5);
        expect(itemProblem([rock], stall)).toBeNull();
        expect(itemProblem([rock], { ...stall, rot: 1 })).toBe('rock');
    });

    it('步道和旁邊同一層的步道連起來（轉角就是彎的）', () => {
        const a = tile('path', 0.5, 0.5, 'a');
        const b = tile('path', 1.5, 0.5, 'b');
        const c = tile('path', 0.5, 1.5, 'c');
        expect(tileLinks([a, b, c], a)).toEqual([true, true, false, false]);
        // 圍籬不會和步道連
        expect(tileLinks([a, tile('fence', 1.5, 0.5)], a)).toEqual([false, false, false, false]);
    });

    it('太陽：早上在東邊（+x）、中午最高、傍晚在西邊（-x）；晚上是月亮', () => {
        const morning = sunDirection(7 * 60);
        const noon = sunDirection(12 * 60 + 15);
        const evening = sunDirection(17 * 60 + 30);
        expect(morning.x).toBeGreaterThan(0.5);
        expect(evening.x).toBeLessThan(-0.5);
        expect(Math.abs(noon.x)).toBeLessThan(0.1);
        expect(noon.y).toBeGreaterThan(morning.y);
        expect(noon.y).toBeGreaterThan(evening.y);
        for (const m of [0, 7 * 60, 12 * 60, 18 * 60, 23 * 60]) {
            const d = sunDirection(m);
            expect(Math.hypot(d.x, d.y, d.z)).toBeCloseTo(1);
            // 太陽不會太低
            expect(d.y).toBeGreaterThan(0.3);
        }
        expect(sunDirection(23 * 60)).toEqual(sunDirection(2 * 60));
    });
});
