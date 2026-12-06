import type { QuestionKind, SentenceHeroSave, WeaponDef, WeaponId } from './types';

/** 勇者等級上下限 */
export const MIN_LEVEL = 1;
export const MAX_LEVEL = 99;

/** 武器目錄與攻擊力加成 */
export const WEAPONS: Record<WeaponId, WeaponDef> = {
  wooden_sword: { id: 'wooden_sword', name: '木劍', atkBonus: 0, unlockLevel: 1 },
  bronze_sword: { id: 'bronze_sword', name: '青銅劍', atkBonus: 8, unlockLevel: 3 },
  star_wand: { id: 'star_wand', name: '星光魔杖', atkBonus: 18, unlockLevel: 6 },
  legendary_sword: { id: 'legendary_sword', name: '傳說聖劍', atkBonus: 32, unlockLevel: 10 },
};

/** 題型傷害倍率 */
export const QUESTION_MULTIPLIER: Record<QuestionKind, number> = {
  vocab_choice: 1.0,
  listen_zh: 1.0,
  cloze: 1.2,
  scramble: 1.5,
};

/**
 * 計算升級所需經驗值：50 + (Lv - 1) * 30
 * Lv.99 已達滿級，回傳 0
 */
export function expToNextLevel(level: number): number {
  const lv = clampLevel(level);
  if (lv >= MAX_LEVEL) return 0;
  return 50 + (lv - 1) * 30;
}

/** 計算勇者最大血量：100 + (Lv - 1) * 15 */
export function computeMaxHp(level: number): number {
  const lv = clampLevel(level);
  return 100 + (lv - 1) * 15;
}

/** 計算勇者攻擊力：18 + (Lv - 1) * 4 + weaponAtk */
export function computeHeroAtk(level: number, weaponId: WeaponId): number {
  const lv = clampLevel(level);
  const weaponAtk = WEAPONS[weaponId]?.atkBonus ?? 0;
  return 18 + (lv - 1) * 4 + weaponAtk;
}

/** 計算爆擊率：10% + min(25%, combo * 5%) */
export function computeCritChance(combo: number): number {
  const safeCombo = Math.max(0, Math.floor(combo));
  return 0.1 + Math.min(0.25, safeCombo * 0.05);
}

/** 計算連擊加成倍率：1 + min(0.5, combo * 0.1) */
export function computeComboMultiplier(combo: number): number {
  const safeCombo = Math.max(0, Math.floor(combo));
  return 1 + Math.min(0.5, safeCombo * 0.1);
}

/**
 * 計算單次攻擊傷害與是否爆擊
 * 傷害公式：ATK × 題型倍率 × 連擊加成 × (爆擊 ? 1.5 : 1.0)
 */
export function computeDamage(params: {
  atk: number;
  questionKind: QuestionKind;
  combo: number;
  rng?: () => number;
}): { damage: number; isCrit: boolean } {
  const rng = params.rng ?? Math.random;
  const kindMult = QUESTION_MULTIPLIER[params.questionKind];
  const comboMult = computeComboMultiplier(params.combo);
  const critChance = computeCritChance(params.combo);
  const isCrit = rng() < critChance;
  const critMult = isCrit ? 1.5 : 1.0;

  const raw = params.atk * kindMult * comboMult * critMult;
  return {
    damage: Math.max(1, Math.round(raw)),
    isCrit,
  };
}

/** 套用獲得的經驗值並處理連續升級（上限 Lv.99） */
export function applyHeroExp(
  save: SentenceHeroSave,
  gainedExp: number,
): {
  nextSave: SentenceHeroSave;
  leveledUp: boolean;
  levelsGained: number;
} {
  const startLevel = clampLevel(save.level);
  let level = startLevel;
  let exp = Math.max(0, save.exp + Math.max(0, Math.floor(gainedExp)));

  while (level < MAX_LEVEL) {
    const need = expToNextLevel(level);
    if (exp < need) break;
    exp -= need;
    level += 1;
  }

  if (level >= MAX_LEVEL) {
    level = MAX_LEVEL;
    exp = 0;
  }

  return {
    nextSave: {
      ...save,
      level,
      exp,
    },
    leveledUp: level > startLevel,
    levelsGained: level - startLevel,
  };
}

function clampLevel(level: number): number {
  if (!Number.isFinite(level)) return MIN_LEVEL;
  return Math.min(MAX_LEVEL, Math.max(MIN_LEVEL, Math.floor(level)));
}
