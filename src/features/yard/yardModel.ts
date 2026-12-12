/** 院子的邊長（格）：一開始 24×24，用星幣擴建成 28×28、32×32（裝扮小舖的 yard:size28、yard:size32） */
export const YARD_SIZES = [24, 28, 32] as const;
export const YARD_SIZE = YARD_SIZES[0];
export const YARD_STEPS_PER_TILE = 2;
export const YARD_GRID_SIZE = YARD_SIZE * YARD_STEPS_PER_TILE;
/** 尋路網格的邊長（0.5 格一個點） */
export const yardGridSize = (size: number = YARD_SIZE) => size * YARD_STEPS_PER_TILE;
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

/** 一步最多能上下多高（一層高地是 1；階梯每半格升 0.5） */
const STEP_LIMIT = 0.5;
type Heights = ReadonlyMap<string, number> | undefined;
const heightOf = (heights: Heights, x: number, z: number) => heights?.get(yardPointKey(x, z)) ?? 0;

/** 從 current 走一步到 next 可不可以：不能撞到障礙、不能斜穿牆角、高低差不能太大 */
function canStep(current: YardPoint, next: YardPoint, blocked: ReadonlySet<string>, heights: Heights) {
    const here = heightOf(heights, current.x, current.z);
    if (Math.abs(heightOf(heights, next.x, next.z) - here) > STEP_LIMIT) return false;
    if (next.x !== current.x && next.z !== current.z) {
        for (const [x, z] of [[next.x, current.z], [current.x, next.z]]) {
            if (blocked.has(yardPointKey(x, z)) || Math.abs(heightOf(heights, x, z) - here) > STEP_LIMIT) return false;
        }
    }
    return true;
}

/**
 * 以半格為單位進行八方向 BFS，回傳包含起點和終點的路徑。
 * heights：每一格的高度（沒有就是 0），高低差超過半層走不過去（要走階梯）。
 */
