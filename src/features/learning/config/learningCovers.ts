import type { LearningItem } from '../types/learning';

/**
 * 學習項目的縮圖（800×500，16:10，和遊戲封面同比例），放在 public/games/covers/learning/。
 * - 截圖（.jpg）：畫面本身有特色的遊戲，由 scripts/capture-game-covers.mjs 產生
 * - 插畫（.svg）：白底題目頁的單元，由 scripts/generate-learning-covers.mjs 畫
 * 新增學習項目時，在其中一個清單加上 id 並重跑對應的腳本；沒有縮圖的項目會退回顯示 icon。
 */
const SCREENSHOT_IDS = ['othello'];
const ILLUSTRATED_IDS = [
    'word_quest',
    'idiom',
    'english_harbour',
    'sentence',
    'akila',
    'subtraction',
    'multiplication',
    'division',
    'fractions',
    'factors_multiples',
    'perimeter',
    'area',
    'volume',
    'linear_equation',
    'polynomials',
    'concept_chinese',
    'concept_english',
    'concept_math',
    'concept_science',
    'concept_social',
    'concept_review',
];

const COVERS: Record<string, string> = Object.fromEntries([
    ...SCREENSHOT_IDS.map((id) => [id, `/games/covers/learning/${id}.jpg`]),
    ...ILLUSTRATED_IDS.map((id) => [id, `/games/covers/learning/${id}.svg`]),
]);

export const getLearningCover = (item: Pick<LearningItem, 'id'>): string | undefined => COVERS[item.id];
