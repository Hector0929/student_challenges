/**
 * 房間家具的 3D 積木模型。
 * 單位：1 = 一格。原點在格子中心的地板上，正面朝 +z（畫面左前方）。
 * 地毯這類 2×2 的東西，原點在 2×2 的正中間。
 * 新增家具時在 FURNITURE（roomModel.ts）加 id，再在這裡補一個模型；沒有模型的 id 會畫成問號箱。
 */
import * as THREE from 'three';
import { box, glow, GLASS, hashSeed, part, seeded } from '../../world3d/kit';

const WOOD = '#a8673a';
const WOOD_LT = '#c98a55';
const WOOD_DK = '#7a4a2a';
const RAINBOW = ['#e05555', '#4a90d9', '#f2c14e', '#5fb36b', '#9b6bd1', '#ef8a3a'];

type Builder = (g: THREE.Group, rnd: () => number) => void;

const MODELS: Record<string, Builder> = {
    bed(g) {
        box(g, 0.9, 0.3, 0.96, 0, 0, 0, WOOD);
        box(g, 0.82, 0.16, 0.86, 0, 0.3, 0.03, '#f4f1ea');
        box(g, 0.86, 0.12, 0.56, 0, 0.42, 0.17, '#5b9bd8');
        box(g, 0.56, 0.12, 0.24, 0, 0.44, -0.28, '#ffffff');
        box(g, 0.9, 0.78, 0.1, 0, 0, -0.45, WOOD);
        box(g, 0.9, 0.08, 0.14, 0, 0.78, -0.45, WOOD_LT);
    },
    desk(g) {
        box(g, 0.92, 0.07, 0.62, 0, 0.58, 0, WOOD_LT);
        for (const a of [-1, 1]) for (const b of [-1, 1]) box(g, 0.07, 0.58, 0.07, a * 0.4, 0, b * 0.25, WOOD);
        box(g, 0.28, 0.06, 0.2, -0.18, 0.65, 0.06, '#e05555');
        box(g, 0.26, 0.06, 0.19, -0.17, 0.71, 0.05, '#4a90d9');
        part(g, 'cyl', 0.1, 0.16, 0.1, 0.28, 0.65, -0.12, '#f2c14e');
    },
    chair(g) {
        box(g, 0.48, 0.07, 0.48, 0, 0.38, 0, WOOD_LT);
        for (const a of [-1, 1]) for (const b of [-1, 1]) box(g, 0.07, 0.38, 0.07, a * 0.19, 0, b * 0.19, WOOD);
        box(g, 0.48, 0.48, 0.07, 0, 0.45, -0.21, WOOD_LT);
    },
    shelf(g, rnd) {
        box(g, 0.88, 1.7, 0.46, 0, 0, -0.2, '#8a5532');
        for (let r = 0; r < 4; r++) {
            const y = 0.14 + r * 0.4;
            box(g, 0.78, 0.04, 0.4, 0, y, -0.17, '#6d4127');
            let x = -0.35;
            while (x < 0.3) {
                const w = 0.06 + rnd() * 0.05;
                box(g, w * 0.9, 0.22 + rnd() * 0.1, 0.3, x + w / 2, y + 0.04, -0.15, RAINBOW[Math.floor(rnd() * RAINBOW.length)]);
                x += w;
            }
        }
    },
    plant(g) {
        part(g, 'pot', 0.46, 0.38, 0.46, 0, 0, 0, '#c4673d', { ry: Math.PI / 4 });
        part(g, 'rock', 0.66, 0.72, 0.66, 0, 0.38, 0, '#4fae52');
        part(g, 'rock', 0.42, 0.5, 0.42, 0.1, 0.8, 0.05, '#6cc56a');
    },
    lamp(g) {
        part(g, 'cyl', 0.38, 0.05, 0.38, 0, 0, 0, '#7a6a5a');
        part(g, 'cyl', 0.05, 1.35, 0.05, 0, 0.05, 0, '#9a8a7a');
        part(g, 'pot', 0.48, 0.42, 0.48, 0, 1.3, 0, glow('#fbe39a', 0.45), { ry: Math.PI / 4, shadow: false });
    },
    toybox(g) {
        box(g, 0.68, 0.46, 0.56, 0, 0, 0, '#3f8fd6');
        box(g, 0.74, 0.11, 0.62, 0, 0.46, 0, '#f6c845');
        part(g, 'ball', 0.16, 0.16, 0.04, 0, 0.17, 0.29, '#ffffff');
        part(g, 'ball', 0.18, 0.18, 0.18, 0.18, 0.56, 0.05, '#e05555');
    },
    beanbag(g) {
        part(g, 'ball', 0.82, 0.48, 0.78, 0, 0, 0, '#ef7fa4');
        part(g, 'ball', 0.58, 0.42, 0.32, 0, 0.24, -0.22, '#e66e96');
    },
    teddy(g) {
        const c = '#b97a45';
        part(g, 'ball', 0.4, 0.4, 0.34, 0, 0, 0, c);
        part(g, 'ball', 0.32, 0.3, 0.28, 0, 0.34, 0.02, c);
        for (const a of [-1, 1]) {
            part(g, 'ball', 0.11, 0.11, 0.08, a * 0.12, 0.58, 0, c);
            part(g, 'ball', 0.12, 0.11, 0.17, a * 0.15, 0.02, 0.11, c);
        }
        part(g, 'ball', 0.13, 0.09, 0.08, 0, 0.4, 0.15, '#e8c9a0');
        box(g, 0.2, 0.06, 0.04, 0, 0.27, 0.16, '#e05555');
    },
    globe(g) {
        part(g, 'cyl', 0.3, 0.05, 0.3, 0, 0, 0, WOOD_DK);
        part(g, 'cyl', 0.05, 0.46, 0.05, 0, 0.05, 0, WOOD_DK);
        part(g, 'ball', 0.48, 0.48, 0.48, 0, 0.46, 0, '#3d8fe0');
        part(g, 'ball', 0.2, 0.17, 0.12, 0.07, 0.7, 0.18, '#4fae52');
        part(g, 'ball', 0.15, 0.19, 0.1, -0.14, 0.56, 0.15, '#4fae52');
    },
    ball(g) {
        part(g, 'ball', 0.42, 0.42, 0.42, 0, 0, 0, '#e05555');
        box(g, 0.44, 0.07, 0.07, 0, 0.18, 0, '#ffffff', { center: false });
        part(g, 'ball', 0.12, 0.12, 0.12, 0.08, 0.3, 0.14, '#ffffff', { shadow: false });
    },
    rug_round(g) {
        part(g, 'cyl', 1.84, 0.03, 1.84, 0, 0, 0, '#f2b25c', { shadow: false });
        part(g, 'cyl', 1.4, 0.04, 1.4, 0, 0, 0, '#f6d48a', { shadow: false });
        part(g, 'cyl', 0.7, 0.05, 0.7, 0, 0, 0, '#f2b25c', { shadow: false });
    },
    rug_stripe(g) {
        const c = ['#8fc2ea', '#ffffff', '#f08a9c', '#ffffff'];
        for (let i = 0; i < 8; i++) box(g, 0.22, 0.03, 1.8, -0.79 + i * 0.226, 0, 0, c[i % 4], { shadow: false });
    },
    trophy(g) {
        box(g, 0.46, 0.34, 0.46, 0, 0, 0, '#7a4e30');
        part(g, 'cyl', 0.1, 0.26, 0.1, 0, 0.34, 0, '#e0a82e');
        part(g, 'pot', 0.44, 0.4, 0.44, 0, 0.6, 0, '#f2c94e', { rx: Math.PI, ry: Math.PI / 4 });
        for (const a of [-1, 1]) part(g, 'ball', 0.12, 0.22, 0.06, a * 0.27, 0.68, 0, '#e0a82e');
        part(g, 'ball', 0.14, 0.14, 0.14, 0, 1.03, 0, '#fff4c2', { shadow: false });
    },
    aquarium(g, rnd) {
        box(g, 0.9, 0.42, 0.56, 0, 0, 0, WOOD);
        box(g, 0.86, 0.06, 0.52, 0, 0.42, 0, '#e6d6a8');
        box(g, 0.86, 0.24, 0.52, 0, 0.48, 0, '#5fb6e8', { shadow: false });
        for (let i = 0; i < 3; i++) part(g, 'ball', 0.13, 0.08, 0.05, -0.25 + i * 0.25, 0.6 + rnd() * 0.15, 0.1 + rnd() * 0.08, i % 2 ? '#f08a3c' : '#f2c14e', { shadow: false });
        part(g, 'cone', 0.1, 0.36, 0.1, 0.28, 0.48, -0.1, '#3fae5a', { shadow: false });
        box(g, 0.88, 0.5, 0.54, 0, 0.42, 0, GLASS, { shadow: false });
        box(g, 0.9, 0.05, 0.56, 0, 0.92, 0, '#3a4a5a');
    },
    piano(g) {
        box(g, 0.92, 0.92, 0.42, 0, 0, -0.22, '#2f2a36');
        box(g, 0.92, 0.07, 0.28, 0, 0.54, 0.12, '#2f2a36');
        box(g, 0.86, 0.04, 0.2, 0, 0.6, 0.12, '#f7f3ec');
        for (let i = 0; i < 7; i++) box(g, 0.05, 0.03, 0.1, -0.36 + i * 0.12, 0.64, 0.07, '#2f2a36', { shadow: false });
        for (const a of [-1, 1]) box(g, 0.07, 0.54, 0.07, a * 0.42, 0, 0.21, '#2f2a36');
        box(g, 0.5, 0.06, 0.26, 0, 0, 0.42, '#2f2a36');
    },
    tent(g) {
        part(g, 'prism', 0.98, 0.9, 0.92, 0, 0, 0, '#f2a64c');
        part(g, 'prism', 1.0, 0.5, 0.48, 0.01, 0, 0.1, '#5a3a22', { shadow: false });
        part(g, 'cyl', 0.04, 0.4, 0.04, 0, 0.88, 0.44, '#7a4a2a');
        box(g, 0.2, 0.12, 0.02, 0.1, 1.14, 0.44, '#e05555');
    },
    fireplace(g) {
        box(g, 0.96, 0.82, 0.5, 0, 0, -0.18, '#9a8f86');
        box(g, 1.02, 0.08, 0.56, 0, 0.82, -0.18, '#7a6f66');
        box(g, 0.5, 0.42, 0.06, 0, 0.06, 0.06, '#2b2320', { shadow: false });
        part(g, 'cone', 0.26, 0.34, 0.2, -0.06, 0.08, 0.06, glow('#ff8a3c', 0.9), { shadow: false });
        part(g, 'cone', 0.18, 0.26, 0.16, 0.1, 0.08, 0.08, glow('#ffd34a', 0.9), { shadow: false });
        box(g, 0.4, 0.06, 0.12, 0, 0.06, 0.1, WOOD_DK, { shadow: false });
    },
    rocket(g) {
        part(g, 'cyl', 0.34, 0.9, 0.34, 0, 0.12, 0, '#f4f1ea');
        part(g, 'cone', 0.36, 0.38, 0.36, 0, 1.02, 0, '#e05555');
        part(g, 'ball', 0.16, 0.16, 0.06, 0, 0.7, 0.17, '#4a90d9', { shadow: false });
        for (let i = 0; i < 3; i++) {
            const a = (i / 3) * Math.PI * 2;
            box(g, 0.06, 0.34, 0.22, Math.sin(a) * 0.2, 0, Math.cos(a) * 0.2, '#e05555', { ry: a });
        }
        part(g, 'cone', 0.18, 0.18, 0.18, 0, -0.02, 0, glow('#ffb34a', 0.8), { rx: Math.PI, shadow: false });
    },
    lantern(g) {
        part(g, 'cyl', 0.3, 0.05, 0.3, 0, 0, 0, WOOD_DK);
        part(g, 'cyl', 0.05, 1.1, 0.05, 0, 0.05, 0, WOOD_DK);
        box(g, 0.4, 0.05, 0.05, 0.16, 1.1, 0, WOOD_DK);
        part(g, 'ball', 0.42, 0.48, 0.42, 0.3, 0.6, 0, glow('#e0392b', 0.6), { shadow: false });
        part(g, 'cyl', 0.24, 0.05, 0.24, 0.3, 1.06, 0, '#e8b33a');
        part(g, 'cyl', 0.24, 0.05, 0.24, 0.3, 0.58, 0, '#e8b33a');
        box(g, 0.04, 0.16, 0.04, 0.3, 0.42, 0, '#e8b33a', { shadow: false });
    },
    moonlamp(g) {
        part(g, 'cyl', 0.34, 0.06, 0.34, 0, 0, 0, '#4a4789');
        part(g, 'cyl', 0.05, 0.42, 0.05, 0, 0.06, 0, '#4a4789');
        part(g, 'ball', 0.62, 0.62, 0.62, 0, 0.5, 0, glow('#ffe58a', 0.7), { shadow: false });
        part(g, 'ball', 0.5, 0.56, 0.5, 0.14, 0.53, 0.12, '#3d3a75', { shadow: false });
    },
    pumpkin(g) {
        for (let i = 0; i < 5; i++) part(g, 'ball', 0.32, 0.46, 0.46, -0.24 + i * 0.12, 0, 0, i % 2 ? '#f08a3c' : '#e5762e');
        part(g, 'cyl', 0.07, 0.16, 0.07, 0, 0.44, 0, '#4f7a42');
        box(g, 0.08, 0.08, 0.02, -0.1, 0.24, 0.23, glow('#ffd34a', 1), { rz: Math.PI / 4, shadow: false });
        box(g, 0.08, 0.08, 0.02, 0.1, 0.24, 0.23, glow('#ffd34a', 1), { rz: Math.PI / 4, shadow: false });
        box(g, 0.22, 0.05, 0.02, 0, 0.12, 0.23, glow('#ffd34a', 1), { shadow: false });
    },
    xmastree(g) {
        part(g, 'pot', 0.32, 0.22, 0.32, 0, 0, 0, '#c4673d', { ry: Math.PI / 4 });
        for (let i = 0; i < 3; i++) part(g, 'cone', 0.9 - i * 0.2, 0.6, 0.9 - i * 0.2, 0, 0.22 + i * 0.38, 0, '#2e9a4b');
        part(g, 'ball', 0.13, 0.13, 0.13, 0, 1.36, 0, glow('#ffd84a', 0.8), { shadow: false });
        const balls: [number, number, string][] = [
            [0.22, 0.46, '#e05555'],
            [-0.18, 0.78, '#4a90d9'],
            [0.1, 0.96, '#f2c14e'],
            [-0.22, 0.42, '#f2c14e'],
        ];
        for (const [x, y, c] of balls) part(g, 'ball', 0.08, 0.08, 0.08, x, y, 0.22, c, { shadow: false });
        box(g, 0.2, 0.18, 0.2, 0.3, 0, 0.28, '#e05555');
        box(g, 0.16, 0.14, 0.16, -0.28, 0, 0.32, '#4a90d9');
    },
};

/** 沒有模型的家具：問號箱，提醒要補模型 */
const MISSING: Builder = (g) => {
    box(g, 0.6, 0.6, 0.6, 0, 0, 0, '#c9c4b6');
    box(g, 0.1, 0.24, 0.02, 0, 0.26, 0.31, '#7a6f66', { shadow: false });
};

export const hasModel = (id: string) => id in MODELS;

/** 建一件家具（每次都是新的 Group，材質與幾何是共用的） */
export function buildFurniture(id: string): THREE.Group {
    const g = new THREE.Group();
    (MODELS[id] ?? MISSING)(g, seeded(hashSeed(id)));
    g.name = id;
    return g;
}