export function findPath(start: YardPoint, goal: YardPoint, blocked: ReadonlySet<string>, size = YARD_GRID_SIZE, heights?: ReadonlyMap<string, number>): YardPoint[] | null {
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
            if (previous.has(nextKey) || blocked.has(nextKey) || !isInBounds(next, size) || !canStep(current, next, blocked, heights)) continue;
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

/** 從 start 走得到的所有格子（八方向，和 findPath 的走法一樣） */
export function reachableFrom(start: YardPoint, blocked: ReadonlySet<string>, size = YARD_GRID_SIZE, heights?: ReadonlyMap<string, number>): Set<string> {
    const seen = new Set<string>();
    if (!isInBounds(start, size) || blocked.has(yardPointKey(start.x, start.z))) return seen;
    seen.add(yardPointKey(start.x, start.z));
    const queue = [start];
    for (let head = 0; head < queue.length; head++) {
        const current = queue[head];
        for (const direction of DIRECTIONS) {
            const next = { x: current.x + direction.x, z: current.z + direction.z };
            const key = yardPointKey(next.x, next.z);
            if (seen.has(key) || blocked.has(key) || !isInBounds(next, size) || !canStep(current, next, blocked, heights)) continue;
            seen.add(key);
            queue.push(next);
        }
    }
    return seen;
}

/* ============================================================
 * 座標：世界座標 1 = 一格，院子中心是 (0, 0)，範圍 ±size/2。
 * 院子擴建時往四周長大，原本的東西都留在原位。
 * ============================================================ */
export const YARD_HALF = YARD_SIZE / 2;
const nodeOffset = (size: number) => (size - 0.5) / 2;
const NODE_STEP = 1 / YARD_STEPS_PER_TILE;
/** 房子連同門前台階、門口空地：什麼都不能放在這裡 */
const HOUSE_ZONE = { x0: -2.75, x1: 4.5, z0: -9.6, z1: -4.55 };

export function worldToNode(x: number, z: number, size: number = YARD_SIZE): YardPoint {
    const offset = nodeOffset(size);
    return { x: Math.round((x + offset) / NODE_STEP), z: Math.round((z + offset) / NODE_STEP) };
}

export function nodeToWorld(point: YardPoint, size: number = YARD_SIZE): [number, number] {
    const offset = nodeOffset(size);
    return [point.x * NODE_STEP - offset, point.z * NODE_STEP - offset];
}

/** 從房子門口出來站的那一格 */
export function yardHomeNode(roomSize: number, size: number = YARD_SIZE): YardPoint {
    const door = yardDoorPosition(roomSize);
    return worldToNode(door.x + 0.95, door.z, size);
}

/* ============================================================
 * 小木屋
 * ============================================================ */
export const CABIN_WIDTH = { min: 2, max: 5 } as const;
export const CABIN_DEPTH = { min: 2, max: 6 } as const;
export const POND_SIZE = { min: 2, max: 5 } as const;

/** later：要在裝扮小舖用星幣買（cosmetics.ts 的 cabinWall:白漆 之類） */
export const CABIN_WALLS = [
    { id: 'log', name: '原木' },
    { id: 'plank', name: '木板' },
    { id: 'white', name: '白漆', later: true },
    { id: 'stone', name: '石頭', later: true },
] as const;
export const CABIN_ROOFS = [
    { id: 'shingle', name: '木瓦' },
    { id: 'thatch', name: '茅草' },
    { id: 'redtile', name: '紅瓦', later: true },
    { id: 'moss', name: '青苔', later: true },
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

export const DEFAULT_CABIN: Cabin = { x: 0.5, z: 2, w: 3, d: 3, wall: 'log', roof: 'shingle', door: 'front' };
export type CabinEnv = 'water' | 'wood' | 'open';

/** 門的位置（牆面中央，世界座標）和朝外的方向 */
export function cabinDoorPosition(c: Cabin): { x: number; z: number; nx: number; nz: number } {
    if (c.door === 'left') return { x: c.x - c.w / 2, z: c.z, nx: -1, nz: 0 };
    if (c.door === 'right') return { x: c.x + c.w / 2, z: c.z, nx: 1, nz: 0 };
    return { x: c.x, z: c.z + c.d / 2, nx: 0, nz: 1 };
}

/** 小人走進小木屋前要站的那一格 */
export function cabinDoorFront(c: Cabin, size: number = YARD_SIZE): YardPoint {
    const door = cabinDoorPosition(c);
    return worldToNode(door.x + door.nx * 0.75, door.z + door.nz * 0.75, size);
}

export const CABIN_ENV_TEXT: Record<CabinEnv, string> = {
    water: '水邊小屋：門前有木棧台',
    wood: '林間小屋：屋頂長青苔',
    open: '草地小屋：門口有小花圃',
};

/* ============================================================
 * 院子裡的東西：小木屋、樹、石頭、花叢、池塘、高地、瀑布、小裝飾
 * 一開始院子是空的；除了第一棟小木屋，全部要用星幣買（價格以 add_yard_items.sql 為準）。
 * ============================================================ */
export const YARD_ITEMS = [
    { kind: 'cabin', name: '小木屋', unit: '棟', price: 300, free: 1 },
    { kind: 'pine', name: '松樹', unit: '棵', price: 20 },
    { kind: 'oak', name: '圓圓樹', unit: '棵', price: 20 },
    { kind: 'sakura', name: '櫻花樹', unit: '棵', price: 40 },
    { kind: 'rock', name: '石頭', unit: '顆', price: 15 },
    { kind: 'flower', name: '花叢', unit: '叢', price: 10 },
    { kind: 'pond', name: '池塘', unit: '個', price: 60 },
    { kind: 'hill', name: '高地', unit: '塊', price: 80 },
    /** 不單獨賣：每買一塊高地送一組 */
    { kind: 'stairs', name: '階梯', unit: '組', price: 0, bundled: 'hill' },
    { kind: 'waterfall', name: '瀑布', unit: '道', price: 120 },
    { kind: 'lantern', name: '石燈籠', unit: '盞', price: 25 },
    { kind: 'path', name: '石板步道', unit: '塊', price: 10 },
    { kind: 'fence', name: '木圍籬', unit: '段', price: 15 },
    { kind: 'bush', name: '灌木叢', unit: '叢', price: 15 },
    { kind: 'barrel', name: '木桶', unit: '個', price: 20 },
    { kind: 'crate', name: '木箱', unit: '個', price: 10 },
    { kind: 'bench', name: '長椅', unit: '張', price: 30 },
    /** 2×1（轉 90 度變 1×2） */
    { kind: 'stall', name: '小攤子', unit: '個', price: 60 },
] as const;
export type YardItemKind = (typeof YARD_ITEMS)[number]['kind'];
export type PropKind = Exclude<YardItemKind, 'cabin' | 'pond' | 'hill'>;
/** 高地最多疊幾層 */
export const MAX_HILL_LEVEL = 3;
export const yardItemInfo = (kind: YardItemKind) => YARD_ITEMS.find((i) => i.kind === kind)!;
/** 一個院子最多放幾個東西（存檔大小、手機效能） */
export const MAX_YARD_ITEMS = 80;

interface ItemBase {
    /** 院子裡唯一的編號 */
    uid: string;
    x: number;
    z: number;
}
export type CabinItem = ItemBase & Cabin & { kind: 'cabin' };
export type PondItem = ItemBase & { kind: 'pond'; w: number; d: number };
/**
 * 樹、石頭、花叢、燈籠、階梯、瀑布、步道、圍籬：一格大小，rot 是轉了幾個 90 度（0～3）。
 * 階梯的 rot 是往哪邊爬、瀑布的 rot 是靠著哪邊的懸崖（都見 STAIR_DIRS）。
 */
export type PropItem = ItemBase & { kind: PropKind; rot: number };
/** 高地：2×2，level 是頂面在第幾層（1～3，疊在別的高地上就比較高） */
export type HillItem = ItemBase & { kind: 'hill'; level: number };
export type YardItem = CabinItem | PondItem | PropItem | HillItem;
/** 階梯 rot 0～3 往哪邊爬：+z、+x、-z、-x（模型轉 rot × 90 度剛好對上） */
export const STAIR_DIRS: readonly (readonly [number, number])[] = [[0, 1], [1, 0], [0, -1], [-1, 0]];

export interface YardConfig {
    v: 2;
    items: YardItem[];
}
export const EMPTY_YARD: YardConfig = { v: 2, items: [] };

/** 倉庫：每一種總共買了幾個（profiles.yard_inventory；放出來的也算在裡面） */
export type YardInventory = Partial<Record<YardItemKind, number>>;

export type ItemProblem =
    | 'outside'
    | 'house'
    | 'cabin'
    | 'pond'
    | 'tree'
    | 'rock'
    | 'flower'
    | 'onStairs'
    | 'onWaterfall'
    | 'lantern'
    | 'onPath'
    | 'fence'
    | 'bush'
    | 'decor'
    | 'door'
    | 'path'
    | 'uneven'
    | 'tooHigh'
    | 'stairs'
    | 'waterfall'
    | 'onTop'
    | 'leaning';
export const ITEM_PROBLEM_TEXT: Record<ItemProblem, string> = {
    outside: '超出院子了',
    house: '太靠近房子了',
    cabin: '碰到小木屋了',
    pond: '會掉進池塘',
    tree: '碰到樹木了',
    rock: '壓到石頭了',
    flower: '壓到花叢了',
    onStairs: '壓到階梯了',
    onWaterfall: '碰到瀑布了',
    lantern: '碰到燈籠了',
    onPath: '壓到步道了',
    fence: '碰到圍籬了',
    bush: '碰到灌木叢了',
    decor: '碰到擺設了',
    door: '門口被擋住了，走不進去',
    path: '會擋住小木屋的門口',
    uneven: '高低不平，要整個放在同一層上',
    tooHigh: `高地最多疊 ${MAX_HILL_LEVEL} 層`,
    stairs: '階梯要靠在高一層的地旁邊',
    waterfall: '瀑布要靠在懸崖旁邊',
    onTop: '上面還有東西，先把上面的收起來',
    leaning: '旁邊有靠著它的階梯或瀑布，先收起來',
};
const OVERLAP_PROBLEM: Record<YardItemKind, ItemProblem> = {
    cabin: 'cabin',
    pond: 'pond',
    pine: 'tree',
    oak: 'tree',
    sakura: 'tree',
    rock: 'rock',
    flower: 'flower',
    stairs: 'onStairs',
    hill: 'uneven',
    waterfall: 'onWaterfall',
    lantern: 'lantern',
    path: 'onPath',
    fence: 'fence',
    bush: 'bush',
    barrel: 'decor',
    crate: 'decor',
    bench: 'decor',
    stall: 'decor',
};
/** 對齊格子中心的東西（一整格一個） */
const TILE_KINDS = new Set<YardItemKind>(['stairs', 'waterfall', 'path', 'fence']);
/** 對齊格子中心、一次搬一整格的東西 */
export const isTileItem = (item: YardItem) => TILE_KINDS.has(item.kind);
/** 靠著高一層的地才放得住的東西 */
const isLeaner = (item: YardItem): item is PropItem => item.kind === 'stairs' || item.kind === 'waterfall';
/** 瀑布可以流進池塘：這兩種可以疊在一起 */
const canShare = (a: YardItem, b: YardItem) => (a.kind === 'waterfall' && b.kind === 'pond') || (a.kind === 'pond' && b.kind === 'waterfall');
const isTree = (kind: YardItemKind) => kind === 'pine' || kind === 'oak' || kind === 'sakura';

const snapHalf = (n: number) => Math.round(n * 2) / 2;
const clampInt = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Math.round(n)));
const isNum = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);
const pick = <T extends string>(list: readonly { id: T }[], value: unknown, fallback: T): T => (list.some((o) => o.id === value) ? (value as T) : fallback);
const KINDS = new Set<string>(YARD_ITEMS.map((i) => i.kind));

