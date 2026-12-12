/**
 * 商店街裡的「裝扮小舖」：一次看完所有能用星幣買的頭像部件和家具。
 * 頭像部件直接畫在孩子自己的頭像上當預覽；買完要去「換造型」或「我的房間」使用。
 */
import React, { useMemo, useState } from 'react';
import { CalendarHeart, Check, Crown, Home, Lock, Shirt, Sofa, Star, Trees } from 'lucide-react';
import { formatStars } from '../../lib/formatStars';
import { DEFAULT_AVATAR, normalizeAvatar, renderAvatarSvg, type AvatarConfig } from '../avatar/avatarParts';
import { RoomSizeIcon } from '../room/roomArt';
import { FurnitureThumb3D as FurnitureThumb } from '../room/three/FurnitureThumb3D';
import { GRID } from '../room/roomModel';
import { CabinIcon, YardSizeIcon } from '../yard/yardArt';
import type { CabinRoof, CabinWall } from '../yard/yardModel';
import { BOSS_REWARDS, COSMETICS, SEASONS, buyBlock, currentSeason, isOnSale, nextSeason, roomSizeFromOwned, seasonById, seasonMonthsLabel, weeklyRemaining, yardSizeFromOwned, type BossReward, type Cosmetic } from './cosmetics';
import { useCosmeticsRules } from './useCosmeticsRules';
import { buyErrorMessage, useBuyCosmetics } from './useBuyCosmetics';
import { useOwnedCosmetics } from './useOwnedCosmetics';

interface CosmeticsShopProps {
    profile: { id: string; avatar_config?: unknown; owned_cosmetics?: unknown };
    starBalance: number;
}

const BLOCK_LABEL = { closed: '暫停販售', weekly: '本週額度不夠', stars: '星幣不足' } as const;
const NON_AVATAR = new Set<Cosmetic['slot']>(['furniture', 'room', 'cabinWall', 'cabinRoof', 'yard']);

const AvatarPreview: React.FC<{ base: AvatarConfig; item: Cosmetic | BossReward }> = ({ base, item }) => {
    const html = useMemo(() => renderAvatarSvg({ ...base, [item.slot]: item.partId }, { crop: item.slot === 'outfit' ? 'full' : 'portrait' }), [base, item]);
    return <span className="block w-full h-full overflow-hidden rounded-xl" aria-hidden="true" dangerouslySetInnerHTML={{ __html: html }} />;
};

