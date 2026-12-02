import { describe, expect, it } from 'vitest';
import { MAX_ZOOM, clampCamera, clientToView, fullCamera, gestureCamera, viewBoxOf, zoomAt, type Box } from './roomCamera';

const base: Box = { x: -84, y: -20, w: 648, h: 448 };
// SVG 在螢幕上：寬 648、高 448 像素，左上角在 (100, 50)，所以 1 像素 = 1 單位（z = 1 時）
const rect = { left: 100, top: 50, width: 648, height: 448 };

describe('房間鏡頭', () => {
    it('一開始看到整個場景', () => {
        expect(viewBoxOf(fullCamera(base), base)).toEqual(base);
    });

    it('倍數在 1～3 之間，畫面不會跑到場景外面', () => {
        const c = clampCamera({ z: 10, cx: -9999, cy: 9999 }, base);
        expect(c.z).toBe(MAX_ZOOM);
        const vb = viewBoxOf(c, base);
        expect(vb.x).toBeCloseTo(base.x);
        expect(vb.y + vb.h).toBeCloseTo(base.y + base.h);
        expect(clampCamera({ z: 0.2, cx: 0, cy: 0 }, base)).toEqual(fullCamera(base));
    });

    it('以某一點縮放時，那一點在畫面上的位置不動', () => {
        const c0 = fullCamera(base);
        const [px, py] = [100, 120];
        const before = viewBoxOf(c0, base);
        const c1 = zoomAt(c0, 2, px, py, base);
        const after = viewBoxOf(c1, base);
        expect(c1.z).toBe(2);
        expect((px - after.x) / after.w).toBeCloseTo((px - before.x) / before.w);
        expect((py - after.y) / after.h).toBeCloseTo((py - before.y) / before.h);
        // 縮回 1 倍就回到整個場景
        expect(viewBoxOf(zoomAt(c1, 0.5, px, py, base), base)).toEqual(base);
    });

    it('螢幕座標換成場景座標', () => {
        expect(clientToView(fullCamera(base), base, rect, 100, 50)).toEqual([base.x, base.y]);
        const zoomed = { z: 2, cx: 240, cy: 204 };
        expect(clientToView(zoomed, base, rect, 100 + 324, 50 + 224)).toEqual([240, 204]);
    });

    it('一指拖動：手指底下的點跟著手指走', () => {
        const start = { z: 2, cx: 240, cy: 204 };
        const from: [number, number] = [400, 300];
        const to: [number, number] = [460, 280];
        const grabbed = clientToView(start, base, rect, ...from);
        const c = gestureCamera(start, base, rect, from, to, 1);
        expect(c.z).toBe(2);
        const now = clientToView(c, base, rect, ...to);
        expect(now[0]).toBeCloseTo(grabbed[0]);
        expect(now[1]).toBeCloseTo(grabbed[1]);
    });

    it('兩指縮放：兩指中點底下的點不動，倍數照手指距離', () => {
        const start = fullCamera(base);
        const mid: [number, number] = [420, 260];
        const grabbed = clientToView(start, base, rect, ...mid);
        const c = gestureCamera(start, base, rect, mid, mid, 2);
        expect(c.z).toBe(2);
        const now = clientToView(c, base, rect, ...mid);
        expect(now[0]).toBeCloseTo(grabbed[0]);
        expect(now[1]).toBeCloseTo(grabbed[1]);
        expect(gestureCamera(start, base, rect, mid, mid, 100).z).toBe(MAX_ZOOM);
    });
});