type Rect = { x0: number; x1: number; z0: number; z1: number };
/** 東西佔的長方形（小木屋、池塘看寬深，其他都是一格） */
export function itemRect(item: YardItem | Cabin): Rect {
    const kind = 'kind' in item ? item.kind : null;
    const big = kind === 'hill';
    // 小攤子 2×1：rot 是奇數時轉成 1×2
    const across = kind === 'stall' && 'rot' in item && item.rot % 2 === 1;
    const w = 'w' in item ? item.w : big || (kind === 'stall' && !across) ? 2 : 1;
    const d = 'd' in item ? item.d : big || across ? 2 : 1;
    return { x0: item.x - w / 2, x1: item.x + w / 2, z0: item.z - d / 2, z1: item.z + d / 2 };
}
const overlaps = (a: Rect, b: Rect) => a.x0 < b.x1 - 1e-6 && b.x0 < a.x1 - 1e-6 && a.z0 < b.z1 - 1e-6 && b.z0 < a.z1 - 1e-6;
/** 兩個長方形之間的距離（重疊是 0） */
const rectGap = (a: Rect, b: Rect) => Math.hypot(Math.max(a.x0 - b.x1, 0, b.x0 - a.x1), Math.max(a.z0 - b.z1, 0, b.z0 - a.z1));

/** 把落在範圍內的格子標成擋路（inside 用世界座標判斷） */
function markNodes(set: Set<string>, size: number, cx: number, cz: number, reach: number, inside: (dx: number, dz: number) => boolean) {
    const lo = worldToNode(cx - reach, cz - reach, size);
    const hi = worldToNode(cx + reach, cz + reach, size);
    const grid = yardGridSize(size);
    for (let x = Math.max(0, lo.x); x <= Math.min(grid - 1, hi.x); x++) {
        for (let z = Math.max(0, lo.z); z <= Math.min(grid - 1, hi.z); z++) {
            const [wx, wz] = nodeToWorld({ x, z }, size);
            if (inside(wx - cx, wz - cz)) set.add(yardPointKey(x, z));
        }
    }
}
const markEllipse = (set: Set<string>, size: number, cx: number, cz: number, rx: number, rz: number) =>
    markNodes(set, size, cx, cz, Math.max(rx, rz) + 0.5, (dx, dz) => (dx / rx) ** 2 + (dz / rz) ** 2 <= 1);
