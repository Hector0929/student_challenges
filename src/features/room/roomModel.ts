/**
 * 我的房間：資料格式、佈置規則和等角格子的座標換算。
 *
 * 房間是 GRID×GRID 的等角格子。x 往右下、y 往左下，(0,0) 是最裡面的角落。
 * 資料庫（profiles.room_config）只存「牆壁和地板選哪一款、每樣東西放在哪一格」，畫面由 RoomScene 即時畫出來。
 * 家具 id 只能往後加、不要改，存好的房間才不會壞掉。
 */

import type { SeasonId } from '../cosmetics/cosmetics';

/** 一開始的房間大小（也是畫面上地板的大小：房間擴建後每一格會縮小，整個房間一樣大） */
export const GRID = 7;
/** 可以擴建成的大小；再大格子太小、手指不好拖，等想到更好的顯示方式再開放 */
export const ROOM_SIZES = [7, 8, 9] as const;
export const MAX_GRID = 9;

export interface RoomItem {
    /** 家具 id，或怪獸 key（wq:<id> / tw:<id>，見 roomMonsters.ts） */
    k: string;
    x: number;
    y: number;
    /** 左右翻面 */
    f?: 1;
}

export interface RoomConfig {
    v: 1;
    wall: number;
    floor: number;
    /** 自己站的格子 */
    me: [number, number];
    items: RoomItem[];
    /** 房間是幾×幾（看買了哪個擴建；讀檔時由 normalizeRoom 決定，不信任存檔裡的值） */
    n?: number;
}

/** 這個房間是幾×幾 */
export const sizeOf = (room: Pick<RoomConfig, 'n'>) => room.n ?? GRID;

export interface FurnitureDef {
    id: string;
    name: string;
    /** 地毯這類平貼在地上的東西：可以和家具、怪獸疊在同一格，佔 2×2 格 */
    flat?: boolean;
    /** 要在裝扮小舖用星幣買才能擺（見 features/cosmetics） */
    later?: boolean;
    /** 魔王寶物：打倒單字闖關這個世界的魔王才拿得到 */
    boss?: string;
    /** 季節限定：只在這個檔期才買得到（也要標 later） */
    season?: SeasonId;
}

export const FURNITURE: FurnitureDef[] = [
    { id: 'bed', name: '小床' },
    { id: 'desk', name: '書桌' },
    { id: 'chair', name: '椅子' },
    { id: 'shelf', name: '書櫃' },
    { id: 'plant', name: '盆栽' },
    { id: 'lamp', name: '立燈' },
    { id: 'toybox', name: '玩具箱' },
    { id: 'beanbag', name: '懶骨頭' },
    { id: 'teddy', name: '小熊玩偶' },
    { id: 'globe', name: '地球儀' },
    { id: 'ball', name: '皮球' },
    { id: 'rug_round', name: '圓地毯', flat: true },
    { id: 'rug_stripe', name: '條紋地毯', flat: true },
    // 以下要在裝扮小舖用星幣買（features/cosmetics）
    { id: 'trophy', name: '獎盃', later: true },
    { id: 'aquarium', name: '魚缸', later: true },
    { id: 'piano', name: '鋼琴', later: true },
    { id: 'tent', name: '小帳篷', later: true },
    // 魔王寶物
    { id: 'fireplace', name: '火焰暖爐', boss: 'lava' },
    { id: 'rocket', name: '火箭模型', boss: 'star' },
    // 季節限定（features/cosmetics 的 SEASONS）
    { id: 'lantern', name: '紅燈籠', later: true, season: 'newyear' },
    { id: 'moonlamp', name: '月亮燈', later: true, season: 'midautumn' },
    { id: 'pumpkin', name: '南瓜燈', later: true, season: 'halloween' },
    { id: 'xmastree', name: '聖誕樹', later: true, season: 'xmas' },
];
const FURN_BY_ID = new Map(FURNITURE.map((f) => [f.id, f]));
export const furnitureDef = (k: string) => FURN_BY_ID.get(k);
export const isMonsterKey = (k: string) => /^(wq|tw):[a-z0-9_]{1,40}$/.test(k);
export const isFlat = (k: string) => !!FURN_BY_ID.get(k)?.flat;

