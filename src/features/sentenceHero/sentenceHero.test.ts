import { describe, expect, it } from 'vitest';
import {
  applyHeroExp,
  buildSaveLoadMessage,
  buildSaveWriteMessage,
  computeComboMultiplier,
  computeCritChance,
  computeDamage,
  computeHeroAtk,
  computeMaxHp,
  createBattleState,
  createDefaultSentenceHeroSave,
  expToNextLevel,
  extractContentWords,
  generateStageQuestions,
  getHeroStats,
  normalizeSentenceHeroSave,
  SENTENCE_HERO_GAME_ID,
  submitAnswer,
  useHealSkill,
  useHintSkill,
  type SentenceItem,
} from './index';

const SAMPLE_SENTENCES: SentenceItem[] = [
  { id: 's1', en: 'The happy dog runs in the park.', zh: '快樂的狗在公園裡跑步。' },
  { id: 's2', en: 'My teacher reads a yellow book.', zh: '我的老師正在讀一本黃色的書。' },
  { id: 's3', en: 'We eat fresh apples at school.', zh: '我們在學校吃新鮮的蘋果。' },
  { id: 's4', en: 'She plays music with her friend.', zh: '她和她的朋友一起玩音樂。' },
];

/** 產生固定序列的假亂數產生器 */
function makeSeqRng(values: number[]): () => number {
  let i = 0;
  return () => {
    const v = values[i % values.length];
    i += 1;
    return v;
  };
}

describe('SentenceHero RPG 數值公式', () => {
  it('計算升級經驗值 50 + (Lv - 1) * 30，Lv.99 回傳 0', () => {
    expect(expToNextLevel(1)).toBe(50);
    expect(expToNextLevel(2)).toBe(80);
    expect(expToNextLevel(10)).toBe(320);
    expect(expToNextLevel(99)).toBe(0);
  });

  it('計算 Max HP 與各武器 ATK 加成', () => {
    expect(computeMaxHp(1)).toBe(100);
    expect(computeMaxHp(5)).toBe(160);

    expect(computeHeroAtk(1, 'wooden_sword')).toBe(18);
    expect(computeHeroAtk(1, 'bronze_sword')).toBe(26);
    expect(computeHeroAtk(1, 'star_wand')).toBe(36);
    expect(computeHeroAtk(1, 'legendary_sword')).toBe(50);
    expect(computeHeroAtk(4, 'bronze_sword')).toBe(18 + 3 * 4 + 8);
  });

  it('計算爆擊率 10% + min(25%, combo * 5%) 與連擊加成 1 + min(0.5, combo * 0.1)', () => {
    expect(computeCritChance(0)).toBeCloseTo(0.10);
    expect(computeCritChance(3)).toBeCloseTo(0.25);
    expect(computeCritChance(10)).toBeCloseTo(0.35);

    expect(computeComboMultiplier(0)).toBeCloseTo(1.0);
    expect(computeComboMultiplier(2)).toBeCloseTo(1.2);
    expect(computeComboMultiplier(8)).toBeCloseTo(1.5);
  });

  it('計算不同題型倍率與爆擊 1.5x 傷害', () => {
    const noCrit = () => 0.99;
    const forceCrit = () => 0.01;

    expect(computeDamage({ atk: 20, questionKind: 'vocab_choice', combo: 0, rng: noCrit })).toEqual({
      damage: 20,
      isCrit: false,
    });
    expect(computeDamage({ atk: 20, questionKind: 'cloze', combo: 0, rng: noCrit })).toEqual({
      damage: 24,
      isCrit: false,
    });
    expect(computeDamage({ atk: 20, questionKind: 'scramble', combo: 0, rng: noCrit })).toEqual({
      damage: 30,
      isCrit: false,
    });
    expect(computeDamage({ atk: 20, questionKind: 'scramble', combo: 5, rng: forceCrit })).toEqual({
      damage: Math.round(20 * 1.5 * 1.5 * 1.5),
      isCrit: true,
    });
  });

  it('支援連續升級與 Lv.99 滿級上限', () => {
    const base = createDefaultSentenceHeroSave('2026-12-06T00:00:00.000Z');
    // Lv.1 升 2 需 50，Lv.2 升 3 需 80 -> 給 140 EXP 應升至 Lv.3 餘 10
    const res = applyHeroExp(base, 140);
    expect(res.leveledUp).toBe(true);
    expect(res.levelsGained).toBe(2);
    expect(res.nextSave.level).toBe(3);
    expect(res.nextSave.exp).toBe(10);

    const capped = applyHeroExp({ ...base, level: 98, exp: 0 }, 99999);
    expect(capped.nextSave.level).toBe(99);
    expect(capped.nextSave.exp).toBe(0);
  });
});

