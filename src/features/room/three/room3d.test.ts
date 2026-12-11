import { describe, expect, it } from 'vitest';
import { FURNITURE, GRID, tileCenter } from '../roomModel';
import { hasModel } from './furniture3d';
import { groundFromView } from './RoomWorld';

describe('3D 房間', () => {
    it('每一件家具都有 3D 模型（新增家具時記得補）', () => {
        const missing = FURNITURE.filter((f) => !hasModel(f.id)).map((f) => f.id);
        expect(missing).toEqual([]);
    });

    it('世界座標和舊 SVG 的格子位置一致：格子中心換回世界剛好在格子正中間', () => {
        for (const [x, y] of [
            [0, 0],
            [3, 3],
            [6, 1],
            [2, 5],
        ]) {
            const [px, py] = tileCenter(x, y);
            const [wx, wz] = groundFromView(px, py);
            expect(wx).toBeCloseTo(-GRID / 2 + x + 0.5, 5);
            expect(wz).toBeCloseTo(-GRID / 2 + y + 0.5, 5);
        }
    });
});
