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

/** 從 start 走得到的所有格子（八方向，和 findPath 的走法一樣） */
export function reachableFrom(start: YardPoint, blocked: ReadonlySet<string>, size = YARD_GRID_SIZE): Set<string> {
    const seen = new Set<string>();
    if (!isInBounds(start, size) || blocked.has(yardPointKey(start.x, start.z))) return seen;
    seen.add(yardPointKey(start.x, start.z));
    const queue = [start];
    for (let head = 0; head < queue.length; head++) {
        const current = queue[head];
        for (const direction of DIRECTIONS) {
            const next = { x: current.x + direction.x, z: current.z + direction.z };
            const key = yardPointKey(next.x, next.z);
            if (seen.has(key) || blocked.has(key) || !isInBounds(next, size)) continue;
            if (direction.x && direction.z && (blocked.has(yardPointKey(next.x, current.z)) || blocked.has(yardPointKey(current.x, next.z)))) continue;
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
 * 院子裡的東西：小木屋、樹、石頭、花叢、池塘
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
] as const;
export type YardItemKind = (typeof YARD_ITEMS)[number]['kind'];
export type PropKind = Exclude<YardItemKind, 'cabin' | 'pond'>;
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
/** 樹、石頭、花叢：一格大小，rot 是轉了幾個 90 度（0～3） */
export type PropItem = ItemBase & { kind: PropKind; rot: number };
export type YardItem = CabinItem | PondItem | PropItem;

export interface YardConfig {
    v: 2;
    items: YardItem[];
}
export const EMPTY_YARD: YardConfig = { v: 2, items: [] };

/** 倉庫：每一種總共買了幾個（profiles.yard_inventory；放出來的也算在裡面） */
export type YardInventory = Partial<Record<YardItemKind, number>>;

export type ItemProblem = 'outside' | 'house' | 'cabin' | 'pond' | 'tree' | 'rock' | 'flower' | 'door' | 'path';
export const ITEM_PROBLEM_TEXT: Record<ItemProblem, string> = {
    outside: '超出院子了',
    house: '太靠近房子了',
    cabin: '碰到小木屋了',
    pond: '會掉進池塘',
    tree: '碰到樹木了',
    rock: '壓到石頭了',
    flower: '壓到花叢了',
    door: '門口被擋住了，走不進去',
    path: '會擋住小木屋的門口',
};
const OVERLAP_PROBLEM: Record<YardItemKind, ItemProblem> = { cabin: 'cabin', pond: 'pond', pine: 'tree', oak: 'tree', sakura: 'tree', rock: 'rock', flower: 'flower' };
const isTree = (kind: YardItemKind) => kind === 'pine' || kind === 'oak' || kind === 'sakura';

const snapHalf = (n: number) => Math.round(n * 2) / 2;
const clampInt = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Math.round(n)));
const isNum = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);
const pick = <T extends string>(list: readonly { id: T }[], value: unknown, fallback: T): T => (list.some((o) => o.id === value) ? (value as T) : fallback);
const KINDS = new Set<string>(YARD_ITEMS.map((i) => i.kind));

type Rect = { x0: number; x1: number; z0: number; z1: number };
/** 東西佔的長方形（小木屋、池塘看寬深，其他都是一格） */
export function itemRect(item: YardItem | Cabin): Rect {
    const w = 'w' in item ? item.w : 1;
    const d = 'd' in item ? item.d : 1;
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

/** 院子裡走不過去的格子（0.5 格網格）：房子、小木屋、池塘、樹、石頭；花叢可以踩過去 */
export function yardBlocked(items: readonly YardItem[], size: number = YARD_SIZE): Set<string> {
    const set = new Set<string>();
    markRect(set, size, HOUSE_CENTER.x, HOUSE_CENTER.z, 2.5, 2.25);
    for (const item of items) {
        if (item.kind === 'cabin') markRect(set, size, item.x, item.z, item.w / 2 + 0.15, item.d / 2 + 0.15);
        else if (item.kind === 'pond') markEllipse(set, size, item.x, item.z, item.w / 2 - 0.1, item.d / 2 - 0.1);
        else if (item.kind !== 'flower') markEllipse(set, size, item.x, item.z, 0.45, 0.45);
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

/**
 * item 放在這裡有什麼問題（可以放就回傳 null）。items 是院子裡現在的東西（拖的是自己時不算疊到自己）。
 * 規則：不能超出院子、不能壓到房子、不能疊在別的東西上，房子門口要走得到每一棟小木屋的門口。
 */
export function itemProblem(items: readonly YardItem[], item: YardItem, roomSize = 7, size: number = YARD_SIZE): ItemProblem | null {
    const r = itemRect(item);
    const half = size / 2;
    if (r.x0 < -half || r.x1 > half || r.z0 < -half || r.z1 > half) return 'outside';
    if (overlaps(r, HOUSE_ZONE)) return 'house';
    const others = items.filter((i) => i.uid !== item.uid);
    const hit = others.find((other) => overlaps(r, itemRect(other)));
    if (hit) return OVERLAP_PROBLEM[hit.kind];
    const all = [...others, item];
    const cabins = all.filter((i): i is CabinItem => i.kind === 'cabin');
    if (!cabins.length) return null;
    const reach = reachableFrom(yardHomeNode(roomSize, size), yardBlocked(all, size), yardGridSize(size));
    const stuck = (c: CabinItem) => {
        const front = cabinDoorFront(c, size);
        return !reach.has(yardPointKey(front.x, front.z));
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
    if (near((i) => i.kind === 'pond', 1.45)) return 'water';
    if (near((i) => isTree(i.kind), 1.4)) return 'wood';
    return 'open';
}

/** 搬家：中心對齊半格 */
export function moveItem<T extends YardItem>(item: T, x: number, z: number): T {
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
export function findSpot<T extends YardItem>(items: readonly YardItem[], item: T, roomSize = 7, size: number = YARD_SIZE): T | null {
    const half = size / 2;
    const candidates: T[] = [];
    for (let x = -half; x <= half; x += 0.5) {
        for (let z = -half; z <= half; z += 0.5) candidates.push({ ...item, x, z });
    }
    candidates.sort((a, b) => Math.hypot(a.x - item.x, a.z - item.z) - Math.hypot(b.x - item.x, b.z - item.z));
    return candidates.find((candidate) => canPlace(items, candidate, roomSize, size)) ?? null;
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
        kind === 'cabin' ? { ...DEFAULT_CABIN, ...base, kind } : kind === 'pond' ? { ...base, kind, w: POND_SIZE.min, d: POND_SIZE.min } : { ...base, kind, rot: 0 };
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
    return Math.max(0, (inventory[kind] ?? 0) + free - placedCount(kind, items));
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
    for (const rawItem of r.items) {
        if (items.length >= MAX_YARD_ITEMS) break;
        let item = normalizeItem(rawItem);
        if (!item) continue;
        if (!item.uid || uids.has(item.uid)) item = { ...item, uid: nextUid(items) };
        while (uids.has(item.uid)) item = { ...item, uid: `${item.uid}x` };
        const placed = canPlace(items, item, 7, size) ? item : findSpot(items, item, 7, size);
        if (!placed) continue;
        uids.add(placed.uid);
        items.push(placed);
    }
    return { v: 2, items };
}
