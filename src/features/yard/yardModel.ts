export const YARD_SIZE = 24;
export const YARD_STEPS_PER_TILE = 2;
export const YARD_GRID_SIZE = YARD_SIZE * YARD_STEPS_PER_TILE;
export const HOUSE_CENTER = { x: 0, z: -7 };
export const HOUSE_WIDTH = 4.6;
export const HOUSE_DEPTH = 4.1;
export type YardSeason = 'spring' | 'summer' | 'autumn' | 'winter';

export function yardSeason(month: number): YardSeason {
    if (month >= 3 && month <= 5) return 'spring';
    if (month >= 6 && month <= 8) return 'summer';
    if (month >= 9 && month <= 11) return 'autumn';
    return 'winter';
}

export interface YardPoint {
    /** 0.5 格網格上的整數 x 座標 */
    x: number;
    /** 0.5 格網格上的整數 z 座標 */
    z: number;
}

const DIRECTIONS: readonly YardPoint[] = [
    { x: 1, z: 0 },
    { x: -1, z: 0 },
    { x: 0, z: 1 },
    { x: 0, z: -1 },
    { x: 1, z: 1 },
    { x: 1, z: -1 },
    { x: -1, z: 1 },
    { x: -1, z: -1 },
];

export const yardPointKey = (x: number, z: number) => `${x},${z}`;

function isInBounds(point: YardPoint, size: number) {
    return Number.isInteger(point.x) && Number.isInteger(point.z) && point.x >= 0 && point.z >= 0 && point.x < size && point.z < size;
}

/** 以半格為單位進行八方向 BFS，回傳包含起點和終點的路徑。 */
export function findPath(start: YardPoint, goal: YardPoint, blocked: ReadonlySet<string>, size = YARD_GRID_SIZE): YardPoint[] | null {
    if (!isInBounds(start, size) || !isInBounds(goal, size) || blocked.has(yardPointKey(start.x, start.z)) || blocked.has(yardPointKey(goal.x, goal.z))) return null;

    const startKey = yardPointKey(start.x, start.z);
    const goalKey = yardPointKey(goal.x, goal.z);
    const previous = new Map<string, string | null>([[startKey, null]]);
    const points = new Map<string, YardPoint>([[startKey, start]]);
    const queue = [start];
    let head = 0;

    while (head < queue.length) {
        const current = queue[head++];
        const currentKey = yardPointKey(current.x, current.z);
        if (currentKey === goalKey) {
            const path: YardPoint[] = [];
            let key: string | null = currentKey;
            while (key !== null) {
                path.push(points.get(key)!);
                key = previous.get(key) ?? null;
            }
            return path.reverse();
        }

        for (const direction of DIRECTIONS) {
            const next = { x: current.x + direction.x, z: current.z + direction.z };
            const nextKey = yardPointKey(next.x, next.z);
            if (previous.has(nextKey) || blocked.has(nextKey) || !isInBounds(next, size)) continue;
            if (direction.x && direction.z) {
                if (blocked.has(yardPointKey(next.x, current.z)) || blocked.has(yardPointKey(current.x, next.z))) continue;
            }
            previous.set(nextKey, currentKey);
            points.set(nextKey, next);
            queue.push(next);
        }
    }

    return null;
}

/** 房門緊鄰左牆最前方一格；房間擴建時跟著尺寸移到正確位置。 */
export function roomDoorTile(roomSize: number): YardPoint {
    return { x: 0, z: Math.max(0, Math.floor(roomSize) - 1) };
}

/** 室外房屋旋轉 180 度，讓室內左牆與靠前的門朝向鏡頭。 */
export function yardDoorPosition(roomSize: number): YardPoint {
    const door = roomDoorTile(roomSize);
    return {
        x: HOUSE_CENTER.x + HOUSE_WIDTH / 2,
        z: HOUSE_CENTER.z - HOUSE_DEPTH * ((door.z + 0.5) / roomSize - 0.5),
    };
}

/* ============================================================
 * 院子的固定擺設（3D 引擎和蓋屋規則共用同一份位置）
 * 座標是世界座標：1 = 一格，院子中心是 (0, 0)，範圍 ±YARD_SIZE/2。
 * ============================================================ */
export const YARD_HALF = YARD_SIZE / 2;
const NODE_OFFSET = (YARD_SIZE - 0.5) / 2;
const NODE_STEP = 1 / YARD_STEPS_PER_TILE;

