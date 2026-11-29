import { useCallback, useMemo, useState } from 'react';
import { bossRewardsFromSave, normalizeOwned } from './cosmetics';
import { useWordQuestSave } from './useWordQuestSave';

/**
 * 這個人能用的裝扮：profile 上買過的 owned_cosmetics ＋ 打倒魔王拿到的寶物
 * ＋ 這次打開畫面後剛買的（剛買完 profile 可能還沒重新載入，不想讓小孩看到鎖又跑回來）。
 */
export function useOwnedCosmetics(profile: { id: string; owned_cosmetics?: unknown }): [Set<string>, (owned: string[]) => void] {
    const [bought, setBought] = useState<string[]>([]);
    const { data: save } = useWordQuestSave(profile.id);
    const raw = profile.owned_cosmetics;
    const key = Array.isArray(raw) ? raw.join(',') : '';
    const owned = useMemo(
        () => normalizeOwned([...(key ? key.split(',') : []), ...bought, ...bossRewardsFromSave(save)]),
        [key, bought, save],
    );
    const addOwned = useCallback((list: string[]) => setBought((prev) => [...prev, ...list]), []);
    return [owned, addOwned];
}
