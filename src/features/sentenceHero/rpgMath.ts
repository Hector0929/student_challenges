import type {
  AccessoryDef,
  AccessoryId,
  ArmorDef,
  ArmorId,
  ConsumableId,
  HeroStats,
  PartnerProgress,
  QuestionKind,
  SentenceHeroSave,
  WeaponDef,
  WeaponId,
} from './types';

/** 勇者等級上下限 */
export const MIN_LEVEL = 1;
export const MAX_LEVEL = 99;

/** 武器目錄（包含基礎解鎖武器與碎片合成稀有武器） */
export const WEAPONS: Record<WeaponId, WeaponDef> = {
  wooden_sword: { id: 'wooden_sword', name: '木劍', icon: '🪵', atkBonus: 0, unlockLevel: 1, rarity: 'common' },
  bronze_sword: { id: 'bronze_sword', name: '青銅劍', icon: '⚔️', atkBonus: 8, unlockLevel: 3, rarity: 'common' },
  star_wand: { id: 'star_wand', name: '星光魔杖', icon: '🪄', atkBonus: 18, unlockLevel: 6, rarity: 'rare' },
  flame_blade: {
    id: 'flame_blade',
    name: '烈焰魔劍',
    icon: '🔥',
    atkBonus: 26,
    unlockLevel: 1,
    shardsRequired: 3,
    rarity: 'rare',
  },
  legendary_sword: { id: 'legendary_sword', name: '傳說聖劍', icon: '🗡️', atkBonus: 32, unlockLevel: 10, rarity: 'epic' },
  abyss_excalibur: {
    id: 'abyss_excalibur',
    name: '深淵聖劍',
    icon: '⚡',
    atkBonus: 42,
    unlockLevel: 1,
    shardsRequired: 5,
    rarity: 'epic',
  },
};

/** 防具目錄 */
export const ARMORS: Record<ArmorId, ArmorDef> = {
  cloth_tunic: { id: 'cloth_tunic', name: '冒險布衣', icon: '👕', defBonus: 0, hpBonus: 0, rarity: 'common' },
  knight_mail: { id: 'knight_mail', name: '騎士鎖甲', icon: '🛡️', defBonus: 6, hpBonus: 25, rarity: 'common' },
  star_cloak: { id: 'star_cloak', name: '星光斗篷', icon: '🧥', defBonus: 12, hpBonus: 50, rarity: 'rare' },
  dragon_plate: { id: 'dragon_plate', name: '龍鱗戰甲', icon: '🐉', defBonus: 20, hpBonus: 90, rarity: 'epic' },
};

/** 飾品目錄 */
export const ACCESSORIES: Record<AccessoryId, AccessoryDef> = {
  none: { id: 'none', name: '無飾品', icon: '➖', atkBonus: 0, defBonus: 0, critBonus: 0, expBonus: 0, rarity: 'common' },
  scout_headband: { id: 'scout_headband', name: '疾風頭帶', icon: '🎀', atkBonus: 2, defBonus: 0, critBonus: 0.06, expBonus: 0, rarity: 'common' },
  wisdom_charm: { id: 'wisdom_charm', name: '智慧徽章', icon: '🔮', atkBonus: 0, defBonus: 3, critBonus: 0, expBonus: 0.25, rarity: 'rare' },
  hero_crown: { id: 'hero_crown', name: '勇者王冠', icon: '👑', atkBonus: 6, defBonus: 6, critBonus: 0.1, expBonus: 0.15, rarity: 'epic' },
};

/** 消耗品商店定價（唯一能用星幣購買的道具） */
export const CONSUMABLE_SHOP: Record<
  ConsumableId,
  { id: ConsumableId; name: string; icon: string; desc: string; starCost: number; maxStack: number }
