/**
 * 院子佈置面板裡「要不要買」的確認框：
 * - YardShopOffer：小木屋的牆面、屋頂，或院子擴建（走裝扮小舖同一個 buy_cosmetics）
 * - YardItemOffer：院子小舖的東西（樹、石頭、池塘…），可以一次買好幾個（buy_yard_items）
 * 價格、順序、星幣都由伺服器再檢查一次。
 */
import React, { useState } from 'react';
import { Star } from 'lucide-react';
import { formatStars } from '../../lib/formatStars';
import { buyBlock, type Cosmetic, type CosmeticsRules } from '../cosmetics/cosmetics';
import { buyErrorMessage, useBuyCosmetics } from '../cosmetics/useBuyCosmetics';
import { buyYardErrorMessage, useBuyYardItems } from './useYardData';
import { yardItemInfo, type YardInventory, type YardItemKind } from './yardModel';

export interface YardShop {
    profileId: string;
    owned: Set<string>;
    rules: CosmeticsRules;
    onBought: (owned: string[]) => void;
}

interface OfferCardProps {
    label: string;
    icon: React.ReactNode;
    question: React.ReactNode;
    balance: number;
    note?: string;
    problem: string | null;
    pending: boolean;
    extra?: React.ReactNode;
    onCancel: () => void;
    onConfirm: () => void;
}

const OfferCard: React.FC<OfferCardProps> = ({ label, icon, question, balance, note, problem, pending, extra, onCancel, onConfirm }) => (
    <div role="group" aria-label={label} className="grid gap-2 rounded-2xl border-2 border-amber-300 bg-amber-50 p-2.5 shadow-lg">
        <div className="flex items-center gap-2">
            <span className="block h-12 w-14 shrink-0">{icon}</span>
            <p className="font-body text-sm leading-snug text-amber-900">
                {question}
                <span className="block text-xs text-amber-700">
                    你有 {formatStars(balance)} 星幣。{note}
                </span>
            </p>
        </div>
        {extra}
        {problem && <p role="alert" className="font-body text-xs text-danger-dark">{problem}</p>}
        <div className="flex gap-2">
            <button type="button" onClick={onCancel} className="min-h-11 flex-1 rounded-full border-2 border-line bg-white font-heading text-sm text-ink cursor-pointer hover:bg-surface">
                先不要
            </button>
            <button
                type="button"
                onClick={onConfirm}
                disabled={pending || !!problem}
                className="min-h-11 flex-1 rounded-full border-2 border-primary bg-primary font-heading text-sm text-white cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
            >
                {pending ? '購買中…' : '買下來'}
            </button>
        </div>
    </div>
);

const Price: React.FC<{ n: number }> = ({ n }) => (
    <b className="inline-flex items-center gap-0.5">
        <Star size={12} className="text-yellow-500" fill="currentColor" aria-hidden="true" />
        {formatStars(n)}
    </b>
);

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
        <OfferCard
            label={`買${item.name}`}
            icon={icon}
            question={
                <>
                    要用 <Price n={item.price} /> 星幣買<b>{item.name}</b>嗎？
                </>
            }
            balance={shop.rules.balance}
            note={note}
            problem={buy.isError ? buyErrorMessage(buy.error) : block?.message ?? null}
            pending={buy.isPending}
            onCancel={() => onDone(false)}
            onConfirm={confirm}
        />
    );
};

const QUANTITIES = [1, 3, 5] as const;

interface YardItemOfferProps {
    shop: YardShop;
    kind: YardItemKind;
    icon: React.ReactNode;
    /** 買好了（inventory 是新的倉庫）；沒買是 null */
    onDone: (inventory: YardInventory | null) => void;
}

export const YardItemOffer: React.FC<YardItemOfferProps> = ({ shop, kind, icon, onDone }) => {
    const buy = useBuyYardItems();
    const [count, setCount] = useState(1);
    const info = yardItemInfo(kind);
    const total = info.price * count;
    const block = buyBlock(shop.rules, total);
    const confirm = () =>
        buy.mutate(
            { profileId: shop.profileId, items: { [kind]: count } },
            { onSuccess: (r) => onDone(r.inventory) },
        );
    return (
        <OfferCard
            label={`買${info.name}`}
            icon={icon}
            question={
                <>
                    要用 <Price n={total} /> 星幣買 {count} {info.unit}<b>{info.name}</b>嗎？
                </>
            }
            balance={shop.rules.balance}
            note="買的東西放進倉庫，馬上拿一個出來擺。"
            problem={buy.isError ? buyYardErrorMessage(buy.error) : block?.message ?? null}
            pending={buy.isPending}
            extra={
                kind !== 'cabin' && (
                    <div role="group" aria-label="買幾個" className="flex gap-1.5">
                        {QUANTITIES.map((n) => (
                            <button
                                key={n}
                                type="button"
                                aria-pressed={count === n}
                                onClick={() => {
                                    buy.reset();
                                    setCount(n);
                                }}
                                className={`min-h-11 flex-1 rounded-full border-2 font-heading text-sm cursor-pointer ${count === n ? 'border-[#604A30] bg-[#FFE7A8] text-[#3F3427]' : 'border-amber-200 bg-white text-amber-900 hover:bg-amber-100'}`}
                            >
                                {n} {info.unit}
                            </button>
                        ))}
                    </div>
                )
            }
            onCancel={() => onDone(null)}
            onConfirm={confirm}
        />
    );
};