/** 池塘：橢圓。radius 是水面（擋路用），rim 是外圍石岸（蓋屋不能壓到） */
export const POND = { x: -6.3, z: 1.6, rx: 2.8, rz: 2.25, rimX: 3.1, rimZ: 2.55 };
/** 稻田：長方形，hx、hz 是半寬、半深 */
export const PADDY = { x: 6.2, z: 4, hx: 2.1, hz: 1.8 };
/** [x, z, 大小] */
export const TREES: readonly (readonly [number, number, number])[] = [
    [-9, -8, 1.1], [-8.5, -4.5, 0.85], [-10, 4.5, 1.05], [-7.8, 9.2, 0.9],
    [-4.6, 8.8, 0.82], [4.1, -9.3, 0.92], [8.2, -8.4, 1.1], [10, -3.2, 0.92],
    [9.5, 7.6, 1.15], [5.8, 9.8, 0.95], [-10.2, -0.5, 0.8], [10.5, 1.2, 0.86],
];
/** [x, z, 大小] */
export const ROCKS: readonly (readonly [number, number, number])[] = [[-9.2, 3.9, 0.65], [-4.5, 4.3, 0.7], [8, -5.2, 0.8], [5.1, 8.6, 0.6]];
/** 房子連同門前台階、門口空地：小木屋不能蓋在這裡 */
const HOUSE_ZONE = { x0: -2.75, x1: 4.5, z0: -9.6, z1: -4.55 };

export function worldToNode(x: number, z: number): YardPoint {
    return { x: Math.round((x + NODE_OFFSET) / NODE_STEP), z: Math.round((z + NODE_OFFSET) / NODE_STEP) };
}

export function nodeToWorld(point: YardPoint): [number, number] {
    return [point.x * NODE_STEP - NODE_OFFSET, point.z * NODE_STEP - NODE_OFFSET];
}

/** 從房子門口出來站的那一格 */
export function yardHomeNode(roomSize: number): YardPoint {
    const door = yardDoorPosition(roomSize);
    return worldToNode(door.x + 0.95, door.z);
}

/* ============================================================
 * 小木屋
 * ============================================================ */
export const CABIN_WIDTH = { min: 2, max: 5 } as const;
export const CABIN_DEPTH = { min: 2, max: 6 } as const;

export const CABIN_WALLS = [
    { id: 'log', name: '原木' },
    { id: 'plank', name: '木板' },
    { id: 'white', name: '白漆' },
    { id: 'stone', name: '石頭' },
] as const;
export const CABIN_ROOFS = [
    { id: 'shingle', name: '木瓦' },
    { id: 'redtile', name: '紅瓦' },
    { id: 'thatch', name: '茅草' },
    { id: 'moss', name: '青苔' },
] as const;
/** 站在小木屋正面（+z）看：left 是 -x，right 是 +x */
export const CABIN_DOORS = [
    { id: 'front', name: '前面' },
    { id: 'left', name: '左邊' },
    { id: 'right', name: '右邊' },
] as const;

export type CabinWall = (typeof CABIN_WALLS)[number]['id'];
export type CabinRoof = (typeof CABIN_ROOFS)[number]['id'];
export type CabinDoor = (typeof CABIN_DOORS)[number]['id'];

export interface Cabin {
    /** 中心點（世界座標，對齊半格） */
    x: number;
    z: number;
    /** 寬（x 方向）2～5 格 */
    w: number;
    /** 深（z 方向）2～6 格 */
    d: number;
    wall: CabinWall;
    roof: CabinRoof;
    door: CabinDoor;
}

export interface YardConfig {
    v: 1;
    cabin: Cabin | null;
}

export const EMPTY_YARD: YardConfig = { v: 1, cabin: null };
export const DEFAULT_CABIN: Cabin = { x: 0.5, z: 2, w: 3, d: 3, wall: 'log', roof: 'shingle', door: 'front' };

export type CabinEnv = 'water' | 'wood' | 'field' | 'open';
export type CabinProblem = 'outside' | 'house' | 'pond' | 'field' | 'tree' | 'rock' | 'door';

const snapHalf = (n: number) => Math.round(n * 2) / 2;
const clampInt = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Math.round(n)));
const isNum = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);
const pick = <T extends string>(list: readonly { id: T }[], value: unknown, fallback: T): T => (list.some((o) => o.id === value) ? (value as T) : fallback);

/** 小木屋的長方形範圍 */
function cabinRect(c: Cabin) {
    return { x0: c.x - c.w / 2, x1: c.x + c.w / 2, z0: c.z - c.d / 2, z1: c.z + c.d / 2 };
}