const markRect = (set: Set<string>, size: number, cx: number, cz: number, hx: number, hz: number) =>
    markNodes(set, size, cx, cz, Math.max(hx, hz) + 0.5, (dx, dz) => Math.abs(dx) <= hx && Math.abs(dz) <= hz);

/**
 * 院子裡走不過去的格子（0.5 格網格）：房子、小木屋、池塘、樹、石頭、燈籠、圍籬、瀑布前面的水。
 * 花叢、步道、高地頂面、階梯可以走（高低差另外看 nodeHeights）。
 */
export function yardBlocked(items: readonly YardItem[], size: number = YARD_SIZE): Set<string> {
    const set = new Set<string>();
    markRect(set, size, HOUSE_CENTER.x, HOUSE_CENTER.z, 2.5, 2.25);
    for (const item of items) {
        if (item.kind === 'cabin') markRect(set, size, item.x, item.z, item.w / 2 + 0.15, item.d / 2 + 0.15);
        else if (item.kind === 'pond') markEllipse(set, size, item.x, item.z, item.w / 2 - 0.1, item.d / 2 - 0.1);
        else if (item.kind === 'waterfall' || item.kind === 'fence') markRect(set, size, item.x, item.z, 0.45, 0.45);
        else if (item.kind === 'stall') {
            const r = itemRect(item);
            markRect(set, size, item.x, item.z, (r.x1 - r.x0) / 2 - 0.05, (r.z1 - r.z0) / 2 - 0.05);
        }
        else if (item.kind !== 'flower' && item.kind !== 'hill' && item.kind !== 'stairs' && item.kind !== 'path') markEllipse(set, size, item.x, item.z, 0.45, 0.45);
    }
    return set;
}

/** 把 item 換進清單（同編號就取代，新的接在後面） */
export function withItem(items: readonly YardItem[], item: YardItem): YardItem[] {
    const index = items.findIndex((i) => i.uid === item.uid);
    if (index < 0) return [...items, item];
    const next = [...items];
    next[index] = item;
    return next;
}

/* ============================================================
 * 地形：高地疊出來的高度（每一整格一個數字，沒有高地是 0）
 * ============================================================ */
const tileKey = (ix: number, iz: number) => `${ix},${iz}`;
/** 長方形蓋到的每一整格 [ix, iz]（格子 ix 是 x 從 ix 到 ix+1） */
function tilesUnder(r: Rect): [number, number][] {
    const out: [number, number][] = [];
    for (let ix = Math.floor(r.x0 + 1e-6); ix < Math.ceil(r.x1 - 1e-6); ix++) {
        for (let iz = Math.floor(r.z0 + 1e-6); iz < Math.ceil(r.z1 - 1e-6); iz++) out.push([ix, iz]);
    }
    return out;
}
/** 每一格的高度（只記不是 0 的） */
export function terrainOf(items: readonly YardItem[]): Map<string, number> {
    const terrain = new Map<string, number>();
    for (const item of items) {
        if (item.kind !== 'hill') continue;
        for (const [ix, iz] of tilesUnder(itemRect(item))) terrain.set(tileKey(ix, iz), Math.max(terrain.get(tileKey(ix, iz)) ?? 0, item.level));
    }
    return terrain;
}
const heightsUnder = (terrain: ReadonlyMap<string, number>, r: Rect) => tilesUnder(r).map(([ix, iz]) => terrain.get(tileKey(ix, iz)) ?? 0);
/** (x, z) 這一點的地面高度 */
export const terrainHeight = (items: readonly YardItem[], x: number, z: number) => terrainOf(items).get(tileKey(Math.floor(x), Math.floor(z))) ?? 0;

/** 東西底部在第幾層（高地是它下面那一層；其他東西看腳下的地） */
export function baseHeight(items: readonly YardItem[], item: YardItem): number {
    if (item.kind === 'hill') return item.level - 1;
    return Math.max(0, ...heightsUnder(terrainOf(items.filter((i) => i.uid !== item.uid)), itemRect(item)));
}

/**
 * 放下去之前自動調整：高地算出疊在第幾層；階梯轉向旁邊高一層的地（先試現在的方向）。
 * others 是院子裡其他的東西（不含自己）。
 */
export function settle<T extends YardItem>(others: readonly YardItem[], item: T): T {
    const terrain = terrainOf(others.filter((i) => i.uid !== item.uid));
    if (item.kind === 'hill') return { ...item, level: Math.max(...heightsUnder(terrain, itemRect(item))) + 1 };
    if (isLeaner(item)) {
        for (let k = 0; k < 4; k++) {
            const rot = (item.rot + k) % 4;
            if (leanOk(terrain, { ...item, rot })) return { ...item, rot };
        }
    }
    return item;
}

