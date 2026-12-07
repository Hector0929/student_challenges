import type { CustomSentence } from '../../hooks/useCustomSentences';

/** 相容 useCustomSentences 的例句資料結構 */
export type SentenceItem = CustomSentence;

/** 武器 ID（含基礎與碎片合成稀有武器） */
export type WeaponId =
  | 'wooden_sword'
  | 'bronze_sword'
  | 'star_wand'
  | 'flame_blade'
  | 'legendary_sword'
  | 'abyss_excalibur';

/** 防具 ID */
export type ArmorId =
  | 'cloth_tunic'
  | 'knight_mail'
  | 'star_cloak'
  | 'dragon_plate';

/** 飾品 ID */
export type AccessoryId =
  | 'none'
  | 'scout_headband'
  | 'wisdom_charm'
  | 'hero_crown';

/** 消耗品 ID（唯一可用星幣購買的道具） */
export type ConsumableId = 'small_potion' | 'large_potion' | 'hint_scroll';

/** 武器定義 */
export interface WeaponDef {
  id: WeaponId;
  name: string;
  icon: string;
  atkBonus: number;
  unlockLevel: number;
  /** 若需碎片合成，代表需要的碎片數量 */
  shardsRequired?: number;
  rarity: 'common' | 'rare' | 'epic';
}

/** 防具定義 */
export interface ArmorDef {
  id: ArmorId;
  name: string;
  icon: string;
  defBonus: number;
  hpBonus: number;
  rarity: 'common' | 'rare' | 'epic';
}

/** 飾品定義 */
export interface AccessoryDef {
  id: AccessoryId;
  name: string;
  icon: string;
  atkBonus: number;
  defBonus: number;
  critBonus: number;
  expBonus: number;
  rarity: 'common' | 'rare' | 'epic';
}

/** 主題世界 ID */
export type WorldId = 'forest' | 'volcano' | 'sky' | 'abyss';

/** 關卡階段 */
export type StageType = 'stage1_monster' | 'stage2_elite' | 'stage3_boss';

/** 題目類型 */
export type QuestionKind = 'vocab_choice' | 'cloze' | 'scramble' | 'listen_zh';

/** 夥伴進度 */
export interface PartnerProgress {
  level: number;
  exp: number;
}

/** 勇者完整戰鬥屬性（供戰鬥與未來群組 PvP 使用） */
export interface HeroStats {
  level: number;
  maxHp: number;
  atk: number;
  def: number;
  critBonus: number;
  dodgeChance: number;
  expBonus: number;
  weaponId: WeaponId;
  armorId: ArmorId;
  accessoryId: AccessoryId;
  partnerId: string;
  partnerLevel: number;
}

/** 存檔結構（相容 game_saves 表、QUESTMON_SAVE_LOAD 與未來群組 PvP） */
export interface SentenceHeroSave {
  version: number;
  gameId: 'sentence_hero';
  level: number;
  exp: number;
  weaponId: WeaponId;
  armorId: ArmorId;
  accessoryId: AccessoryId;
  partnerId: string;
  unlockedWeapons: WeaponId[];
  unlockedArmors: ArmorId[];
  unlockedAccessories: AccessoryId[];
  weaponShards: Partial<Record<WeaponId, number>>;
  partnerLevels: Record<string, PartnerProgress>;
  potions: Record<ConsumableId, number>;
  clearedStages: string[];
  clearedWeeks: string[];
  totalWins: number;
  totalCorrect: number;
  updatedAt: string;
}

/** 生成後的題目結構 */
export interface GeneratedQuestion {
  id: string;
  sentenceId: string;
  kind: QuestionKind;
  prompt: string;
  zhHint: string;
  speechText: string;
  options?: string[];
  answer: string | string[];
  tiles?: string[];
  targetWord?: string;
}

/** 敵人狀態 */
export interface EnemyState {
  id?: string;
  name: string;
  image?: string;
  stage: StageType;
  hp: number;
  maxHp: number;
  atk: number;
  shield: number;
  maxShield: number;
}

/** 單場戰鬥狀態 */
export interface BattleState {
  stage: StageType;
  worldId?: WorldId;
  stageNodeId?: string;
  status: 'ongoing' | 'victory' | 'defeat';
  heroHp: number;
  heroMaxHp: number;
  heroAtk: number;
  heroDef: number;
  heroCritBonus: number;
  heroDodgeChance: number;
  combo: number;
  maxCombo: number;
  hintsRemaining: number;
  potionsRemaining: number;
  smallPotionsRemaining: number;
  largePotionsRemaining: number;
  eliminatedOptions: string[];
  revealedTileCount: number;
  enemy: EnemyState;
  enemies: EnemyState[];
  activeEnemyIndex: number;
  questions: GeneratedQuestion[];
  currentQuestionIndex: number;
  correctCount: number;
  wrongCount: number;
  lastEvent: BattleEvent | null;
}

/** 最近一次行動結果，供 UI 與測試驗證 */
export interface BattleEvent {
  type: 'hit' | 'crit' | 'shield_hit' | 'shield_broken' | 'miss' | 'dodged' | 'hint' | 'heal';
  damageDealt: number;
  damageTaken: number;
  healedHp: number;
  shieldBroken: boolean;
  enemyDefeated?: boolean;
}
