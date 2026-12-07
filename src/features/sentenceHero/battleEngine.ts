import { computeDamage } from './rpgMath';
import type { BattleState, EnemyState, GeneratedQuestion, HeroStats, StageType } from './types';

/** 各階段敵人預設數值 */
const STAGE_ENEMY_PRESET: Record<StageType, Omit<EnemyState, 'stage'>> = {
  stage1_monster: {
    name: '字彙史萊姆',
    hp: 90,
    maxHp: 90,
    atk: 14,
    shield: 0,
    maxShield: 0,
  },
  stage2_elite: {
    name: '句型騎士',
    hp: 150,
    maxHp: 150,
    atk: 20,
    shield: 0,
    maxShield: 0,
  },
  stage3_boss: {
    name: '週考暗黑龍王',
    hp: 220,
    maxHp: 220,
    atk: 26,
    shield: 2,
    maxShield: 2,
  },
};

export interface BattleInitOptions {
  hints?: number;
  potions?: number;
}

/** 建立一場新的勇者戰鬥狀態 */
export function createBattleState(
  stage: StageType,
  heroStats: HeroStats,
  questions: GeneratedQuestion[],
  options: BattleInitOptions = {},
): BattleState {
  if (questions.length === 0) {
    throw new Error('戰鬥至少需要 1 道題目');
  }

  const preset = STAGE_ENEMY_PRESET[stage];

  return {
    stage,
    status: 'ongoing',
    heroHp: heroStats.maxHp,
    heroMaxHp: heroStats.maxHp,
    heroAtk: heroStats.atk,
    combo: 0,
    maxCombo: 0,
    hintsRemaining: options.hints ?? 2,
    potionsRemaining: options.potions ?? 2,
    eliminatedOptions: [],
    revealedTileCount: 0,
    enemy: {
      ...preset,
      stage,
    },
    questions,
    currentQuestionIndex: 0,
    correctCount: 0,
    wrongCount: 0,
    lastEvent: null,
  };
}

/** 驗證答案是否正確 */
export function isAnswerCorrect(question: GeneratedQuestion, submitted: string | string[]): boolean {
  if (Array.isArray(question.answer)) {
    if (!Array.isArray(submitted)) return false;
    if (submitted.length !== question.answer.length) return false;
    return question.answer.every((word, idx) => word.toLowerCase() === (submitted[idx] ?? '').trim().toLowerCase());
  }

  if (typeof submitted !== 'string') return false;
  return question.answer.trim().toLowerCase() === submitted.trim().toLowerCase();
}

/**
 * 提交答案並推進戰鬥狀態
 * - 週魔王若有護盾：答對扣 1 層護盾；若未破盾前答錯，護盾恢復滿層（需連續答對破盾）
 */