/** rot 那個方向的鄰格比腳下高多少 */
function leanRise(terrain: ReadonlyMap<string, number>, item: PropItem) {
    const ix = Math.floor(item.x);
    const iz = Math.floor(item.z);
    const [dx, dz] = STAIR_DIRS[item.rot] ?? STAIR_DIRS[0];
    return (terrain.get(tileKey(ix + dx, iz + dz)) ?? 0) - (terrain.get(tileKey(ix, iz)) ?? 0);
}
/** 階梯要剛好接到高一層的地；瀑布要靠著比腳下高的懸崖（多高都可以） */
function leanOk(terrain: ReadonlyMap<string, number>, item: PropItem) {
    const rise = leanRise(terrain, item);
    return item.kind === 'stairs' ? rise === 1 : rise > 0;
}
const stairsOk = leanOk;

/** 瀑布從懸崖頂流到腳下有幾層高（沒有靠著懸崖是 0） */
export function waterfallDrop(items: readonly YardItem[], item: YardItem): number {
    if (item.kind !== 'waterfall') return 0;
    return Math.max(0, leanRise(terrainOf(items.filter((i) => i.uid !== item.uid)), item));
}

/** 瀑布下面剛好是池塘：直接流進池塘，不另外做水潭 */
export function fallsIntoPond(items: readonly YardItem[], item: YardItem): boolean {
    if (item.kind !== 'waterfall') return false;
    const r = itemRect(item);
    return items.some((i) => i.kind === 'pond' && overlaps(r, itemRect(i)));
}

/** before 裡靠得好好的階梯、瀑布，換成 after 的地形以後還靠得住嗎 */
function breaksLean(before: readonly YardItem[], after: readonly YardItem[]) {
    const was = terrainOf(before);
    const now = terrainOf(after);
    return after.some((i) => isLeaner(i) && leanOk(was, i) && !leanOk(now, i));
}

/** 高地正上方有沒有東西 */
function hasTopLoad(items: readonly YardItem[], hill: YardItem) {
    if (hill.kind !== 'hill') return false;
    const r = itemRect(hill);
    return items.some((i) => i.uid !== hill.uid && overlaps(r, itemRect(i)) && (i.kind !== 'hill' || i.level > hill.level));
}

/** 高地為什麼不能收：上面有東西（onTop）、旁邊有階梯或瀑布靠著（leaning） */
export function loadProblem(items: readonly YardItem[], hill: YardItem): 'onTop' | 'leaning' | null {
    if (hill.kind !== 'hill') return null;
    if (hasTopLoad(items, hill)) return 'onTop';
    if (breaksLean(items, items.filter((i) => i.uid !== hill.uid))) return 'leaning';
    return null;
}
/** 高地上面或旁邊有沒有靠著它的東西（有的話不能搬、不能收） */
export const hasLoad = (items: readonly YardItem[], hill: YardItem) => loadProblem(items, hill) !== null;

/** 尋路用的每一格高度：高地頂面是層數；階梯從低的一邊慢慢升到高的一邊 */
export function nodeHeights(items: readonly YardItem[], size: number = YARD_SIZE): Map<string, number> {
    const heights = new Map<string, number>();
    const terrain = terrainOf(items);
    const grid = yardGridSize(size);
    for (const [key, h] of terrain) {
        const [ix, iz] = key.split(',').map(Number);
        for (const [fx, fz] of [[0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]]) {
            const n = worldToNode(ix + fx, iz + fz, size);
            if (n.x >= 0 && n.z >= 0 && n.x < grid && n.z < grid) heights.set(yardPointKey(n.x, n.z), h);
        }
    }
    for (const item of items) {
        if (item.kind !== 'stairs' || !stairsOk(terrain, item)) continue;
        const ix = Math.floor(item.x);
        const iz = Math.floor(item.z);
        const low = terrain.get(tileKey(ix, iz)) ?? 0;
        const [dx, dz] = STAIR_DIRS[item.rot];
        for (const [fx, fz] of [[0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]]) {
            // 沿著爬的方向，在這一格裡走了多遠（0.25 或 0.75）
            const along = dx ? (dx > 0 ? fx : 1 - fx) : dz > 0 ? fz : 1 - fz;
            const n = worldToNode(ix + fx, iz + fz, size);
            heights.set(yardPointKey(n.x, n.z), low + along);
        }
    }
    return heights;
}

/**
 * item 放在這裡有什麼問題（可以放就回傳 null）。items 是院子裡現在的東西（拖的是自己時不算疊到自己）。
 * 規則：不能超出院子、不能壓到房子、不能疊在別的東西上（高地上面可以放）、要整個放在同一層、
 * 高地最多 3 層、階梯要接到高一層的地、上面有東西的高地不能搬，
 * 房子門口要走得到每一棟小木屋的門口（高低差要靠階梯）。
 */
