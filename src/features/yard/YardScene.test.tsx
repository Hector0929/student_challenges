import { fireEvent, render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_AVATAR } from '../avatar/avatarParts';
import { YardScene } from './YardScene';
import { DEFAULT_CABIN, type CabinItem, type YardItem } from './yardModel';

const mocks = vi.hoisted(() => ({ construct: vi.fn(), dispose: vi.fn(), setEnvironment: vi.fn(), setItems: vi.fn(), setBuildMode: vi.fn(), setSelected: vi.fn(), previewItem: vi.fn(), walkToCabin: vi.fn() }));
vi.mock('../room/three/RoomWorld', () => ({ canUseWebGL: () => true }));
vi.mock('./YardWorld', () => ({
    YardWorld: class {
        constructor(...args: unknown[]) {
            mocks.construct(...args);
        }
        dispose = mocks.dispose;
        setEnvironment = mocks.setEnvironment;
        setItems = mocks.setItems;
        setBuildMode = mocks.setBuildMode;
        setSelected = mocks.setSelected;
        previewItem = mocks.previewItem;
        walkToCabin = mocks.walkToCabin;
    },
}));

const cabin: CabinItem = { uid: 'c1', kind: 'cabin', ...DEFAULT_CABIN };
const tree: YardItem = { uid: 't1', kind: 'pine', x: 4.5, z: 2.5, rot: 0 };
const base = { season: 'summer' as const, festival: null, minute: 600, avatar: DEFAULT_AVATAR, roomSize: 7, onReturn: vi.fn(), onWorldReady: vi.fn() };

