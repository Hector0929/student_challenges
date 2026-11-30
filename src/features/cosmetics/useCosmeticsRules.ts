import { useQuery } from '@tanstack/react-query';
import { supabase } from '../../lib/supabase';
import { useFamilySettings } from '../../hooks/useFamilySettings';
import { useStarBalance } from '../../hooks/useQuests';
import { DEFAULT_COSMETICS_RULES, weekStartTaipei, type CosmeticsRules } from './cosmetics';

/** 這週已經花在裝扮小舖的星幣（buy_cosmetics 記帳時 game_id 是 'cosmetics:…'） */
export function useCosmeticsWeekSpent(profileId: string) {
    const since = weekStartTaipei().toISOString();
    return useQuery({
        queryKey: ['cosmetics_week_spent', profileId, since],
        enabled: !!profileId,
        queryFn: async () => {
            const { data, error } = await supabase
                .from('star_transactions')
                .select('amount')
                .eq('user_id', profileId)
                .eq('type', 'spend')
                .like('game_id', 'cosmetics:%')
                .gte('created_at', since);
            if (error) throw error;
            return (data ?? []).reduce((sum, r) => sum + Math.abs(Number(r.amount) || 0), 0);
        },
    });
}

/**
 * 這個孩子現在買裝扮的規則：家長有沒有開商店、每週上限、這週花了多少、星幣餘額。
 * 只是讓畫面先擋住、說清楚原因；真正的檢查在 buy_cosmetics。
 */
export function useCosmeticsRules(profileId: string): { rules: CosmeticsRules; loading: boolean } {
    const settings = useFamilySettings();
    const spent = useCosmeticsWeekSpent(profileId);
    const balance = useStarBalance(profileId);
    const s = settings.data;
    const limit = s?.cosmetics_weekly_limit;
    return {
        rules: {
            open: s?.cosmetics_shop_enabled ?? DEFAULT_COSMETICS_RULES.open,
            weeklyLimit: typeof limit === 'number' && limit > 0 ? limit : DEFAULT_COSMETICS_RULES.weeklyLimit,
            spentThisWeek: spent.data ?? 0,
            balance: balance.data ?? 0,
        },
        loading: settings.isLoading || spent.isLoading || balance.isLoading,
    };
}
