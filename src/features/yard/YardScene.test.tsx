import { fireEvent, render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_AVATAR } from '../avatar/avatarParts';
import { YardScene } from './YardScene';
import { DEFAULT_CABIN } from './yardModel';

const mocks = vi.hoisted(() => ({ construct: vi.fn(), dispose: vi.fn(), setEnvironment: vi.fn(), setCabin: vi.fn(), setBuildMode: vi.fn() }));
vi.mock('../room/three/RoomWorld', () => ({ canUseWebGL: () => true }));
vi.mock('./YardWorld', () => ({
    YardWorld: class {
        constructor(...args: unknown[]) {
            mocks.construct(...args);
        }
        dispose = mocks.dispose;
        setEnvironment = mocks.setEnvironment;
        setCabin = mocks.setCabin;
        setBuildMode = mocks.setBuildMode;
    },
}));

describe('YardScene', () => {
    it('把房間頭像和尺寸交給院子，卸載時釋放場景', () => {
        const onWorldReady = vi.fn();
        const { unmount } = render(
            <YardScene season="spring" festival={null} minute={600} avatar={DEFAULT_AVATAR} avatarEmoji="🙂" roomSize={8} onReturn={vi.fn()} onWorldReady={onWorldReady} />,
        );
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

    it('把存好的小木屋交給院子；進建造模式時通知院子，拜訪時看不到改造用的把手', () => {
        const props = { season: 'summer' as const, festival: null, minute: 600, avatar: DEFAULT_AVATAR, roomSize: 7, onReturn: vi.fn(), onWorldReady: vi.fn() };
        const { rerender, queryByRole, getByRole } = render(<YardScene {...props} cabin={DEFAULT_CABIN} />);
        expect(mocks.construct).toHaveBeenLastCalledWith(expect.any(HTMLElement), expect.any(Object), expect.objectContaining({ cabin: DEFAULT_CABIN }));
        expect(mocks.setBuildMode).toHaveBeenLastCalledWith(false);
        expect(getByRole('button', { name: /小木屋的寬/, hidden: true })).toHaveClass('hidden');

        rerender(<YardScene {...props} cabin={DEFAULT_CABIN} building onCabinChange={vi.fn()} />);
        expect(mocks.setBuildMode).toHaveBeenLastCalledWith(true);
        expect(queryByRole('button', { name: /小木屋的寬：3 格/ })).not.toHaveClass('hidden');

        const moved = { ...DEFAULT_CABIN, x: 1 };
        rerender(<YardScene {...props} cabin={moved} building onCabinChange={vi.fn()} />);
        expect(mocks.setCabin).toHaveBeenLastCalledWith(moved);
    });

    it('建造模式用方向鍵改寬度：能蓋才換，不能蓋就說原因', () => {
        const onCabinChange = vi.fn();
        const onCabinProblem = vi.fn();
        const props = { season: 'summer' as const, festival: null, minute: 600, avatar: DEFAULT_AVATAR, roomSize: 7, building: true, onCabinChange, onCabinProblem, onReturn: vi.fn(), onWorldReady: vi.fn() };
        const { getByRole, rerender } = render(<YardScene {...props} cabin={DEFAULT_CABIN} />);
        fireEvent.keyDown(getByRole('button', { name: /小木屋的寬/ }), { key: 'ArrowRight' });
        expect(onCabinChange).toHaveBeenLastCalledWith({ ...DEFAULT_CABIN, w: 4, x: 1 }, true);
        expect(onCabinProblem).toHaveBeenLastCalledWith(null);

        // 右邊緊鄰一棵樹：拉寬會碰到樹，不換
        const nearTree = { ...DEFAULT_CABIN, x: 7.5, z: -3.2, w: 2, d: 2 };
        rerender(<YardScene {...props} cabin={nearTree} />);
        onCabinChange.mockClear();
        fireEvent.keyDown(getByRole('button', { name: /小木屋的寬/ }), { key: 'ArrowRight' });
        expect(onCabinChange).not.toHaveBeenCalled();
        expect(onCabinProblem).toHaveBeenLastCalledWith('tree');
    });

    it('院子擴建：大小交給院子；換大小會重建，還在建造模式就接著建造', () => {
        const props = { season: 'summer' as const, festival: null, minute: 600, avatar: DEFAULT_AVATAR, roomSize: 7, cabin: DEFAULT_CABIN, building: true, onReturn: vi.fn(), onWorldReady: vi.fn() };
        const { rerender } = render(<YardScene {...props} />);
        expect(mocks.construct).toHaveBeenLastCalledWith(expect.any(HTMLElement), expect.any(Object), expect.objectContaining({ yardSize: 24 }));
        mocks.dispose.mockClear();
        mocks.setBuildMode.mockClear();
        rerender(<YardScene {...props} yardSize={28} />);
        expect(mocks.dispose).toHaveBeenCalledOnce();
        expect(mocks.construct).toHaveBeenLastCalledWith(expect.any(HTMLElement), expect.any(Object), expect.objectContaining({ yardSize: 28 }));
        expect(mocks.setBuildMode).toHaveBeenLastCalledWith(true);
    });

    it('擴建後的院子：24×24 會超出去的地方可以蓋', () => {
        const onCabinChange = vi.fn();
        const onCabinProblem = vi.fn();
        const east = { ...DEFAULT_CABIN, x: 12.5, z: 0, w: 2, d: 2 };
        const props = { season: 'summer' as const, festival: null, minute: 600, avatar: DEFAULT_AVATAR, roomSize: 7, building: true, cabin: east, onCabinChange, onCabinProblem, onReturn: vi.fn(), onWorldReady: vi.fn() };
        const { getByRole, rerender } = render(<YardScene {...props} />);
        fireEvent.keyDown(getByRole('button', { name: /移動小木屋/ }), { key: 'ArrowRight' });
        expect(onCabinProblem).toHaveBeenLastCalledWith('outside');
        expect(onCabinChange).not.toHaveBeenCalled();
        rerender(<YardScene {...props} yardSize={28} />);
        fireEvent.keyDown(getByRole('button', { name: /移動小木屋/ }), { key: 'ArrowRight' });
        expect(onCabinChange).toHaveBeenLastCalledWith({ ...east, x: 13 }, true);
    });
});
