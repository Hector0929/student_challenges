import React from 'react';
import { LEARNING_ITEMS } from '../features/learning/config/learningItems';
import { getLearningEmbeddedContent } from '../features/learning/components/reactLearningRegistry';

/**
 * 只在 dev 使用：/__cover?id=<learningItemId> 單獨渲染一個 React 學習模組（不需登入），
 * 給 scripts/capture-game-covers.mjs 截縮圖用。HTML 學習遊戲直接截 /games/*.html，不經過這裡。
 */
export const LearningCoverPreview: React.FC = () => {
    const id = new URLSearchParams(window.location.search).get('id') ?? '';
    const item = LEARNING_ITEMS.find((i) => i.id === id);
    const content = item ? getLearningEmbeddedContent(item, '') : null;

    return (
        <div className="w-screen h-screen overflow-hidden bg-white">
            {content ?? <p className="p-6 font-body text-ink-soft">找不到 React 學習項目：{id || '（沒有 id）'}</p>}
        </div>
    );
};
