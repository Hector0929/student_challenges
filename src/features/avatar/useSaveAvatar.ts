import { useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '../../lib/supabase';
import { useUser } from '../../contexts/UserContext';
import type { AvatarConfig } from './avatarParts';

/** 存頭像：透過 set_avatar_config，同家庭的人都能幫忙改（小孩用的是家長的登入） */
export function useSaveAvatar() {
    const queryClient = useQueryClient();
    const { user, setUser } = useUser();
    return useMutation({
        mutationFn: async ({ profileId, config }: { profileId: string; config: AvatarConfig }) => {
            const { error } = await supabase.rpc('set_avatar_config', { p_profile_id: profileId, p_config: config });
            if (error) throw error;
        },
        onSuccess: (_, { profileId, config }) => {
            if (user?.id === profileId) setUser({ ...user, avatar_config: config });
            queryClient.invalidateQueries({ queryKey: ['children'] });
        },
    });
}