> = {
  small_potion: {
    id: 'small_potion',
    name: '小紅藥水',
    icon: '🧪',
    desc: '戰鬥中恢復 30% Max HP',
    starCost: 10,
    maxStack: 9,
  },
  large_potion: {
    id: 'large_potion',
    name: '大治癒藥水',
    icon: '⚗️',
    desc: '戰鬥中恢復 60% Max HP',
    starCost: 20,
    maxStack: 9,
  },
  hint_scroll: {
    id: 'hint_scroll',
    name: '提示卷軸',
    icon: '📜',
    desc: '戰鬥中自動排入下一個正確單字',
    starCost: 8,
    maxStack: 9,
  },
};

/** 怪獸夥伴功能加成（隨夥伴等級成長） */
export interface PartnerBonus {
  atkBonus: number;
  defBonus: number;
  dodgeBonus: number;
  summary: string;
}

export function computePartnerBonus(partnerId: string, partnerLevel: number): PartnerBonus {
  const lv = Math.max(1, Math.floor(partnerLevel));
  const extra = lv - 1;

  switch (partnerId) {
    case 'phoenix_chick': {
      const atkBonus = 5 + extra * 2;
      return { atkBonus, defBonus: 0, dodgeBonus: 0, summary: `攻擊 +${atkBonus}` };
    }
    case 'moon_bunny': {
      const dodgeBonus = Math.min(0.4, 0.1 + extra * 0.02);
      return { atkBonus: 0, defBonus: 0, dodgeBonus, summary: `閃避 +${Math.round(dodgeBonus * 100)}%` };
    }
    case 'thunder_mouse': {
      const atkBonus = 3 + extra;
      const dodgeBonus = Math.min(0.3, 0.06 + extra * 0.015);
      return {
        atkBonus,
        defBonus: 0,
        dodgeBonus,
        summary: `攻擊 +${atkBonus}・閃避 +${Math.round(dodgeBonus * 100)}%`,
      };
    }
    case 'temple_cat': {
      const atkBonus = 3 + extra;
      const defBonus = 3 + extra;
      return { atkBonus, defBonus, dodgeBonus: 0, summary: `攻擊 +${atkBonus}・防禦 +${defBonus}` };
    }
    case 'penguin_knight':
    default: {
      const defBonus = 4 + extra * 2;
      return { atkBonus: 0, defBonus, dodgeBonus: 0, summary: `防禦 +${defBonus}` };
    }
  }
}

/** 題型傷害倍率 */
export const QUESTION_MULTIPLIER: Record<QuestionKind, number> = {
  vocab_choice: 1.0,
  listen_zh: 1.0,
  cloze: 1.2,
  scramble: 1.5,
};

/** 計算升級所需經驗值：50 + (Lv - 1) * 30（Lv.99 滿級回傳 0） */
export function expToNextLevel(level: number): number {
  const lv = clampLevel(level);
  if (lv >= MAX_LEVEL) return 0;
  return 50 + (lv - 1) * 30;
}

/** 計算夥伴升級所需經驗值 */
export function partnerExpToNextLevel(level: number): number {
  const lv = Math.max(1, Math.min(30, Math.floor(level)));
  if (lv >= 30) return 0;
  return 30 + (lv - 1) * 20;
}

/** 計算勇者基礎最大血量：100 + (Lv - 1) * 15 */
export function computeMaxHp(level: number): number {
  const lv = clampLevel(level);
  return 100 + (lv - 1) * 15;
}

/** 計算勇者基礎攻擊力：18 + (Lv - 1) * 4 + weaponAtk */
export function computeHeroAtk(level: number, weaponId: WeaponId): number {
  const lv = clampLevel(level);
  const weaponAtk = WEAPONS[weaponId]?.atkBonus ?? 0;
  return 18 + (lv - 1) * 4 + weaponAtk;
}

