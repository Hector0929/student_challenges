import { useMemo, useState } from 'react';
import { useParentMonsterShop, useUpsertMonsterShopItems, type MonsterShopCatalogItem } from './useMonsterShop';
import type { MonsterId } from './useTowerProgress';

export type MonsterShopDraft = { price: string; isEnabled: boolean };

const toPrice = (raw: string): number => Math.max(1, parseInt(raw || '0', 10) || 1);

/**
 * 家長設定頁的怪獸商店：改上架或價格只動草稿，按「儲存設定」時把改過的一次存進去。
 */
export function useMonsterShopDrafts(familyId?: string) {
    const { data, isLoading } = useParentMonsterShop(familyId);
    const items: MonsterShopCatalogItem[] = useMemo(() => data ?? [], [data]);
    const upsert = useUpsertMonsterShopItems();
    const [drafts, setDrafts] = useState<Record<string, MonsterShopDraft>>({});

    // 伺服器資料更新（第一次載入、儲存後重抓）時重設草稿；在 render 中調整，避免多一次重繪
    const [draftsSource, setDraftsSource] = useState<typeof data | null>(null);
    if (draftsSource !== data) {
        setDraftsSource(data);
        setDrafts(Object.fromEntries(items.map((item) => [item.monsterId, { price: String(item.price), isEnabled: item.isEnabled }])));
    }

    const changes = useMemo(
        () =>
            items
                .filter((item) => {
                    const draft = drafts[item.monsterId];
                    return draft && (draft.isEnabled !== item.isEnabled || toPrice(draft.price) !== item.price);
                })
                .map((item) => ({
                    monsterId: item.monsterId,
                    price: toPrice(drafts[item.monsterId].price),
                    isEnabled: drafts[item.monsterId].isEnabled,
                })),
        [items, drafts],
    );

    const enabledCount = items.filter((item) => drafts[item.monsterId]?.isEnabled).length;

    return {
        items,
        isLoading,
        drafts,
        changedIds: new Set<string>(changes.map((c) => c.monsterId)),
        changeCount: changes.length,
        enabledCount,
        setDraft: (monsterId: MonsterId, patch: Partial<MonsterShopDraft>) =>
            setDrafts((prev) => ({ ...prev, [monsterId]: { ...(prev[monsterId] ?? { price: '10', isEnabled: false }), ...patch } })),
        setAllEnabled: (isEnabled: boolean) =>
            setDrafts((prev) => Object.fromEntries(Object.entries(prev).map(([id, d]) => [id, { ...d, isEnabled }]))),
        reset: () =>
            setDrafts(Object.fromEntries(items.map((item) => [item.monsterId, { price: String(item.price), isEnabled: item.isEnabled }]))),
        /** 沒有改過就不送 */
        save: async () => {
            if (!familyId || changes.length === 0) return;
            await upsert.mutateAsync({ familyId, items: changes });
        },
    };
}

export type MonsterShopDrafts = ReturnType<typeof useMonsterShopDrafts>;
