import '@testing-library/jest-dom';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { RoomVisit } from './RoomVisit';
import { DEFAULT_ROOM } from './roomModel';

vi.mock('./useRoomData', () => ({
    useRoomMonsters: () => ({ list: [], isLoading: false }),
}));

const saves: Record<string, unknown> = { leon: { stages: { 'meadow-6': 3, 'lake-6': 2, 'lava-6': 1 } } };
vi.mock('../cosmetics/useWordQuestSave', () => ({
    useWordQuestSave: (id: string) => ({ data: saves[id] ?? null }),
}));

const leon = { id: 'leon', name: 'Leon', room_config: { ...DEFAULT_ROOM, items: [{ k: 'bed', x: 0, y: 0 }, { k: 'wq:moon_bunny', x: 5, y: 1 }] } };
const akila = { id: 'akila', name: 'Akila', room_config: null };

describe('RoomVisit', () => {
    it('只能看：沒有收納抽屜、可以接著去別人的房間、Esc 回自己的房間', () => {
        const onVisit = vi.fn();
        const onBack = vi.fn();
        render(<RoomVisit host={leon} others={[akila]} onVisit={onVisit} onBack={onBack} />);

        expect(screen.getByRole('dialog', { name: '參觀 Leon 的房間' })).toBeInTheDocument();
        expect(screen.getByRole('status')).toHaveTextContent('Leon 的房間有 1 件家具、1 隻怪獸。牆上有 2 座魔王獎盃！');
        expect(screen.getByRole('img', { name: '魔王獎盃：打倒了 2 隻魔王' })).toBeInTheDocument();
        expect(screen.queryByRole('tablist')).not.toBeInTheDocument();

        fireEvent.click(screen.getByRole('button', { name: /Akila/ }));
        expect(onVisit).toHaveBeenCalledWith(akila);

        fireEvent.keyDown(window, { key: 'Escape' });
        fireEvent.click(screen.getByRole('button', { name: /回我的房間/ }));
        expect(onBack).toHaveBeenCalledTimes(2);
    });

    it('還沒佈置過的人顯示預設房間和提示', () => {
        render(<RoomVisit host={akila} others={[]} onVisit={vi.fn()} onBack={vi.fn()} />);
        expect(screen.getByRole('status')).toHaveTextContent('Akila 還沒開始佈置房間喔！');
        expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
        expect(screen.queryByRole('img', { name: /魔王獎盃/ })).not.toBeInTheDocument();
    });

    it('拜訪房間時可以看對方的院子，按 Esc 只回到對方房間', async () => {
        const onBack = vi.fn();
        render(<RoomVisit host={leon} others={[]} onVisit={vi.fn()} onBack={onBack} />);

        fireEvent.click(screen.getByRole('button', { name: '出門到院子' }));
        expect(await screen.findByRole('dialog', { name: 'Leon 的院子' })).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: '蓋小木屋' })).not.toBeInTheDocument();
        fireEvent.keyDown(window, { key: 'Escape' });
        expect(screen.queryByRole('dialog', { name: 'Leon 的院子' })).not.toBeInTheDocument();
        expect(screen.getByRole('dialog', { name: '參觀 Leon 的房間' })).toBeInTheDocument();
        expect(onBack).not.toHaveBeenCalled();
    });
});
