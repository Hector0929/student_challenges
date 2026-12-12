import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { buildPond, buildProp } from './yardProps3d';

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
        for (const kind of ['pine', 'oak', 'sakura', 'rock', 'flower'] as const) {
            const a = buildProp({ uid: 'i1', kind, rot: 0 }, 'spring');
            expect(snapshot(a)).toEqual(snapshot(buildProp({ uid: 'i1', kind, rot: 0 }, 'spring')));
            expect(a.children.length).toBeGreaterThan(0);
        }
        expect(snapshot(buildProp({ uid: 'i1', kind: 'pine', rot: 0 }, 'summer'))).not.toEqual(snapshot(buildProp({ uid: 'i2', kind: 'pine', rot: 0 }, 'summer')));
    });

    it('都待在自己那一格裡（樹冠可以稍微超出）', () => {
        for (const kind of ['pine', 'oak', 'sakura', 'rock', 'flower'] as const) {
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
});