describe('SentenceHero 存檔結構與 game_saves 相容性', () => {
  it('可正規化不完整存檔並產生 QUESTMON_SAVE_LOAD / WRITE 訊息', () => {
    const normalized = normalizeSentenceHeroSave({
      level: 4,
      exp: 25,
      weaponId: 'star_wand',
      clearedWeeks: ['week-1', 'week-1'],
    });

    expect(normalized.gameId).toBe(SENTENCE_HERO_GAME_ID);
    expect(normalized.level).toBe(4);
    expect(normalized.weaponId).toBe('star_wand');
    expect(normalized.unlockedWeapons).toContain('star_wand');
    expect(normalized.clearedWeeks).toEqual(['week-1']);

    const stats = getHeroStats(normalized);
    expect(stats.maxHp).toBe(145);
    expect(stats.atk).toBe(18 + 3 * 4 + 18);

    expect(buildSaveLoadMessage('req-1')).toEqual({
      type: 'QUESTMON_SAVE_LOAD',
      reqId: 'req-1',
      gameId: 'sentence_hero',
    });
    expect(buildSaveWriteMessage(normalized)).toEqual({
      type: 'QUESTMON_SAVE_WRITE',
      gameId: 'sentence_hero',
      data: normalized,
    });
  });
});

describe('三段式關卡與出題生成器', () => {
  it('從例句自動抽取實詞並略過常見虛詞', () => {
    const words = extractContentWords('The happy dog runs in the park.');
    expect(words).toEqual(['happy', 'dog', 'runs', 'park']);
  });

  it('Stage 1 生成生字 4 選 1，且包含唯一正確答案與 4 個不重複選項', () => {
    const rng = makeSeqRng([0.1, 0.4, 0.7, 0.2]);
    const qs = generateStageQuestions('stage1_monster', SAMPLE_SENTENCES, rng);
    expect(qs).toHaveLength(4);
    for (const q of qs) {
      expect(q.kind).toBe('vocab_choice');
      expect(q.options).toHaveLength(4);
      expect(new Set(q.options).size).toBe(4);
      expect(q.options).toContain(q.answer);
    }
  });

  it('Stage 2 生成關鍵字克漏字與單字積木重組', () => {
    const rng = makeSeqRng([0.2, 0.6, 0.3, 0.8]);
    const qs = generateStageQuestions('stage2_elite', SAMPLE_SENTENCES, rng);
    expect(qs[0].kind).toBe('cloze');
    expect(qs[0].prompt).toContain('_____');
    expect(qs[0].options).toContain(qs[0].answer);

    expect(qs[1].kind).toBe('scramble');
    expect(Array.isArray(qs[1].answer)).toBe(true);
    expect(qs[1].tiles?.length).toBe((qs[1].answer as string[]).length);
    expect(qs[1].tiles).not.toEqual(qs[1].answer);
  });

  it('Stage 3 生成混合例句重組與聽英選中', () => {
    const rng = makeSeqRng([0.3, 0.5, 0.9, 0.1]);
    const qs = generateStageQuestions('stage3_boss', SAMPLE_SENTENCES, rng);
    expect(qs[0].kind).toBe('scramble');
    expect(qs[1].kind).toBe('listen_zh');
    expect(qs[1].options).toHaveLength(4);
    expect(qs[1].options).toContain(qs[1].answer);
  });
});

