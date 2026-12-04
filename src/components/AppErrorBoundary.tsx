import React from 'react';
import { reportError } from '../lib/monitoring';

interface State {
    failed: boolean;
}

/**
 * 整個網站的最後一道防線：畫面程式出錯時，不要整片空白，
 * 而是顯示一個能重新整理的畫面，並把錯誤回報給 Sentry（有設定的話）。
 */
export class AppErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
    state: State = { failed: false };

    static getDerivedStateFromError(): State {
        return { failed: true };
    }

    componentDidCatch(error: Error, info: React.ErrorInfo) {
        console.error('畫面發生錯誤:', error, info.componentStack);
        reportError(error, { boundary: 'app' });
    }

    render() {
        if (!this.state.failed) return this.props.children;
        return (
            <div role="alert" className="min-h-screen flex items-center justify-center p-6" style={{ background: 'var(--bg-sky, #e8f4fc)' }}>
                <div className="clay-card max-w-sm w-full p-6 text-center rounded-card space-y-4">
                    <div className="text-5xl" aria-hidden>🛠️</div>
                    <h1 className="font-heading text-xl text-ink">糟糕，畫面出了點問題</h1>
                    <p className="font-body text-sm text-ink-soft">已經記錄下來了。重新整理通常就會好；如果一直出現，請告訴爸爸媽媽。</p>
                    <div className="flex gap-3">
                        <button type="button" onClick={() => window.location.assign('/')} className="flex-1 clay-btn-secondary py-3 font-heading cursor-pointer rounded-control">
                            回到首頁
                        </button>
                        <button type="button" onClick={() => window.location.reload()} className="flex-1 clay-btn py-3 font-heading cursor-pointer rounded-control">
                            重新整理
                        </button>
                    </div>
                </div>
            </div>
        );
    }
}
