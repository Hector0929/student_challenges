import { useMemo } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '../../lib/supabase';
import { useUser } from '../../contexts/UserContext';
import { loadGameData } from '../../hooks/useGameSaveBridge';
import { MONSTERS, useTowerProgress } from '../../hooks/useTowerProgress';
import { mergeMonsters, monstersFromTower, monstersFromWordQuest, type RoomMonster } from './roomMonsters';
import type { RoomConfig } from './roomModel';

/** 這個孩子收服過的所有怪獸（單字闖關＋怪獸塔） */
export function useRoomMonsters(userId: string) {
    const wq = useQuery({
        queryKey: ['game-save', userId, 'word_quest'],
        queryFn: async () => (await loadGameData(userId, 'word_quest')).data,
        enabled: !!userId,
        staleTime: 30_000,
    });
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
