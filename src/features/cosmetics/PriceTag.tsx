import React from 'react';
import { Lock, Star } from 'lucide-react';
import { formatStars } from '../../lib/formatStars';

/** 還沒買的部件角落的小標籤：鎖頭＋價格 */
export const PriceTag: React.FC<{ price: number; className?: string }> = ({ price, className = '' }) => (
    <span className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-amber-100 border border-amber-300 text-[10px] font-bold text-amber-800 leading-none ${className}`}>
        <Lock size={9} aria-hidden="true" />
        <Star size={9} className="text-yellow-500" fill="currentColor" aria-hidden="true" />
        {formatStars(price)}
    </span>
);

/** 魔王寶物角落的小標籤 */
export const BossTag: React.FC<{ className?: string }> = ({ className = '' }) => (
    <span className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-violet-100 border border-violet-300 text-[10px] font-bold text-violet-800 leading-none ${className}`}>
        <Lock size={9} aria-hidden="true" />
        魔王
    </span>
);
