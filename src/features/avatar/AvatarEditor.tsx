import React, { useMemo, useState } from 'react';
import { Dices, Star } from 'lucide-react';
import { ClayDialog } from '../../components/ClayDialog';
import { formatStars } from '../../lib/formatStars';
import { bossRewardById, buyBlock, cosmeticById, cosmeticId, isHiddenNow, isLocked, lockedRewardsInAvatar, totalPrice, unownedInAvatar, type CosmeticSlot } from '../cosmetics/cosmetics';
import { BossTag, PriceTag } from '../cosmetics/PriceTag';
import { buyErrorMessage, useBuyCosmetics } from '../cosmetics/useBuyCosmetics';
import { useCosmeticsRules } from '../cosmetics/useCosmeticsRules';
import { useOwnedCosmetics } from '../cosmetics/useOwnedCosmetics';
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
    profile: { id: string; name: string; avatar_config?: unknown; owned_cosmetics?: unknown };
}

const Svg: React.FC<{ config: AvatarConfig; className?: string; crop?: 'full' | 'portrait' }> = ({ config, className = '', crop = 'full' }) => {
    const html = useMemo(() => renderAvatarSvg(config, { crop }), [config, crop]);
    return <span className={`block overflow-hidden ${className}`} aria-hidden="true" dangerouslySetInnerHTML={{ __html: html }} />;
};

/** 這幾類要看全身才看得出差別，其他（臉、頭髮、頭飾…）縮圖放大頭部 */
const FULL_BODY_TABS = new Set<string>(['outfit', 'bg']);

