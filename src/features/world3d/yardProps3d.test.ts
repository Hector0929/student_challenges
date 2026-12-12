import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { buildFence, buildHill, buildPath, buildPond, buildProp, buildWaterfall, LEVEL_HEIGHT, NIGHT_GLOW } from './yardProps3d';

const snapshot = (g: THREE.Object3D) => {
    g.updateMatrixWorld(true);
    const out: string[] = [];
    g.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) out.push(o.matrixWorld.elements.map((n) => n.toFixed(4)).join(','));
    });
    return out;
};
const size = (g: THREE.Object3D) => new THREE.Box3().setFromObject(g).getSize(new THREE.Vector3());

describe('院子擺設的 3D 模型', () => {
    it('同一個編號每次長得一樣，不同編號會有一點不一樣', () => {
        for (const kind of ['pine', 'oak', 'sakura', 'rock', 'flower', 'stairs', 'lantern', 'bush', 'barrel', 'crate', 'bench', 'stall'] as const) {
            const a = buildProp({ uid: 'i1', kind, rot: 0 }, 'spring');
            expect(snapshot(a)).toEqual(snapshot(buildProp({ uid: 'i1', kind, rot: 0 }, 'spring')));
            expect(a.children.length).toBeGreaterThan(0);
        }
        expect(snapshot(buildProp({ uid: 'i1', kind: 'pine', rot: 0 }, 'summer'))).not.toEqual(snapshot(buildProp({ uid: 'i2', kind: 'pine', rot: 0 }, 'summer')));
    });

    it('都待在自己那一格裡（樹冠可以稍微超出）', () => {
        for (const kind of ['pine', 'oak', 'sakura', 'rock', 'flower', 'bush', 'barrel', 'crate', 'bench'] as const) {
            const s = size(buildProp({ uid: 'i3', kind, rot: 1 }, 'summer'));
            expect(s.x, kind).toBeLessThan(2);
            expect(s.z, kind).toBeLessThan(2);
        }
    });

    it('冬天樹上有雪', () => {
        const pine = buildProp({ uid: 'i1', kind: 'pine', rot: 0 }, 'winter');
        expect(pine.children.length).toBeGreaterThan(buildProp({ uid: 'i1', kind: 'pine', rot: 0 }, 'summer').children.length);
    });

    it('池塘依寬和深長大', () => {
        const small = size(buildPond({ uid: 'p', w: 2, d: 2 }, 'summer'));
        const big = size(buildPond({ uid: 'p', w: 5, d: 3 }, 'summer'));
        expect(small.x).toBeCloseTo(2, 0);
        expect(big.x).toBeGreaterThan(4.5);
        expect(big.z).toBeGreaterThan(2.5);
    });

    it('高地 2×2、一層高；階梯往 +z 爬到一層高', () => {
        const hill = buildHill({ uid: 'h', level: 2 }, 'summer');
        const box = new THREE.Box3().setFromObject(hill);
        expect(box.max.y).toBeCloseTo(LEVEL_HEIGHT, 1);
        expect(box.min.y).toBeCloseTo(0, 1);
        expect(size(hill).x).toBeLessThan(2.3);
        const stairs = buildProp({ uid: 's', kind: 'stairs', rot: 0 }, 'summer');
        const meshes: THREE.Mesh[] = [];
        stairs.traverse((o) => (o as THREE.Mesh).isMesh && meshes.push(o as THREE.Mesh));
        const tallest = meshes.reduce((a, b) => (b.scale.y > a.scale.y ? b : a));
        expect(tallest.scale.y).toBeCloseTo(LEVEL_HEIGHT);
        expect(tallest.position.z).toBeGreaterThan(0);
    });

    it('瀑布從懸崖頂流到地面，靠著 +z 的懸崖；會動，冬天結冰不動', () => {
        const fall = buildWaterfall({ uid: 'w', rot: 0, drop: 2, intoPond: false }, 'summer');
        const b = new THREE.Box3().setFromObject(fall);
        expect(b.max.y).toBeGreaterThan(2 * LEVEL_HEIGHT - 0.1);
        expect(b.max.y).toBeLessThan(2 * LEVEL_HEIGHT + 0.2);
        expect(b.min.y).toBeCloseTo(0, 1);
        expect(b.max.z).toBeGreaterThan(0.5);
        expect(typeof fall.userData.animate).toBe('function');
        const before = snapshot(fall);
        fall.userData.animate(1.3);
        expect(snapshot(fall)).not.toEqual(before);
        const ice = buildWaterfall({ uid: 'w', rot: 0, drop: 2, intoPond: false }, 'winter');
        expect(ice.userData.animate).toBeUndefined();
        // 流進池塘：沒有自己的水潭
        expect(buildWaterfall({ uid: 'w', rot: 0, drop: 1, intoPond: true }, 'summer').children.length).toBeLessThan(buildWaterfall({ uid: 'w', rot: 0, drop: 1, intoPond: false }, 'summer').children.length);
        expect(buildWaterfall({ uid: 'w', rot: 1, drop: 1, intoPond: false }, 'summer').rotation.y).toBeCloseTo(Math.PI / 2);
    });

    it('圍籬往有連的方向伸出橫木；都沒連就照方向擺一段直的', () => {
        const alone = size(buildFence({ uid: 'f', rot: 0, links: [false, false, false, false] }, 'summer'));
        expect(alone.z).toBeCloseTo(1, 1);
        expect(alone.x).toBeLessThan(0.2);
        const turned = size(buildFence({ uid: 'f', rot: 1, links: [false, false, false, false] }, 'summer'));
        expect(turned.x).toBeCloseTo(1, 1);
        // 轉角：往 +z 和 +x
        const corner = new THREE.Box3().setFromObject(buildFence({ uid: 'f', rot: 0, links: [true, true, false, false] }, 'summer'));
        expect(corner.max.x).toBeCloseTo(0.5, 1);
        expect(corner.max.z).toBeCloseTo(0.5, 1);
        expect(corner.min.x).toBeCloseTo(-0.07, 1);
    });

    it('石燈籠有晚上才打開的光暈', () => {
        const lantern = buildProp({ uid: 'l', kind: 'lantern', rot: 0 }, 'summer');
        const glows: THREE.Object3D[] = [];
        lantern.traverse((o) => o.name === NIGHT_GLOW && glows.push(o));
        expect(glows).toHaveLength(1);
        expect(glows[0].visible).toBe(false);
    });

    it('小攤子 2×1：沿 x 兩格寬、一格深', () => {
        const s2 = size(buildProp({ uid: 's', kind: 'stall', rot: 0 }, 'summer'));
        expect(s2.x).toBeGreaterThan(1.6);
        expect(s2.x).toBeLessThan(2.2);
        expect(s2.z).toBeLessThan(1.2);
    });

    it('步道：沒連是幾塊石板；轉角的石板排在弧線上（不經過格子中心）', () => {
        const alone = buildPath({ uid: 'p', links: [false, false, false, false] }, 'summer');
        expect(alone.children.length).toBeGreaterThan(1);
        const corner = buildPath({ uid: 'p', links: [true, true, false, false] }, 'summer');
        const stones = corner.children.filter((c) => (c as THREE.Mesh).scale.y === 0.05);
        expect(stones).toHaveLength(3);
        // 弧線以 (+0.5, +0.5) 那個角為圓心、半徑 0.5
        for (const st of stones) expect(Math.hypot(st.position.x - 0.5, st.position.z - 0.5)).toBeCloseTo(0.5, 1);
        expect(snapshot(corner)).toEqual(snapshot(buildPath({ uid: 'p', links: [true, true, false, false] }, 'summer')));
    });
});
