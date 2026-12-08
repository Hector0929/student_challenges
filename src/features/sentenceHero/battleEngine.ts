import { computeDamage, computeIncomingDamage } from './rpgMath';
import type {
  BattleAction,
  BattleState,
  EnemyIntent,
  EnemyIntentKind,
  EnemyState,
  GeneratedQuestion,
  HeroStats,
  StageType,
  WorldId,
} from './types';

/** 各階段敵人小隊預設數值（硬派高耐打版，供單元測試與未指定世界關卡時使用） */
const STAGE_SQUAD_PRESET: Record<StageType, Array<Omit<EnemyState, 'stage'>>> = {
  stage1_monster: [
    { name: '字彙史萊姆', level: 2, hp: 135, maxHp: 135, atk: 17, shield: 0, maxShield: 0 },
    { name: '草叢小怪', level: 3, hp: 155, maxHp: 155, atk: 19, shield: 0, maxShield: 0 },
  ],
  stage2_elite: [
    { name: '句型騎士', level: 5, hp: 195, maxHp: 195, atk: 23, shield: 1, maxShield: 1 },
    { name: '圖鑑菁英', level: 6, hp: 230, maxHp: 230, atk: 26, shield: 1, maxShield: 1 },
  ],
  stage3_boss: [
    { name: '週考暗黑龍王', level: 8, hp: 340, maxHp: 340, atk: 31, shield: 2, maxShield: 2 },
    { name: '親衛菁英 A', level: 6, hp: 185, maxHp: 185, atk: 23, shield: 1, maxShield: 1 },
    { name: '親衛菁英 B', level: 7, hp: 205, maxHp: 205, atk: 25, shield: 1, maxShield: 1 },
  ],
};

/** 敵方各招式傷害倍率 */
const INTENT_MULTIPLIER: Record<EnemyIntentKind, number> = {
  attack: 1.0,
  heavy_attack: 1.65,
  fortify: 0.65,
  enrage_strike: 1.9,
};

/** 必殺技氣條上限 */
export const MAX_HERO_SP = 100;

export interface BattleInitOptions {
  hints?: number;
  potions?: number;
  smallPotions?: number;
  largePotions?: number;
  worldId?: WorldId;
  stageNodeId?: string;
  /** 可選：直接指定單波小隊敵人（向下相容） */
  customEnemies?: Array<Omit<EnemyState, 'stage'>>;
  /** 可選：指定多波次敵人編制（例：每關 3 波向右推進連戰） */
  customWaves?: Array<Array<Omit<EnemyState, 'stage'>>>;
  /** 可選：從怪獸圖鑑傳入的外觀資訊 */
  enemyAppearances?: Array<{ id: string; name: string; image: string }>;
}

/** 依敵人階級、行動步數與是否狂暴決定下一回合意圖（供玩家提早應對） */
export function computeEnemyIntent(enemy: EnemyState): EnemyIntent {
  const step = enemy.actionStep ?? 0;
  let kind: EnemyIntentKind;

  if (enemy.enraged) {
    // 狂暴 Boss：狂暴猛擊 → 普攻 → 狂暴猛擊
    kind = step % 2 === 0 ? 'enrage_strike' : 'attack';
  } else if (enemy.stage === 'stage3_boss') {
    // 魔王循環：普攻 → 蓄力重擊 → 強化護盾
    const cycle: EnemyIntentKind[] = ['attack', 'heavy_attack', 'fortify'];
    kind = cycle[step % cycle.length];
  } else if (enemy.stage === 'stage2_elite') {
    // 菁英循環：普攻 → 蓄力重擊 → 強化護盾
    const cycle: EnemyIntentKind[] = ['attack', 'heavy_attack', 'fortify'];
    kind = cycle[step % cycle.length];
  } else {
    // 小兵循環：普攻 → 普攻 → 蓄力重擊
    const cycle: EnemyIntentKind[] = ['attack', 'attack', 'heavy_attack'];
    kind = cycle[step % cycle.length];
  }

  const rawDamage = Math.round(enemy.atk * INTENT_MULTIPLIER[kind]);
  const shieldGain = kind === 'fortify' ? 1 : 0;

  const label =
    kind === 'enrage_strike'
      ? `💢 狂暴猛擊 ${rawDamage}`
      : kind === 'heavy_attack'
        ? `🔥 蓄力重擊 ${rawDamage}`
        : kind === 'fortify'
          ? `🛡️ 舉盾撞擊 ${rawDamage}`
          : `⚔️ 準備攻擊 ${rawDamage}`;

  return { kind, rawDamage, shieldGain, label };
}

