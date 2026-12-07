import { computeHeroAtk, computeMaxHp, MAX_LEVEL, MIN_LEVEL, WEAPONS } from './rpgMath';
import type { HeroStats, SentenceHeroSave, WeaponId } from './types';

/** 對應 game_saves.game_id 與 QUESTMON_SAVE_LOAD */
export const SENTENCE_HERO_GAME_ID = 'sentence_hero' as const;
export const SENTENCE_HERO_SAVE_VERSION = 1;

/** 建立預設存檔 */
export function createDefaultSentenceHeroSave(nowIso = new Date().toISOString()): SentenceHeroSave {
  return {
    version: SENTENCE_HERO_SAVE_VERSION,
    gameId: SENTENCE_HERO_GAME_ID,
    level: 1,
    exp: 0,
    weaponId: 'wooden_sword',
    partnerId: 'penguin_knight',
    unlockedWeapons: ['wooden_sword'],
    clearedWeeks: [],
    totalWins: 0,
    totalCorrect: 0,
    updatedAt: nowIso,
  };
}

/** 安全正規化來自 game_saves 或 localStorage 的存檔資料 */
export function normalizeSentenceHeroSave(raw: unknown): SentenceHeroSave {
  const fallback = createDefaultSentenceHeroSave();
  if (!raw || typeof raw !== 'object') return fallback;

  const obj = raw as Record<string, unknown>;
  const rawLevel = typeof obj.level === 'number' && Number.isFinite(obj.level) ? Math.floor(obj.level) : 1;
  const level = Math.min(MAX_LEVEL, Math.max(MIN_LEVEL, rawLevel));
  const exp = typeof obj.exp === 'number' && Number.isFinite(obj.exp) && obj.exp >= 0 ? Math.floor(obj.exp) : 0;

  const weaponId = isWeaponId(obj.weaponId) ? obj.weaponId : 'wooden_sword';
  const unlockedSet = new Set<WeaponId>(['wooden_sword']);
  if (Array.isArray(obj.unlockedWeapons)) {
    for (const w of obj.unlockedWeapons) {
      if (isWeaponId(w)) unlockedSet.add(w);
    }
  }
  unlockedSet.add(weaponId);

  const clearedWeeks = Array.isArray(obj.clearedWeeks)
    ? Array.from(new Set(obj.clearedWeeks.filter((w): w is string => typeof w === 'string' && w.trim().length > 0)))
    : [];

  return {
    version: SENTENCE_HERO_SAVE_VERSION,
    gameId: SENTENCE_HERO_GAME_ID,
    level,
    exp,
    weaponId,
    partnerId: typeof obj.partnerId === 'string' && obj.partnerId ? obj.partnerId : 'penguin_knight',
    unlockedWeapons: Array.from(unlockedSet),
    clearedWeeks,
    totalWins: typeof obj.totalWins === 'number' && obj.totalWins >= 0 ? Math.floor(obj.totalWins) : 0,
    totalCorrect: typeof obj.totalCorrect === 'number' && obj.totalCorrect >= 0 ? Math.floor(obj.totalCorrect) : 0,
    updatedAt: typeof obj.updatedAt === 'string' && obj.updatedAt ? obj.updatedAt : fallback.updatedAt,
  };
}

/** 由存檔計算勇者即時戰鬥屬性 */
export function getHeroStats(save: SentenceHeroSave): HeroStats {
  return {
    level: save.level,
    maxHp: computeMaxHp(save.level),
    atk: computeHeroAtk(save.level, save.weaponId),
    weaponId: save.weaponId,
  };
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

function isWeaponId(val: unknown): val is WeaponId {
  return typeof val === 'string' && Object.prototype.hasOwnProperty.call(WEAPONS, val);
}
