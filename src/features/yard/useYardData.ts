import { useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '../../lib/supabase';
import { useUser } from '../../contexts/UserContext';
import type { Profile } from '../../types/database';
import { buyErrorMessage } from '../cosmetics/useBuyCosmetics';
import { normalizeInventory, type YardConfig, type YardInventory } from './yardModel';

/**
 * 存院子：透過 set_yard_config，同家庭的人都能幫忙（小孩用的是家長的登入）。
 * 樂觀更新：先把目前的使用者和家裡孩子清單改好，存檔失敗再換回來，
 * 這樣關掉院子馬上再打開，看到的也是剛蓋好的小木屋。
 */
export function useSaveYard() {
    const queryClient = useQueryClient();
    const { user, setUser } = useUser();
    return useMutation({
        mutationFn: async ({ profileId, yard }: { profileId: string; yard: YardConfig }) => {
            const { error } = await supabase.rpc('set_yard_config', { p_profile_id: profileId, p_config: yard });
            if (error) throw error;
        },
        onMutate: async ({ profileId, yard }) => {
            await queryClient.cancelQueries({ queryKey: ['children'] });
            const children = queryClient.getQueryData<Profile[]>(['children']);
            const previousUser = user?.id === profileId ? user : null;
            if (children) queryClient.setQueryData<Profile[]>(['children'], children.map((c) => (c.id === profileId ? { ...c, yard_config: yard } : c)));
            if (previousUser) setUser({ ...previousUser, yard_config: yard });
            return { children, previousUser };
        },
        onError: (_error, _vars, context) => {
            if (context?.children) queryClient.setQueryData(['children'], context.children);
            if (context?.previousUser) setUser(context.previousUser);
        },
        onSettled: () => {
            queryClient.invalidateQueries({ queryKey: ['children'] });
        },
    });
}

export interface BuyYardResult {
    inventory: YardInventory;
    spent: number;
    balance: number;
}

/** 院子小舖的錯誤翻成小孩看得懂的話（其他的和裝扮小舖一樣） */
export function buyYardErrorMessage(error: unknown): string {
    const msg = error instanceof Error ? error.message : typeof error === 'object' && error && 'message' in error ? String((error as { message: unknown }).message) : '';
    if (msg.includes('buy_yard_items') || msg.includes('yard_inventory')) return '院子小舖還沒開張。請家長先在 Supabase SQL Editor 執行 supabase/add_yard_items.sql。';
    return buyErrorMessage(error);
}

/** 用星幣買院子的東西，放進倉庫（buy_yard_items：扣款和加進倉庫在同一個交易裡） */
export function useBuyYardItems() {
    const queryClient = useQueryClient();
    const { user, setUser } = useUser();
    return useMutation({
        mutationFn: async ({ profileId, items }: { profileId: string; items: YardInventory }): Promise<BuyYardResult> => {
            const { data, error } = await supabase.rpc('buy_yard_items', { p_profile_id: profileId, p_items: items });
            if (error) throw error;
            const r = (data ?? {}) as Record<string, unknown>;
            return { inventory: normalizeInventory(r.inventory), spent: Number(r.spent) || 0, balance: Number(r.balance) || 0 };
        },
        onSuccess: (result, { profileId }) => {
            if (user?.id === profileId) setUser({ ...user, yard_inventory: result.inventory });
            const children = queryClient.getQueryData<Profile[]>(['children']);
            if (children) queryClient.setQueryData<Profile[]>(['children'], children.map((c) => (c.id === profileId ? { ...c, yard_inventory: result.inventory } : c)));
            queryClient.setQueryData(['star_balance', profileId], result.balance);
            queryClient.invalidateQueries({ queryKey: ['star_balance', profileId] });
            queryClient.invalidateQueries({ queryKey: ['star_transactions'] });
            queryClient.invalidateQueries({ queryKey: ['cosmetics_week_spent', profileId] });
            queryClient.invalidateQueries({ queryKey: ['children'] });
        },
    });
}
