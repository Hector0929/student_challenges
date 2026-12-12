/**
 * 院子裡的小木屋（積木風）。
 * 單位：1 = 一格。原點在小木屋正中間的地面，正面朝 +z（畫面左前方）。
 * 寬 w（x 方向）、深 d（z 方向）由 yardModel 的 Cabin 決定；屋脊沿著 x 方向。
 * 同樣的參數一定長出同樣的屋子（亂數用參數當種子）。
 */
import * as THREE from 'three';
import { box, glow, hashSeed, NIGHT_GLOW, part, seeded } from './kit';
import type { Cabin, CabinEnv, CabinWall, CabinRoof, YardSeason } from '../yard/yardModel';

export const CABIN_FLOOR_H = 0.25;
export const CABIN_WALL_H = 1.5;
const INSET = 0.1;

const WALL_COLORS: Record<CabinWall, { body: string; trim: string }> = {
    log: { body: '#8E5A33', trim: '#6B3E22' },
    plank: { body: '#B98552', trim: '#7A4A2A' },
    white: { body: '#F3EEE2', trim: '#7A4A2A' },
    stone: { body: '#A9A69C', trim: '#6F6A60' },
};
const ROOF_COLORS: Record<CabinRoof, { main: string; strip: string }> = {
    shingle: { main: '#7B4F31', strip: '#5E3B24' },
    redtile: { main: '#B5483A', strip: '#8E3428' },
    thatch: { main: '#D2AE62', strip: '#B8914A' },
    moss: { main: '#6F8F4B', strip: '#58763A' },
};
const STONE = '#B7B1A2';
/** 門邊壁燈的光暈（共用一份，不會被 disposeTree 釋放） */
const PORCH_HALO = new THREE.MeshBasicMaterial({ color: '#FFB060', transparent: true, opacity: 0.13, depthWrite: false, blending: THREE.AdditiveBlending });

type Face = 'front' | 'back' | 'left' | 'right';
const OPPOSITE: Record<Face, Face> = { front: 'back', back: 'front', left: 'right', right: 'left' };
type CabinShape = Pick<Cabin, 'w' | 'd' | 'wall' | 'roof' | 'door'>;

/** 牆面材質在選單上的代表色（面板的小色塊用） */
export const cabinWallSwatch = (wall: CabinWall) => WALL_COLORS[wall].body;
export const cabinRoofSwatch = (roof: CabinRoof) => ROOF_COLORS[roof].main;

/** 在某一面牆上放東西：回傳的 Group 本地座標 +z 朝牆外、+x 沿著牆 */
function onFace(g: THREE.Object3D, c: CabinShape, face: Face, along: number, y: number) {
    const hw = c.w / 2 - INSET;
    const hd = c.d / 2 - INSET;
    const slot = new THREE.Group();
    if (face === 'front') slot.position.set(along, y, hd);
    if (face === 'back') {
        slot.position.set(-along, y, -hd);
        slot.rotation.y = Math.PI;
    }
    if (face === 'right') {
        slot.position.set(hw, y, -along);
        slot.rotation.y = Math.PI / 2;
    }
    if (face === 'left') {
        slot.position.set(-hw, y, along);
        slot.rotation.y = -Math.PI / 2;
    }
    g.add(slot);
    return slot;
}

const faceLength = (c: CabinShape, face: Face) => (face === 'front' || face === 'back' ? c.w : c.d) - INSET * 2;

