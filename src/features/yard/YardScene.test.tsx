import { render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_AVATAR } from '../avatar/avatarParts';
import { YardScene } from './YardScene';

const mocks = vi.hoisted(() => ({ construct: vi.fn(), dispose: vi.fn(), setEnvironment: vi.fn() }));
vi.mock('../room/three/RoomWorld', () => ({ canUseWebGL: () => true }));
vi.mock('./YardWorld', () => ({
    YardWorld: class {
        constructor(...args: unknown[]) {
            mocks.construct(...args);
        }
        dispose = mocks.dispose;
        setEnvironment = mocks.setEnvironment;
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
});
