import type { CustomSentence } from '../../hooks/useCustomSentences';

/** 相容 useCustomSentences 的例句資料結構 */
export type SentenceItem = CustomSentence;

/** 武器 ID */
export type WeaponId =
  | 'wooden_sword'
  | 'bronze_sword'
  | 'star_wand'
  | 'legendary_sword';

/** 武器定義 */
export interface WeaponDef {
  id: WeaponId;
  name: string;
  atkBonus: number;
  unlockLevel: number;
}

/** 關卡階段 */
export type StageType = 'stage1_monster' | 'stage2_elite' | 'stage3_boss';

/** 題目類型 */
export type QuestionKind = 'vocab_choice' | 'cloze' | 'scramble' | 'listen_zh';

/** 勇者基礎屬性（由等級與裝備計算） */
export interface HeroStats {
  level: number;
  maxHp: number;
  atk: number;
  weaponId: WeaponId;
}

/** 存檔結構（相容 game_saves 表與 QUESTMON_SAVE_LOAD 訊息格式） */
export interface SentenceHeroSave {
  version: number;
  gameId: 'sentence_hero';
  level: number;
  exp: number;
  weaponId: WeaponId;
  /** 出戰的怪獸圖鑑夥伴 ID */
  partnerId?: string;
  unlockedWeapons: WeaponId[];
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
  /** 中文提示或翻譯 */
  zhHint: string;
  /** 語音朗讀文本 */
  speechText: string;
  /** 選擇題選項（vocab_choice / cloze / listen_zh） */
  options?: string[];
  /** 正確答案（選擇題為選項字串；scramble 為完整單字陣列） */
  answer: string | string[];
  /** 例句重組的打亂積木 */
  tiles?: string[];
  /** 被抽出的目標實詞 */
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
  status: 'ongoing' | 'victory' | 'defeat';
  heroHp: number;
  heroMaxHp: number;
  heroAtk: number;
  combo: number;
  maxCombo: number;
  hintsRemaining: number;
  potionsRemaining: number;
  /** 當前題目已透過提示排除的選項或揭示的積木索引 */
  eliminatedOptions: string[];
  revealedTileCount: number;
  /** 當前鎖定攻擊的敵人 */
  enemy: EnemyState;
  /** 本場關卡的所有敵人小隊（一次打多隻怪） */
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
  type: 'hit' | 'crit' | 'shield_hit' | 'shield_broken' | 'miss' | 'hint' | 'heal';
  damageDealt: number;
  damageTaken: number;
  healedHp: number;
  shieldBroken: boolean;
  enemyDefeated?: boolean;
}
