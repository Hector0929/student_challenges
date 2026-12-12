import { describe, expect, it } from 'vitest';
import {
    cabinDoorFront,
    cabinProblem,
    canBuild,
    CABIN_ROOFS,
    CABIN_WALLS,
    DEFAULT_CABIN,
    envOf,
    findCabinSpot,
    moveCabin,
    normalizeYard,
    resizeCabin,
    yardBlocked,
    yardPointKey,
    worldToNode,
    nodeToWorld,
    yardHomeNode,
    yardRocks,
    yardTrees,
    YARD_SIZES,
    type Cabin,
} from './yardModel';

const cabin = (over: Partial<Cabin> = {}): Cabin => ({ ...DEFAULT_CABIN, ...over });

describe('normalizeYard：壞資料一律整理成合法的', () => {
    it('不是物件、版本不對或沒有小木屋時，回到沒有小木屋的預設值', () => {
        for (const raw of [null, undefined, 3, 'yard', [], { v: 2, cabin: DEFAULT_CABIN }, { v: 1 }, { v: 1, cabin: 'x' }]) {
            expect(normalizeYard(raw)).toEqual({ v: 1, cabin: null });
        }
    });

    it('合法的小木屋原封不動', () => {
        const c = cabin({ x: 1, z: 3.5, w: 4, d: 3, wall: 'stone', roof: 'moss', door: 'right' });
        expect(normalizeYard({ v: 1, cabin: c })).toEqual({ v: 1, cabin: c });
    });

    it('尺寸超出範圍就夾回 2～5、2～6，座標對齊半格', () => {
        const out = normalizeYard({ v: 1, cabin: { ...DEFAULT_CABIN, w: 9, d: 0, x: 0.74, z: 3.26 } }).cabin!;
        expect(out.w).toBe(5);
        expect(out.d).toBe(2);
        expect(out.x).toBe(0.5);
        expect(out.z).toBe(3.5);
    });

    it('不認得的材質、門的方向回到預設；數字壞掉用預設位置和尺寸', () => {
        const out = normalizeYard({ v: 1, cabin: { x: 'a', z: null, w: NaN, d: '3', wall: 'gold', roof: 1, door: 'up' } }).cabin!;
        expect(out).toEqual(DEFAULT_CABIN);
    });

    it('存的位置現在不能蓋（例如壓到池塘），搬到附近能蓋的地方，不會整棟消失', () => {
        const out = normalizeYard({ v: 1, cabin: cabin({ x: -6.5, z: 1.5, w: 3, d: 3, roof: 'thatch' }) }).cabin!;
        expect(canBuild(out)).toBe(true);
        expect(out).toMatchObject({ w: 3, d: 3, roof: 'thatch' });
    });

    it('材質清單至少各有四種', () => {
        expect(CABIN_WALLS.length).toBeGreaterThanOrEqual(4);
        expect(CABIN_ROOFS.map((r) => r.id)).toEqual(['shingle', 'thatch', 'redtile', 'moss']);
    });
});

describe('canBuild：哪裡可以蓋小木屋', () => {
    it('預設位置可以蓋', () => {
        expect(cabinProblem(DEFAULT_CABIN)).toBeNull();
        expect(canBuild(DEFAULT_CABIN)).toBe(true);
    });

    it('不能壓到池塘', () => {
        expect(cabinProblem(cabin({ x: -6.5, z: 1.5 }))).toBe('pond');
        expect(cabinProblem(cabin({ x: -2, z: 1.5, w: 2, d: 2 }))).toBeNull();
    });

    it('不能壓到樹或石頭', () => {
        expect(cabinProblem(cabin({ x: 10, z: -3, w: 2, d: 2 }))).toBe('tree');
        expect(cabinProblem(cabin({ x: 8, z: -5.5, w: 2, d: 2 }))).toBe('rock');
    });

    it('不能壓到稻田', () => {
        expect(cabinProblem(cabin({ x: 6, z: 4, w: 2, d: 2 }))).toBe('field');
    });

    it('不能壓到自己的房子或擋住房子門口', () => {
        expect(cabinProblem(cabin({ x: 0, z: -7, w: 2, d: 2 }))).toBe('house');
        expect(cabinProblem(cabin({ x: 4, z: -6.5, w: 2, d: 2 }))).toBe('house');
    });

    it('不能超出院子', () => {
        expect(cabinProblem(cabin({ x: 11.5, z: 0, w: 2, d: 2 }))).toBe('outside');
        expect(cabinProblem(cabin({ x: 0, z: 11, w: 2, d: 4 }))).toBe('outside');
    });

    it('門前要走得到（門對著院子邊界就不行，換個方向就可以）', () => {
        const blockedDoor = cabin({ x: -11, z: -2.5, w: 2, d: 2, door: 'left' });
        expect(cabinProblem(blockedDoor)).toBe('door');
        expect(cabinProblem({ ...blockedDoor, door: 'front' })).toBeNull();
    });
});

