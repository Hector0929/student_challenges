import React from 'react';
import type { LearningItem } from '../types/learning';
import { getLearningItemDisplayName } from '../utils/learningAdapters';
import { getLearningCover } from '../config/learningCovers';

const LEARNING_COLORS: Record<string, { bg: string; border: string; text: string }> = {
    teal: { bg: 'var(--pastel-teal-bg)', border: 'var(--pastel-teal-border)', text: 'var(--pastel-teal-text)' },
    indigo: { bg: 'var(--pastel-indigo-bg)', border: 'var(--pastel-indigo-border)', text: 'var(--pastel-indigo-text)' },
    pink: { bg: 'var(--pastel-pink-bg)', border: 'var(--pastel-pink-border)', text: 'var(--pastel-pink-text)' },
    blue: { bg: 'var(--pastel-blue-bg)', border: 'var(--pastel-blue-border)', text: 'var(--pastel-blue-text)' },
    purple: { bg: 'var(--pastel-purple-bg)', border: 'var(--pastel-purple-border)', text: 'var(--pastel-purple-text)' },
    green: { bg: 'var(--pastel-green-bg)', border: 'var(--pastel-green-border)', text: 'var(--pastel-green-text)' },
    orange: { bg: 'var(--pastel-orange-bg)', border: 'var(--pastel-orange-border)', text: 'var(--pastel-orange-text)' },
    rose: { bg: 'var(--pastel-pink-bg)', border: 'var(--pastel-pink-border)', text: 'var(--pastel-pink-text)' },
    cyan: { bg: 'var(--pastel-cyan-bg)', border: 'var(--pastel-cyan-border)', text: 'var(--pastel-cyan-text)' },
    yellow: { bg: '#FEF3C7', border: '#FCD34D', text: '#92400E' },
    sky: { bg: '#E0F2FE', border: '#7DD3FC', text: '#0369A1' },
    emerald: { bg: '#D1FAE5', border: '#6EE7B7', text: '#065F46' },
    violet: { bg: '#EDE9FE', border: '#C4B5FD', text: '#5B21B6' },
};

const getItemColors = (item: LearningItem) => LEARNING_COLORS[item.accentColorToken ?? 'blue'] || LEARNING_COLORS.blue;

interface LearningItemCardProps {
    item: LearningItem;
    onSelect: (item: LearningItem) => void;
    /** 取代說明文字的一句話（例如推薦原因），以強調色顯示 */
    note?: string;
    className?: string;
}

/** 封面卡：縮圖 + 名稱 + 一句說明，和遊戲時間的遊戲卡同一個樣式 */
export const LearningItemCard: React.FC<LearningItemCardProps> = ({ item, onSelect, note, className = '' }) => {
    const cover = getLearningCover(item);
    const colors = getItemColors(item);

    return (
        <button
            type="button"
            onClick={() => onSelect(item)}
            className={`group flex flex-col justify-start text-left rounded-control overflow-hidden border-2 border-line bg-white cursor-pointer transition hover:-translate-y-0.5 hover:shadow-soft-hover focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-primary ${className}`}
        >
            <div className="relative aspect-[16/10] overflow-hidden" style={{ backgroundColor: colors.bg }}>
                {cover ? (
                    <img
                        src={cover}
                        alt=""
                        loading="lazy"
                        className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                ) : (
                    // 還沒有縮圖的項目：用主題色底 + 大 icon
                    <div className="w-full h-full flex items-center justify-center text-5xl" aria-hidden="true">
                        {item.icon}
                    </div>
                )}
            </div>
            <div className="p-2.5">
                <p className="font-heading font-bold text-sm text-ink truncate">
                    <span aria-hidden="true">{item.icon} </span>
                    {getLearningItemDisplayName(item)}
                </p>
                {note ? (
                    <p className="font-body text-xs mt-0.5 text-primary-dark line-clamp-2">{note}</p>
                ) : (
                    <p className="font-body text-xs text-ink-soft mt-0.5 line-clamp-2 min-h-[2rem]">{item.description}</p>
                )}
            </div>
        </button>
    );
};
