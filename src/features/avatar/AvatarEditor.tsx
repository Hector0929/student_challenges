import React, { useMemo, useState } from 'react';
import { Dices } from 'lucide-react';
import { ClayDialog } from '../../components/ClayDialog';
import { useSaveAvatar } from './useSaveAvatar';
import {
    AVATAR_CATEGORIES,
    DEFAULT_AVATAR,
    isSelected,
    normalizeAvatar,
    randomAvatar,
    renderAvatarSvg,
    withPart,
    type AvatarConfig,
} from './avatarParts';

interface AvatarEditorProps {
    isOpen: boolean;
    onClose: () => void;
    /** 要捏臉的人（孩子自己，或家長在「管理孩子」選的孩子） */
    profile: { id: string; name: string; avatar_config?: unknown };
}

const Svg: React.FC<{ config: AvatarConfig; className?: string }> = ({ config, className = '' }) => {
    const html = useMemo(() => renderAvatarSvg(config), [config]);
    return <span className={`block overflow-hidden ${className}`} aria-hidden="true" dangerouslySetInnerHTML={{ __html: html }} />;
};

export const AvatarEditor: React.FC<AvatarEditorProps> = ({ isOpen, onClose, profile }) => {
    const [config, setConfig] = useState<AvatarConfig>(() => normalizeAvatar(profile.avatar_config) ?? DEFAULT_AVATAR);
    const [tab, setTab] = useState<(typeof AVATAR_CATEGORIES)[number]['key']>('face');
    const save = useSaveAvatar();
    const cat = AVATAR_CATEGORIES.find((c) => c.key === tab) ?? AVATAR_CATEGORIES[0];

    const handleSave = () =>
        save.mutate({ profileId: profile.id, config }, { onSuccess: onClose });

    return (
        <ClayDialog
            isOpen={isOpen}
            onClose={onClose}
            title={`${profile.name} 的造型`}
            footer={
                <div className="grid gap-2">
                    {save.isError && (
                        <p role="alert" className="font-body text-sm text-danger-dark">
                            存檔失敗。如果是第一次使用，請家長先在 Supabase SQL Editor 執行 supabase/add_avatar_config.sql。
                        </p>
                    )}
                    <div className="flex gap-3">
                        <button type="button" onClick={onClose} className="clay-btn clay-btn-secondary flex-1 py-3">取消</button>
                        <button type="button" onClick={handleSave} disabled={save.isPending} className="clay-btn flex-1 py-3">
                            {save.isPending ? '儲存中…' : '完成'}
                        </button>
                    </div>
                </div>
            }
        >
            <div className="grid gap-4 sm:grid-cols-[200px_minmax(0,1fr)] sm:items-start">
                <div className="flex flex-col items-center gap-3 sm:sticky sm:top-0">
                    <Svg config={config} className="w-40 h-40 sm:w-48 sm:h-48 rounded-full border-[3px] border-line shadow-soft" />
                    <button
                        type="button"
                        onClick={() => setConfig(randomAvatar())}
                        className="flex items-center gap-1.5 px-4 py-2 rounded-control border-2 border-line bg-white font-heading text-sm text-ink cursor-pointer hover:bg-surface"
                    >
                        <Dices size={16} /> 隨機
                    </button>
                </div>

                <div className="grid gap-3 min-w-0">
                    <div role="tablist" aria-label="部件分類" className="flex flex-wrap gap-1.5">
                        {AVATAR_CATEGORIES.map((c) => (
                            <button
                                key={c.key}
                                type="button"
                                role="tab"
                                aria-selected={c.key === tab}
                                onClick={() => setTab(c.key)}
                                className={`px-3 py-1.5 rounded-full border-2 font-heading text-sm cursor-pointer transition-colors ${c.key === tab ? 'bg-accent border-accent text-white' : 'bg-white border-line text-ink-soft hover:bg-surface'}`}
                            >
                                {c.label}
                            </button>
                        ))}
                    </div>

                    {cat.color && (
                        <div className="flex flex-wrap items-center gap-2" role="group" aria-label={cat.color.label}>
                            <span className="font-heading text-sm text-ink-soft mr-1">{cat.color.label}</span>
                            {cat.color.swatches.map((hex, i) => {
                                const key = cat.color!.key;
                                const on = config[key] === i;
                                return (
                                    <button
                                        key={hex}
                                        type="button"
                                        aria-label={`${cat.color!.label} ${i + 1}`}
                                        aria-pressed={on}
                                        onClick={() => setConfig({ ...config, [key]: i })}
                                        className={`w-8 h-8 rounded-full border-2 border-line cursor-pointer ${on ? 'ring-2 ring-offset-2 ring-ink' : ''}`}
                                        style={{ backgroundColor: hex }}
                                    />
                                );
                            })}
                        </div>
                    )}

                    <div role="tabpanel" aria-label={cat.label} className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                        {cat.parts.map((part) => {
                            const on = isSelected(config, cat.key, part.id);
                            return (
                                <button
                                    key={part.id}
                                    type="button"
                                    aria-pressed={on}
                                    onClick={() => setConfig(withPart(config, cat.key, part.id))}
                                    className={`flex flex-col items-center gap-1 p-1 pb-1.5 rounded-2xl border-2 bg-white cursor-pointer transition-colors ${on ? 'border-primary bg-green-50' : 'border-line hover:bg-surface'}`}
                                >
                                    <Svg config={withPart(config, cat.key, part.id)} className="w-full aspect-square rounded-xl" />
                                    <span className={`font-body text-xs font-bold ${on ? 'text-primary-dark' : 'text-ink-soft'}`}>{part.name}</span>
                                </button>
                            );
                        })}
                    </div>
                </div>
            </div>
        </ClayDialog>
    );
};
