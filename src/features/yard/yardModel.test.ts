import { describe, expect, it } from 'vitest';
import { findPath, roomDoorTile, yardDoorPosition, yardPointKey, yardSeason } from './yardModel';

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

    describe('院子四季', () => {
        it('依月份區分春夏秋冬，包括跨年的冬天', () => {
            expect([1, 3, 6, 9, 12].map(yardSeason)).toEqual(['winter', 'spring', 'summer', 'autumn', 'winter']);
        });
    });

    it('不能從障礙物起步或斜穿牆角', () => {
        expect(findPath({ x: 0, z: 0 }, { x: 1, z: 1 }, new Set([yardPointKey(0, 0)]), 2)).toBeNull();
        expect(findPath({ x: 0, z: 0 }, { x: 1, z: 1 }, new Set([yardPointKey(1, 0), yardPointKey(0, 1)]), 2)).toBeNull();
    });

    it('7、8、9 格房間的門都靠左牆前方，並隨房間尺寸移動', () => {
        expect([7, 8, 9].map(roomDoorTile)).toEqual([
            { x: 0, z: 6 },
            { x: 0, z: 7 },
            { x: 0, z: 8 },
        ]);
    });

    it('室外房門在相同牆面及相對位置，隨房間擴建而移動', () => {
        for (const n of [7, 8, 9]) {
            const door = roomDoorTile(n);
            const position = yardDoorPosition(n);
            expect(position.x).toBeCloseTo(2.3);
            expect(position.z).toBeCloseTo(-7 - 4.1 * ((door.z + 0.5) / n - 0.5));
        }
    });
});