describe('YardScene', () => {
    it('把房間頭像和尺寸交給院子，卸載時釋放場景', () => {
        const onWorldReady = vi.fn();
        const { unmount } = render(<YardScene {...base} season="spring" avatarEmoji="🙂" roomSize={8} onWorldReady={onWorldReady} />);
        expect(mocks.construct).toHaveBeenCalledWith(
            expect.any(HTMLElement),
            expect.objectContaining({ onReturn: expect.any(Function) }),
            expect.objectContaining({ avatar: DEFAULT_AVATAR, avatarEmoji: '🙂', roomSize: 8 }),
        );
        expect(mocks.setEnvironment).toHaveBeenCalledWith('spring', null, 600);
        unmount();
        expect(mocks.dispose).toHaveBeenCalledOnce();
        expect(onWorldReady).toHaveBeenLastCalledWith(null);
    });

    it('把院子裡的東西交給院子；平常只有小木屋的門可以按，佈置時每個東西都可以選', () => {
        const onSelect = vi.fn();
        const { rerender, getByRole } = render(<YardScene {...base} items={[cabin, tree]} onEnterCabin={vi.fn()} onSelect={onSelect} />);
        expect(mocks.construct).toHaveBeenLastCalledWith(expect.any(HTMLElement), expect.any(Object), expect.objectContaining({ items: [cabin, tree] }));
        expect(mocks.setBuildMode).toHaveBeenLastCalledWith(false);
        fireEvent.click(getByRole('button', { name: '走進小木屋' }));
        expect(mocks.walkToCabin).toHaveBeenLastCalledWith('c1');
        expect(getByRole('button', { name: /的寬/, hidden: true })).toHaveClass('hidden');

        rerender(<YardScene {...base} items={[cabin, tree]} building selected="c1" onSelect={onSelect} onItemChange={vi.fn()} />);
        expect(mocks.setBuildMode).toHaveBeenLastCalledWith(true);
        expect(mocks.setSelected).toHaveBeenLastCalledWith('c1');
        expect(getByRole('button', { name: /小木屋的寬：3 格/ })).not.toHaveClass('hidden');
        fireEvent.click(getByRole('button', { name: '松樹' }));
        expect(onSelect).toHaveBeenLastCalledWith('t1');

        const moved = { ...tree, x: 5.5 };
        rerender(<YardScene {...base} items={[cabin, moved]} building selected="t1" onSelect={onSelect} />);
        expect(mocks.setItems).toHaveBeenLastCalledWith([cabin, moved]);
        // 樹不能改大小：沒有把手
        expect(getByRole('button', { name: /的寬/, hidden: true })).toHaveClass('hidden');
    });

    it('方向鍵：改小木屋的寬、移動東西；不能放就說原因', () => {
        const onItemChange = vi.fn();
        const onItemProblem = vi.fn();
        const props = { ...base, building: true, onItemChange, onItemProblem, onSelect: vi.fn() };
        const { getByRole, rerender } = render(<YardScene {...props} items={[cabin, tree]} selected="c1" />);
        fireEvent.keyDown(getByRole('button', { name: /小木屋的寬/ }), { key: 'ArrowRight' });
        expect(onItemChange).toHaveBeenLastCalledWith({ ...cabin, w: 4, x: 1 }, true);
        expect(onItemProblem).toHaveBeenLastCalledWith(null);

        // 樹緊貼在小木屋右邊：往左移會碰到小木屋，往右可以
        const near = { ...tree, x: 2.5, z: 2 };
        rerender(<YardScene {...props} items={[cabin, near]} selected="t1" />);
        onItemChange.mockClear();
        fireEvent.keyDown(getByRole('button', { name: /松樹/ }), { key: 'ArrowLeft' });
        expect(onItemChange).not.toHaveBeenCalled();
        expect(onItemProblem).toHaveBeenLastCalledWith('cabin');
        fireEvent.keyDown(getByRole('button', { name: /松樹/ }), { key: 'ArrowRight' });
        expect(onItemChange).toHaveBeenLastCalledWith({ ...near, x: 3 }, true);
    });

    it('院子擴建：大小交給院子；換大小會重建，還在佈置就接著佈置', () => {
        const props = { ...base, items: [cabin], building: true, selected: 'c1' };
        const { rerender } = render(<YardScene {...props} />);
        expect(mocks.construct).toHaveBeenLastCalledWith(expect.any(HTMLElement), expect.any(Object), expect.objectContaining({ yardSize: 24 }));
        mocks.dispose.mockClear();
        mocks.setBuildMode.mockClear();
        rerender(<YardScene {...props} yardSize={28} />);
        expect(mocks.dispose).toHaveBeenCalledOnce();
        expect(mocks.construct).toHaveBeenLastCalledWith(expect.any(HTMLElement), expect.any(Object), expect.objectContaining({ yardSize: 28 }));
        expect(mocks.setBuildMode).toHaveBeenLastCalledWith(true);
        expect(mocks.setSelected).toHaveBeenLastCalledWith('c1');
    });

    it('擴建後的院子：24×24 會超出去的地方可以放', () => {
        const onItemChange = vi.fn();
        const onItemProblem = vi.fn();
        const east: YardItem = { ...tree, x: 11.5, z: 0 };
        const props = { ...base, building: true, items: [east], selected: east.uid, onItemChange, onItemProblem, onSelect: vi.fn() };
        const { getByRole, rerender } = render(<YardScene {...props} />);
        fireEvent.keyDown(getByRole('button', { name: /松樹/ }), { key: 'ArrowRight' });
        expect(onItemProblem).toHaveBeenLastCalledWith('outside');
        expect(onItemChange).not.toHaveBeenCalled();
        rerender(<YardScene {...props} yardSize={28} />);
        fireEvent.keyDown(getByRole('button', { name: /松樹/ }), { key: 'ArrowRight' });
        expect(onItemChange).toHaveBeenLastCalledWith({ ...east, x: 12 }, true);
    });

    it('方向鍵移動高地一次一格，半路不平就跳上旁邊的高地；階梯離開高地就不能放', () => {
        const onItemChange = vi.fn();
        const onItemProblem = vi.fn();
        const low: YardItem = { uid: 'h1', kind: 'hill', x: 3, z: 3, level: 1 };
        const other: YardItem = { uid: 'h2', kind: 'hill', x: 1, z: 3, level: 1 };
        const props = { ...base, building: true, onItemChange, onItemProblem, onSelect: vi.fn() };
        const { getAllByRole, rerender, getByRole } = render(<YardScene {...props} items={[low, other]} selected="h2" />);
        fireEvent.keyDown(getAllByRole('button', { name: /^高地/ })[1], { key: 'ArrowRight' });
        expect(onItemChange).toHaveBeenLastCalledWith({ ...other, x: 3, level: 2 }, true);

        const steps: YardItem = { uid: 's1', kind: 'stairs', x: 3.5, z: 4.5, rot: 0 };
        rerender(<YardScene {...props} items={[low, steps]} selected="s1" />);
        onItemChange.mockClear();
        fireEvent.keyDown(getByRole('button', { name: /^階梯/ }), { key: 'ArrowDown' });
        expect(onItemProblem).toHaveBeenLastCalledWith('stairs');
        expect(onItemChange).not.toHaveBeenCalled();
    });

    it('方向鍵移動步道、瀑布這類一格的東西：往哪邊都是一整格', () => {
        const onItemChange = vi.fn();
        const path: YardItem = { uid: 'p1', kind: 'path', x: 2.5, z: 2.5, rot: 0 };
        const props = { ...base, building: true, onItemChange, onItemProblem: vi.fn(), onSelect: vi.fn() };
        const { getByRole } = render(<YardScene {...props} items={[path]} selected="p1" />);
        fireEvent.keyDown(getByRole('button', { name: /^石板步道/ }), { key: 'ArrowLeft' });
        expect(onItemChange).toHaveBeenLastCalledWith({ ...path, x: 1.5 }, true);
    });
});
