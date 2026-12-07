import type { GeneratedQuestion, SentenceItem, StageType } from './types';

/** 當例句庫字數不足時補齊干擾積木的備用單字池 */
const FALLBACK_DISTRACTOR_WORDS = [
  'always', 'never', 'quickly', 'under', 'blue', 'small', 'music', 'water',
];

/** 清理英文單字標點並保留純文字 */
export function tokenizeSentence(en: string): string[] {
  return en
    .trim()
    .split(/\s+/)
    .map((token) => token.replace(/^[^A-Za-z0-9'-]+|[^A-Za-z0-9'-]+$/g, ''))
    .filter((token) => token.length > 0);
}

/**
 * 保留匯出供既有工具使用：從英文例句抽取單字
 */
export function extractContentWords(en: string): string[] {
  return tokenizeSentence(en);
}

/**
 * 依關卡階段與例句清單生成「全例句排列組合」題組：
 * - Stage 1 小怪：純淨例句積木重組（0 個干擾詞）
 * - Stage 2 菁英：例句積木重組（+1 個干擾詞，考驗辨識）
 * - Stage 3 週魔王：例句積木重組（+2 個干擾詞，搭配 2 層護盾）
 */
export function generateStageQuestions(
  stage: StageType,
  sentences: SentenceItem[],
  rng: () => number = Math.random,
): GeneratedQuestion[] {
  if (sentences.length === 0) {
    throw new Error('至少需要一句例句才能生成關卡題目');
  }

  const allWords = collectAllWords(sentences);
  const distractorCount = stage === 'stage1_monster' ? 0 : stage === 'stage2_elite' ? 1 : 2;
  // 每場戰鬥都重新洗牌例句順序，避免每次都從第一句開始重複問同一題
  const shuffledSentences = shuffleArray(sentences, rng);

  return shuffledSentences.map((sentence, idx) =>
    buildScrambleQuestion(sentence, idx, rng, distractorCount, allWords),
  );
}

/** 建立單字積木例句重組題（可選附加干擾單字積木） */
export function buildScrambleQuestion(
  sentence: SentenceItem,
  index: number,
  rng: () => number = Math.random,
  distractorCount = 0,
  wordPool: string[] = [],
): GeneratedQuestion {
  const tokens = tokenizeSentence(sentence.en);
  const distractors = distractorCount > 0
    ? pickDistractorWords(tokens, wordPool, distractorCount, rng)
    : [];

  const tiles = shuffleArray([...tokens, ...distractors], rng);

  // 若無干擾詞且剛好洗成原順序，交換前兩個確保有重組挑戰性
  if (distractors.length === 0 && tiles.length > 1 && tiles.every((t, i) => t === tokens[i])) {
    [tiles[0], tiles[1]] = [tiles[1], tiles[0]];
  }
  // 若有干擾詞且前 N 個剛好等於原句，再重洗一次或交換首尾
  if (distractors.length > 0 && tokens.every((t, i) => tiles[i] === t) && tiles.length > tokens.length) {
    const lastIdx = tiles.length - 1;
    [tiles[0], tiles[lastIdx]] = [tiles[lastIdx], tiles[0]];
  }

  return {
    id: `${sentence.id}-scramble-${index}`,
    sentenceId: sentence.id,
    kind: 'scramble',
    prompt:
      distractorCount > 0
        ? `選出正確的 ${tokens.length} 個單字並排成完整例句（含 ${distractorCount} 個干擾詞）`
        : '依序排列單字積木，拼出完整英文例句',
    zhHint: sentence.zh,
    speechText: sentence.en,
    tiles,
    answer: tokens,
  };
}

function collectAllWords(sentences: SentenceItem[]): string[] {
  const seen = new Set<string>();
  const list: string[] = [];
  for (const s of sentences) {
    for (const w of tokenizeSentence(s.en)) {
      const key = w.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        list.push(w);
      }
    }
  }
  return list;
}

function pickDistractorWords(
  answerTokens: string[],
  primaryPool: string[],
  count: number,
  rng: () => number,
): string[] {
  const used = new Set(answerTokens.map((w) => w.toLowerCase()));
  const merged = shuffleArray([...primaryPool, ...FALLBACK_DISTRACTOR_WORDS], rng);
  const picked: string[] = [];

  for (const word of merged) {
    const key = word.toLowerCase();
    if (used.has(key)) continue;
    used.add(key);
    picked.push(word);
    if (picked.length >= count) break;
  }

  return picked;
}

function shuffleArray<T>(items: T[], rng: () => number): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}
