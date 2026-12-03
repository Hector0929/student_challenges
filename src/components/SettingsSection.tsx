import React from 'react';
import { ChevronRight } from 'lucide-react';

interface SettingsSectionProps {
    id: string;
    icon: React.ReactNode;
    title: string;
    /** 收起來時也看得到的一行摘要 */
    summary?: React.ReactNode;
    open: boolean;
    onToggle: () => void;
    /** 這一區有還沒儲存的變更 */
    dirty?: boolean;
    children: React.ReactNode;
}

/** 家長設定頁的一個可收合區塊 */
export const SettingsSection: React.FC<SettingsSectionProps> = ({ id, icon, title, summary, open, onToggle, dirty, children }) => (
    <section className="border-b-2 border-dashed border-gray-300 last:border-b-0">
        <h3 className="m-0">
            <button
                type="button"
                onClick={onToggle}
                aria-expanded={open}
                aria-controls={`settings-section-${id}`}
                className="w-full flex items-center gap-3 py-4 text-left cursor-pointer rounded-xl hover:bg-black/[0.03] transition-colors"
            >
                <ChevronRight
                    size={18}
                    className={`shrink-0 text-ink-soft transition-transform duration-200 ${open ? 'rotate-90' : ''}`}
                    aria-hidden
                />
                <span className="shrink-0 flex items-center">{icon}</span>
                <span className="min-w-0 flex-1 flex flex-col sm:flex-row sm:items-center sm:gap-3">
                    <span className="font-heading text-lg text-ink flex items-center gap-2">
                        {title}
                        {dirty && (
                            <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-700 text-xs font-heading font-bold">
                                未儲存
                            </span>
                        )}
                    </span>
                    {summary && (
                        <span className="text-xs sm:text-sm text-ink-soft truncate sm:ml-auto sm:max-w-[55%]">{summary}</span>
                    )}
                </span>
            </button>
        </h3>
        {open && (
            <div id={`settings-section-${id}`} className="pb-6 pl-1 sm:pl-8">
                {children}
            </div>
        )}
    </section>
);