/** 計算包含防具、飾品與怪獸夥伴加成的完整勇者能力值 */
export function computeTotalHeroStats(save: SentenceHeroSave): HeroStats {
  const armor = ARMORS[save.armorId] ?? ARMORS.cloth_tunic;
  const accessory = ACCESSORIES[save.accessoryId] ?? ACCESSORIES.none;
  const partnerLv = save.partnerLevels[save.partnerId]?.level ?? 1;
  const pBonus = computePartnerBonus(save.partnerId, partnerLv);

  return {
    level: save.level,
    maxHp: computeMaxHp(save.level) + armor.hpBonus,
    atk: computeHeroAtk(save.level, save.weaponId) + accessory.atkBonus + pBonus.atkBonus,
    def: armor.defBonus + accessory.defBonus + pBonus.defBonus,
    critBonus: accessory.critBonus,
    dodgeChance: pBonus.dodgeBonus,
    expBonus: accessory.expBonus,
    weaponId: save.weaponId,
    armorId: save.armorId,
    accessoryId: save.accessoryId,
    partnerId: save.partnerId,
    partnerLevel: partnerLv,
  };
}

/** 計算爆擊率：10% + min(25%, combo * 5%) + critBonus */
export function computeCritChance(combo: number, critBonus = 0): number {
  const safeCombo = Math.max(0, Math.floor(combo));
  return Math.min(0.75, 0.1 + Math.min(0.25, safeCombo * 0.05) + critBonus);
}

/** 計算連擊加成倍率：1 + min(0.5, combo * 0.1) */
export function computeComboMultiplier(combo: number): number {
  const safeCombo = Math.max(0, Math.floor(combo));
  return 1 + Math.min(0.5, safeCombo * 0.1);
}

/** 計算敵人攻擊傷害（防禦減法 + 格擋減傷 + 閃避判定）：受傷 = max(2, round((敵人ATK * 倍率) - 主角DEF) * (防禦中 ? 0.4 : 1)) */
export function computeIncomingDamage(params: {
  enemyAtk: number;
  heroDef: number;
  dodgeChance: number;
  /** 敵人招式倍率（例如蓄力重擊 1.65、趁隙攻擊 1.25） */
  multiplier?: number;
  /** 玩家本回合是否啟動防禦姿態（減免 60% 傷害） */
  guarding?: boolean;
  rng?: () => number;
}): { damage: number; dodged: boolean; blocked: boolean } {
  const rng = params.rng ?? Math.random;
  if (params.dodgeChance > 0 && rng() < params.dodgeChance) {
    return { damage: 0, dodged: true, blocked: false };
  }
  const scaledAtk = Math.round(params.enemyAtk * (params.multiplier ?? 1));
  const afterDef = Math.max(2, scaledAtk - Math.max(0, params.heroDef));
  if (params.guarding) {
    const blockedDamage = Math.max(2, Math.round(afterDef * 0.4));
    return { damage: blockedDamage, dodged: false, blocked: true };
  }
  return { damage: afterDef, dodged: false, blocked: false };
}

/**
 * 計算單次攻擊傷害與是否爆擊
 * 傷害公式：ATK × 題型倍率 × 連擊加成 × (爆擊 ? 1.5 : 1.0)
 */
export function computeDamage(params: {
  atk: number;
  questionKind: QuestionKind;
  combo: number;
  critBonus?: number;
  rng?: () => number;
}): { damage: number; isCrit: boolean } {
  const rng = params.rng ?? Math.random;
  const kindMult = QUESTION_MULTIPLIER[params.questionKind];
  const comboMult = computeComboMultiplier(params.combo);
  const critChance = computeCritChance(params.combo, params.critBonus ?? 0);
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

/** 套用夥伴經驗值並處理夥伴升級 */
export function applyPartnerExp(
  progress: PartnerProgress | undefined,
  gainedExp: number,
): { next: PartnerProgress; leveledUp: boolean } {
  const startLv = Math.max(1, Math.min(30, progress?.level ?? 1));
  let level = startLv;
  let exp = Math.max(0, (progress?.exp ?? 0) + Math.max(0, Math.floor(gainedExp)));

  while (level < 30) {
    const need = partnerExpToNextLevel(level);
    if (exp < need) break;
    exp -= need;
    level += 1;
  }

  if (level >= 30) exp = 0;

  return {
    next: { level, exp },
    leveledUp: level > startLv,
  };
}

function clampLevel(level: number): number {
  if (!Number.isFinite(level)) return MIN_LEVEL;
  return Math.min(MAX_LEVEL, Math.max(MIN_LEVEL, Math.floor(level)));
}
