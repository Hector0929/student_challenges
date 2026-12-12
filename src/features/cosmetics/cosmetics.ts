/**
 * 裝扮小舖：用星幣買頭像部件和房間家具。
 * 商品就是 avatarParts / roomModel / yardModel 裡標了 later 的部件（頭像、家具、小木屋的牆面和屋頂），
 * 加上房間擴建（room:size8、room:size9）和院子擴建（yard:size28、yard:size32）；id 一律是「分類:部件 id」。
 *
 * 價格的權威在 supabase/add_cosmetics_shop.sql 的 buy_cosmetics()，這裡的價格只是顯示用；
 * 兩邊必須一致（cosmetics.test.ts 會比對）。新增商品時兩邊都要加，id 只能往後加、不要改。
 *
 * 季節限定商品（標了 season 的部件）：只有在那個檔期（台灣時間的月份）才買得到，買了就永遠是你的。
 * 檔期在 SEASONS，SQL 的價目表也有一樣的月份（測試會比對）。
 *
 * 另外有「魔王寶物」（標了 boss 的部件）：不能買，打倒單字闖關該世界的魔王就拿到。
 * 是不是打倒了直接看單字闖關的存檔，不另外存在資料庫。
 */
import { EYES, FACE_ACCS, HAIRS, HATS, OUTFITS, type AvatarConfig } from '../avatar/avatarParts';
import { FURNITURE, GRID, ROOM_SIZES } from '../room/roomModel';
import { CABIN_ROOFS, CABIN_WALLS, YARD_SIZES } from '../yard/yardModel';

export type CosmeticSlot = 'eyes' | 'hair' | 'outfit' | 'hat' | 'faceAcc' | 'furniture' | 'room' | 'cabinWall' | 'cabinRoof' | 'yard';

export interface Cosmetic {
    /** 存在 profiles.owned_cosmetics 裡的 id，例如 hat:crown */
    id: string;
    slot: CosmeticSlot;
    partId: string;
    name: string;
    price: number;
    /** 季節限定：只在這個檔期賣 */
    season?: SeasonId;
}

/* ---------- 季節限定 ---------- */
export type SeasonId = 'newyear' | 'midautumn' | 'halloween' | 'xmas';

export interface Season {
    id: SeasonId;
    name: string;
    emoji: string;
    /** 開賣的月份（台灣時間，1–12） */
    months: number[];
}

/** 檔期照一年裡的先後排；月份要和 SQL 價目表的 months 一致 */
export const SEASONS: Season[] = [
    { id: 'newyear', name: '新春', emoji: '🧧', months: [1, 2] },
    { id: 'midautumn', name: '中秋', emoji: '🌕', months: [9] },
    { id: 'halloween', name: '萬聖節', emoji: '🎃', months: [10] },
    { id: 'xmas', name: '聖誕節', emoji: '🎄', months: [12] },
];
const SEASON_BY_ID = new Map(SEASONS.map((s) => [s.id, s]));
export const seasonById = (id: SeasonId) => SEASON_BY_ID.get(id)!;

/** 台灣時間的月份（1–12） */
export const taipeiMonth = (now: Date = new Date()) => new Date(now.getTime() + 8 * 3600 * 1000).getUTCMonth() + 1;

/** 現在開賣中的檔期（沒有就是 null） */
export const currentSeason = (now: Date = new Date()): Season | null => SEASONS.find((s) => s.months.includes(taipeiMonth(now))) ?? null;

/** 下一個檔期（現在不算），和它還有幾個月開賣 */
export function nextSeason(now: Date = new Date()): Season {
    const m = taipeiMonth(now);
    const cur = currentSeason(now);
    const ahead = (s: Season) => Math.min(...s.months.map((x) => (x - m + 12) % 12 || 12));
    return SEASONS.filter((s) => s.id !== cur?.id).sort((a, b) => ahead(a) - ahead(b))[0];
}

/** 「1–2 月」「12 月」 */
export const seasonMonthsLabel = (s: Season) => (s.months.length > 1 ? `${s.months[0]}–${s.months[s.months.length - 1]} 月` : `${s.months[0]} 月`);

