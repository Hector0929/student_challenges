/**
 * 商店街裡的「裝扮小舖」：一次看完所有能用星幣買的頭像部件和家具。
 * 頭像部件直接畫在孩子自己的頭像上當預覽；買完要去「換造型」或「我的房間」使用。
 */
import React, { useMemo, useState } from 'react';
import { Check, Crown, Lock, Shirt, Sofa, Star } from 'lucide-react';
import { formatStars } from '../../lib/formatStars';
import { DEFAULT_AVATAR, normalizeAvatar, renderAvatarSvg, type AvatarConfig } from '../avatar/avatarParts';
import { FurnitureThumb } from '../room/roomArt';
import { BOSS_REWARDS, COSMETICS, type BossReward, type Cosmetic } from './cosmetics';
import { buyErrorMessage, useBuyCosmetics } from './useBuyCosmetics';
import { useOwnedCosmetics } from './useOwnedCosmetics';

interface CosmeticsShopProps {
    profile: { id: string; avatar_config?: unknown; owned_cosmetics?: unknown };
    starBalance: number;
}

const AvatarPreview: React.FC<{ base: AvatarConfig; item: Cosmetic | BossReward }> = ({ base, item }) => {
    const html = useMemo(() => renderAvatarSvg({ ...base, [item.slot]: item.partId }, { crop: item.slot === 'outfit' ? 'full' : 'portrait' }), [base, item]);
    return <span className="block w-full h-full overflow-hidden rounded-xl" aria-hidden="true" dangerouslySetInnerHTML={{ __html: html }} />;
};

