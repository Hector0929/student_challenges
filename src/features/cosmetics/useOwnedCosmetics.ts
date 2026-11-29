import { useCallback, useMemo, useState } from 'react';
import { normalizeOwned } from './cosmetics';

/**
 * 這個人擁有的裝扮：以 profile 上的 owned_cosmetics 為準，再加上這次打開畫面後剛買的
 * （剛買完 profile 可能還沒重新載入，不想讓小孩看到鎖又跑回來）。
 */
export function useOwnedCosmetics(raw: unknown): [Set<string>, (owned: string[]) => void] {
    const [bought, setBought] = useState<string[]>([]);
    const key = Array.isArray(raw) ? raw.join(',') : '';
    const owned = useMemo(
        () => normalizeOwned([...(key ? key.split(',') : []), ...bought]),
        [key, bought],
    );
    const addOwned = useCallback((list: string[]) => setBought((prev) => [...prev, ...list]), []);
    return [owned, addOwned];
}