/** 這件商品現在買得到嗎（不是季節限定就一直買得到） */
export const isOnSale = (item: { season?: SeasonId }, now: Date = new Date()) => !item.season || seasonById(item.season).months.includes(taipeiMonth(now));

/** 選單裡要不要藏起來：季節限定、還沒買、現在又沒在賣 */
export const isHiddenNow = (slot: CosmeticSlot, part: { id: string; season?: SeasonId }, owned: Set<string>, now: Date = new Date()) =>
    !!part.season && !owned.has(cosmeticId(slot, part.id)) && !isOnSale(part, now);

const PRICES: Record<string, number> = {
    'eyes:cool': 30,
    'faceAcc:shades': 30,
    'hat:horn': 40,
    'hair:twin': 40,
    'hat:crown': 60,
    'outfit:cape': 60,
    'furniture:trophy': 30,
    'furniture:aquarium': 50,
    'furniture:piano': 70,
    'furniture:tent': 80,
    'room:size8': 500,
    'room:size9': 1000,
    'cabinRoof:redtile': 50,
    'cabinWall:white': 60,
    'cabinRoof:moss': 70,
    'cabinWall:stone': 90,
    'yard:size28': 600,
    'yard:size32': 1200,
    // 季節限定
    'hat:tigerhat': 50,
    'furniture:lantern': 40,
    'hat:bunny': 40,
    'furniture:moonlamp': 60,
    'hat:witch': 50,
    'furniture:pumpkin': 40,
    'hat:santa': 50,
    'furniture:xmastree': 80,
};

export const cosmeticId = (slot: CosmeticSlot, partId: string) => `${slot}:${partId}`;

type ShopPart = { id: string; name: string; later?: boolean; boss?: string; season?: SeasonId };

const AVATAR_SLOTS: [CosmeticSlot, ShopPart[]][] = [
    ['eyes', EYES],
    ['hair', HAIRS],
    ['outfit', OUTFITS],
    ['hat', HATS],
    ['faceAcc', FACE_ACCS],
    ['furniture', FURNITURE],
];
/** 商品清單用：頭像、家具，加上小木屋的牆面和屋頂 */
const SHOP_SLOTS: [CosmeticSlot, readonly ShopPart[]][] = [...AVATAR_SLOTS, ['cabinWall', CABIN_WALLS], ['cabinRoof', CABIN_ROOFS]];

export const COSMETICS: Cosmetic[] = SHOP_SLOTS.flatMap(([slot, parts]) =>
    parts
        .filter((p) => p.later)
        .map((p) => {
            const id = cosmeticId(slot, p.id);
            const name = slot === 'cabinWall' ? `${p.name}牆面` : slot === 'cabinRoof' ? `${p.name}屋頂` : p.name;
            return { id, slot, partId: p.id, name, price: PRICES[id] ?? 0, ...(p.season ? { season: p.season } : {}) };
        }),
).concat(
    ROOM_SIZES.filter((n) => n > GRID).map((n) => {
        const id = cosmeticId('room', `size${n}`);
        return { id, slot: 'room' as const, partId: `size${n}`, name: `房間擴建 ${n}×${n}`, price: PRICES[id] ?? 0 };
    }),
    YARD_SIZES.slice(1).map((n) => {
        const id = cosmeticId('yard', `size${n}`);
        return { id, slot: 'yard' as const, partId: `size${n}`, name: `院子擴建 ${n}×${n}`, price: PRICES[id] ?? 0 };
    }),
).sort((a, b) => a.price - b.price || a.id.localeCompare(b.id));

/** 房間有多大：買過最大的擴建（要照順序買，8×8 → 9×9） */
export function roomSizeFromOwned(owned: Set<string>): number {
    let n = GRID;
    for (const size of ROOM_SIZES) {
        if (size <= GRID) continue;
        if (!owned.has(cosmeticId('room', `size${size}`))) break; // 中間缺一級就停在這裡
        n = size;
    }
    return n;
}