export const CosmeticsShop: React.FC<CosmeticsShopProps> = ({ profile, starBalance }) => {
    const [owned, addOwned] = useOwnedCosmetics(profile);
    const buy = useBuyCosmetics();
    const [buyingId, setBuyingId] = useState<string | null>(null);
    const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
    const base = useMemo(() => normalizeAvatar(profile.avatar_config) ?? DEFAULT_AVATAR, [profile.avatar_config]);

    const handleBuy = (item: Cosmetic) => {
        setBuyingId(item.id);
        setMessage(null);
        buy.mutate(
            { profileId: profile.id, itemIds: [item.id] },
            {
                onSuccess: (r) => {
                    addOwned(r.owned);
                    setMessage({ ok: true, text: `🎉 買到${item.name}了！${item.slot === 'furniture' ? '去「我的房間」把它擺出來吧。' : '去「換造型」穿上它吧。'}` });
                },
                onError: (e) => setMessage({ ok: false, text: buyErrorMessage(e) }),
                onSettled: () => setBuyingId(null),
            },
        );
    };

    const sections: { title: string; icon: React.ReactNode; items: Cosmetic[] }[] = [
        { title: '頭像裝扮', icon: <Shirt size={18} />, items: COSMETICS.filter((c) => c.slot !== 'furniture') },
        { title: '房間家具', icon: <Sofa size={18} />, items: COSMETICS.filter((c) => c.slot === 'furniture') },
    ];

    return (
        <div className="grid gap-4">
            {message && (
                <div role="status" className={`px-3 py-2 rounded-xl border-2 text-sm font-heading ${message.ok ? 'bg-white border-emerald-200 text-emerald-800' : 'bg-red-50 border-red-200 text-danger-dark'}`}>
                    {message.text}
                </div>
            )}
            {sections.map((sec) => (
                <section key={sec.title} className="clay-card p-4 sm:p-5" style={{ borderRadius: '20px' }} aria-label={sec.title}>
                    <h3 className="flex items-center gap-2 font-heading text-lg font-bold text-ink mb-3">
                        {sec.icon}
                        {sec.title}
                    </h3>
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                        {sec.items.map((item) => {
                            const have = owned.has(item.id);
                            const affordable = starBalance >= item.price;
                            return (
                                <div key={item.id} className={`relative flex flex-col p-2.5 rounded-2xl border-2 bg-white ${have ? 'border-emerald-300' : 'border-amber-200'}`}>
                                    <div className="w-full aspect-square mb-2 rounded-xl bg-amber-50/60 border-2 border-amber-100 flex items-center justify-center overflow-hidden">
                                        {item.slot === 'furniture' ? (
                                            <span className="block w-4/5 h-4/5">
                                                <FurnitureThumb id={item.partId} />
                                            </span>
                                        ) : (
                                            <AvatarPreview base={base} item={item} />
                                        )}
                                    </div>
                                    <h4 className="font-heading text-sm font-bold text-center text-ink mb-2">{item.name}</h4>
                                    {have ? (
                                        <span className="mt-auto flex items-center justify-center gap-1 w-full py-2 rounded-xl text-xs font-heading font-bold bg-emerald-50 text-emerald-700 border-2 border-emerald-200">
                                            <Check size={14} /> 已擁有
                                        </span>
                                    ) : (
                                        <button
                                            type="button"
                                            onClick={() => handleBuy(item)}
                                            disabled={!affordable || buy.isPending}
                                            aria-label={`用 ${item.price} 星幣買${item.name}`}
                                            className={`mt-auto flex items-center justify-center gap-1 w-full py-2 rounded-xl text-xs font-heading font-bold border-b-2 transition-all ${affordable ? 'bg-emerald-500 text-white border-emerald-700 hover:brightness-110 active:scale-95' : 'bg-gray-200 text-gray-500 border-gray-300 cursor-not-allowed'}`}
                                        >
                                            <Star size={12} className={affordable ? 'text-yellow-200' : 'text-gray-400'} fill="currentColor" aria-hidden="true" />
                                            {buyingId === item.id ? '購買中…' : affordable ? formatStars(item.price) : `${formatStars(item.price)}・星幣不足`}
                                        </button>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                </section>
            ))}
            <section className="clay-card p-4 sm:p-5" style={{ borderRadius: '20px' }} aria-label="魔王寶物">
                <h3 className="flex items-center gap-2 font-heading text-lg font-bold text-ink mb-1">
                    <Crown size={18} />
                    魔王寶物
                </h3>
                <p className="font-body text-xs text-ink-soft mb-3">買不到！在「怪獸單字闖關」用騎士以上打倒魔王才拿得到。</p>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                    {BOSS_REWARDS.map((r) => {
                        const have = owned.has(r.id);
                        return (
                            <div key={r.id} className={`flex flex-col p-2.5 rounded-2xl border-2 bg-white ${have ? 'border-emerald-300' : 'border-violet-200'}`}>
                                <div className={`w-full aspect-square mb-2 rounded-xl border-2 flex items-center justify-center overflow-hidden ${have ? 'bg-amber-50/60 border-amber-100' : 'bg-violet-50 border-violet-100'}`}>
                                    {r.slot === 'furniture' ? (
                                        <span className={`block w-4/5 h-4/5 ${have ? '' : 'opacity-60'}`}>
                                            <FurnitureThumb id={r.partId} />
                                        </span>
                                    ) : (
                                        <span className={`block w-full h-full ${have ? '' : 'opacity-60'}`}>
                                            <AvatarPreview base={base} item={r} />
                                        </span>
                                    )}
                                </div>
                                <h4 className="font-heading text-sm font-bold text-center text-ink mb-2">{r.name}</h4>
                                {have ? (
                                    <span className="mt-auto flex items-center justify-center gap-1 w-full py-2 rounded-xl text-xs font-heading font-bold bg-emerald-50 text-emerald-700 border-2 border-emerald-200">
                                        <Check size={14} /> 已獲得
                                    </span>
                                ) : (
                                    <span className="mt-auto flex items-center justify-center gap-1 w-full py-2 px-1 rounded-xl text-[11px] font-heading font-bold text-center bg-violet-50 text-violet-800 border-2 border-violet-200">
                                        <Lock size={12} className="shrink-0" aria-hidden="true" /> 打倒{r.bossName}
                                    </span>
                                )}
                            </div>
                        );
                    })}
                </div>
            </section>
        </div>
    );
};
