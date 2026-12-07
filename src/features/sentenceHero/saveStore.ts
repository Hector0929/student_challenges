import {
  ACCESSORIES,
  ARMORS,
  MAX_LEVEL,
  MIN_LEVEL,
  WEAPONS,
  computeTotalHeroStats,
} from './rpgMath';
import type {
  AccessoryId,
  ArmorId,
  ConsumableId,
  HeroStats,
  PartnerProgress,
  SentenceHeroSave,
  WeaponId,
} from './types';

/** 對應 game_saves.game_id 與 QUESTMON_SAVE_LOAD */
export const SENTENCE_HERO_GAME_ID = 'sentence_hero' as const;
export const SENTENCE_HERO_SAVE_VERSION = 2;

/** 建立預設存檔 */
export function createDefaultSentenceHeroSave(nowIso = new Date().toISOString()): SentenceHeroSave {
  return {
    version: SENTENCE_HERO_SAVE_VERSION,
    gameId: SENTENCE_HERO_GAME_ID,
    level: 1,
    exp: 0,
    weaponId: 'wooden_sword',
    armorId: 'cloth_tunic',
    accessoryId: 'none',
    partnerId: 'penguin_knight',
    unlockedWeapons: ['wooden_sword'],
    unlockedArmors: ['cloth_tunic'],
    unlockedAccessories: ['none'],
    weaponShards: {},
    partnerLevels: {
      penguin_knight: { level: 1, exp: 0 },
    },
    potions: {
      small_potion: 2,
      large_potion: 1,
      hint_scroll: 2,
    },
    clearedStages: [],
    clearedWeeks: [],
    totalWins: 0,
    totalCorrect: 0,
    updatedAt: nowIso,
  };
}

