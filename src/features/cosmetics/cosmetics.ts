/**
 * 裝扮小舖：用星幣買頭像部件和房間家具。
 * 商品就是 avatarParts / roomModel 裡標了 later 的部件，id 一律是「分類:部件 id」。
 *
 * 價格的權威在 supabase/add_cosmetics_shop.sql 的 buy_cosmetics()，這裡的價格只是顯示用；
 * 兩邊必須一致（cosmetics.test.ts 會比對）。新增商品時兩邊都要加，id 只能往後加、不要改。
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

/** 從資料庫讀到的任意值轉成「擁有的商品 id」集合；不認得的 id 直接丟掉 */
export function normalizeOwned(raw: unknown): Set<string> {
    if (!Array.isArray(raw)) return new Set();
    return new Set(raw.filter((x): x is string => typeof x === 'string' && BY_ID.has(x)));
}

/** 這個部件還沒買（只有 later 的部件會被鎖） */
export function isLocked(slot: CosmeticSlot, part: { id: string; later?: boolean }, owned: Set<string>) {
    return !!part.later && !owned.has(cosmeticId(slot, part.id));
}

const AVATAR_KEYS: Exclude<CosmeticSlot, 'furniture'>[] = ['eyes', 'hair', 'outfit', 'hat', 'faceAcc'];

/** 頭像設定裡正在「試穿」、還沒買的商品 */
export function unownedInAvatar(config: AvatarConfig, owned: Set<string>): Cosmetic[] {
    return AVATAR_KEYS.map((k) => cosmeticById(cosmeticId(k, config[k]))).filter((c): c is Cosmetic => !!c && !owned.has(c.id));
}

export const totalPrice = (items: Cosmetic[]) => items.reduce((s, c) => s + c.price, 0);
