import { useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '../../lib/supabase';
import { useUser } from '../../contexts/UserContext';

export interface BuyResult {
    owned: string[];
    spent: number;
    balance: number;
}

/** 把資料庫的錯誤翻成小孩看得懂的話 */
export function buyErrorMessage(error: unknown): string {
    const msg = error instanceof Error ? error.message : typeof error === 'object' && error && 'message' in error ? String((error as { message: unknown }).message) : '';
    if (msg.includes('not enough stars')) return '星幣不夠喔，再去完成一些任務吧！';
    if (msg.includes('shop closed')) return '爸媽把裝扮小舖關起來了，想買東西可以先問問爸媽喔。';
    if (msg.includes('out of season')) return '這個季節限定商品現在沒有在賣喔，等下次節日再來吧！';
    if (msg.includes('room size8 first')) return '要先擴建成 8×8，才能再擴建成 9×9 喔！';
    if (msg.includes('yard size28 first')) return '院子要先擴建成 28×28，才能再擴建成 32×32 喔！';
    if (msg.includes('weekly limit')) return '這週買裝扮的星幣已經到上限了，下星期一再來吧！';
    if (msg.includes('buy_cosmetics') || msg.includes('owned_cosmetics')) return '商店還沒開張。請家長先在 Supabase SQL Editor 執行 supabase/add_cosmetics_shop.sql。';
    if (msg.includes('not allowed')) return '不能幫這個人買東西喔。';
    return '買的時候出了點問題，等一下再試一次。';
}

/** 用星幣買裝扮（buy_cosmetics RPC，扣款和加進收藏在同一個交易裡） */
export function useBuyCosmetics() {
    const queryClient = useQueryClient();
    const { user, setUser } = useUser();
    return useMutation({
        mutationFn: async ({ profileId, itemIds }: { profileId: string; itemIds: string[] }): Promise<BuyResult> => {
            const { data, error } = await supabase.rpc('buy_cosmetics', { p_profile_id: profileId, p_item_ids: itemIds });
            if (error) throw error;
            const r = (data ?? {}) as Partial<BuyResult>;
            return { owned: Array.isArray(r.owned) ? r.owned : [], spent: Number(r.spent) || 0, balance: Number(r.balance) || 0 };
        },
        onSuccess: (result, { profileId }) => {
            if (user?.id === profileId) setUser({ ...user, owned_cosmetics: result.owned });
            queryClient.setQueryData(['star_balance', profileId], result.balance);
            queryClient.invalidateQueries({ queryKey: ['star_balance', profileId] });
            queryClient.invalidateQueries({ queryKey: ['star_transactions'] });
            queryClient.invalidateQueries({ queryKey: ['cosmetics_week_spent', profileId] });
            queryClient.invalidateQueries({ queryKey: ['children'] });
        },
    });
}
