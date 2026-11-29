/**
 * 裝扮小舖：用星幣買頭像部件和房間家具。
 * 商品就是 avatarParts / roomModel 裡標了 later 的部件，id 一律是「分類:部件 id」。
 *
 * 價格的權威在 supabase/add_cosmetics_shop.sql 的 buy_cosmetics()，這裡的價格只是顯示用；
 * 兩邊必須一致（cosmetics.test.ts 會比對）。新增商品時兩邊都要加，id 只能往後加、不要改。
 *
 * 另外有「魔王寶物」（標了 boss 的部件）：不能買，打倒單字闖關該世界的魔王就拿到。
 * 是不是打倒了直接看單字闖關的存檔，不另外存在資料庫。
 */
import { EYES, FACE_ACCS, HAIRS, HATS, OUTFITS, type AvatarConfig, type AvatarPart } from '../avatar/avatarParts';
import { FURNITURE } from '../room/roomModel';

export type CosmeticSlot = 'eyes' | 'hair' | 'outfit' | 'hat' | 'faceAcc' | 'furniture';

export interface Cosmetic {
    /** 存在 profiles.owned_cosmetics 裡的 id，例如 hat:crown */
    id: string;
    slot: CosmeticSlot;
    partId: string;
    name: string;
    price: number;
}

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
};

export const cosmeticId = (slot: CosmeticSlot, partId: string) => `${slot}:${partId}`;

const AVATAR_SLOTS: [CosmeticSlot, AvatarPart[]][] = [
    ['eyes', EYES],
    ['hair', HAIRS],
    ['outfit', OUTFITS],
    ['hat', HATS],
    ['faceAcc', FACE_ACCS],
    ['furniture', FURNITURE],
];

export const COSMETICS: Cosmetic[] = AVATAR_SLOTS.flatMap(([slot, parts]) =>
    parts
        .filter((p) => p.later)
        .map((p) => {
            const id = cosmeticId(slot, p.id);
            return { id, slot, partId: p.id, name: p.name, price: PRICES[id] ?? 0 };
        }),
).sort((a, b) => a.price - b.price || a.id.localeCompare(b.id));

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
export function bossRewardsFromSave(save: unknown): string[] {
    if (!save || typeof save !== 'object' || Array.isArray(save)) return [];
    const stages = (save as { stages?: unknown }).stages;
    if (!stages || typeof stages !== 'object' || Array.isArray(stages)) return [];
    const st = stages as Record<string, unknown>;
    return BOSS_REWARDS.filter((r) => (Number(st[`${r.world}-${BOSS_STAGE}`]) || 0) >= BOSS_GATE).map((r) => r.id);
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

const AVATAR_KEYS: Exclude<CosmeticSlot, 'furniture'>[] = ['eyes', 'hair', 'outfit', 'hat', 'faceAcc'];

/** 頭像設定裡正在「試穿」、還沒買的商品 */
export function unownedInAvatar(config: AvatarConfig, owned: Set<string>): Cosmetic[] {
    return AVATAR_KEYS.map((k) => cosmeticById(cosmeticId(k, config[k]))).filter((c): c is Cosmetic => !!c && !owned.has(c.id));
}

export const totalPrice = (items: Cosmetic[]) => items.reduce((s, c) => s + c.price, 0);
