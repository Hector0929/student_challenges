import React from 'react';
import { RefreshCw } from 'lucide-react';
import { useAppUpdate } from '../hooks/useAppUpdate';

/** 有新版本時，畫面最下面出現一條「重新整理」的提示 */
export const UpdateBanner: React.FC<{ enabled?: boolean }> = ({ enabled }) => {
    const hasUpdate = useAppUpdate(enabled);
    if (!hasUpdate) return null;

    return (
        <div
            role="status"
            className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[10000] flex items-center gap-3 px-4 py-3 rounded-2xl bg-surface border-2 border-line shadow-soft font-heading text-sm text-ink"
        >
            <span>🎉 有新版本了</span>
            <button
                type="button"
                onClick={() => window.location.reload()}
                className="clay-btn py-2 px-3 text-sm flex items-center gap-1.5"
            >
                <RefreshCw size={14} />
                重新整理
            </button>
        </div>
    );
};
