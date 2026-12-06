import type { GeneratedQuestion, SentenceItem, StageType } from './types';

/** 常見英文虛詞與代名詞，抽生字時優先略過以取得實詞 */
const STOP_WORDS = new Set([
  'a', 'an', 'the', 'is', 'am', 'are', 'was', 'were', 'be', 'been', 'being',
  'i', 'you', 'he', 'she', 'it', 'we', 'they', 'me', 'him', 'her', 'us', 'them',
  'my', 'your', 'his', 'its', 'our', 'their', 'this', 'that', 'these', 'those',
  'in', 'on', 'at', 'to', 'of', 'for', 'from', 'with', 'by', 'as', 'into',
  'and', 'or', 'but', 'so', 'if', 'do', 'does', 'did', 'can', 'could', 'will', 'would',
  'have', 'has', 'had', 'not', 'no', 'yes', 'there', 'here', 'what', 'who', 'where',
]);

/** 當例句庫字數不足時補齊四選一的備用基礎實詞 */
const FALLBACK_VOCAB_POOL = [
  'apple', 'book', 'cat', 'dog', 'school', 'teacher', 'happy', 'run',
  'water', 'friend', 'music', 'park', 'bread', 'train', 'star', 'flower',
];

/** 當例句庫少於 4 句時，聽英選中的備用中文翻譯干擾項 */
const FALLBACK_ZH_DISTRACTORS = [
  '今天天氣真好。',
  '我喜歡在公園裡跑步。',
  '這是一本有趣的書。',
  '我們每天一起去上學。',
];

/** 清理英文單字標點並保留純文字 */
export function tokenizeSentence(en: string): string[] {
  return en
    .trim()
    .split(/\s+/)
    .map((token) => token.replace(/^[^A-Za-z0-9'-]+|[^A-Za-z0-9'-]+$/g, ''))
    .filter((token) => token.length > 0);
}

/** 從英文例句自動抽取實詞（若全為短虛詞則退回所有單字） */
export function extractContentWords(en: string): string[] {
  const tokens = tokenizeSentence(en);
  const content = tokens.filter((word) => {
    const lower = word.toLowerCase();
    return lower.length >= 3 && !STOP_WORDS.has(lower);
  });
  return content.length > 0 ? content : tokens;
}

/** 依關卡階段與例句清單生成對應題組 */
export function generateStageQuestions(
  stage: StageType,
  sentences: SentenceItem[],
  rng: () => number = Math.random,
): GeneratedQuestion[] {
  if (sentences.length === 0) {
    throw new Error('至少需要一句例句才能生成關卡題目');
  }

  const allContentWords = collectAllContentWords(sentences);

  return sentences.map((sentence, idx) => {
    if (stage === 'stage1_monster') {
      return buildVocabChoiceQuestion(sentence, idx, allContentWords, rng);
    }
    if (stage === 'stage2_elite') {
      return idx % 2 === 0
        ? buildClozeQuestion(sentence, idx, allContentWords, rng)
        : buildScrambleQuestion(sentence, idx, rng);
    }
    // stage3_boss：混合例句重組＋聽英選中
    return idx % 2 === 0
      ? buildScrambleQuestion(sentence, idx, rng)
      : buildListenZhQuestion(sentence, idx, sentences, rng);
  });
}

/** Stage 1：生字 4 選 1（從例句自動抽實詞） */
export function buildVocabChoiceQuestion(
  sentence: SentenceItem,
  index: number,
  wordPool: string[],
  rng: () => number = Math.random,
): GeneratedQuestion {
  const candidates = extractContentWords(sentence.en);
  const target = candidates[Math.floor(rng() * candidates.length)] ?? candidates[0] ?? 'word';
  const options = pickFourOptions(target, wordPool, FALLBACK_VOCAB_POOL, rng);

  return {
    id: `${sentence.id}-vocab-${index}`,
    sentenceId: sentence.id,
    kind: 'vocab_choice',
    prompt: `請選出句子中的關鍵單字：「${sentence.zh}」`,
    zhHint: sentence.zh,
    speechText: target,
    options,
    answer: target,
    targetWord: target,
  };
}

/** Stage 2-A：關鍵字克漏字 */
export function buildClozeQuestion(
  sentence: SentenceItem,
  index: number,
  wordPool: string[],
  rng: () => number = Math.random,
): GeneratedQuestion {
  const candidates = extractContentWords(sentence.en);
  const target = candidates[Math.floor(rng() * candidates.length)] ?? candidates[0] ?? 'word';
  const escaped = target.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const masked = sentence.en.replace(new RegExp(`\\b${escaped}\\b`), '_____');
  const options = pickFourOptions(target, wordPool, FALLBACK_VOCAB_POOL, rng);

  return {
    id: `${sentence.id}-cloze-${index}`,
    sentenceId: sentence.id,
    kind: 'cloze',
    prompt: masked,
    zhHint: sentence.zh,
    speechText: sentence.en,
    options,
    answer: target,
    targetWord: target,
  };
}

/** Stage 2-B / Stage 3-A：單字積木例句重組 */
export function buildScrambleQuestion(
  sentence: SentenceItem,
  index: number,
  rng: () => number = Math.random,
): GeneratedQuestion {
  const tokens = tokenizeSentence(sentence.en);
  const tiles = shuffleArray(tokens, rng);

  // 若單字數大於 1 且剛好洗成原順序，交換前兩個確保有重組挑戰性
  if (tiles.length > 1 && tiles.every((t, i) => t === tokens[i])) {
    [tiles[0], tiles[1]] = [tiles[1], tiles[0]];
  }

  return {
    id: `${sentence.id}-scramble-${index}`,
    sentenceId: sentence.id,
    kind: 'scramble',
    prompt: '請依序排列單字積木，拼出完整英文例句',
    zhHint: sentence.zh,
    speechText: sentence.en,
    tiles,
    answer: tokens,
  };
}

/** Stage 3-B：聽英選中 */
export function buildListenZhQuestion(
  sentence: SentenceItem,
  index: number,
  allSentences: SentenceItem[],
  rng: () => number = Math.random,
): GeneratedQuestion {
  const zhPool = allSentences.map((s) => s.zh);
  const options = pickFourOptions(sentence.zh, zhPool, FALLBACK_ZH_DISTRACTORS, rng);

  return {
    id: `${sentence.id}-listen-${index}`,
    sentenceId: sentence.id,
    kind: 'listen_zh',
    prompt: '聆聽英文例句，選出正確的中文意思',
    zhHint: sentence.en,
    speechText: sentence.en,
    options,
    answer: sentence.zh,
  };
}

function collectAllContentWords(sentences: SentenceItem[]): string[] {
  const seen = new Set<string>();
  const list: string[] = [];
  for (const s of sentences) {
    for (const w of extractContentWords(s.en)) {
      const key = w.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        list.push(w);
      }
    }
  }
  return list;
}

function pickFourOptions(
  correct: string,
  primaryPool: string[],
  fallbackPool: string[],
  rng: () => number,
): string[] {
  const seen = new Set<string>([correct.toLowerCase()]);
  const distractors: string[] = [];

  const merged = shuffleArray([...primaryPool, ...fallbackPool], rng);
  for (const item of merged) {
    const key = item.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    distractors.push(item);
    if (distractors.length === 3) break;
  }

  return shuffleArray([correct, ...distractors], rng);
}

function shuffleArray<T>(items: T[], rng: () => number): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}