/** 下一個可以買的房間擴建；已經最大就回傳 null */
export function nextRoomUpgrade(owned: Set<string>): Cosmetic | null {
    const now = roomSizeFromOwned(owned);
    const next = ROOM_SIZES.find((n) => n > now);
    return next ? BY_ID.get(cosmeticId('room', `size${next}`)) ?? null : null;
}

/** 院子有多大：買過最大的擴建（要照順序買，28×28 → 32×32） */
export function yardSizeFromOwned(owned: Set<string>): number {
    let n: number = YARD_SIZES[0];
    for (const size of YARD_SIZES.slice(1)) {
        if (!owned.has(cosmeticId('yard', `size${size}`))) break;
        n = size;
    }
    return n;
}

/** 下一個可以買的院子擴建；已經最大就回傳 null */
export function nextYardUpgrade(owned: Set<string>): Cosmetic | null {
    const now = yardSizeFromOwned(owned);
    const next = YARD_SIZES.find((n) => n > now);
    return next ? BY_ID.get(cosmeticId('yard', `size${next}`)) ?? null : null;
}

/** 小木屋的這個牆面／屋頂還沒買（免費的永遠不會鎖） */
export function cabinOptionLocked(slot: 'cabinWall' | 'cabinRoof', id: string, owned: Set<string>) {
    return !!cosmeticById(cosmeticId(slot, id)) && !owned.has(cosmeticId(slot, id));
}

const BY_ID = new Map(COSMETICS.map((c) => [c.id, c]));
export const cosmeticById = (id: string) => BY_ID.get(id);

/* ---------- 魔王寶物 ---------- */
export interface BossReward {
    id: string;
    slot: CosmeticSlot;
    partId: string;
    name: string;
    /** 單字闖關的世界 id */
    world: string;
    bossName: string;
}

/** 單字闖關每個世界的魔王（和 word_quest.html 的 WORLD_MONS 一致，測試會比對） */
export const WORLD_BOSSES: Record<string, string> = {
    meadow: '翡翠巨岩獸',
    lake: '珊瑚海龍王',
    lava: '烈焰火鳳',
    storm: '雷霆烏雲王',
    temple: '彩虹飛龍',
    star: '星際指揮官',
};
/** 魔王關是每個世界的第 6 關，拿到「騎士」(2) 以上才算打倒（同 word_quest.html 的 BOSS_GATE） */
const BOSS_STAGE = 6;
const BOSS_GATE = 2;

export const BOSS_REWARDS: BossReward[] = AVATAR_SLOTS.flatMap(([slot, parts]) =>
    parts
        .filter((p) => p.boss)
        .map((p) => ({ id: cosmeticId(slot, p.id), slot, partId: p.id, name: p.name, world: p.boss!, bossName: WORLD_BOSSES[p.boss!] ?? '魔王' })),
).sort((a, b) => Object.keys(WORLD_BOSSES).indexOf(a.world) - Object.keys(WORLD_BOSSES).indexOf(b.world));

const REWARD_BY_ID = new Map(BOSS_REWARDS.map((r) => [r.id, r]));
export const bossRewardById = (id: string) => REWARD_BY_ID.get(id);

/** 從單字闖關存檔算出已經拿到的魔王寶物 */
/** 打倒了哪些世界的魔王（世界 id，照遊戲裡的世界順序） */
export function bossesBeatenFromSave(save: unknown): string[] {
    if (!save || typeof save !== 'object' || Array.isArray(save)) return [];
    const stages = (save as { stages?: unknown }).stages;
    if (!stages || typeof stages !== 'object' || Array.isArray(stages)) return [];
    const st = stages as Record<string, unknown>;
    return Object.keys(WORLD_BOSSES).filter((w) => (Number(st[`${w}-${BOSS_STAGE}`]) || 0) >= BOSS_GATE);
}

export function bossRewardsFromSave(save: unknown): string[] {
    const beaten = new Set(bossesBeatenFromSave(save));
    return BOSS_REWARDS.filter((r) => beaten.has(r.world)).map((r) => r.id);
}

/** 轉成「擁有的東西」集合（買的＋魔王寶物）；不認得的 id 直接丟掉 */
export function normalizeOwned(raw: unknown): Set<string> {
    if (!Array.isArray(raw)) return new Set();
    return new Set(raw.filter((x): x is string => typeof x === 'string' && (BY_ID.has(x) || REWARD_BY_ID.has(x))));
}