export const WALLS: { name: string; left: string; right: string; pattern: 'none' | 'stripe' | 'dot' | 'star'; ink: string }[] = [
    { name: '奶油黃', left: '#F3DFB4', right: '#FBEBC6', pattern: 'none', ink: '#E7C98E' },
    { name: '薄荷條紋', left: '#BFE5D2', right: '#D3F0E1', pattern: 'stripe', ink: '#A6D8BF' },
    { name: '天空點點', left: '#BFDDF5', right: '#D6EAFA', pattern: 'dot', ink: '#9FC9EC' },
    { name: '草莓牛奶', left: '#F7CCD6', right: '#FCDDE4', pattern: 'dot', ink: '#F0AFC0' },
    { name: '薰衣草', left: '#D7CCF2', right: '#E6DEFA', pattern: 'stripe', ink: '#C3B4EA' },
    { name: '星空', left: '#3D3A75', right: '#4A4789', pattern: 'star', ink: '#FFE58A' },
];

export const FLOORS: { name: string; a: string; b: string; style: 'plank' | 'check' | 'solid' }[] = [
    { name: '木地板', a: '#D9A66B', b: '#CF9A5E', style: 'plank' },
    { name: '淺色木頭', a: '#EFD3A6', b: '#E6C795', style: 'plank' },
    { name: '黑白磁磚', a: '#F7F3EC', b: '#5E5868', style: 'check' },
    { name: '草地地毯', a: '#9ED37E', b: '#93CB72', style: 'solid' },
    { name: '藍色地毯', a: '#8FC2EA', b: '#84B9E3', style: 'solid' },
    { name: '粉紅磁磚', a: '#FFE1EA', b: '#F9C6D5', style: 'check' },
];

export const DEFAULT_ROOM: RoomConfig = {
    v: 1,
    wall: 0,
    floor: 0,
    me: [3, 3],
    items: [
        { k: 'bed', x: 0, y: 1 },
        { k: 'plant', x: 0, y: 0 },
        { k: 'shelf', x: 3, y: 0 },
        { k: 'desk', x: 5, y: 0 },
        { k: 'chair', x: 5, y: 1 },
        { k: 'lamp', x: 0, y: 4, f: 1 },
        { k: 'rug_round', x: 2, y: 2 },
    ],
};

export const MAX_ITEMS = 80;
const inGrid = (n: unknown, max = GRID - 1): n is number => Number.isInteger(n) && (n as number) >= 0 && (n as number) <= max;

/** 從資料庫讀到的任意值整理成合法的房間；不是物件就回傳 null（代表還沒佈置過，用預設房間） */
export function normalizeRoom(raw: unknown, size: number = GRID): RoomConfig | null {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const n = Math.min(MAX_GRID, Math.max(GRID, Math.floor(size) || GRID));
    const r = raw as Record<string, unknown>;
    const wall = inGrid(r.wall, WALLS.length - 1) ? r.wall : DEFAULT_ROOM.wall;
    const floor = inGrid(r.floor, FLOORS.length - 1) ? r.floor : DEFAULT_ROOM.floor;
    const meRaw = Array.isArray(r.me) ? r.me : [];
    const me: [number, number] = inGrid(meRaw[0], n - 1) && inGrid(meRaw[1], n - 1) ? [meRaw[0], meRaw[1]] : [...DEFAULT_ROOM.me];

    const taken = new Set([`${me[0]},${me[1]}`]);
    const monsters = new Set<string>();
    const items: RoomItem[] = [];
    for (const it of Array.isArray(r.items) ? r.items : []) {
        if (items.length >= MAX_ITEMS) break;
        if (!it || typeof it !== 'object') continue;
        const { k, x, y, f } = it as Record<string, unknown>;
        if (typeof k !== 'string') continue;
        const flat = isFlat(k);
        if (!flat && !furnitureDef(k) && !isMonsterKey(k)) continue;
        if (!inGrid(x, flat ? n - 2 : n - 1) || !inGrid(y, flat ? n - 2 : n - 1)) continue;
        if (!flat) {
            if (taken.has(`${x},${y}`)) continue;
            if (isMonsterKey(k)) {
                if (monsters.has(k)) continue;
                monsters.add(k);
            }
            taken.add(`${x},${y}`);
        }
        items.push(f === 1 ? { k, x, y, f: 1 } : { k, x, y });
    }
    return n === GRID ? { v: 1, wall, floor, me, items } : { v: 1, wall, floor, me, items, n };
}

/** 這一格有沒有被立著的東西（家具、怪獸、自己）佔走；ignore 是正在搬的那一個 */
export function isTileFree(room: RoomConfig, x: number, y: number, ignore?: number | 'me') {
    const n = sizeOf(room);
    if (!inGrid(x, n - 1) || !inGrid(y, n - 1)) return false;
    if (ignore !== 'me' && room.me[0] === x && room.me[1] === y) return false;
    return !room.items.some((it, i) => i !== ignore && !isFlat(it.k) && it.x === x && it.y === y);
}