export const CosmeticsShop: React.FC<CosmeticsShopProps> = ({ profile, starBalance }) => {
    const [owned, addOwned] = useOwnedCosmetics(profile);
    const buy = useBuyCosmetics();
    const [buyingId, setBuyingId] = useState<string | null>(null);
    const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
    const { rules } = useCosmeticsRules(profile.id);
    // 商店街已經有即時的餘額，用它比較準
    const shopRules = { ...rules, balance: starBalance };
    const left = weeklyRemaining(shopRules);
    const base = useMemo(() => normalizeAvatar(profile.avatar_config) ?? DEFAULT_AVATAR, [profile.avatar_config]);

    const handleBuy = (item: Cosmetic) => {
        setBuyingId(item.id);
        setMessage(null);
        buy.mutate(
            { profileId: profile.id, itemIds: [item.id] },
            {
                onSuccess: (r) => {
                    addOwned(r.owned);
                    const where =
                        item.slot === 'room'
                            ? '去「我的房間」看看變大的房間吧！'
                            : item.slot === 'furniture'
                              ? '去「我的房間」把它擺出來吧。'
                              : item.slot === 'yard'
                                ? '從「我的房間」出門，看看變大的院子吧！'
                                : item.slot === 'cabinWall' || item.slot === 'cabinRoof'
                                  ? '去院子按「佈置院子」換上吧！'
                                  : '去「換造型」穿上它吧。';
                    setMessage({ ok: true, text: `🎉 買到${item.name}了！${where}` });
                },
                onError: (e) => setMessage({ ok: false, text: buyErrorMessage(e) }),
                onSettled: () => setBuyingId(null),
            },
        );
    };

    const now = new Date();
    const season = currentSeason(now);
    const upcoming = nextSeason(now);
    // 季節商品：開賣中的檔期排最前面，其他照一年裡的順序
    const seasonOrder = (c: Cosmetic) => (c.season === season?.id ? -1 : SEASONS.findIndex((x) => x.id === c.season));
    const seasonal = COSMETICS.filter((c) => c.season).sort((a, b) => seasonOrder(a) - seasonOrder(b) || (a.slot === 'furniture' ? 1 : 0) - (b.slot === 'furniture' ? 1 : 0));
    const regular = COSMETICS.filter((c) => !c.season);
    const sections: { title: string; icon: React.ReactNode; items: Cosmetic[]; note?: React.ReactNode }[] = [
        {
            title: '季節限定',
            icon: <CalendarHeart size={18} />,
            items: seasonal,
            note: season ? (
                <>
                    {season.emoji} <b>{season.name}限定</b>開賣中！只賣到 {season.months[season.months.length - 1]} 月底，買了就永遠是你的。
                </>
            ) : (
                <>
                    現在沒有季節商品在賣。下一檔是 {upcoming.emoji} <b>{upcoming.name}</b>（{seasonMonthsLabel(upcoming)}）。
                </>
            ),
        },
        { title: '頭像裝扮', icon: <Shirt size={18} />, items: regular.filter((c) => !NON_AVATAR.has(c.slot)) },
        { title: '房間家具', icon: <Sofa size={18} />, items: regular.filter((c) => c.slot === 'furniture') },
        { title: '房間擴建', icon: <Home size={18} />, items: regular.filter((c) => c.slot === 'room') },
        {
            title: '小木屋與院子',
            icon: <Trees size={18} />,
            items: regular.filter((c) => c.slot === 'cabinWall' || c.slot === 'cabinRoof' || c.slot === 'yard'),
            note: <>小木屋的牆面、屋頂買了，在院子按「佈置院子」選小木屋就能換上；院子擴建會在四周多出新的空地。樹、石頭、花叢、池塘和更多小木屋，在院子的「佈置院子」裡買。</>,
        },
    ];

    return (
        <div className="grid gap-4">
            {!rules.open ? (
                <div role="note" className="px-3 py-2 rounded-xl border-2 border-sky-200 bg-sky-50 text-sm font-heading text-sky-900">
                    🔒 爸媽把裝扮小舖關起來了，現在只能看、不能買。魔王寶物還是可以靠打倒魔王拿到喔！
                </div>
            ) : rules.weeklyLimit != null ? (
                <div role="note" className="px-3 py-2 rounded-xl border-2 border-sky-200 bg-sky-50 text-sm font-heading text-sky-900">
                    📅 這週買裝扮還能花 <b>{formatStars(left)}</b> 星幣（每週最多 {formatStars(rules.weeklyLimit)}，星期一重新計算）
                </div>
            ) : null}
            {message && (
                <div role="status" className={`px-3 py-2 rounded-xl border-2 text-sm font-heading ${message.ok ? 'bg-white border-emerald-200 text-emerald-800' : 'bg-red-50 border-red-200 text-danger-dark'}`}>
                    {message.text}
                </div>
            )}
            {sections.map((sec) => (
                <section key={sec.title} className="clay-card p-4 sm:p-5" style={{ borderRadius: '20px' }} aria-label={sec.title}>
                    <h3 className={`flex items-center gap-2 font-heading text-lg font-bold text-ink ${sec.note ? 'mb-1' : 'mb-3'}`}>
                        {sec.icon}
                        {sec.title}
                    </h3>
                    {sec.note && <p className="font-body text-sm text-ink-soft mb-3">{sec.note}</p>}
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                        {sec.items.map((item) => {
                            const have = owned.has(item.id);
                            // 房間擴建要照順序：還沒擴建到前一級就先不能買
                            const roomNeeds = item.slot === 'room' ? Number(item.partId.replace('size', '')) - 1 : 0;
                            // 院子擴建一樣要照順序（24 → 28 → 32）
                            const yardNeeds = item.slot === 'yard' ? Number(item.partId.replace('size', '')) - 4 : 0;
                            const needsPrev = roomNeeds > roomSizeFromOwned(owned) || yardNeeds > yardSizeFromOwned(owned);
                            const prevLabel = roomNeeds ? `先擴建 ${roomNeeds}×${roomNeeds}` : `先擴建 ${yardNeeds}×${yardNeeds}`;
                            const block = buyBlock(shopRules, item.price);
                            const itemSeason = item.season ? seasonById(item.season) : null;
                            const offSeason = !isOnSale(item, now);
                            const affordable = !block && !needsPrev && !offSeason;
                            return (
                                <div key={item.id} className={`relative flex flex-col p-2.5 rounded-2xl border-2 bg-white ${have ? 'border-emerald-300' : offSeason ? 'border-gray-200' : 'border-amber-200'}`}>
                                    {itemSeason && (
                                        <span className={`absolute top-1.5 left-1.5 z-10 px-1.5 py-0.5 rounded-full text-[11px] font-heading font-bold border ${offSeason ? 'bg-gray-50 text-gray-500 border-gray-200' : 'bg-rose-50 text-rose-700 border-rose-200'}`}>
                                            {itemSeason.emoji} {itemSeason.name}
                                        </span>
                                    )}
                                    <div className={`w-full aspect-square mb-2 rounded-xl bg-amber-50/60 border-2 border-amber-100 flex items-center justify-center overflow-hidden ${offSeason && !have ? 'opacity-60' : ''}`}>
                                        {item.slot === 'furniture' ? (
                                            <span className="block w-4/5 h-4/5">
                                                <FurnitureThumb id={item.partId} />
                                            </span>
                                        ) : item.slot === 'cabinWall' || item.slot === 'cabinRoof' ? (
                                            <span className="block w-4/5 h-4/5">
                                                <CabinIcon {...(item.slot === 'cabinWall' ? { wall: item.partId as CabinWall } : { roof: item.partId as CabinRoof })} />
                                            </span>
                                        ) : item.slot === 'yard' ? (
                                            <span className="w-4/5 h-4/5 flex items-center">
                                                <YardSizeIcon n={yardNeeds + 4} from={yardNeeds} />
                                            </span>
                                        ) : item.slot === 'room' ? (
                                            <span className="w-4/5 h-4/5 flex items-center">
                                                <RoomSizeIcon n={roomNeeds + 1} from={Math.max(GRID, roomNeeds)} />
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
                                    ) : offSeason && itemSeason ? (
                                        <span className="mt-auto flex items-center justify-center gap-1 w-full py-2 px-1 rounded-xl text-xs font-heading font-bold text-center bg-gray-100 text-gray-500 border-2 border-gray-200">
                                            <Lock size={12} className="shrink-0" aria-hidden="true" /> {seasonMonthsLabel(itemSeason)}開賣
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
                                            {buyingId === item.id ? '購買中…' : affordable ? formatStars(item.price) : needsPrev && block?.code !== 'closed' ? prevLabel : block?.code === 'stars' ? `${formatStars(item.price)}・還差 ${formatStars(item.price - shopRules.balance)}` : `${formatStars(item.price)}・${BLOCK_LABEL[block!.code]}`}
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
