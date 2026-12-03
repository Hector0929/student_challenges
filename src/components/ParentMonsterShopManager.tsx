import React from 'react';
import { Store } from 'lucide-react';
import { ToggleSwitch } from './ToggleSwitch';
import type { MonsterShopDrafts } from '../hooks/useMonsterShopDrafts';

interface ParentMonsterShopManagerProps {
    shop: MonsterShopDrafts;
}

/** 怪獸商店上架與價格。改完不用一隻一隻存，按頁面的「儲存設定」一起存。 */
export const ParentMonsterShopManager: React.FC<ParentMonsterShopManagerProps> = ({ shop }) => {
    const { items, isLoading, drafts, changedIds, enabledCount, setDraft, setAllEnabled } = shop;

    if (isLoading) {
        return (
            <div className="clay-card p-4 rounded-2xl">
                <p className="font-body text-sm text-gray-500">商店設定載入中...</p>
            </div>
        );
    }

    return (
        <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
                <Store size={18} className="text-indigo-600" />
                <span className="font-heading font-bold text-sm text-indigo-800">怪獸商店設定</span>
                <span className="text-xs font-heading text-gray-500">已上架 {enabledCount} / {items.length}</span>
                <div className="flex gap-2 ml-auto">
                    <button
                        type="button"
                        onClick={() => setAllEnabled(true)}
                        className="px-3 py-1.5 rounded-lg bg-indigo-500 text-white text-xs font-heading font-bold border-b-2 border-indigo-700 hover:brightness-110"
                    >
                        全部上架
                    </button>
                    <button
                        type="button"
                        onClick={() => setAllEnabled(false)}
                        className="px-3 py-1.5 rounded-lg bg-white text-gray-600 text-xs font-heading font-bold border-2 border-gray-300 hover:bg-gray-50"
                    >
                        全部下架
                    </button>
                </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {items.map((item) => {
                    const draft = drafts[item.monsterId] || { price: '10', isEnabled: false };
                    const changed = changedIds.has(item.monsterId);
                    return (
                        <div
                            key={item.monsterId}
                            className={`bg-white border-2 rounded-2xl p-3 ${changed ? 'border-amber-400' : 'border-indigo-100'}`}
                        >
                            <div className="flex items-start gap-3 mb-3">
                                <div className="w-12 h-12 rounded-xl bg-indigo-50 border-2 border-indigo-100 flex items-center justify-center overflow-hidden">
                                    {item.image ? (
                                        <img src={item.image} alt={item.name} className="w-9 h-9 object-contain" />
                                    ) : (
                                        <span className="text-2xl">{item.emoji || '👾'}</span>
                                    )}
                                </div>
                                <div className="flex-1 min-w-0">
                                    <h4 className="font-heading font-bold text-sm text-gray-800 truncate">{item.name}</h4>
                                    <p className="text-xs text-gray-500">{item.zone} · {item.unlockFloor}層</p>
                                </div>
                                <ToggleSwitch
                                    enabled={draft.isEnabled}
                                    onChange={(v) => setDraft(item.monsterId, { isEnabled: v })}
                                    ariaLabel={`上架 ${item.name}`}
                                />
                            </div>

                            <div className="flex items-center gap-2">
                                <label className="text-xs text-gray-500" htmlFor={`shop-price-${item.monsterId}`}>售價</label>
                                <input
                                    id={`shop-price-${item.monsterId}`}
                                    type="text"
                                    inputMode="numeric"
                                    pattern="[0-9]*"
                                    value={draft.price}
                                    aria-label={`${item.name} 售價`}
                                    onChange={(e) => {
                                        const v = e.target.value;
                                        if (v === '' || /^\d+$/.test(v)) setDraft(item.monsterId, { price: v });
                                    }}
                                    onBlur={() => setDraft(item.monsterId, { price: String(Math.max(1, parseInt(draft.price || '0', 10) || 1)) })}
                                    className="w-20 px-2 py-1 border-2 border-indigo-100 rounded-lg text-center text-sm font-heading"
                                />
                                <span className="text-xs text-yellow-600 font-bold">⭐</span>
                                {changed && (
                                    <span className="ml-auto px-2 py-0.5 rounded-full bg-amber-100 text-amber-700 text-xs font-heading font-bold">
                                        已修改
                                    </span>
                                )}
                            </div>
                        </div>
                    );
                })}
            </div>
        </div>
    );
};