/** 這個部件還不能用（later 要買、boss 要打倒魔王） */
export function isLocked(slot: CosmeticSlot, part: { id: string; later?: boolean; boss?: string }, owned: Set<string>) {
    return (!!part.later || !!part.boss) && !owned.has(cosmeticId(slot, part.id));
}

/** 頭像設定裡還沒打倒魔王就先試穿的寶物 */
export function lockedRewardsInAvatar(config: AvatarConfig, owned: Set<string>): BossReward[] {
    return AVATAR_KEYS.map((k) => bossRewardById(cosmeticId(k, config[k]))).filter((r): r is BossReward => !!r && !owned.has(r.id));
}

const AVATAR_KEYS: Exclude<CosmeticSlot, 'furniture' | 'room' | 'cabinWall' | 'cabinRoof' | 'yard'>[] = ['eyes', 'hair', 'outfit', 'hat', 'faceAcc'];

/** 頭像設定裡正在「試穿」、還沒買的商品 */
export function unownedInAvatar(config: AvatarConfig, owned: Set<string>): Cosmetic[] {
    return AVATAR_KEYS.map((k) => cosmeticById(cosmeticId(k, config[k]))).filter((c): c is Cosmetic => !!c && !owned.has(c.id));
}

export const totalPrice = (items: Cosmetic[]) => items.reduce((s, c) => s + c.price, 0);

/* ---------- 家長設定：商店開關、每週花費上限 ---------- */

export interface CosmeticsRules {
    /** 家長有沒有開放裝扮小舖（沒設定過＝開） */
    open: boolean;
    /** 每週最多能花多少星幣買裝扮；null＝不限制 */
    weeklyLimit: number | null;
    /** 這週（台灣時間週一 00:00 起）已經花在裝扮上的星幣 */
    spentThisWeek: number;
    balance: number;
}

export const DEFAULT_COSMETICS_RULES: Omit<CosmeticsRules, 'spentThisWeek' | 'balance'> = { open: true, weeklyLimit: null };

const TAIPEI_OFFSET_MS = 8 * 3600 * 1000; // 台灣沒有日光節約時間

/** 這週的開始：台灣時間星期一 00:00（和 SQL 的 date_trunc('week', now() AT TIME ZONE 'Asia/Taipei') 一樣） */
export function weekStartTaipei(now: Date = new Date()): Date {
    const t = new Date(now.getTime() + TAIPEI_OFFSET_MS);
    const daysSinceMonday = (t.getUTCDay() + 6) % 7;
    return new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate() - daysSinceMonday) - TAIPEI_OFFSET_MS);
}

/** 這週還能花多少在裝扮上；不限制時回傳 Infinity */
export function weeklyRemaining(rules: Pick<CosmeticsRules, 'weeklyLimit' | 'spentThisWeek'>): number {
    return rules.weeklyLimit == null ? Infinity : Math.max(0, rules.weeklyLimit - rules.spentThisWeek);
}

export type BuyBlock = { code: 'closed' | 'weekly' | 'stars'; message: string };

/** 能不能花 cost 星幣買裝扮；可以就回傳 null，不行就給小孩看得懂的原因（伺服器也會再檢查一次） */
export function buyBlock(rules: CosmeticsRules, cost: number): BuyBlock | null {
    if (cost <= 0) return null;
    if (!rules.open) return { code: 'closed', message: '爸媽把裝扮小舖關起來了，想買東西可以先問問爸媽喔。' };
    const left = weeklyRemaining(rules);
    if (cost > left) {
        return {
            code: 'weekly',
            message: left > 0 ? `這週買裝扮還能花 ${left} 星幣，不夠買這些。下星期一再來吧！` : '這週買裝扮的星幣已經用完了，下星期一再來吧！',
        };
    }
    if (rules.balance < cost) return { code: 'stars', message: `還差 ${cost - rules.balance} 星幣才買得到，再去完成一些任務吧！` };
    return null;
}