export function itemProblem(items: readonly YardItem[], raw: YardItem, roomSize = 7, size: number = YARD_SIZE): ItemProblem | null {
    const others = items.filter((i) => i.uid !== raw.uid);
    const item = settle(others, raw);
    const r = itemRect(item);
    const half = size / 2;
    if (r.x0 < -half || r.x1 > half || r.z0 < -half || r.z1 > half) return 'outside';
    if (overlaps(r, HOUSE_ZONE)) return 'house';
    const original = items.find((i) => i.uid === item.uid);
    if (original && hasTopLoad(items, original) && (original.x !== item.x || original.z !== item.z)) return 'onTop';
    const hit = others.find((other) => other.kind !== 'hill' && !canShare(item, other) && overlaps(r, itemRect(other)));
    if (hit) return OVERLAP_PROBLEM[hit.kind];
    const terrain = terrainOf(others);
    const under = heightsUnder(terrain, r);
    if (under.some((h) => h !== under[0])) return 'uneven';
    if (item.kind === 'hill' && item.level > MAX_HILL_LEVEL) return 'tooHigh';
    if (item.kind === 'stairs' && !stairsOk(terrain, item)) return 'stairs';
    if (item.kind === 'waterfall' && !leanOk(terrain, item)) return 'waterfall';
    const all = [...others, item];
    if (item.kind === 'hill' && breaksLean(items, all)) return 'leaning';
    const cabins = all.filter((i): i is CabinItem => i.kind === 'cabin');
    if (!cabins.length) return null;
    const heights = nodeHeights(all, size);
    const reach = reachableFrom(yardHomeNode(roomSize, size), yardBlocked(all, size), yardGridSize(size), heights);
    const stuck = (c: CabinItem) => {
        const front = cabinDoorFront(c, size);
        // 門口要走得到，而且要和小木屋在同一層（不能門開在懸崖上）
        return !reach.has(yardPointKey(front.x, front.z)) || heightOf(heights, front.x, front.z) !== baseHeight(all, c);
    };
    if (item.kind === 'cabin' && stuck(item)) return 'door';
    if (cabins.some(stuck)) return 'path';
    return null;
}

export const canPlace = (items: readonly YardItem[], item: YardItem, roomSize = 7, size: number = YARD_SIZE) => itemProblem(items, item, roomSize, size) === null;

/** 小木屋旁邊的環境：決定配件（水邊木棧台、林間青苔、草地花圃） */
export function envOf(c: Cabin, items: readonly YardItem[]): CabinEnv {
    const r = itemRect(c);
    const near = (test: (i: YardItem) => boolean, gap: number) => items.some((i) => test(i) && rectGap(r, itemRect(i)) < gap);
    if (near((i) => i.kind === 'pond' || i.kind === 'waterfall', 1.45)) return 'water';
    if (near((i) => isTree(i.kind), 1.4)) return 'wood';
    return 'open';
}

/** 四個方向（+z、+x、-z、-x，同 STAIR_DIRS）有沒有同一種、同一層的東西可以連起來（圍籬、步道用） */
export function tileLinks(items: readonly YardItem[], item: YardItem): [boolean, boolean, boolean, boolean] {
    const height = baseHeight(items, item);
    const link = ([dx, dz]: readonly [number, number]) =>
        items.some((i) => i.kind === item.kind && i.uid !== item.uid && i.x === item.x + dx && i.z === item.z + dz && baseHeight(items, i) === height);
    return [link(STAIR_DIRS[0]), link(STAIR_DIRS[1]), link(STAIR_DIRS[2]), link(STAIR_DIRS[3])];
}
/** 圍籬會和旁邊的圍籬連起來 */
export const fenceLinks = tileLinks;

/* ============================================================
 * 太陽：早上從東邊（+x）升起，中午最高，傍晚往西邊（-x）落下；晚上是月亮
 * ============================================================ */
const SUNRISE = 6 * 60;
const SUNSET = 18 * 60 + 30;
/** minute（一天中的第幾分鐘）時，光從哪個方向照過來（單位向量，指向太陽） */
export function sunDirection(minute: number): { x: number; y: number; z: number } {
    let x: number, y: number, z: number;
    if (minute < SUNRISE || minute > SUNSET) {
        // 月亮：固定在偏南的高處，影子短短的
        [x, y, z] = [0.35, 0.9, 0.45];
    } else {
        const angle = ((minute - SUNRISE) / (SUNSET - SUNRISE)) * Math.PI;
        // 太陽不會太低（影子才不會拉得太長），一直偏南一點
        [x, y, z] = [Math.cos(angle), 0.5 + 0.8 * Math.sin(angle), 0.45];
    }
    const len = Math.hypot(x, y, z);
    return { x: x / len, y: y / len, z: z / len };
}

/* ============================================================
 * 擋住視線的高地：鏡頭固定從 YARD_VIEW 方向看（正交鏡頭，只能平移、縮放）
 * ============================================================ */
/** 鏡頭的位置方向（YardWorld 的鏡頭也用這個） */
export const YARD_VIEW = { x: 38, y: 31, z: 38 } as const;
export interface ViewPoint {
    x: number;
    /** 高度（以層為單位，地面是 0） */
    y: number;
    z: number;
}

/** 從 p 往鏡頭看，視線有沒有穿過這個盒子 */
function blocksView(p: ViewPoint, box: { x0: number; x1: number; y0: number; y1: number; z0: number; z1: number }) {
    const len = Math.hypot(YARD_VIEW.x, YARD_VIEW.y, YARD_VIEW.z);
    let near = 1e-3;
    let far = Infinity;
    for (const [o, d, lo, hi] of [
        [p.x, YARD_VIEW.x / len, box.x0, box.x1],
        [p.y, YARD_VIEW.y / len, box.y0, box.y1],
        [p.z, YARD_VIEW.z / len, box.z0, box.z1],
    ] as const) {
        const a = (lo - o) / d;
        const b = (hi - o) / d;
        near = Math.max(near, Math.min(a, b));
        far = Math.min(far, Math.max(a, b));
    }
    return near < far;
}