describe('envOf：小木屋旁邊是什麼環境', () => {
    it('靠近池塘是水邊', () => {
        expect(envOf(cabin({ x: -2, z: 1.5, w: 2, d: 2 }))).toBe('water');
    });
    it('靠近樹是林間', () => {
        expect(envOf(cabin({ x: -6, z: -5, w: 2, d: 2 }))).toBe('wood');
    });
    it('靠近稻田是田邊', () => {
        expect(envOf(cabin({ x: 2.5, z: 4, w: 2, d: 2 }))).toBe('field');
    });
    it('什麼都不靠近是草地', () => {
        expect(envOf(cabin({ x: 0.5, z: 0, w: 2, d: 2 }))).toBe('open');
    });
});

describe('搬家和改大小', () => {
    it('搬家對齊半格', () => {
        expect(moveCabin(DEFAULT_CABIN, 1.26, -0.74)).toMatchObject({ x: 1.5, z: -0.5 });
    });

    it('拉寬時另一邊不動，尺寸夾在範圍內', () => {
        const base = cabin({ x: 0, z: 0, w: 3, d: 3 });
        const wider = resizeCabin(base, 'w', 4);
        expect(wider).toMatchObject({ w: 4, x: 0.5 });
        expect(wider.x - wider.w / 2).toBe(base.x - base.w / 2);
        expect(resizeCabin(base, 'w', 99).w).toBe(5);
        expect(resizeCabin(base, 'd', 1).d).toBe(2);
        expect(resizeCabin(base, 'd', 6)).toMatchObject({ d: 6, z: 1.5 });
    });

    it('findCabinSpot 找得到能蓋的位置', () => {
        const spot = findCabinSpot(cabin({ w: 5, d: 6 }));
        expect(spot).not.toBeNull();
        expect(canBuild(spot!)).toBe(true);
    });
});

describe('院子的障礙格', () => {
    it('小木屋蓋好之後擋路，門前那一格還是可以走', () => {
        const without = yardBlocked(null);
        const withCabin = yardBlocked(DEFAULT_CABIN);
        const center = worldToNode(DEFAULT_CABIN.x, DEFAULT_CABIN.z);
        expect(without.has(yardPointKey(center.x, center.z))).toBe(false);
        expect(withCabin.has(yardPointKey(center.x, center.z))).toBe(true);
        const front = cabinDoorFront(DEFAULT_CABIN);
        expect(withCabin.has(yardPointKey(front.x, front.z))).toBe(false);
    });
});

describe('院子擴建：24 → 28 → 32', () => {
    const east = cabin({ x: 13, z: 0, w: 2, d: 2 });

    it('原本的擺設都留在原位，擴建多出來的地方會多幾棵樹和石頭', () => {
        expect(yardTrees(24)).toHaveLength(12);
        expect(yardRocks(24)).toHaveLength(4);
        for (const [a, b] of [[24, 28], [28, 32]] as const) {
            expect(yardTrees(b).slice(0, yardTrees(a).length)).toEqual(yardTrees(a));
            expect(yardTrees(b).length).toBeGreaterThan(yardTrees(a).length);
        }
        for (const size of YARD_SIZES) {
            const half = size / 2;
            for (const [x, z] of [...yardTrees(size), ...yardRocks(size)]) {
                expect(Math.abs(x), `${size}:${x},${z}`).toBeLessThanOrEqual(half - 0.8);
                expect(Math.abs(z), `${size}:${x},${z}`).toBeLessThanOrEqual(half - 0.8);
            }
        }
    });

    it('格子座標跟著院子大小換算，來回換算不會跑掉', () => {
        for (const size of YARD_SIZES) {
            expect(nodeToWorld(worldToNode(3.25, -2.25, size), size)).toEqual([3.25, -2.25]);
            expect(worldToNode(-size / 2 + 0.25, -size / 2 + 0.25, size)).toEqual({ x: 0, z: 0 });
        }
    });

    it('同一個房子門口在不同大小的院子裡，世界座標一樣', () => {
        const [x24, z24] = nodeToWorld(yardHomeNode(7, 24), 24);
        for (const size of [28, 32]) expect(nodeToWorld(yardHomeNode(7, size), size)).toEqual([x24, z24]);
    });

    it('24×24 蓋不到的東邊，擴建後就可以蓋', () => {
        expect(cabinProblem(east, 7, 24)).toBe('outside');
        expect(cabinProblem(east, 7, 28)).toBeNull();
        expect(cabinProblem(cabin({ x: 15, z: 0, w: 2, d: 2 }), 7, 28)).toBe('outside');
    });

    it('擴建區的樹也會擋路、擋蓋屋', () => {
        const extra = yardTrees(32).slice(yardTrees(28).length);
        const [x, z] = extra[0];
        expect(canBuild(cabin({ x, z, w: 2, d: 2 }), 7, 32)).toBe(false);
        const node = worldToNode(x, z, 32);
        expect(yardBlocked(null, 32).has(yardPointKey(node.x, node.z))).toBe(true);
    });

    it('讀檔要用自己院子的大小，擴建區的小木屋才不會被搬走', () => {
        expect(normalizeYard({ v: 1, cabin: east }, 28)).toEqual({ v: 1, cabin: east });
        expect(normalizeYard({ v: 1, cabin: east }).cabin).not.toEqual(east);
        expect(findCabinSpot(cabin({ x: 20, z: 0, w: 2, d: 2 }), 7, 32)!.x).toBeGreaterThan(12);
    });
});
