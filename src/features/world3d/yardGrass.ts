/**
 * 院子草地上的小草和野花（一次畫幾千根，用 InstancedMesh 才跑得動）。
 * 院子裡的會在東西底下、高地、房子那裡藏起來；院子外面那一圈不會變。
 * 位置用固定種子算，同一個院子每次都長得一樣。
 */
import * as THREE from 'three';
import { seeded } from './kit';
import { HOUSE_CENTER, HOUSE_DEPTH, HOUSE_WIDTH, itemRect, type YardItem, type YardSeason } from '../yard/yardModel';

/** 一叢草有幾根葉片 */
const BLADES = 2;
const BLADE_COLORS = ['#7EC049', '#8CCB52', '#9AD660', '#86C64C', '#A6DE6A'];
const FLOWER_COLORS = ['#F28E87', '#F3CC67', '#F6F0F7', '#B9A6F0', '#F6A6C1'];
/** 季節的色調（乘在葉片和花的顏色上） */
const BLADE_TINT: Record<YardSeason, string> = { spring: '#FFFFFF', summer: '#F2FFE8', autumn: '#F2D99A', winter: '#DCE8DC' };

interface Tuft {
    x: number;
    z: number;
    y: number;
    /** 院子外面的：不會被東西蓋住 */
    outer: boolean;
}

export interface YardGrass {
    group: THREE.Group;
    /** 東西變了：藏起被蓋住的草和花 */
    setItems(items: readonly YardItem[]): void;
    setSeason(season: YardSeason): void;
}

/**
 * size：院子大小；groundY、outerY：院子裡和院子外地面的高度。
 * 密度大約每格 0.8 叢草、0.18 朵花（院子外面一圈稀一點；手機效能）。
 */
export function buildYardGrass(size: number, groundY: number, outerY: number): YardGrass {
    const random = seeded(size * 131 + 7);
    const half = size / 2;
    const ring = 9;
    const tufts: Tuft[] = [];
    const flowers: Tuft[] = [];
    // 院子裡：每格撒一點，避開邊緣
    for (let i = 0; i < size * size * 0.8; i++) tufts.push({ x: (random() - 0.5) * (size - 0.3), z: (random() - 0.5) * (size - 0.3), y: groundY, outer: false });
    for (let i = 0; i < size * size * 0.18; i++) flowers.push({ x: (random() - 0.5) * (size - 0.4), z: (random() - 0.5) * (size - 0.4), y: groundY, outer: false });
    // 院子外面一圈
    const outerCount = ((size + ring * 2) ** 2 - size ** 2) * 0.25;
    for (let i = 0; i < outerCount; i++) {
        const x = (random() - 0.5) * (size + ring * 2);
        const z = (random() - 0.5) * (size + ring * 2);
        if (Math.abs(x) < half + 0.6 && Math.abs(z) < half + 0.6) continue;
        (random() < 0.12 ? flowers : tufts).push({ x, z, y: outerY, outer: true });
    }

    const bladeGeometry = new THREE.ConeGeometry(0.085, 1, 3, 1, true);
    bladeGeometry.translate(0, 0.5, 0);
    // 葉片很細，背光那面容易變黑：加一點自發光，看起來是亮綠的草
    const bladeMaterial = new THREE.MeshLambertMaterial({ flatShading: true, emissive: '#3E7A22', emissiveIntensity: 0.55 });
    bladeMaterial.userData.own = true;
    const blades = new THREE.InstancedMesh(bladeGeometry, bladeMaterial, tufts.length * BLADES);
    blades.name = 'grass';
    const flowerGeometry = new THREE.IcosahedronGeometry(0.07, 0);
    const flowerMaterial = new THREE.MeshLambertMaterial({ flatShading: true });
    flowerMaterial.userData.own = true;
    const blooms = new THREE.InstancedMesh(flowerGeometry, flowerMaterial, flowers.length);
    blooms.name = 'wildflowers';
    // 小草小花不擋陰影、不接陰影（省效能，也比較亮）
    for (const mesh of [blades, blooms]) {
        mesh.castShadow = false;
        mesh.receiveShadow = false;
        mesh.raycast = () => {};
    }

    // 每根葉片和花的樣子（位置、傾斜、高矮、顏色）先算好
    const bladeMatrices: THREE.Matrix4[] = [];
    const flowerMatrices: THREE.Matrix4[] = [];
    const color = new THREE.Color();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    tufts.forEach((t, i) => {
        for (let k = 0; k < BLADES; k++) {
            const h = 0.16 + random() * 0.16;
            e.set((random() - 0.5) * 0.7, random() * Math.PI, (random() - 0.5) * 0.7);
            q.setFromEuler(e);
            bladeMatrices.push(new THREE.Matrix4().compose(new THREE.Vector3(t.x + (random() - 0.5) * 0.14, t.y, t.z + (random() - 0.5) * 0.14), q, new THREE.Vector3(1, h, 1)));
            blades.setColorAt(i * BLADES + k, color.set(BLADE_COLORS[Math.floor(random() * BLADE_COLORS.length)]));
        }
    });
    flowers.forEach((f, i) => {
        flowerMatrices.push(new THREE.Matrix4().makeTranslation(f.x, f.y + 0.14 + random() * 0.06, f.z));
        blooms.setColorAt(i, color.set(FLOWER_COLORS[Math.floor(random() * FLOWER_COLORS.length)]));
    });
    const hidden = new THREE.Matrix4().makeScale(0, 0, 0);

    const group = new THREE.Group();
    group.add(blades, blooms);

    const setItems = (items: readonly YardItem[]) => {
        // 被蓋住的範圍：每個東西（高地整塊）、房子
        const rects = items.map((item) => {
            const r = itemRect(item);
            return { x0: r.x0 - 0.08, x1: r.x1 + 0.08, z0: r.z0 - 0.08, z1: r.z1 + 0.08 };
        });
        rects.push({ x0: HOUSE_CENTER.x - HOUSE_WIDTH / 2 - 0.3, x1: HOUSE_CENTER.x + HOUSE_WIDTH / 2 + 1.8, z0: HOUSE_CENTER.z - HOUSE_DEPTH / 2 - 0.3, z1: HOUSE_CENTER.z + HOUSE_DEPTH / 2 + 0.3 });
        const covered = (t: Tuft) => !t.outer && rects.some((r) => t.x > r.x0 && t.x < r.x1 && t.z > r.z0 && t.z < r.z1);
        tufts.forEach((t, i) => {
            const hide = covered(t);
            for (let k = 0; k < BLADES; k++) blades.setMatrixAt(i * BLADES + k, hide ? hidden : bladeMatrices[i * BLADES + k]);
        });
        flowers.forEach((f, i) => blooms.setMatrixAt(i, covered(f) ? hidden : flowerMatrices[i]));
        blades.instanceMatrix.needsUpdate = true;
        blooms.instanceMatrix.needsUpdate = true;
    };
    const setSeason = (season: YardSeason) => {
        bladeMaterial.color.set(BLADE_TINT[season]);
        flowerMaterial.color.set(BLADE_TINT[season]);
        // 冬天沒有野花
        blooms.visible = season !== 'winter';
    };
    setItems([]);
    setSeason('summer');
    return { group, setItems, setSeason };
}
