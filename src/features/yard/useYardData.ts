import { useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '../../lib/supabase';
import { useUser } from '../../contexts/UserContext';
import type { Profile } from '../../types/database';
import type { YardConfig } from './yardModel';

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