function buildWalls(g: THREE.Group, c: CabinShape, rnd: () => number) {
    const { body, trim } = WALL_COLORS[c.wall];
    const iw = c.w - INSET * 2;
    const id = c.d - INSET * 2;
    box(g, iw, CABIN_WALL_H, id, 0, CABIN_FLOOR_H, 0, body);

    if (c.wall === 'log') {
        const rows = 7;
        for (let i = 0; i < rows; i++) {
            const y = CABIN_FLOOR_H + 0.11 + i * (CABIN_WALL_H - 0.1) / rows;
            const color = i % 2 ? '#94603A' : '#A0673A';
            for (const s of [-1, 1]) {
                part(g, 'cyl', 0.24, iw + 0.16, 0.24, 0, y, s * (id / 2), color, { center: true, rz: Math.PI / 2 });
                part(g, 'cyl', 0.24, id + 0.16, 0.24, s * (iw / 2), y + 0.1, 0, color, { center: true, rx: Math.PI / 2 });
            }
        }
        return;
    }

    // 其他材質：四角的柱子和牆腳
    for (const a of [-1, 1]) for (const b of [-1, 1]) box(g, 0.14, CABIN_WALL_H, 0.14, a * (iw / 2), CABIN_FLOOR_H, b * (id / 2), trim);
    box(g, iw + 0.04, 0.14, id + 0.04, 0, CABIN_FLOOR_H, 0, trim);

    if (c.wall === 'plank') {
        // 直條木板：深淺交錯的細線
        for (const face of ['front', 'right'] as Face[]) {
            const len = faceLength(c, face);
            for (let t = -len / 2 + 0.3; t < len / 2 - 0.15; t += 0.3) box(onFace(g, c, face, t, CABIN_FLOOR_H + 0.14), 0.03, CABIN_WALL_H - 0.14, 0.03, 0, 0, 0.01, trim, { shadow: false });
        }
    }
    if (c.wall === 'white') {
        // 白牆上的木頭橫樑
        for (const face of ['front', 'right', 'back', 'left'] as Face[]) box(onFace(g, c, face, 0, CABIN_FLOOR_H + CABIN_WALL_H - 0.16), faceLength(c, face), 0.12, 0.05, 0, 0, 0.01, trim, { shadow: false });
    }
    if (c.wall === 'stone') {
        // 凸出來的石塊
        const tones = ['#9C998F', '#B6B2A6', '#8E8A80'];
        for (const face of ['front', 'right', 'back', 'left'] as Face[]) {
            const len = faceLength(c, face);
            const count = Math.round(len * 2.5);
            for (let i = 0; i < count; i++) {
                const slot = onFace(g, c, face, (rnd() - 0.5) * (len - 0.3), CABIN_FLOOR_H + 0.15 + rnd() * (CABIN_WALL_H - 0.4));
                box(slot, 0.22 + rnd() * 0.18, 0.12 + rnd() * 0.08, 0.05, 0, 0, 0.01, tones[i % tones.length], { shadow: false });
            }
        }
    }
}

function buildDoor(g: THREE.Group, c: CabinShape, season: YardSeason) {
    const face: Face = c.door;
    const slot = onFace(g, c, face, 0, CABIN_FLOOR_H);
    slot.name = 'door';
    box(slot, 0.84, 1.24, 0.06, 0, 0, 0.02, '#5A3520');
    box(slot, 0.68, 1.12, 0.08, 0, 0, 0.05, '#7C492E');
    box(slot, 0.5, 0.42, 0.04, 0, 0.55, 0.1, '#A9693D', { shadow: false });
    part(slot, 'ball', 0.09, 0.09, 0.09, 0.22, 0.6, 0.12, '#F1D074', { center: true, shadow: false });
    // 門邊的壁燈（晚上有光暈）
    box(slot, 0.06, 0.06, 0.16, -0.58, 1.02, 0.08, '#3F3427', { shadow: false });
    box(slot, 0.14, 0.18, 0.14, -0.58, 0.88, 0.16, glow('#FFC46B', 0.85), { shadow: false });
    box(slot, 0.18, 0.04, 0.18, -0.58, 1.06, 0.16, '#3F3427', { shadow: false });
    const lamp = part(slot, 'ball', 0.9, 0.9, 0.9, -0.58, 0.97, 0.3, PORCH_HALO, { center: true, shadow: false });
    lamp.name = NIGHT_GLOW;
    lamp.visible = false;
    lamp.receiveShadow = false;
    // 門前台階
    box(slot, 1, 0.13, 0.42, 0, -CABIN_FLOOR_H, 0.3, STONE);
    box(slot, 0.84, 0.12, 0.26, 0, -CABIN_FLOOR_H + 0.12, 0.22, STONE);
    if (season === 'summer') {
        const lanterns = new THREE.Group();
        lanterns.name = 'lantern';
        for (const a of [-1, 1]) {
            box(lanterns, 0.03, 0.18, 0.03, a * 0.6, 1.26, 0.16, '#3F3427', { shadow: false });
            part(lanterns, 'ball', 0.2, 0.26, 0.2, a * 0.6, 1.15, 0.16, glow('#FF8A3D', 0.8), { center: true, shadow: false });
        }
        slot.add(lanterns);
    }
    return slot;
}