export const AvatarEditor: React.FC<AvatarEditorProps> = ({ isOpen, onClose, profile }) => {
    const [config, setConfig] = useState<AvatarConfig>(() => normalizeAvatar(profile.avatar_config) ?? DEFAULT_AVATAR);
    const [tab, setTab] = useState<(typeof AVATAR_CATEGORIES)[number]['key']>('face');
    const save = useSaveAvatar();
    const buy = useBuyCosmetics();
    const [owned, addOwned] = useOwnedCosmetics(profile);
    const { rules, loading: rulesLoading } = useCosmeticsRules(profile.id);
    const cat = AVATAR_CATEGORIES.find((c) => c.key === tab) ?? AVATAR_CATEGORIES[0];

    /** 正在試穿、還沒買的東西 */
    const trying = unownedInAvatar(config, owned);
    const cost = totalPrice(trying);
    /** 還沒打倒魔王就先試穿的寶物：可以看，但不能存 */
    const bossLocked = lockedRewardsInAvatar(config, owned);
    /** 買不了的原因（商店關了、超過每週上限、星幣不夠） */
    const block = rulesLoading ? null : buyBlock(rules, cost);

    const handleSave = () => {
        if (bossLocked.length) return;
        if (!trying.length) return save.mutate({ profileId: profile.id, config }, { onSuccess: onClose });
        buy.mutate(
            { profileId: profile.id, itemIds: trying.map((c) => c.id) },
            {
                onSuccess: (r) => {
                    addOwned(r.owned);
                    save.mutate({ profileId: profile.id, config }, { onSuccess: onClose });
                },
            },
        );
    };
    const busy = save.isPending || buy.isPending;

    return (
        <ClayDialog
            isOpen={isOpen}
            onClose={onClose}
            title={`${profile.name} 的造型`}
            footer={
                <div className="grid gap-2">
                    {bossLocked.length > 0 && (
                        <p className="px-3 py-2 rounded-2xl border-2 border-violet-300 bg-violet-50 font-body text-sm text-violet-900">
                            {bossLocked.map((r) => `打倒「${r.bossName}」才能拿到${r.name}`).join('；')}。先換掉它才能存檔喔！
                        </p>
                    )}
                    {trying.length > 0 && (
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 px-3 py-2 rounded-2xl border-2 border-amber-300 bg-amber-50 font-body text-sm text-amber-900">
                            <span>
                                試穿中：<b>{trying.map((c) => c.name).join('、')}</b>
                            </span>
                            <span className="ml-auto inline-flex items-center gap-1 font-heading">
                                <Star size={14} className="text-yellow-500" fill="currentColor" aria-hidden="true" />
                                {formatStars(cost)}
                                <span className="font-body text-xs text-amber-700">（你有 {formatStars(rules.balance)}）</span>
                            </span>
                            {block && <span className="w-full text-xs text-danger-dark">{block.message}換掉試穿的東西就能存檔。</span>}
                        </div>
                    )}
                    {buy.isError && (
                        <p role="alert" className="font-body text-sm text-danger-dark">
                            {buyErrorMessage(buy.error)}
                        </p>
                    )}
                    {save.isError && (
                        <p role="alert" className="font-body text-sm text-danger-dark">
                            存檔失敗。如果是第一次使用，請家長先在 Supabase SQL Editor 執行 supabase/add_avatar_config.sql。
                        </p>
                    )}
                    <div className="flex gap-3">
                        <button type="button" onClick={onClose} className="clay-btn clay-btn-secondary flex-1 py-3">取消</button>
                        <button type="button" onClick={handleSave} disabled={busy || bossLocked.length > 0 || (trying.length > 0 && (!!block || rulesLoading))} className="clay-btn flex-1 py-3">
                            {buy.isPending ? '購買中…' : save.isPending ? '儲存中…' : trying.length ? `買下並完成（${formatStars(cost)} 星幣）` : '完成'}
                        </button>
                    </div>
                </div>
            }
        >
            <div className="grid gap-4 sm:grid-cols-[200px_minmax(0,1fr)] sm:items-start">
                <div className="flex flex-col items-center gap-3 sm:sticky sm:top-0">
                    <Svg config={config} className="w-40 h-40 sm:w-48 sm:h-48 rounded-3xl border-[3px] border-line shadow-soft" />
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
                        {cat.parts.filter((part) => isSelected(config, cat.key, part.id) || !isHiddenNow(cat.key as CosmeticSlot, part, owned)).map((part) => {
                            const on = isSelected(config, cat.key, part.id);
                            const locked = isLocked(cat.key as CosmeticSlot, part, owned);
                            const price = locked ? cosmeticById(cosmeticId(cat.key as CosmeticSlot, part.id))?.price : undefined;
                            const reward = locked ? bossRewardById(cosmeticId(cat.key as CosmeticSlot, part.id)) : undefined;
                            return (
                                <button
                                    key={part.id}
                                    type="button"
                                    aria-pressed={on}
                                    onClick={() => setConfig(withPart(config, cat.key, part.id))}
                                    aria-label={price !== undefined ? `${part.name}（${price} 星幣，可以先試穿）` : reward ? `${part.name}（打倒${reward.bossName}才能拿到，可以先試穿）` : undefined}
                                    className={`relative flex flex-col items-center gap-1 p-1 pb-1.5 rounded-2xl border-2 bg-white cursor-pointer transition-colors ${on ? 'border-primary bg-green-50' : reward ? 'border-dashed border-violet-400 hover:bg-violet-50' : locked ? 'border-dashed border-amber-400 hover:bg-amber-50' : 'border-line hover:bg-surface'}`}
                                >
                                    <Svg config={withPart(config, cat.key, part.id)} crop={FULL_BODY_TABS.has(cat.key) ? 'full' : 'portrait'} className="w-full aspect-square rounded-xl" />
                                    <span className={`font-body text-xs font-bold ${on ? 'text-primary-dark' : 'text-ink-soft'}`}>{part.name}</span>
                                    {price !== undefined && <PriceTag price={price} className="absolute top-1.5 right-1.5" />}
                                    {reward && <BossTag className="absolute top-1.5 right-1.5" />}
                                </button>
                            );
                        })}
                    </div>
                </div>
            </div>
        </ClayDialog>
    );
};
