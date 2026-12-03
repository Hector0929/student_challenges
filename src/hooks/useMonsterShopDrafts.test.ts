import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useMonsterShopDrafts } from './useMonsterShopDrafts';

const upsert = vi.fn();
const catalog = [
    { monsterId: 'slime', name: '史萊姆', zone: '草原', unlockFloor: 1, isEnabled: true, price: 10 },
    { monsterId: 'bat', name: '蝙蝠', zone: '洞窟', unlockFloor: 3, isEnabled: false, price: 20 },
    { monsterId: 'golem', name: '石像', zone: '洞窟', unlockFloor: 5, isEnabled: false, price: 30 },
];

vi.mock('./useMonsterShop', () => ({
    useParentMonsterShop: () => ({ data: catalog, isLoading: false }),
    useUpsertMonsterShopItems: () => ({ mutateAsync: upsert }),
}));

describe('useMonsterShopDrafts', () => {
    beforeEach(() => upsert.mockReset().mockResolvedValue(true));

    it('starts with no changes and saving sends nothing', async () => {
        const { result } = renderHook(() => useMonsterShopDrafts('family-1'));
        expect(result.current.changeCount).toBe(0);
        expect(result.current.enabledCount).toBe(1);
        await act(() => result.current.save());
        expect(upsert).not.toHaveBeenCalled();
    });

    it('saves only the monsters that changed, in one call', async () => {
        const { result } = renderHook(() => useMonsterShopDrafts('family-1'));
        act(() => result.current.setDraft('bat', { isEnabled: true }));
        act(() => result.current.setDraft('golem', { price: '45' }));
        act(() => result.current.setDraft('slime', { price: '10' })); // 跟原本一樣，不算改
        expect(result.current.changeCount).toBe(2);
        expect([...result.current.changedIds].sort()).toEqual(['bat', 'golem']);

        await act(() => result.current.save());
        expect(upsert).toHaveBeenCalledTimes(1);
        expect(upsert).toHaveBeenCalledWith({
            familyId: 'family-1',
            items: [
                { monsterId: 'bat', price: 20, isEnabled: true },
                { monsterId: 'golem', price: 45, isEnabled: false },
            ],
        });
    });

    it('全部上架 / 全部下架 and reset', () => {
        const { result } = renderHook(() => useMonsterShopDrafts('family-1'));
        act(() => result.current.setAllEnabled(true));
        expect(result.current.enabledCount).toBe(3);
        expect(result.current.changeCount).toBe(2);

        act(() => result.current.setAllEnabled(false));
        expect(result.current.enabledCount).toBe(0);
        expect(result.current.changeCount).toBe(1);

        act(() => result.current.reset());
        expect(result.current.changeCount).toBe(0);
        expect(result.current.enabledCount).toBe(1);
    });

    it('an emptied price counts as 1 star', () => {
        const { result } = renderHook(() => useMonsterShopDrafts('family-1'));
        act(() => result.current.setDraft('slime', { price: '' }));
        expect(result.current.changeCount).toBe(1);
    });
});
