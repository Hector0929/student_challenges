import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { buildCabin } from './cabin3d';
import { DEFAULT_CABIN, type Cabin } from '../yard/yardModel';

const snapshot = (g: THREE.Object3D) => {
    g.updateMatrixWorld(true);
    const out: string[] = [];
    g.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) out.push(o.matrixWorld.elements.map((n) => n.toFixed(4)).join(','));
    });
    return out;
};
const find = (g: THREE.Object3D, name: string) => g.getObjectByName(name);
const size = (g: THREE.Object3D) => new THREE.Box3().setFromObject(g).getSize(new THREE.Vector3());
const cabin = (over: Partial<Cabin> = {}): Cabin => ({ ...DEFAULT_CABIN, ...over });

describe('3D 小木屋', () => {
    it('同樣的參數長出一模一樣的屋子', () => {
        for (const wall of ['log', 'plank', 'white', 'stone'] as const) {
            const c = cabin({ wall, roof: 'moss', w: 4, d: 5 });
            expect(snapshot(buildCabin(c, 'wood', 'winter'))).toEqual(snapshot(buildCabin(c, 'wood', 'winter')));
        }
    });

    it('依寬和深長大', () => {
        const small = size(buildCabin(cabin({ w: 2, d: 2 }), 'open', 'spring'));
        const big = size(buildCabin(cabin({ w: 5, d: 6 }), 'open', 'spring'));
        expect(big.x).toBeGreaterThan(small.x + 2.5);
        expect(big.z).toBeGreaterThan(small.z + 3.5);
        expect(big.y).toBeGreaterThan(small.y);
    });

    it('門在選的那一面', () => {
        const where = (door: Cabin['door']) => {
            const g = buildCabin(cabin({ door, w: 3, d: 4 }), 'open', 'spring');
            g.updateMatrixWorld(true);
            return find(g, 'door')!.getWorldPosition(new THREE.Vector3());
        };
        expect(where('front').z).toBeCloseTo(1.9);
        expect(where('right').x).toBeCloseTo(1.4);
        expect(where('left').x).toBeCloseTo(-1.4);
    });

    it('環境配件：水邊木棧台、林間青苔、田邊稻草堆、草地花圃', () => {
        const parts = (env: 'water' | 'wood' | 'field' | 'open') => ['deck', 'moss', 'hay', 'flowerbed'].filter((n) => find(buildCabin(cabin(), env, 'spring'), n));
        expect(parts('water')).toEqual(['deck']);
        expect(parts('wood')).toEqual(['moss']);
        expect(parts('field')).toEqual(['hay']);
        expect(parts('open')).toEqual(['flowerbed']);
    });

    it('冬天屋頂積雪、夏天門口掛燈籠', () => {
        expect(find(buildCabin(cabin(), 'open', 'winter'), 'snow')).toBeTruthy();
        expect(find(buildCabin(cabin(), 'open', 'summer'), 'snow')).toBeFalsy();
        expect(find(buildCabin(cabin(), 'open', 'summer'), 'lantern')).toBeTruthy();
        expect(find(buildCabin(cabin(), 'open', 'autumn'), 'lantern')).toBeFalsy();
    });
});