/** 哪些高地擋住了 targets 裡的任何一點（回傳高地的編號） */
export function hillsHiding(items: readonly YardItem[], targets: readonly ViewPoint[]): Set<string> {
    const out = new Set<string>();
    for (const hill of items) {
        if (hill.kind !== 'hill') continue;
        const r = itemRect(hill);
        const box = { ...r, y0: hill.level - 1, y1: hill.level };
        if (targets.some((p) => blocksView(p, box))) out.add(hill.uid);
    }
    return out;
}

/** 小人身上要看得到的點：腳邊和頭，往畫面的左右各偏一點（站在高地邊角也算得到） */
export function playerTargets(x: number, y: number, z: number): ViewPoint[] {
    const out: ViewPoint[] = [];
    for (const side of [-0.35, 0, 0.35]) {
        // 畫面的左右是世界的 (1, 0, -1) 方向
        for (const up of [0.3, 1.3]) out.push({ x: x + side * Math.SQRT1_2, y: y + up, z: z - side * Math.SQRT1_2 });
    }
    return out;
}

/** 佈置時要看得到的點：每個不是高地的東西（站在它腳下那一層，往上一點） */
export function hidingTargets(items: readonly YardItem[]): ViewPoint[] {
    return items.filter((i) => i.kind !== 'hill').map((i) => ({ x: i.x, y: baseHeight(items, i) + 0.4, z: i.z }));
}

/** 搬家：中心對齊半格（高地對齊整格，階梯、瀑布、步道、圍籬對齊格子中心） */
export function moveItem<T extends YardItem>(item: T, x: number, z: number): T {
    if (item.kind === 'hill') return { ...item, x: Math.round(x) + 0, z: Math.round(z) + 0 };
    if (TILE_KINDS.has(item.kind)) return { ...item, x: Math.floor(x) + 0.5, z: Math.floor(z) + 0.5 };
    return { ...item, x: snapHalf(x), z: snapHalf(z) };
}

/** 改寬（w）或深（d）：拉的是 +x／+z 那一邊，另一邊不動。只有小木屋和池塘能改。 */
export function resizeItem<T extends YardItem>(item: T, axis: 'w' | 'd', n: number): T {
    if (item.kind !== 'cabin' && item.kind !== 'pond') return item;
    const range = item.kind === 'pond' ? POND_SIZE : axis === 'w' ? CABIN_WIDTH : CABIN_DEPTH;
    const next = clampInt(n, range.min, range.max);
    const delta = (next - item[axis]) / 2;
    return axis === 'w' ? { ...item, w: next, x: item.x + delta } : { ...item, d: next, z: item.z + delta };
}
export const isResizable = (item: YardItem): item is CabinItem | PondItem => item.kind === 'cabin' || item.kind === 'pond';

/** 從 item 現在的位置往外找最近能放的地方（大小、樣子不變）；整個院子都放不下就回傳 null */
export function findSpot<T extends YardItem>(items: readonly YardItem[], item: T, roomSize = 7, size: number = YARD_SIZE, prefer?: (spot: T) => boolean): T | null {
    const half = size / 2;
    const candidates: T[] = [];
    const seen = new Set<string>();
    for (let x = -half; x <= half; x += 0.5) {
        for (let z = -half; z <= half; z += 0.5) {
            const candidate = moveItem(item, x, z);
            const key = `${candidate.x},${candidate.z}`;
            if (seen.has(key)) continue;
            seen.add(key);
            candidates.push(candidate);
        }
    }
    candidates.sort((a, b) => Math.hypot(a.x - item.x, a.z - item.z) - Math.hypot(b.x - item.x, b.z - item.z));
    const others = items.filter((i) => i.uid !== item.uid);
    const spot = candidates.find((candidate) => (!prefer || prefer(settle(others, candidate))) && canPlace(items, candidate, roomSize, size));
    return spot ? settle(others, spot) : null;
}

/** 新的編號：比現在最大的數字再大 1 */
function nextUid(items: readonly YardItem[]) {
    const max = items.reduce((m, i) => Math.max(m, Number(i.uid.replace(/^\D+/, '')) || 0), 0);
    return `i${max + 1}`;
}

/** 從倉庫拿一個新的出來：放在 near 附近的空地（放不下就回傳 null） */
export function newItem(items: readonly YardItem[], kind: YardItemKind, near: { x: number; z: number } = { x: DEFAULT_CABIN.x, z: DEFAULT_CABIN.z }, roomSize = 7, size: number = YARD_SIZE): YardItem | null {
    const base = { uid: nextUid(items), x: snapHalf(near.x), z: snapHalf(near.z) };
    const item: YardItem =
        kind === 'cabin'
            ? { ...DEFAULT_CABIN, ...base, kind }
            : kind === 'pond'
              ? { ...base, kind, w: POND_SIZE.min, d: POND_SIZE.min }
              : kind === 'hill'
                ? { ...base, kind, level: 1 }
                : { ...base, kind, rot: 0 };
    // 新的高地先找平地放，不要一拿出來就疊到別的高地上
    if (kind === 'hill') return findSpot(items, item, roomSize, size, (spot) => spot.kind === 'hill' && spot.level === 1) ?? findSpot(items, item, roomSize, size);
    return findSpot(items, item, roomSize, size);
}

