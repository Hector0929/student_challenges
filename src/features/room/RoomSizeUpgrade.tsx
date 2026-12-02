/**
 * 房間抽屜「牆壁地板」裡的擴建區塊：看現在多大、買下一級（8×8 → 9×9）。
 * 價格和順序都由 buy_cosmetics 再檢查一次。
 */
import React, { useState } from 'react';
import { Star } from 'lucide-react';
import { formatStars } from '../../lib/formatStars';
import { buyBlock, nextRoomUpgrade, roomSizeFromOwned, type CosmeticsRules } from '../cosmetics/cosmetics';
import { buyErrorMessage, useBuyCosmetics } from '../cosmetics/useBuyCosmetics';
import { RoomSizeIcon } from './roomArt';

interface RoomSizeUpgradeProps {
    profileId: string;
    owned: Set<string>;
    rules: CosmeticsRules;
    onBought: (owned: string[]) => void;
}

export const RoomSizeUpgrade: React.FC<RoomSizeUpgradeProps> = ({ profileId, owned, rules, onBought }) => {
    const size = roomSizeFromOwned(owned);
    const next = nextRoomUpgrade(owned);
    const buy = useBuyCosmetics();
    const [confirming, setConfirming] = useState(false);
    const nextSize = size + 1;
    const block = next ? buyBlock(rules, next.price) : null;

    return (
        <section aria-label="房間大小" className="grid gap-2">
            <p className="font-heading text-sm text-ink-soft">房間大小</p>
            <div className="flex items-center gap-3 p-2.5 rounded-2xl border-2 border-line bg-white">
                <span className="block w-16 h-11 shrink-0">
                    <RoomSizeIcon n={next ? nextSize : size} from={next ? size : size} />
                </span>
                <div className="min-w-0 flex-1 font-body text-sm text-ink">
                    現在是 <b>{size}×{size}</b>
                    {next ? (
                        <span className="block text-xs text-ink-soft">擴建成 {nextSize}×{nextSize}，可以多放 {nextSize * nextSize - size * size} 格東西</span>
                    ) : (
                        <span className="block text-xs text-ink-soft">已經是最大的房間了！</span>
                    )}
                </div>
                {next && !confirming && (
                    <button
                        type="button"
                        onClick={() => {
                            buy.reset();
                            setConfirming(true);
                        }}
                        className="shrink-0 flex items-center gap-1 px-3 py-1.5 rounded-full border-2 border-amber-400 bg-amber-50 font-heading text-sm text-amber-900 cursor-pointer hover:bg-amber-100"
                    >
                        <Star size={13} className="text-yellow-500" fill="currentColor" aria-hidden="true" />
                        {formatStars(next.price)}
                    </button>
                )}
            </div>
            {next && confirming && (
                <div role="group" aria-label={`買${next.name}`} className="p-2.5 rounded-2xl border-2 border-amber-300 bg-amber-50 grid gap-2">
                    <p className="font-body text-sm text-amber-900 leading-snug">
                        要用 <b>{formatStars(next.price)}</b> 星幣把房間擴建成 <b>{nextSize}×{nextSize}</b> 嗎？
                        <span className="block text-xs text-amber-700">你有 {formatStars(rules.balance)} 星幣。擴建後格子會變小一點，房間裡的東西都會留在原位。</span>
                    </p>
                    {buy.isError && <p role="alert" className="font-body text-xs text-danger-dark">{buyErrorMessage(buy.error)}</p>}
                    {!buy.isError && block && <p className="font-body text-xs text-danger-dark">{block.message}</p>}
                    <div className="flex gap-2">
                        <button type="button" onClick={() => setConfirming(false)} className="flex-1 py-1.5 rounded-full border-2 border-line bg-white font-heading text-sm text-ink cursor-pointer hover:bg-surface">
                            先不要
                        </button>
                        <button
                            type="button"
                            disabled={buy.isPending || !!block}
                            onClick={() =>
                                buy.mutate(
                                    { profileId, itemIds: [next.id] },
                                    {
                                        onSuccess: (r) => {
                                            onBought(r.owned);
                                            setConfirming(false);
                                        },
                                    },
                                )
                            }
                            className="flex-1 py-1.5 rounded-full border-2 border-primary bg-primary font-heading text-sm text-white cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                            {buy.isPending ? '擴建中…' : '擴建！'}
                        </button>
                    </div>
                </div>
            )}
        </section>
    );
};
