import { useMemo } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '../../lib/supabase';
import { useUser } from '../../contexts/UserContext';
import { MONSTERS, useTowerProgress } from '../../hooks/useTowerProgress';
import { useWordQuestSave } from '../cosmetics/useWordQuestSave';
import { mergeMonsters, monstersFromTower, monstersFromWordQuest, type RoomMonster } from './roomMonsters';
import type { RoomConfig } from './roomModel';
import type { Profile } from '../../types/database';

/** 家裡所有的孩子（和選角色、管理孩子用同一個查詢，資料共用） */
export function useFamilyChildren() {
    const { user } = useUser();
    const familyId = user?.family_id ?? null;
    return useQuery({
        queryKey: ['children'],
        queryFn: async () => {
            // RLS 已經只給看自己家的人；這裡再明確限制 family_id（家庭資料隔離）
            let query = supabase.from('profiles').select('*').eq('role', 'child');
            if (familyId) query = query.eq('family_id', familyId);
            const { data, error } = await query.order('name');
            if (error) throw error;
            return data as Profile[];
        },
    });
}

/** 這個孩子收服過的所有怪獸（單字闖關＋怪獸塔） */
export function useRoomMonsters(userId: string) {
    const wq = useWordQuestSave(userId);
    const tower = useTowerProgress(userId);
    const list = useMemo<RoomMonster[]>(
        () => mergeMonsters(monstersFromWordQuest(wq.data), monstersFromTower(tower.data?.monsters_collected, MONSTERS)),
        [wq.data, tower.data?.monsters_collected],
    );
    return { list, isLoading: wq.isLoading || tower.isLoading };
}

/** 存房間：透過 set_room_config，同家庭的人都能幫忙（小孩用的是家長的登入） */
export function useSaveRoom() {
    const queryClient = useQueryClient();
    const { user, setUser } = useUser();
    return useMutation({
        mutationFn: async ({ profileId, room }: { profileId: string; room: RoomConfig }) => {
            const { error } = await supabase.rpc('set_room_config', { p_profile_id: profileId, p_config: room });
            if (error) throw error;
        },
        onSuccess: (_, { profileId, room }) => {
            if (user?.id === profileId) setUser({ ...user, room_config: room });
            queryClient.invalidateQueries({ queryKey: ['children'] });
        },
    });
}