/** 每一種放了幾個 */
export function placedCount(kind: YardItemKind, items: readonly YardItem[]) {
    return items.reduce((n, i) => n + (i.kind === kind ? 1 : 0), 0);
}

/** 倉庫裡還剩幾個可以拿出來放（買的 + 免費的 − 已經放的） */
export function availableCount(kind: YardItemKind, inventory: YardInventory, items: readonly YardItem[]) {
    const info = yardItemInfo(kind);
    const free = 'free' in info ? info.free : 0;
    // 階梯跟著高地：買幾塊高地就有幾組階梯
    const owned = 'bundled' in info ? inventory[info.bundled] ?? 0 : inventory[kind] ?? 0;
    return Math.max(0, owned + free - placedCount(kind, items));
}

export function normalizeInventory(raw: unknown): YardInventory {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
    const out: YardInventory = {};
    for (const [kind, n] of Object.entries(raw as Record<string, unknown>)) {
        if (KINDS.has(kind) && Number.isInteger(n) && (n as number) > 0) out[kind as YardItemKind] = n as number;
    }
    return out;
}

/** 把一筆存檔資料整理成合法的東西（不認得就回傳 null；位置還沒檢查） */
function normalizeItem(raw: unknown): YardItem | null {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const r = raw as Record<string, unknown>;
    if (typeof r.kind !== 'string' || !KINDS.has(r.kind)) return null;
    const kind = r.kind as YardItemKind;
    const base = { uid: typeof r.uid === 'string' && r.uid ? r.uid.slice(0, 12) : '', x: isNum(r.x) ? snapHalf(r.x) : 0, z: isNum(r.z) ? snapHalf(r.z) : 0 };
    if (kind === 'cabin') {
        return {
            ...base,
            kind,
            w: isNum(r.w) ? clampInt(r.w, CABIN_WIDTH.min, CABIN_WIDTH.max) : DEFAULT_CABIN.w,
            d: isNum(r.d) ? clampInt(r.d, CABIN_DEPTH.min, CABIN_DEPTH.max) : DEFAULT_CABIN.d,
            wall: pick(CABIN_WALLS, r.wall, DEFAULT_CABIN.wall),
            roof: pick(CABIN_ROOFS, r.roof, DEFAULT_CABIN.roof),
            door: pick(CABIN_DOORS, r.door, DEFAULT_CABIN.door),
        };
    }
    if (kind === 'hill') {
        return { ...base, kind, x: Math.round(base.x), z: Math.round(base.z), level: Number.isInteger(r.level) && (r.level as number) >= 1 ? Math.min(MAX_HILL_LEVEL, r.level as number) : 1 };
    }
    if (TILE_KINDS.has(kind)) {
        const rot = Number.isInteger(r.rot) && (r.rot as number) >= 0 && (r.rot as number) <= 3 ? (r.rot as number) : 0;
        return { ...base, kind: kind as PropKind, x: Math.floor(base.x) + 0.5, z: Math.floor(base.z) + 0.5, rot };
    }
    if (kind === 'pond') {
        return { ...base, kind, w: isNum(r.w) ? clampInt(r.w, POND_SIZE.min, POND_SIZE.max) : POND_SIZE.min, d: isNum(r.d) ? clampInt(r.d, POND_SIZE.min, POND_SIZE.max) : POND_SIZE.min };
    }
    return { ...base, kind, rot: Number.isInteger(r.rot) && (r.rot as number) >= 0 && (r.rot as number) <= 3 ? (r.rot as number) : 0 };
}

/**
 * 讀檔一律經過這裡：壞資料回到空院子，不認得的東西丟掉，疊在一起或放不下的搬到附近的空地。
 * size 要給這個人院子現在的大小（擴建區裡的東西才不會被當成「超出院子」）。
 * 舊版（v1：只有一棟小木屋）一律變成空院子：院子改版時舊資料已經清除。
 */
export function normalizeYard(raw: unknown, size: number = YARD_SIZE): YardConfig {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return EMPTY_YARD;
    const r = raw as Record<string, unknown>;
    if (r.v !== 2 || !Array.isArray(r.items)) return EMPTY_YARD;
    const items: YardItem[] = [];
    const uids = new Set<string>();
    // 高地先放（低的在前，上面那層才有地方疊），階梯、瀑布和其他東西接在後面
    const parsed = r.items.map(normalizeItem).filter((i): i is YardItem => !!i);
    const order = (i: YardItem) => (i.kind === 'hill' ? i.level : isLeaner(i) ? MAX_HILL_LEVEL + 1 : MAX_HILL_LEVEL + 2);
    const sorted = parsed.map((item, index) => ({ item, index })).sort((a, b) => order(a.item) - order(b.item) || a.index - b.index);
    for (const { item: parsedItem } of sorted) {
        if (items.length >= MAX_YARD_ITEMS) break;
        let item = parsedItem;
        if (!item.uid || uids.has(item.uid)) item = { ...item, uid: nextUid(items) };
        while (uids.has(item.uid)) item = { ...item, uid: `${item.uid}x` };
        const placed = canPlace(items, item, 7, size) ? settle(items, item) : findSpot(items, item, 7, size);
        if (!placed) continue;
        uids.add(placed.uid);
        items.push(placed);
    }
    return { v: 2, items };
}