export function submitAnswer(
  state: BattleState,
  submitted: string | string[],
  rng: () => number = Math.random,
): BattleState {
  if (state.status !== 'ongoing') return state;

  const currentQuestion = state.questions[state.currentQuestionIndex];
  const correct = isAnswerCorrect(currentQuestion, submitted);

  if (correct) {
    const nextCombo = state.combo + 1;
    const nextMaxCombo = Math.max(state.maxCombo, nextCombo);

    // 先處理敵人護盾
    if (state.enemy.shield > 0) {
      const nextShield = state.enemy.shield - 1;
      const shieldBroken = nextShield === 0;
      const nextIndex = advanceQuestionIndex(state.currentQuestionIndex, state.questions.length);

      return {
        ...state,
        combo: nextCombo,
        maxCombo: nextMaxCombo,
        correctCount: state.correctCount + 1,
        currentQuestionIndex: nextIndex,
        eliminatedOptions: [],
        revealedTileCount: 0,
        enemy: {
          ...state.enemy,
          shield: nextShield,
        },
        lastEvent: {
          type: shieldBroken ? 'shield_broken' : 'shield_hit',
          damageDealt: 0,
          damageTaken: 0,
          healedHp: 0,
          shieldBroken,
        },
      };
    }

    // 護盾為 0：計算勇者攻擊傷害
    const { damage, isCrit } = computeDamage({
      atk: state.heroAtk,
      questionKind: currentQuestion.kind,
      combo: state.combo,
      rng,
    });

    const nextEnemyHp = Math.max(0, state.enemy.hp - damage);
    const victory = nextEnemyHp === 0;
    const nextIndex = victory
      ? state.currentQuestionIndex
      : advanceQuestionIndex(state.currentQuestionIndex, state.questions.length);

    return {
      ...state,
      status: victory ? 'victory' : 'ongoing',
      combo: nextCombo,
      maxCombo: nextMaxCombo,
      correctCount: state.correctCount + 1,
      currentQuestionIndex: nextIndex,
      eliminatedOptions: [],
      revealedTileCount: 0,
      enemy: {
        ...state.enemy,
        hp: nextEnemyHp,
      },
      lastEvent: {
        type: isCrit ? 'crit' : 'hit',
        damageDealt: damage,
        damageTaken: 0,
        healedHp: 0,
        shieldBroken: false,
      },
    };
  }

  // 答錯：連擊歸零，若護盾尚未歸零則恢復為 maxShield（需連續答對破盾），並承受敵人反擊
  const nextHeroHp = Math.max(0, state.heroHp - state.enemy.atk);
  const defeat = nextHeroHp === 0;
  const restoredShield = state.enemy.shield > 0 ? state.enemy.maxShield : 0;

  return {
    ...state,
    status: defeat ? 'defeat' : 'ongoing',
    heroHp: nextHeroHp,
    combo: 0,
    wrongCount: state.wrongCount + 1,
    enemy: {
      ...state.enemy,
      shield: restoredShield,
    },
    lastEvent: {
      type: 'miss',
      damageDealt: 0,
      damageTaken: state.enemy.atk,
      healedHp: 0,
      shieldBroken: false,
    },
  };
}

/**
 * 主動技能：提示卷軸（Hint）
 * - 選擇題／克漏字／聽英選中：排除最多 2 個錯誤選項
 * - 例句重組：揭示下 1 個正確單字位置
 */
export function applyHintSkill(state: BattleState): BattleState {
  if (state.status !== 'ongoing' || state.hintsRemaining <= 0) return state;

  const q = state.questions[state.currentQuestionIndex];
  if (Array.isArray(q.answer)) {
    const nextRevealed = Math.min(q.answer.length, state.revealedTileCount + 1);
    return {
      ...state,
      hintsRemaining: state.hintsRemaining - 1,
      revealedTileCount: nextRevealed,
      lastEvent: {
        type: 'hint',
        damageDealt: 0,
        damageTaken: 0,
        healedHp: 0,
        shieldBroken: false,
      },
    };
  }

  const options = q.options ?? [];
  const answerLower = q.answer.toLowerCase();
  const wrongOptions = options.filter(
    (opt) => opt.toLowerCase() !== answerLower && !state.eliminatedOptions.includes(opt),
  );
  const toEliminate = wrongOptions.slice(0, 2);

  return {
    ...state,
    hintsRemaining: state.hintsRemaining - 1,
    eliminatedOptions: [...state.eliminatedOptions, ...toEliminate],
    lastEvent: {
      type: 'hint',
      damageDealt: 0,
      damageTaken: 0,
      healedHp: 0,
      shieldBroken: false,
    },
  };
}

/**
 * 主動技能：治癒藥水（Heal 40% Max HP）
 */
export function applyHealSkill(state: BattleState): BattleState {
  if (state.status !== 'ongoing' || state.potionsRemaining <= 0) return state;

  const healAmount = Math.round(state.heroMaxHp * 0.4);
  const nextHp = Math.min(state.heroMaxHp, state.heroHp + healAmount);

  return {
    ...state,
    potionsRemaining: state.potionsRemaining - 1,
    heroHp: nextHp,
    lastEvent: {
      type: 'heal',
      damageDealt: 0,
      damageTaken: 0,
      healedHp: nextHp - state.heroHp,
      shieldBroken: false,
    },
  };
}

export const useHintSkill = applyHintSkill;
export const useHealSkill = applyHealSkill;

function advanceQuestionIndex(current: number, total: number): number {
  return (current + 1) % total;
}