function buildWindows(g: THREE.Group, c: CabinShape, season: YardSeason) {
    const window = (slot: THREE.Group) => {
        box(slot, 0.62, 0.56, 0.05, 0, 0, 0.02, '#F8E7C3');
        box(slot, 0.5, 0.44, 0.05, 0, 0.06, 0.04, '#5A9CAF', { shadow: false });
        // 晚上窗戶亮起來（白天藏著）
        const lit = box(slot, 0.5, 0.44, 0.05, 0, 0.06, 0.05, glow('#FFD27A', 0.95), { shadow: false });
        lit.name = NIGHT_GLOW;
        lit.visible = false;
        box(slot, 0.04, 0.44, 0.05, 0, 0.06, 0.06, '#F8E7C3', { shadow: false });
        box(slot, 0.7, 0.06, 0.12, 0, -0.04, 0.06, '#F8E7C3', { shadow: false });
        // 兩邊的窗板和窗下的小花箱
        for (const a of [-1, 1]) box(slot, 0.16, 0.5, 0.04, a * 0.42, 0.02, 0.03, '#5F8F7A', { shadow: false });
        box(slot, 0.6, 0.12, 0.16, 0, -0.18, 0.1, '#8A5532', { shadow: false });
        const blooms = season === 'winter' ? ['#F1F7F3'] : season === 'autumn' ? ['#E08A3C', '#F2C14E'] : ['#F28E87', '#F3CC67', '#F6A6C1'];
        for (let i = 0; i < 4; i++) part(slot, 'ball', 0.11, 0.1, 0.11, -0.2 + i * 0.13, -0.04, 0.12, blooms[i % blooms.length], { center: true, shadow: false });
    };
    const y = CABIN_FLOOR_H + 0.55;
    for (const face of ['front', 'right', 'back', 'left'] as Face[]) {
        const len = faceLength(c, face);
        if (face === c.door) {
            if (len >= 3.6) for (const s of [-1, 1]) window(onFace(g, c, face, s * (len / 2 - 0.65), y));
            continue;
        }
        if (len >= 4.5) for (const s of [-1, 1]) window(onFace(g, c, face, s * len * 0.25, y));
        else window(onFace(g, c, face, 0, y));
    }
}