/** 建立一場新的回合制勇者戰鬥狀態 */
export function createBattleState(
  stage: StageType,
  heroStats: HeroStats,
  questions: GeneratedQuestion[],
  options: BattleInitOptions = {},
): BattleState {
  if (questions.length === 0) {
    throw new Error('戰鬥至少需要 1 道題目');
  }

  const rawWaves =
    options.customWaves && options.customWaves.length > 0
      ? options.customWaves
      : [options.customEnemies ?? STAGE_SQUAD_PRESET[stage]];

  const waves: EnemyState[][] = rawWaves.map((waveList, waveIdx) =>
    waveList.map((preset, idx) => {
      const appearance = waveIdx === 0 ? options.enemyAppearances?.[idx] : undefined;
      return {
        ...preset,
        id: appearance?.id ?? preset.id,
        name: appearance?.name ?? preset.name,
        image: appearance?.image ?? preset.image,
        level: preset.level ?? 1,
        stage,
        actionStep: 0,
        enraged: false,
      };
    }),
  );

  const enemies = waves[0];
  const firstEnemy = enemies[0];

  return {
    stage,
    worldId: options.worldId,
    stageNodeId: options.stageNodeId,
    status: 'ongoing',
    turnNumber: 1,
    turnPhase: 'player',
    heroHp: heroStats.maxHp,
    heroMaxHp: heroStats.maxHp,
    heroAtk: heroStats.atk,
    heroDef: heroStats.def,
    heroCritBonus: heroStats.critBonus,
    heroDodgeChance: heroStats.dodgeChance,
    heroSp: 0,
    heroGuarding: false,
    enemyCounterBoost: false,
    enemyStunned: false,
    enemyIntent: computeEnemyIntent(firstEnemy),
    combo: 0,
    maxCombo: 0,
    hintsRemaining: options.hints ?? 2,
    potionsRemaining: options.potions ?? 2,
    smallPotionsRemaining: options.smallPotions ?? options.potions ?? 2,
    largePotionsRemaining: options.largePotions ?? 1,
    eliminatedOptions: [],
    revealedTileCount: 0,
    enemy: firstEnemy,
    enemies,
    activeEnemyIndex: 0,
    waves,
    currentWaveIndex: 0,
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
 * 玩家回合：提交英文例句答案並執行戰術指令（猛攻 / 防禦反擊 / 究極奧義）
 * - 答對：執行指令並結算敵方護盾／HP；若敵人仍存活則切換至怪獸回合 (turnPhase = 'enemy')
 * - 答錯：攻擊落空、連擊歸零、護盾未破時重置，且敵人獲得趁隙加成並立即進入怪獸回合
 */
export function submitAnswer(
  state: BattleState,
  submitted: string | string[],
  rng: () => number = Math.random,
  action: BattleAction = 'attack',
): BattleState {
  if (state.status !== 'ongoing' || state.turnPhase !== 'player') return state;

  const currentQuestion = state.questions[state.currentQuestionIndex];
  const correct = isAnswerCorrect(currentQuestion, submitted);
  const effectiveAction: BattleAction = action === 'ultimate' && state.heroSp < MAX_HERO_SP ? 'attack' : action;

  if (correct) {
    const nextCombo = state.combo + 1;
    const nextMaxCombo = Math.max(state.maxCombo, nextCombo);
    const isUltimate = effectiveAction === 'ultimate';
    const isGuard = effectiveAction === 'guard';
    const spGained = isUltimate ? 0 : isGuard ? 25 : 35;
    const nextSp = isUltimate ? 0 : Math.min(MAX_HERO_SP, state.heroSp + spGained);

    // 護盾處理：一般指令先扣 1 層盾；究極奧義一次擊碎最多 2 層盾並穿透傷害 + 暈眩
    if (!isUltimate && state.enemy.shield > 0) {
      const nextShield = state.enemy.shield - 1;
      const shieldBroken = nextShield === 0;
      const updatedEnemy: EnemyState = { ...state.enemy, shield: nextShield };
      const updatedEnemies = state.enemies.map((e, idx) => (idx === state.activeEnemyIndex ? updatedEnemy : e));
      const nextIndex = advanceQuestionIndex(state.currentQuestionIndex, state.questions.length);

      return {
        ...state,
        turnPhase: 'enemy',
        heroSp: nextSp,
        heroGuarding: isGuard,
        enemyCounterBoost: false,
        combo: nextCombo,
        maxCombo: nextMaxCombo,
        correctCount: state.correctCount + 1,
        currentQuestionIndex: nextIndex,
        eliminatedOptions: [],
        revealedTileCount: 0,
        enemy: updatedEnemy,
        enemies: updatedEnemies,
        lastEvent: {
          type: shieldBroken ? 'shield_broken' : 'shield_hit',
          damageDealt: 0,
          damageTaken: 0,
          healedHp: 0,
          shieldBroken,
          spGained,
        },
      };
    }

    const baseHit = computeDamage({
      atk: state.heroAtk,
      questionKind: currentQuestion.kind,
      combo: state.combo,
      critBonus: state.heroCritBonus,
      rng,
    });

    let shieldBroken = false;
    let remainingShield = state.enemy.shield;
    let actionMult = 1.0;

    if (isUltimate) {
      if (remainingShield > 0) {
        remainingShield = Math.max(0, remainingShield - 2);
        shieldBroken = remainingShield === 0;
        actionMult = 1.35; // 破盾穿透傷害
      } else {
        actionMult = 1.85; // 全額究極奧義傷害
      }
    } else if (isGuard) {
      actionMult = 0.6; // 防禦姿態反擊
    }

    const damage = Math.max(1, Math.round(baseHit.damage * actionMult));
    const nextEnemyHp = Math.max(0, state.enemy.hp - damage);
    const enemyDefeated = nextEnemyHp === 0;

    // 魔王半血狂暴判定
    const shouldEnrage =
      !enemyDefeated &&
      state.enemy.stage === 'stage3_boss' &&
      !state.enemy.enraged &&
      nextEnemyHp <= Math.floor(state.enemy.maxHp * 0.5);

    const updatedEnemy: EnemyState = {
      ...state.enemy,
      hp: nextEnemyHp,
      shield: remainingShield,
      enraged: state.enemy.enraged || shouldEnrage,
    };
    const updatedEnemies = state.enemies.map((e, idx) => (idx === state.activeEnemyIndex ? updatedEnemy : e));

    const hasNextEnemy = enemyDefeated && state.activeEnemyIndex + 1 < updatedEnemies.length;
    const waveCleared = enemyDefeated && !hasNextEnemy;
    const hasNextWave = waveCleared && state.currentWaveIndex + 1 < state.waves.length;
    const nextActiveIdx = hasNextEnemy ? state.activeEnemyIndex + 1 : state.activeEnemyIndex;
    const nextTargetEnemy = updatedEnemies[nextActiveIdx];
    const victory = waveCleared && !hasNextWave;

    const updatedWaves = state.waves.map((w, idx) => (idx === state.currentWaveIndex ? updatedEnemies : w));

    const nextIndex = victory
      ? state.currentQuestionIndex
      : advanceQuestionIndex(state.currentQuestionIndex, state.questions.length);

    // 清完當前波且還有下一波 → 進入波間整備 (wave_clear)；擊敗單怪換下隻給予喘息；未擊敗則進入怪獸回合
    const nextTurnPhase = victory
      ? 'player'
      : hasNextWave
        ? 'wave_clear'
        : hasNextEnemy
          ? 'player'
          : 'enemy';
    const nextIntent = hasNextEnemy
      ? computeEnemyIntent(nextTargetEnemy)
      : shouldEnrage
        ? computeEnemyIntent(updatedEnemy)
        : state.enemyIntent;

    const eventType = hasNextWave
      ? 'wave_cleared'
      : isUltimate
        ? 'ultimate'
        : isGuard
          ? 'guard_counter'
          : baseHit.isCrit
            ? 'crit'
            : 'hit';

    return {
      ...state,
      status: victory ? 'victory' : 'ongoing',
      turnPhase: nextTurnPhase,
      turnNumber: hasNextEnemy ? state.turnNumber + 1 : state.turnNumber,
      heroSp: nextSp,
      heroGuarding: hasNextEnemy || hasNextWave ? false : isGuard,
      enemyCounterBoost: false,
      enemyStunned: hasNextEnemy || hasNextWave ? false : isUltimate,
      enemyIntent: nextIntent,
      combo: nextCombo,
      maxCombo: nextMaxCombo,
      correctCount: state.correctCount + 1,
      currentQuestionIndex: nextIndex,
      eliminatedOptions: [],
      revealedTileCount: 0,
      enemy: nextTargetEnemy,
      enemies: updatedEnemies,
      waves: updatedWaves,
      activeEnemyIndex: nextActiveIdx,
      lastEvent: {
        type: eventType,
        damageDealt: damage,
        damageTaken: 0,
        healedHp: 0,
        shieldBroken,
        enemyDefeated,
        enemyStunned: !enemyDefeated && isUltimate,
        spGained,
      },
    };
  }

  // 答錯：連擊歸零，護盾未破時重置，不啟用防禦姿態，並將怪獸切入趁隙反擊的怪獸回合
  const restoredShield = state.enemy.shield > 0 ? state.enemy.maxShield : 0;
  const updatedEnemy: EnemyState = { ...state.enemy, shield: restoredShield };
  const updatedEnemies = state.enemies.map((e, idx) => (idx === state.activeEnemyIndex ? updatedEnemy : e));

  return {
    ...state,
    turnPhase: 'enemy',
    heroGuarding: false,
    enemyCounterBoost: true,
    combo: 0,
    wrongCount: state.wrongCount + 1,
    enemy: updatedEnemy,
    enemies: updatedEnemies,
    lastEvent: {
      type: 'miss',
      damageDealt: 0,
      damageTaken: 0,
      healedHp: 0,
      shieldBroken: false,
    },
  };
}

/**
 * 怪獸回合：怪獸依預告意圖主動發動攻擊、蓄力重擊或強化護盾
 * - 若怪獸被究極奧義暈眩，則跳過本次行動並恢復為玩家回合
 */
export function resolveEnemyTurn(state: BattleState, rng: () => number = Math.random): BattleState {
  if (state.status !== 'ongoing' || state.turnPhase !== 'enemy') return state;

  // 暈眩狀態：直接跳過怪獸攻擊
  if (state.enemyStunned) {
    const nextEnemy: EnemyState = {
      ...state.enemy,
      actionStep: (state.enemy.actionStep ?? 0) + 1,
    };
    const updatedEnemies = state.enemies.map((e, idx) => (idx === state.activeEnemyIndex ? nextEnemy : e));

    return {
      ...state,
      turnPhase: 'player',
      turnNumber: state.turnNumber + 1,
      heroGuarding: false,
      enemyCounterBoost: false,
      enemyStunned: false,
      enemy: nextEnemy,
      enemies: updatedEnemies,
      enemyIntent: computeEnemyIntent(nextEnemy),
      lastEvent: {
        type: 'enemy_stunned',
        damageDealt: 0,
        damageTaken: 0,
        healedHp: 0,
        shieldBroken: false,
      },
    };
  }

  const intent = state.enemyIntent;
  const baseMult = INTENT_MULTIPLIER[intent.kind];
  const counterMult = state.enemyCounterBoost ? 1.25 : 1.0;

  const incoming = computeIncomingDamage({
    enemyAtk: state.enemy.atk,
    heroDef: state.heroDef,
    dodgeChance: state.heroDodgeChance,
    multiplier: baseMult * counterMult,
    guarding: state.heroGuarding,
    rng,
  });

  const nextHeroHp = Math.max(0, state.heroHp - incoming.damage);
  const defeat = nextHeroHp === 0;

  // 強化護盾招式：恢復 1 層護盾（至少可疊到 1 層）
  const nextShieldCap = Math.max(1, state.enemy.maxShield);
  const nextShield =
    intent.shieldGain > 0 ? Math.min(nextShieldCap, state.enemy.shield + intent.shieldGain) : state.enemy.shield;

  const nextEnemy: EnemyState = {
    ...state.enemy,
    shield: nextShield,
    maxShield: intent.shieldGain > 0 ? Math.max(state.enemy.maxShield, nextShieldCap) : state.enemy.maxShield,
    actionStep: (state.enemy.actionStep ?? 0) + 1,
  };
  const updatedEnemies = state.enemies.map((e, idx) => (idx === state.activeEnemyIndex ? nextEnemy : e));

  const eventType = incoming.dodged
    ? 'dodged'
    : incoming.blocked
      ? 'enemy_blocked'
      : intent.kind === 'heavy_attack' || intent.kind === 'enrage_strike'
        ? 'enemy_heavy'
        : intent.kind === 'fortify'
          ? 'enemy_fortify'
          : 'enemy_attack';

  return {
    ...state,
    status: defeat ? 'defeat' : 'ongoing',
    turnPhase: 'player',
    turnNumber: state.turnNumber + 1,
    heroHp: nextHeroHp,
    heroGuarding: false,
    enemyCounterBoost: false,
    enemy: nextEnemy,
    enemies: updatedEnemies,
    enemyIntent: computeEnemyIntent(nextEnemy),
    lastEvent: {
      type: eventType,
      damageDealt: 0,
      damageTaken: incoming.damage,
      healedHp: 0,
      shieldBroken: false,
      blocked: incoming.blocked,
    },
  };
}

/** 開始向右推進到下一波（觸發勇者奔跑與場景橫向捲動演出） */
export function startAdvanceWave(state: BattleState): BattleState {
  if (state.status !== 'ongoing' || state.turnPhase !== 'wave_clear') return state;
  if (state.currentWaveIndex + 1 >= state.waves.length) return state;

  return {
    ...state,
    turnPhase: 'advancing',
    heroGuarding: false,
    enemyCounterBoost: false,
    enemyStunned: false,
  };
}

/** 完成向右推進，載入下一波怪獸並切回玩家回合 */
export function completeAdvanceWave(state: BattleState): BattleState {
  if (state.status !== 'ongoing' || state.turnPhase !== 'advancing') return state;
  const nextWaveIdx = state.currentWaveIndex + 1;
  const nextWaveEnemies = state.waves[nextWaveIdx];
  if (!nextWaveEnemies || nextWaveEnemies.length === 0) return state;

  const firstEnemy = nextWaveEnemies[0];

  return {
    ...state,
    turnPhase: 'player',
    turnNumber: state.turnNumber + 1,
    currentWaveIndex: nextWaveIdx,
    enemies: nextWaveEnemies,
    enemy: firstEnemy,
    activeEnemyIndex: 0,
    enemyIntent: computeEnemyIntent(firstEnemy),
    heroGuarding: false,
    enemyCounterBoost: false,
    enemyStunned: false,
    lastEvent: {
      type: 'wave_advanced',
      damageDealt: 0,
      damageTaken: 0,
      healedHp: 0,
      shieldBroken: false,
    },
  };
}

/** 主動技能：提示卷軸（不消耗我方回合） */
export function applyHintSkill(state: BattleState): BattleState {
  if (state.status !== 'ongoing' || state.turnPhase !== 'player' || state.hintsRemaining <= 0) return state;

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

/** 主動技能：治癒藥水（+40% Max HP，保留相容舊版測試） */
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

/** 主動技能：小紅藥水 (+30% Max HP) / 大治癒藥水 (+60% Max HP)，玩家回合與波間整備皆可使用且不消耗回合 */
export function applyPotionByKind(state: BattleState, kind: 'small_potion' | 'large_potion'): BattleState {
  if (state.status !== 'ongoing' || (state.turnPhase !== 'player' && state.turnPhase !== 'wave_clear')) return state;
  if (kind === 'small_potion' && state.smallPotionsRemaining <= 0) return state;
  if (kind === 'large_potion' && state.largePotionsRemaining <= 0) return state;

  const ratio = kind === 'small_potion' ? 0.3 : 0.6;
  const healAmount = Math.round(state.heroMaxHp * ratio);
  const nextHp = Math.min(state.heroMaxHp, state.heroHp + healAmount);

  return {
    ...state,
    smallPotionsRemaining: kind === 'small_potion' ? state.smallPotionsRemaining - 1 : state.smallPotionsRemaining,
    largePotionsRemaining: kind === 'large_potion' ? state.largePotionsRemaining - 1 : state.largePotionsRemaining,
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
