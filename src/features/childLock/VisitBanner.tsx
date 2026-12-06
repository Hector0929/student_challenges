import React, { useEffect, useState } from 'react';
import { onVisitBlocked, VISIT_BLOCKED_MESSAGE } from '../../lib/visitMode';

/** 參觀別人的家時，畫面上方的提示 */
export const VisitBanner: React.FC<{ name: string; onLeave: () => void }> = ({ name, onLeave }) => (
    <div
        className="max-w-5xl mx-auto mb-4 flex flex-wrap items-center justify-between gap-2 px-4 py-3 rounded-card border-2 relative z-40"
        style={{ background: '#FFF7E0', borderColor: '#F2C94C' }}
        role="status"
    >
        <p className="font-body text-sm text-ink">
            <span className="text-lg mr-1">👀</span>
            你正在參觀 <b>{name}</b> 的家：可以到處看，但不能玩遊戲、買東西或交任務。
        </p>
        <button type="button" onClick={onLeave} className="clay-btn-secondary px-3 py-1.5 font-heading text-xs cursor-pointer" style={{ borderRadius: '10px' }}>
            回去選自己
        </button>
    </div>
);

/** 參觀時按到會改東西的按鈕：短暫跳出提示 */
export const VisitBlockedToast: React.FC = () => {
    const [shownAt, setShownAt] = useState<number | null>(null);

    useEffect(() => onVisitBlocked(() => setShownAt(Date.now())), []);
    useEffect(() => {
        if (shownAt === null) return;
        const timer = window.setTimeout(() => setShownAt(null), 2500);
        return () => window.clearTimeout(timer);
    }, [shownAt]);

    if (shownAt === null) return null;
    return (
        <div
            className="fixed left-1/2 -translate-x-1/2 bottom-6 px-5 py-3 rounded-full font-heading text-sm text-white shadow-soft animate-popup-in"
            style={{ background: 'rgba(40,40,60,0.9)', zIndex: 10000 }}
            role="alert"
        >
            👀 {VISIT_BLOCKED_MESSAGE}
        </div>
    );
};