/** 東西能不能放在 (x, y)：地毯要整塊 2×2 都在房間裡，其他要那一格空著 */
export function canPlace(room: RoomConfig, k: string, x: number, y: number, ignore?: number | 'me') {
    if (k !== 'me' && isFlat(k)) return inGrid(x, sizeOf(room) - 2) && inGrid(y, sizeOf(room) - 2);
    return isTileFree(room, x, y, ignore);
}

/** 從房間中央往外找第一個放得下的格子；房間滿了回傳 null */
export function findFreeTile(room: RoomConfig, k: string): [number, number] | null {
    const n = sizeOf(room);
    const c = (n - 1) / 2;
    const tiles: [number, number][] = [];
    for (let x = 0; x < n; x++) for (let y = 0; y < n; y++) tiles.push([x, y]);
    tiles.sort((a, b) => Math.hypot(a[0] - c, a[1] - c) - Math.hypot(b[0] - c, b[1] - c) || a[0] + a[1] - (b[0] + b[1]));
    return tiles.find(([x, y]) => canPlace(room, k, x, y)) ?? null;
}

/** 立著的東西照前後排序（越裡面越先畫），回傳 items 的索引；'me' 代表自己 */
export function drawOrder(room: RoomConfig): (number | 'me')[] {
    const list: { key: number | 'me'; x: number; y: number }[] = room.items
        .map((it, i) => ({ key: i as number | 'me', x: it.x, y: it.y, flat: isFlat(it.k) }))
        .filter((it) => !it.flat);
    list.push({ key: 'me', x: room.me[0], y: room.me[1] });
    return list.sort((a, b) => a.x + a.y - (b.x + b.y) || a.x - b.x).map((it) => it.key);
}

/* ---------- 等角座標 ---------- */
/** 半格寬（像素，viewBox 單位）；一格是 2A 寬、A 高 */
export const A = 32;
export const WALL_H = 132;
export const VIEW_W = GRID * A * 2 + 32;
export const ORIGIN_X = VIEW_W / 2;
export const ORIGIN_Y = WALL_H + 18;
export const VIEW_H = ORIGIN_Y + GRID * A + 22;

/**
 * 房間擴建後要縮小多少，整個房間才會和 7×7 的地板一樣大。
 * 以牆角（ORIGIN）為中心縮放：地板範圍不變，牆壁跟著變矮一點。
 */
export const roomScale = (n: number) => GRID / n;
/** 縮放後的畫面座標 → 縮放前（tileCenter、pointToTile 用的）座標 */
export const unscalePoint = (px: number, py: number, n: number): [number, number] => {
    const s = roomScale(n);
    return [ORIGIN_X + (px - ORIGIN_X) / s, ORIGIN_Y + (py - ORIGIN_Y) / s];
};

/** 格子中心在畫面上的位置 */
export function tileCenter(x: number, y: number): [number, number] {
    return [ORIGIN_X + (x - y) * A, ORIGIN_Y + (x + y + 1) * (A / 2)];
}

/** 畫面座標換回格子（可能在房間外面，呼叫的人自己檢查） */
export function pointToTile(px: number, py: number): [number, number] {
    const u = (px - ORIGIN_X) / A;
    const v = (py - ORIGIN_Y) / (A / 2);
    return [Math.floor((u + v) / 2), Math.floor((v - u) / 2)];
}

/** 調整顏色明暗：k < 1 變暗，k > 1 往白色調亮（低多邊形的受光面、背光面用） */
export const shade = (hex: string, k: number) =>
    '#' +
    [1, 3, 5]
        .map((i) => {
            const v = parseInt(hex.slice(i, i + 2), 16);
            const next = k > 1 ? v + (255 - v) * (k - 1) : v * k;
            return Math.max(0, Math.min(255, Math.round(next))).toString(16).padStart(2, '0');
        })
        .join('');

/** 參觀別人房間時的一句介紹：擺了幾件家具、幾隻怪獸 */
export function roomSummary(room: RoomConfig): { furniture: number; monsters: number } {
    let furniture = 0;
    let monsters = 0;
    for (const it of room.items) {
        if (isMonsterKey(it.k)) monsters++;
        else if (FURN_BY_ID.has(it.k)) furniture++;
    }
    return { furniture, monsters };
}

/** 牆上魔王獎盃的顏色（和 word_quest.html 每個世界的 acc 色一樣） */
export const TROPHY_COLORS: Record<string, string> = {
    meadow: '#5fb85a',
    lake: '#3aa6d8',
    lava: '#e0623a',
    storm: '#7a6fd6',
    temple: '#e06fb0',
    star: '#5b4fc4',
};