/** 安全正規化來自 game_saves 或 localStorage 的存檔資料（向下相容 v1 存檔） */
export function normalizeSentenceHeroSave(raw: unknown): SentenceHeroSave {
  const fallback = createDefaultSentenceHeroSave();
  if (!raw || typeof raw !== 'object') return fallback;

  const obj = raw as Record<string, unknown>;
  const rawLevel = typeof obj.level === 'number' && Number.isFinite(obj.level) ? Math.floor(obj.level) : 1;
  const level = Math.min(MAX_LEVEL, Math.max(MIN_LEVEL, rawLevel));
  const exp = typeof obj.exp === 'number' && Number.isFinite(obj.exp) && obj.exp >= 0 ? Math.floor(obj.exp) : 0;

  const weaponId = isKeyOf(WEAPONS, obj.weaponId) ? obj.weaponId : 'wooden_sword';
  const armorId = isKeyOf(ARMORS, obj.armorId) ? obj.armorId : 'cloth_tunic';
  const accessoryId = isKeyOf(ACCESSORIES, obj.accessoryId) ? obj.accessoryId : 'none';
  const partnerId = typeof obj.partnerId === 'string' && obj.partnerId ? obj.partnerId : 'penguin_knight';

  const unlockedWeapons = new Set<WeaponId>(['wooden_sword', weaponId]);
  if (Array.isArray(obj.unlockedWeapons)) {
    for (const w of obj.unlockedWeapons) {
      if (isKeyOf(WEAPONS, w)) unlockedWeapons.add(w);
    }
  }

  const unlockedArmors = new Set<ArmorId>(['cloth_tunic', armorId]);
  if (Array.isArray(obj.unlockedArmors)) {
    for (const a of obj.unlockedArmors) {
      if (isKeyOf(ARMORS, a)) unlockedArmors.add(a);
    }
  }

  const unlockedAccessories = new Set<AccessoryId>(['none', accessoryId]);
  if (Array.isArray(obj.unlockedAccessories)) {
    for (const acc of obj.unlockedAccessories) {
      if (isKeyOf(ACCESSORIES, acc)) unlockedAccessories.add(acc);
    }
  }

  const weaponShards: Partial<Record<WeaponId, number>> = {};
  if (obj.weaponShards && typeof obj.weaponShards === 'object') {
    for (const [k, v] of Object.entries(obj.weaponShards as Record<string, unknown>)) {
      if (isKeyOf(WEAPONS, k) && typeof v === 'number' && Number.isFinite(v) && v > 0) {
        weaponShards[k] = Math.floor(v);
      }
    }
  }

  const partnerLevels: Record<string, PartnerProgress> = { ...fallback.partnerLevels };
  if (obj.partnerLevels && typeof obj.partnerLevels === 'object') {
    for (const [k, v] of Object.entries(obj.partnerLevels as Record<string, unknown>)) {
      if (v && typeof v === 'object') {
        const p = v as Record<string, unknown>;
        partnerLevels[k] = {
          level: typeof p.level === 'number' && p.level >= 1 ? Math.min(30, Math.floor(p.level)) : 1,
          exp: typeof p.exp === 'number' && p.exp >= 0 ? Math.floor(p.exp) : 0,
        };
      }
    }
  }

  const potions: Record<ConsumableId, number> = { ...fallback.potions };
  if (obj.potions && typeof obj.potions === 'object') {
    const pObj = obj.potions as Record<string, unknown>;
    for (const key of ['small_potion', 'large_potion', 'hint_scroll'] as ConsumableId[]) {
      const val = pObj[key];
      if (typeof val === 'number' && Number.isFinite(val) && val >= 0) {
        potions[key] = Math.min(99, Math.floor(val));
      }
    }
  }

  const clearedStages = Array.isArray(obj.clearedStages)
    ? Array.from(new Set(obj.clearedStages.filter((s): s is string => typeof s === 'string' && s.trim().length > 0)))
    : [];

  const clearedWeeks = Array.isArray(obj.clearedWeeks)
    ? Array.from(new Set(obj.clearedWeeks.filter((w): w is string => typeof w === 'string' && w.trim().length > 0)))
    : [];

  return {
    version: SENTENCE_HERO_SAVE_VERSION,
    gameId: SENTENCE_HERO_GAME_ID,
    level,
    exp,
    weaponId,
    armorId,
    accessoryId,
    partnerId,
    unlockedWeapons: Array.from(unlockedWeapons),
    unlockedArmors: Array.from(unlockedArmors),
    unlockedAccessories: Array.from(unlockedAccessories),
    weaponShards,
    partnerLevels,
    potions,
    clearedStages,
    clearedWeeks,
    totalWins: typeof obj.totalWins === 'number' && obj.totalWins >= 0 ? Math.floor(obj.totalWins) : 0,
    totalCorrect: typeof obj.totalCorrect === 'number' && obj.totalCorrect >= 0 ? Math.floor(obj.totalCorrect) : 0,
    updatedAt: typeof obj.updatedAt === 'string' && obj.updatedAt ? obj.updatedAt : fallback.updatedAt,
  };
}

/** 由存檔計算勇者即時戰鬥屬性 */
export function getHeroStats(save: SentenceHeroSave): HeroStats {
  return computeTotalHeroStats(save);
}

/** 產生 QUESTMON_SAVE_LOAD 訊息（相容 useGameSaveBridge） */
export function buildSaveLoadMessage(reqId: string) {
  return {
    type: 'QUESTMON_SAVE_LOAD' as const,
    reqId,
    gameId: SENTENCE_HERO_GAME_ID,
  };
}

/** 產生 QUESTMON_SAVE_WRITE 訊息（相容 useGameSaveBridge） */
export function buildSaveWriteMessage(save: SentenceHeroSave) {
  return {
    type: 'QUESTMON_SAVE_WRITE' as const,
    gameId: SENTENCE_HERO_GAME_ID,
    data: save,
  };
}

function isKeyOf<T extends Record<string, unknown>>(obj: T, key: unknown): key is keyof T & string {
  return typeof key === 'string' && Object.prototype.hasOwnProperty.call(obj, key);
}