describe('戰鬥引擎：護盾破防與主動技能', () => {
  it('Stage 1 答對造成傷害並可擊敗敵人', () => {
    const qs = generateStageQuestions('stage1_monster', SAMPLE_SENTENCES, makeSeqRng([0.2, 0.5]));
    const hero = getHeroStats({ ...createDefaultSentenceHeroSave(), level: 5, weaponId: 'legendary_sword' });
    let state = createBattleState('stage1_monster', hero, qs);

    while (state.status === 'ongoing') {
      const q = state.questions[state.currentQuestionIndex];
      state = submitAnswer(state, q.answer, () => 0.99);
    }

    expect(state.status).toBe('victory');
    expect(state.enemy.hp).toBe(0);
    expect(state.correctCount).toBeGreaterThan(0);
  });

  it('Stage 3 週魔王具 2 層護盾，答錯重置護盾，需連續答對 2 題破盾後才傷血', () => {
    const qs = generateStageQuestions('stage3_boss', SAMPLE_SENTENCES, makeSeqRng([0.2, 0.6]));
    const hero = getHeroStats(createDefaultSentenceHeroSave());
    let state = createBattleState('stage3_boss', hero, qs);

    expect(state.enemy.shield).toBe(2);

    // 第 1 題答對：護盾 2 -> 1，HP 不扣
    state = submitAnswer(state, state.questions[0].answer, () => 0.99);
    expect(state.enemy.shield).toBe(1);
    expect(state.enemy.hp).toBe(state.enemy.maxHp);
    expect(state.lastEvent?.type).toBe('shield_hit');

    // 中途答錯：護盾重置回 2，連擊歸零，勇者扣血
    state = submitAnswer(state, '錯誤答案', () => 0.99);
    expect(state.enemy.shield).toBe(2);
    expect(state.combo).toBe(0);
    expect(state.heroHp).toBe(hero.maxHp - state.enemy.atk);

    // 連續答對 2 題破盾
    state = submitAnswer(state, state.questions[state.currentQuestionIndex].answer, () => 0.99);
    expect(state.enemy.shield).toBe(1);
    state = submitAnswer(state, state.questions[state.currentQuestionIndex].answer, () => 0.99);
    expect(state.enemy.shield).toBe(0);
    expect(state.lastEvent?.type).toBe('shield_broken');

    // 破盾後第 3 題才真正扣減魔王 HP
    state = submitAnswer(state, state.questions[state.currentQuestionIndex].answer, () => 0.99);
    expect(state.enemy.hp).toBeLessThan(state.enemy.maxHp);
  });

  it('主動技能：提示卷軸可排除 2 個錯誤選項或揭示重組單字，治癒藥水恢復 40% Max HP', () => {
    const qs = generateStageQuestions('stage2_elite', SAMPLE_SENTENCES, makeSeqRng([0.1, 0.5]));
    const hero = getHeroStats(createDefaultSentenceHeroSave()); // Max HP = 100
    let state = createBattleState('stage2_elite', hero, qs);

    // 克漏字題使用提示卷軸：排除 2 個錯誤選項
    state = useHintSkill(state);
    expect(state.hintsRemaining).toBe(1);
    expect(state.eliminatedOptions).toHaveLength(2);
    expect(state.eliminatedOptions).not.toContain(state.questions[0].answer);

    // 故意答錯扣血後使用治癒藥水
    state = submitAnswer(state, 'wrong_word');
    const hpAfterHit = state.heroHp;
    expect(hpAfterHit).toBe(80);

    // 使用一次藥水恢復 40% Max HP (40)，但不超過 100
    state = useHealSkill(state);
    expect(state.potionsRemaining).toBe(1);
    expect(state.heroHp).toBe(100);
    expect(state.lastEvent?.healedHp).toBe(20);
  });
});
