import React from 'react';

/** 服務條款／隱私權政策的版本；改了 public/legal/ 的內容就一起改 */
export const LEGAL_VERSION = '2026-12';

/** 頁尾的「服務條款 · 隱私權政策」連結 */
export const LegalLinks: React.FC<{ className?: string }> = ({ className = '' }) => (
    <p className={`text-center font-body text-xs text-ink-soft ${className}`}>
        <a href="/legal/terms.html" target="_blank" rel="noopener" className="hover:underline underline-offset-2">服務條款</a>
        <span className="mx-2" aria-hidden>·</span>
        <a href="/legal/privacy.html" target="_blank" rel="noopener" className="hover:underline underline-offset-2">隱私權政策</a>
    </p>
);
