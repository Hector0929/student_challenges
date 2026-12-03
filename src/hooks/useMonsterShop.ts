import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '../lib/supabase';
import { MONSTERS, type MonsterId } from './useTowerProgress';

export interface MonsterShopItem {
    id?: string;
    family_id: string;
    monster_id: MonsterId;
    price: number;
    is_enabled: boolean;
    created_at?: string;
    updated_at?: string;
}

export interface MonsterShopCatalogItem {
    monsterId: MonsterId;
    name: string;
    image?: string;
    emoji?: string;
    zone: string;
    unlockFloor: number;
    isEnabled: boolean;
    price: number;
}

const getCatalog = (): MonsterShopCatalogItem[] => {
    return Object.values(MONSTERS)
        .map((m) => ({
            monsterId: m.id as MonsterId,
            name: m.name,
            image: m.image,
            emoji: m.emoji,
            zone: m.zone,
            unlockFloor: m.unlockFloor,
            isEnabled: false,
            price: 10,
        }))
        .sort((a, b) => a.unlockFloor - b.unlockFloor || a.name.localeCompare(b.name, 'zh-Hant'));
};

export const useParentMonsterShop = (familyId?: string) => {
    return useQuery({
        queryKey: ['monster-shop-parent', familyId],
        enabled: !!familyId,
        queryFn: async () => {
            const { data, error } = await supabase
                .from('monster_shop_items')
                .select('*')
                .eq('family_id', familyId!);

            if (error) throw error;

            const configured = new Map<string, MonsterShopItem>();
            (data || []).forEach((item) => configured.set(item.monster_id, item as MonsterShopItem));

            return getCatalog().map((item) => {
                const custom = configured.get(item.monsterId);
                return {
                    ...item,
                    isEnabled: custom?.is_enabled ?? false,
                    price: custom?.price ?? 10,
                };
            });
        },
    });
};

export const useChildMonsterShop = (familyId?: string) => {
    return useQuery({
        queryKey: ['monster-shop-child', familyId],
        enabled: !!familyId,
        queryFn: async () => {
            const { data, error } = await supabase
                .from('monster_shop_items')
                .select('*')
                .eq('family_id', familyId!)
                .eq('is_enabled', true)
                .order('updated_at', { ascending: false });

            if (error) throw error;

            return (data || [])
                .map((item) => {
                    const monster = MONSTERS[item.monster_id as MonsterId];
                    if (!monster) return null;
                    return {
                        monsterId: item.monster_id as MonsterId,
                        name: monster.name,
                        image: monster.image,
                        emoji: monster.emoji,
                        zone: monster.zone,
                        unlockFloor: monster.unlockFloor,
                        isEnabled: item.is_enabled,
                        price: item.price,
                    } as MonsterShopCatalogItem;
                })
                .filter((x): x is MonsterShopCatalogItem => !!x);
        },
    });
};

/** 一次存好幾隻怪獸的上架狀態與價格（家長設定頁統一按「儲存設定」） */
export const useUpsertMonsterShopItems = () => {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: async ({
            familyId,
            items,
        }: {
            familyId: string;
            items: { monsterId: MonsterId; price: number; isEnabled: boolean }[];
        }) => {
            if (items.length === 0) return true;
            const { error } = await supabase
                .from('monster_shop_items')
                .upsert(
                    items.map((item) => ({
                        family_id: familyId,
                        monster_id: item.monsterId,
                        price: Math.max(1, Math.floor(item.price)),
                        is_enabled: item.isEnabled,
                    })),
                    { onConflict: 'family_id,monster_id' }
                );

            if (error) throw error;
            return true;
        },
        onSuccess: (_, vars) =>
            Promise.all([
                queryClient.invalidateQueries({ queryKey: ['monster-shop-parent', vars.familyId] }),
                queryClient.invalidateQueries({ queryKey: ['monster-shop-child', vars.familyId] }),
            ]),
    });
};

export const usePurchaseMonster = () => {
    const queryClient = useQueryClient();

    return useMutation({
        // familyId 給 onSuccess 重抓商店用；買的時候伺服器自己查孩子的家庭
        mutationFn: async ({
            userId,
            monsterId,
        }: {
            userId: string;
            familyId: string;
            monsterId: MonsterId;
        }) => {
            // 檢查上架、價格、扣星幣、放進收藏都在伺服器上一次完成（supabase/secure_family_isolation.sql）
            const { data, error } = await supabase.rpc('buy_monster', {
                p_profile_id: userId,
                p_monster_id: monsterId,
            });
            if (error) {
                const msg = error.message || '';
                if (msg.includes('not for sale')) throw new Error('此怪獸目前未開放購買');
                if (msg.includes('not enough stars')) throw new Error('星幣不足');
                if (msg.includes('buy_monster')) throw new Error('商店還沒更新：請家長先在 Supabase 執行 supabase/secure_family_isolation.sql');
                throw new Error(msg || '購買失敗');
            }
            const price = (data as { price?: number } | null)?.price ?? 0;
            return { monsterId, price };
        },
        onSuccess: (_, vars) => {
            queryClient.invalidateQueries({ queryKey: ['star_balance', vars.userId] });
            queryClient.invalidateQueries({ queryKey: ['star_transactions'] });
            queryClient.invalidateQueries({ queryKey: ['tower-progress', vars.userId] });
            queryClient.invalidateQueries({ queryKey: ['monster-shop-child', vars.familyId] });
        },
    });
};