function buildRoof(g: THREE.Group, c: CabinShape, env: CabinEnv, season: YardSeason, rnd: () => number) {
    const { body } = WALL_COLORS[c.wall];
    const { main, strip } = ROOF_COLORS[c.roof];
    const y0 = CABIN_FLOOR_H + CABIN_WALL_H;
    const rise = 0.45 + c.d * 0.18;
    const run = c.d / 2 - INSET;
    const angle = Math.atan2(rise, run);
    const slope = Math.hypot(run, rise) + 0.35;
    const thick = c.roof === 'thatch' ? 0.26 : 0.14;
    const roof = new THREE.Group();
    roof.name = 'roof';
    g.add(roof);

    // 山牆（三角形的牆）
    part(roof, 'prism', c.w - INSET * 2, rise, c.d - INSET * 2, 0, y0, 0, body);

    /** 沿著屋頂斜面的位置：t = 0 在屋脊，t = 1 在屋簷 */
    const along = (s: number, t: number, lift = 0): [number, number] => [s * run * t + s * Math.sin(angle) * lift, y0 + rise * (1 - t) + Math.cos(angle) * lift];

    for (const s of [-1, 1]) {
        const [z, y] = along(s, 0.5, thick / 2 + 0.02);
        box(roof, c.w + 0.4, thick, slope, 0, y, z, main, { center: true, rx: s * angle });
        if (c.roof === 'shingle' || c.roof === 'redtile') {
            for (let t = 0.2; t < 1.05; t += 0.22) {
                const [sz, sy] = along(s, t, thick + 0.03);
                box(roof, c.w + 0.42, 0.05, 0.07, 0, sy, sz, strip, { center: true, rx: s * angle, shadow: false });
            }
        }
        if (c.roof === 'thatch') {
            const [ez, ey] = along(s, 1.12, 0);
            box(roof, c.w + 0.46, 0.12, 0.16, 0, ey, ez, strip, { center: true, rx: s * angle, shadow: false });
        }
        if (c.roof === 'moss') {
            for (let i = 0; i < Math.round(c.w * 1.5); i++) {
                const [bz, by] = along(s, 0.15 + rnd() * 0.8, thick);
                part(roof, 'ball', 0.3, 0.12, 0.26, (rnd() - 0.5) * c.w, by, bz, i % 2 ? '#7FA257' : strip, { center: true, shadow: false });
            }
        }
        if (season === 'winter') {
            // 雪只蓋靠屋脊的上半段，屋簷露出屋頂原本的顏色（才看得出是哪一種屋頂）
            const [nz, ny] = along(s, 0.28, thick + 0.05);
            const snow = box(roof, c.w + 0.42, 0.08, slope * 0.56, 0, ny, nz, '#F3F7F5', { center: true, rx: s * angle, shadow: false });
            snow.name = 'snow';
        }
    }
    // 屋脊
    box(roof, c.w + 0.46, 0.12, 0.22, 0, y0 + rise + thick - 0.02, 0, season === 'winter' ? '#F3F7F5' : strip, { center: true });

    // 煙囪
    const chimney = new THREE.Group();
    chimney.name = 'chimney';
    const cx = -c.w / 2 + 0.6;
    const cz = -run * 0.45;
    const base = y0 + rise * (1 - 0.45) - 0.1;
    box(chimney, 0.34, rise * 0.45 + 0.55, 0.34, cx, base, cz, c.wall === 'stone' ? '#8E8A80' : '#9B573A');
    box(chimney, 0.42, 0.1, 0.42, cx, base + rise * 0.45 + 0.55, cz, '#5E4A3A');
    // 煙囪冒的煙（幾團白煙往上飄、慢慢變大；引擎用 userData.animate 讓它動）
    const smoke = new THREE.Group();
    smoke.name = 'smoke';
    smoke.position.set(cx, base + rise * 0.45 + 0.75, cz);
    for (let i = 0; i < 3; i++) part(smoke, 'ball', 0.24, 0.22, 0.24, 0, i * 0.32, 0, '#F4F4F2', { center: true, shadow: false });
    chimney.add(smoke);
    roof.add(chimney);

    // 林間：屋頂長青苔
    if (env === 'wood') {
        const moss = new THREE.Group();
        moss.name = 'moss';
        for (let i = 0; i < 6 + Math.round(c.w); i++) {
            const s = i % 2 ? 1 : -1;
            const [mz, my] = along(s, 0.25 + rnd() * 0.7, thick + 0.02);
            part(moss, 'rock', 0.34 + rnd() * 0.3, 0.1, 0.3 + rnd() * 0.2, (rnd() - 0.5) * (c.w - 0.3), my, mz, i % 3 ? '#6E9A45' : '#5C8A3A', { center: true, rx: s * angle, shadow: false });
        }
        roof.add(moss);
    }
}

