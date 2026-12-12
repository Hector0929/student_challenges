/**
 * 院子建造面板裡「要不要買」的確認框：小木屋的牆面、屋頂，或院子擴建。
 * 扣款走裝扮小舖同一個 buy_cosmetics（價格、順序、星幣都由伺服器再檢查一次）。
 */
import React from 'react';
import { Star } from 'lucide-react';
import { formatStars } from '../../lib/formatStars';
import { buyBlock, type Cosmetic, type CosmeticsRules } from '../cosmetics/cosmetics';
import { buyErrorMessage, useBuyCosmetics } from '../cosmetics/useBuyCosmetics';

export interface YardShop {
    profileId: string;
    owned: Set<string>;
    rules: CosmeticsRules;
    onBought: (owned: string[]) => void;
}

interface YardShopOfferProps {
    shop: YardShop;
    item: Cosmetic;
    icon: React.ReactNode;
    /** 確認框下面的補充說明（例如擴建後多出多少地方） */
    note?: string;
    onDone: (bought: boolean) => void;
}

export const YardShopOffer: React.FC<YardShopOfferProps> = ({ shop, item, icon, note, onDone }) => {
    const buy = useBuyCosmetics();
    const block = buyBlock(shop.rules, item.price);
    const confirm = () =>
        buy.mutate(
            { profileId: shop.profileId, itemIds: [item.id] },
            {
                onSuccess: (r) => {
                    shop.onBought(r.owned);
                    onDone(true);
                },
            },
        );

    return (
        <div role="group" aria-label={`買${item.name}`} className="grid gap-2 rounded-2xl border-2 border-amber-300 bg-amber-50 p-2.5 shadow-lg">
            <div className="flex items-center gap-2">
                <span className="block h-12 w-14 shrink-0">{icon}</span>
                <p className="font-body text-sm leading-snug text-amber-900">
                    要用{' '}
                    <b className="inline-flex items-center gap-0.5">
                        <Star size={12} className="text-yellow-500" fill="currentColor" aria-hidden="true" />
                        {formatStars(item.price)}
                    </b>{' '}
                    星幣買<b>{item.name}</b>嗎？
                    <span className="block text-xs text-amber-700">
                        你有 {formatStars(shop.rules.balance)} 星幣。{note}
                    </span>
                </p>
            </div>
            {buy.isError && <p role="alert" className="font-body text-xs text-danger-dark">{buyErrorMessage(buy.error)}</p>}
            {!buy.isError && block && <p className="font-body text-xs text-danger-dark">{block.message}</p>}
            <div className="flex gap-2">
                <button type="button" onClick={() => onDone(false)} className="min-h-11 flex-1 rounded-full border-2 border-line bg-white font-heading text-sm text-ink cursor-pointer hover:bg-surface">
                    先不要
                </button>
                <button
                    type="button"
                    onClick={confirm}
                    disabled={buy.isPending || !!block}
                    className="min-h-11 flex-1 rounded-full border-2 border-primary bg-primary font-heading text-sm text-white cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
                >
                    {buy.isPending ? '購買中…' : '買下來'}
                </button>
            </div>
        </div>
    );
};
