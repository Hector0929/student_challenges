import { describe, expect, it } from 'vitest';
import { findPath, roomDoorTile, yardPointKey } from './yardModel';

describe('院子尋路', () => {
    it('會繞過障礙物，並從起點走到終點', () => {
        const blocked = new Set([yardPointKey(2, 1)]);
        const path = findPath({ x: 0, z: 1 }, { x: 4, z: 1 }, blocked, 6);

        expect(path?.[0]).toEqual({ x: 0, z: 1 });
        expect(path?.at(-1)).toEqual({ x: 4, z: 1 });
        expect(path?.some((point) => blocked.has(yardPointKey(point.x, point.z)))).toBe(false);
        expect(path!.length).toBeGreaterThan(4);
        for (let i = 1; i < path!.length; i++) {
            expect(Math.abs(path![i].x - path![i - 1].x)).toBeLessThanOrEqual(1);
            expect(Math.abs(path![i].z - path![i - 1].z)).toBeLessThanOrEqual(1);
        }
    });

    it('被障礙完全隔開時回傳 null', () => {
        const blocked = new Set(Array.from({ length: 6 }, (_, x) => yardPointKey(x, 2)));
        expect(findPath({ x: 1, z: 1 }, { x: 1, z: 3 }, blocked, 6)).toBeNull();
    });

    it('7、8、9 格房間的門都靠左牆前方，並隨房間尺寸移動', () => {
        expect([7, 8, 9].map(roomDoorTile)).toEqual([
            { x: 0, z: 6 },
            { x: 0, z: 7 },
            { x: 0, z: 8 },
        ]);
    });
});