/** 長方形到一個點的距離（在裡面就是 0） */
function rectDistance(r: ReturnType<typeof cabinRect>, x: number, z: number) {
    return Math.hypot(Math.max(r.x0 - x, 0, x - r.x1), Math.max(r.z0 - z, 0, z - r.z1));
}

/** 池塘外圍的「正規化距離」：小於 1 就是壓到池塘 */
function pondDistance(r: ReturnType<typeof cabinRect>) {
    const px = Math.min(r.x1, Math.max(r.x0, POND.x));
    const pz = Math.min(r.z1, Math.max(r.z0, POND.z));
    return Math.hypot((px - POND.x) / POND.rimX, (pz - POND.z) / POND.rimZ);
}

/** 到稻田邊的距離（負的就是重疊） */
function fieldGap(r: ReturnType<typeof cabinRect>) {
    return Math.max(PADDY.x - PADDY.hx - r.x1, r.x0 - (PADDY.x + PADDY.hx), PADDY.z - PADDY.hz - r.z1, r.z0 - (PADDY.z + PADDY.hz));
}

/** 到最近一棵樹樹冠的距離（負的就是重疊） */
function treeGap(r: ReturnType<typeof cabinRect>) {
    return Math.min(...TREES.map(([x, z, s]) => rectDistance(r, x, z) - 0.75 * s));
}

/** 門的位置（牆面中央，世界座標）和朝外的方向 */
export function cabinDoorPosition(c: Cabin): { x: number; z: number; nx: number; nz: number } {
    if (c.door === 'left') return { x: c.x - c.w / 2, z: c.z, nx: -1, nz: 0 };
    if (c.door === 'right') return { x: c.x + c.w / 2, z: c.z, nx: 1, nz: 0 };
    return { x: c.x, z: c.z + c.d / 2, nx: 0, nz: 1 };
}

/** 小人走進小木屋前要站的那一格 */
export function cabinDoorFront(c: Cabin): YardPoint {
    const door = cabinDoorPosition(c);
    return worldToNode(door.x + door.nx * 0.75, door.z + door.nz * 0.75);
}

function markEllipse(set: Set<string>, cx: number, cz: number, rx: number, rz: number) {
    for (let x = 0; x < YARD_GRID_SIZE; x++) {
        for (let z = 0; z < YARD_GRID_SIZE; z++) {
            const [wx, wz] = nodeToWorld({ x, z });
            if (((wx - cx) / rx) ** 2 + ((wz - cz) / rz) ** 2 <= 1) set.add(yardPointKey(x, z));
        }
    }
}

function markRect(set: Set<string>, cx: number, cz: number, hx: number, hz: number) {
    for (let x = 0; x < YARD_GRID_SIZE; x++) {
        for (let z = 0; z < YARD_GRID_SIZE; z++) {
            const [wx, wz] = nodeToWorld({ x, z });
            if (Math.abs(wx - cx) <= hx && Math.abs(wz - cz) <= hz) set.add(yardPointKey(x, z));
        }
    }
}

let baseBlocked: ReadonlySet<string> | null = null;
/** 院子裡走不過去的格子（0.5 格網格）；有小木屋時把它也算進去 */
export function yardBlocked(cabin: Cabin | null): Set<string> {
    if (!baseBlocked) {
        const set = new Set<string>();
        markEllipse(set, POND.x, POND.z, POND.rx, POND.rz);
        markRect(set, PADDY.x, PADDY.z, 2.25, 1.95);
        markRect(set, HOUSE_CENTER.x, HOUSE_CENTER.z, 2.5, 2.25);
        for (const [x, z, s] of TREES) markEllipse(set, x, z, 0.72 * s, 0.72 * s);
        for (const [x, z, s] of ROCKS) markEllipse(set, x, z, 0.55 * s, 0.55 * s);
        baseBlocked = set;
    }
    const set = new Set(baseBlocked);
    if (cabin) markRect(set, cabin.x, cabin.z, cabin.w / 2 + 0.15, cabin.d / 2 + 0.15);
    return set;
}

/** 為什麼不能蓋（可以蓋就回傳 null） */
export function cabinProblem(c: Cabin, roomSize = 7): CabinProblem | null {
    const r = cabinRect(c);
    if (r.x0 < -YARD_HALF || r.x1 > YARD_HALF || r.z0 < -YARD_HALF || r.z1 > YARD_HALF) return 'outside';
    if (r.x0 < HOUSE_ZONE.x1 && r.x1 > HOUSE_ZONE.x0 && r.z0 < HOUSE_ZONE.z1 && r.z1 > HOUSE_ZONE.z0) return 'house';
    if (pondDistance(r) < 1) return 'pond';
    if (fieldGap(r) < 0.2) return 'field';
    if (treeGap(r) < 0) return 'tree';
    if (ROCKS.some(([x, z, s]) => rectDistance(r, x, z) < 0.5 * s + 0.1)) return 'rock';
    const front = cabinDoorFront(c);
    if (!findPath(yardHomeNode(roomSize), front, yardBlocked(c))) return 'door';
    return null;
}

