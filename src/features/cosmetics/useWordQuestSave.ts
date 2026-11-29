import { useQuery } from '@tanstack/react-query';
import { loadGameData } from '../../hooks/useGameSaveBridge';

/** 單字闖關的存檔（房間的怪獸、魔王寶物都從這裡讀）；同一個 key，畫面上多處使用只會抓一次 */
export function useWordQuestSave(userId: string) {
    return useQuery({
        queryKey: ['game-save', userId, 'word_quest'],
        queryFn: async () => (await loadGameData(userId, 'word_quest')).data,
        enabled: !!userId,
        staleTime: 30_000,
    });
}