function buildSurroundings(g: THREE.Group, c: CabinShape, env: CabinEnv, season: YardSeason, rnd: () => number) {
    if (env === 'water') {
        // 水邊：門前的木棧台
        const deck = onFace(g, c, c.door, 0, 0);
        deck.name = 'deck';
        for (let i = 0; i < 4; i++) box(deck, 1.5, 0.08, 0.26, 0, 0.12, 0.62 + i * 0.28, i % 2 ? '#A8673A' : '#B8774A');
        for (const a of [-1, 1]) for (const b of [0.55, 1.45]) part(deck, 'cyl', 0.12, 0.2, 0.12, a * 0.66, -0.08, b, '#6B3E22');
    }
    if (env === 'open') {
        // 草地：門邊的小花圃
        const bed = onFace(g, c, c.door, Math.min(0.95, faceLength(c, c.door) / 2 - 0.3), 0);
        bed.name = 'flowerbed';
        box(bed, 0.6, 0.14, 0.34, 0, 0, 0.26, '#8A5532');
        const colors = season === 'autumn' ? ['#E08A3C', '#F2C14E'] : season === 'winter' ? ['#E8F1EB', '#C9D6D0'] : ['#F28E87', '#F3CC67', '#EBDDF7'];
        for (let i = 0; i < 5; i++) part(bed, 'ball', 0.12, 0.12, 0.12, -0.22 + i * 0.11, 0.2, 0.2 + rnd() * 0.12, colors[i % colors.length], { center: true, shadow: false });
    }
}

/** 依參數長出一棟小木屋（新的 Group，用完記得 disposeTree） */
export function buildCabin(c: CabinShape, env: CabinEnv, season: YardSeason): THREE.Group {
    const g = new THREE.Group();
    g.name = 'cabin';
    g.userData.signature = cabinSignature(c, env, season);
    const rnd = seeded(hashSeed(g.userData.signature));
    box(g, c.w, CABIN_FLOOR_H, c.d, 0, 0, 0, '#9A8F7A');
    // 地基四周的石塊
    for (let i = 0; i < Math.round((c.w + c.d) * 1.5); i++) {
        const t = rnd();
        const side = Math.floor(rnd() * 4);
        const [x, z] = side === 0 ? [(t - 0.5) * c.w, c.d / 2] : side === 1 ? [c.w / 2, (t - 0.5) * c.d] : side === 2 ? [(t - 0.5) * c.w, -c.d / 2] : [-c.w / 2, (t - 0.5) * c.d];
        part(g, 'rock', 0.24, 0.16, 0.2, x, -0.02, z, i % 2 ? '#B7B1A2' : '#A59F90', { ry: rnd() * 3, shadow: false });
    }
    // 背面的一小堆柴
    const pile = onFace(g, c, OPPOSITE[c.door], Math.min(0.7, c.w / 2 - 0.5), 0);
    pile.name = 'woodpile';
    for (const [x, y] of [[-0.18, 0.08], [0, 0.08], [0.18, 0.08], [-0.09, 0.24], [0.09, 0.24], [0, 0.4]] as const) {
        part(pile, 'cyl', 0.16, 0.5, 0.16, x, y, 0.22, '#9A6A3E', { center: true, rx: Math.PI / 2, shadow: false });
    }
    buildWalls(g, c, rnd);
    buildDoor(g, c, season);
    buildWindows(g, c, season);
    buildRoof(g, c, env, season, rnd);
    buildSurroundings(g, c, env, season, rnd);
    const smoke = g.getObjectByName('smoke');
    if (smoke) {
        // 每團煙從煙囪口往上飄 1 格，越高越大，飄到頂又從煙囪口重新開始
        const place = (t: number) =>
            smoke.children.forEach((puff, i) => {
                const k = (t * 0.35 + i / smoke.children.length) % 1;
                puff.position.set(Math.sin(k * 3 + i) * 0.08, k * 1.0, k * 0.1);
                puff.scale.set(0.16 + k * 0.32, 0.15 + k * 0.28, 0.16 + k * 0.32);
            });
        place(0);
        g.userData.animate = place;
    }
    return g;
}

/** 模型的樣子只跟這些有關；一樣就不用重蓋 */
export const cabinSignature = (c: CabinShape, env: CabinEnv, season: YardSeason) => [c.w, c.d, c.wall, c.roof, c.door, env, season].join('|');