export const canBuild = (c: Cabin, roomSize = 7) => cabinProblem(c, roomSize) === null;

export const CABIN_PROBLEM_TEXT: Record<CabinProblem, string> = {
    outside: '超出院子了',
    house: '太靠近房子了',
    pond: '會掉進池塘',
    field: '壓到稻田了',
    tree: '碰到樹木了',
    rock: '壓到石頭了',
    door: '門口被擋住了，走不進去',
};

/** 小木屋旁邊的環境：決定配件（水邊木棧台、林間青苔、田邊稻草堆、草地花圃） */
export function envOf(c: Cabin): CabinEnv {
    const r = cabinRect(c);
    if (pondDistance(r) < 1.45) return 'water';
    if (treeGap(r) < 1.4) return 'wood';
    if (fieldGap(r) < 1.4) return 'field';
    return 'open';
}

export const CABIN_ENV_TEXT: Record<CabinEnv, string> = {
    water: '水邊小屋：門前有木棧台',
    wood: '林間小屋：屋頂長青苔',
    field: '田邊小屋：旁邊有稻草堆',
    open: '草地小屋：門口有小花圃',
};

/** 搬家：中心對齊半格 */
export function moveCabin(c: Cabin, x: number, z: number): Cabin {
    return { ...c, x: snapHalf(x), z: snapHalf(z) };
}

/** 改寬（w）或深（d）：拉的是 +x／+z 那一邊，另一邊不動 */
export function resizeCabin(c: Cabin, axis: 'w' | 'd', size: number): Cabin {
    const range = axis === 'w' ? CABIN_WIDTH : CABIN_DEPTH;
    const next = clampInt(size, range.min, range.max);
    const delta = (next - c[axis]) / 2;
    return axis === 'w' ? { ...c, w: next, x: c.x + delta } : { ...c, d: next, z: c.z + delta };
}

/** 從 c 的位置往外找最近能蓋的地方（尺寸、材質不變）；整個院子都不行就回傳 null */
export function findCabinSpot(c: Cabin, roomSize = 7): Cabin | null {
    const candidates: Cabin[] = [];
    for (let x = -YARD_HALF; x <= YARD_HALF; x += 0.5) {
        for (let z = -YARD_HALF; z <= YARD_HALF; z += 0.5) candidates.push({ ...c, x, z });
    }
    candidates.sort((a, b) => Math.hypot(a.x - c.x, a.z - c.z) - Math.hypot(b.x - c.x, b.z - c.z));
    return candidates.find((candidate) => canBuild(candidate, roomSize)) ?? null;
}

/** 讀檔一律經過這裡：壞資料回到預設，超出範圍夾回範圍內，蓋不了的位置搬到附近能蓋的地方 */
export function normalizeYard(raw: unknown): YardConfig {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return EMPTY_YARD;
    const r = raw as Record<string, unknown>;
    if (r.v !== 1 || !r.cabin || typeof r.cabin !== 'object' || Array.isArray(r.cabin)) return EMPTY_YARD;
    const c = r.cabin as Record<string, unknown>;
    const cabin: Cabin = {
        x: isNum(c.x) ? snapHalf(c.x) : DEFAULT_CABIN.x,
        z: isNum(c.z) ? snapHalf(c.z) : DEFAULT_CABIN.z,
        w: isNum(c.w) ? clampInt(c.w, CABIN_WIDTH.min, CABIN_WIDTH.max) : DEFAULT_CABIN.w,
        d: isNum(c.d) ? clampInt(c.d, CABIN_DEPTH.min, CABIN_DEPTH.max) : DEFAULT_CABIN.d,
        wall: pick(CABIN_WALLS, c.wall, DEFAULT_CABIN.wall),
        roof: pick(CABIN_ROOFS, c.roof, DEFAULT_CABIN.roof),
        door: pick(CABIN_DOORS, c.door, DEFAULT_CABIN.door),
    };
    if (canBuild(cabin)) return { v: 1, cabin };
    return { v: 1, cabin: findCabinSpot(cabin) ?? DEFAULT_CABIN };
}
