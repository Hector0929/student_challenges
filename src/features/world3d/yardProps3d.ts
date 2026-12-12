/**
 * 院子裡買來的擺設：松樹、圓圓樹、櫻花樹、石頭、花叢、池塘、高地、階梯、瀑布、石燈籠、步道、圍籬
 * （積木風，和小木屋同一套 kit）。原點在格子中心的地面，同一個編號每次長得一樣（用 uid 當亂數種子）。
 *
 * 晚上才亮的光暈取名 NIGHT_GLOW，引擎依時間打開或關掉；
 * 會動的東西（瀑布）在 userData.animate 放一個 (秒數) => void，減少動態時引擎不呼叫。
 */
import * as THREE from 'three';
import { box, glow, hashSeed, NIGHT_GLOW, part, seeded } from './kit';
import type { HillItem, PondItem, PropItem, YardSeason } from '../yard/yardModel';

type PropShape = Pick<PropItem, 'uid' | 'rot'> & { kind: BuilderKind };
type PondShape = Pick<PondItem, 'uid' | 'w' | 'd'>;

function buildPine(g: THREE.Group, season: YardSeason, rnd: () => number) {
    // 三層低多邊形的亮綠松樹（和房間外圍的樹同一種綠），下層深、上層亮
    const s = 0.92 + rnd() * 0.2;
    part(g, 'cyl', 0.3 * s, 0.75 * s, 0.3 * s, 0, 0, 0, '#7C4D2B');
    const greens = season === 'autumn' ? ['#5E9437', '#6FA43E', '#86B24A'] : ['#46912B', '#56A637', '#6CC56E'];
    const tiers = [
        [1.6, 1.35, 0.42],
        [1.28, 1.2, 0.98],
        [0.92, 1.05, 1.5],
    ] as const;
    tiers.forEach(([w, h, y], i) => {
        part(g, 'cone', w * s, h * s, w * s, (rnd() - 0.5) * 0.06, y * s, (rnd() - 0.5) * 0.06, greens[i], { ry: rnd() * Math.PI });
        if (season === 'winter') part(g, 'cone', w * 0.62 * s, h * 0.5 * s, w * 0.62 * s, 0, (y + h * 0.5) * s, 0, '#F1F7F3', { ry: rnd() * Math.PI, shadow: false });
    });
}

function buildOak(g: THREE.Group, season: YardSeason, rnd: () => number) {
    const s = 0.9 + rnd() * 0.2;
    part(g, 'cyl', 0.32 * s, 1.1 * s, 0.32 * s, 0, 0, 0, '#7C4D2B');
    part(g, 'cyl', 0.13 * s, 0.6 * s, 0.13 * s, 0.22 * s, 0.85 * s, 0, '#7C4D2B', { rz: -0.7 });
    part(g, 'cyl', 0.13 * s, 0.55 * s, 0.13 * s, -0.2 * s, 0.9 * s, 0.05 * s, '#7C4D2B', { rz: 0.7 });
    const leaves = { spring: ['#6CB842', '#86CC55', '#9AD866'], summer: ['#4FA23A', '#5FB646', '#72C653'], autumn: ['#D9832F', '#E6A93A', '#F0C14C'], winter: ['#A89C80', '#B8AD93', '#C7BEA8'] }[season];
    // 下面深一點、上面亮一點，一團一團的樹冠
    const clusters = [
        [0, 1.5, 0, 1.45, 0],
        [0.42, 1.75, 0.2, 0.95, 1],
        [-0.42, 1.72, -0.15, 0.95, 1],
        [0.1, 1.85, -0.45, 0.95, 1],
        [-0.15, 2.2, 0.15, 1.0, 2],
        [0.35, 2.3, -0.1, 0.7, 2],
    ] as const;
    for (const [x, y, z, r, tone] of clusters) part(g, 'ball', r * s, r * 0.85 * s, r * s, x * s, y * s, z * s, leaves[tone], { center: true, ry: rnd() * 3 });
    if (season === 'winter') part(g, 'ball', 1.0 * s, 0.4 * s, 1.0 * s, 0, 2.55 * s, 0, '#F1F7F3', { center: true, shadow: false });
}

function buildSakura(g: THREE.Group, season: YardSeason, rnd: () => number) {
    const s = 0.95 + rnd() * 0.15;
    part(g, 'cyl', 0.3 * s, 1.2 * s, 0.3 * s, 0, 0, 0, '#5E3B2E');
    part(g, 'cyl', 0.16 * s, 0.7 * s, 0.16 * s, 0.25 * s, 0.95 * s, 0, '#5E3B2E', { rz: -0.6 });
    part(g, 'cyl', 0.16 * s, 0.7 * s, 0.16 * s, -0.25 * s, 0.95 * s, 0, '#5E3B2E', { rz: 0.6 });
    const bloom = { spring: ['#F6B9C8', '#F9CFD9'], summer: ['#6DAA48', '#7DB852'], autumn: ['#C9573C', '#E08245'], winter: ['#D9C9CF', '#E9E1E4'] }[season];
    for (const [x, y, z, r] of [[0, 1.8, 0, 1.3], [0.55, 1.65, 0.2, 0.9], [-0.55, 1.7, -0.15, 0.95], [0.1, 2.25, -0.1, 0.85]] as const) {
        part(g, 'ball', r * s, r * 0.82 * s, r * s, x * s, y * s, z * s, rnd() > 0.5 ? bloom[0] : bloom[1], { center: true });
    }
    if (season === 'spring') {
        // 地上的花瓣
        for (let i = 0; i < 5; i++) box(g, 0.1, 0.02, 0.1, (rnd() - 0.5) * 1.1, 0.01, (rnd() - 0.5) * 1.1, '#F6B9C8', { ry: rnd() * 3, shadow: false });
    }
}

function buildRock(g: THREE.Group, season: YardSeason, rnd: () => number) {
    const colors = rnd() > 0.5 ? ['#B4B7B9', '#9FA3A6'] : ['#C6C1AE', '#AFAA97'];
    part(g, 'rock', 0.82, 0.58, 0.7, -0.04, -0.02, 0, colors[0], { ry: rnd() * Math.PI });
    part(g, 'rock', 0.44, 0.34, 0.4, 0.36, -0.02, 0.24, colors[1], { ry: rnd() * Math.PI });
    part(g, 'rock', 0.26, 0.2, 0.24, -0.38, -0.02, 0.3, colors[1], { ry: rnd() * Math.PI });
    for (let i = 0; i < 3; i++) part(g, 'rock', 0.1, 0.07, 0.1, (rnd() - 0.5) * 0.9, 0, 0.35 + rnd() * 0.1, '#C9CBC8', { ry: rnd() * 3, shadow: false });
    if (season === 'winter') part(g, 'ball', 0.52, 0.14, 0.42, -0.05, 0.5, 0, '#F1F7F3', { center: true, shadow: false });
    else {
        part(g, 'ball', 0.34, 0.09, 0.28, -0.12, 0.5, 0.05, '#6FB03C', { center: true, shadow: false });
        for (let i = 0; i < 3; i++) part(g, 'cone', 0.06, 0.18, 0.06, -0.45 + i * 0.08, 0, -0.25 + rnd() * 0.1, '#5FA63A', { shadow: false });
    }
}

function buildFlower(g: THREE.Group, season: YardSeason, rnd: () => number) {
    const leaf = season === 'winter' ? '#8FA58A' : '#5E9E44';
    part(g, 'ball', 0.8, 0.3, 0.7, 0, 0.08, 0, leaf, { center: true });
    const colors = season === 'autumn' ? ['#E08A3C', '#F2C14E', '#C9573C'] : season === 'winter' ? ['#E8F1EB', '#F4F7F5'] : ['#F28E87', '#F3CC67', '#EBDDF7', '#F6A6C1'];
    for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2 + rnd() * 0.4;
        const r = i === 0 ? 0 : 0.18 + rnd() * 0.14;
        part(g, 'ball', 0.17, 0.15, 0.17, Math.cos(a) * r, 0.27 + rnd() * 0.06, Math.sin(a) * r, colors[i % colors.length], { center: true, shadow: false });
    }
}

/** 階梯：一格，往 +z 爬一層（四階，每階 0.25；模型轉 rot × 90 度對到要爬的方向） */
function buildStairs(g: THREE.Group, season: YardSeason, rnd: () => number) {
    const stone = season === 'winter' ? ['#C9CDCF', '#D8DBDC'] : ['#A89374', '#B8A383'];
    for (let i = 0; i < 4; i++) box(g, 0.84, (i + 1) * LEVEL_HEIGHT * 0.25, 0.25, 0, 0, -0.375 + i * 0.25, stone[i % 2]);
    for (const x of [-0.47, 0.47]) {
        for (let i = 0; i < 4; i++) part(g, 'rock', 0.16, 0.12, 0.2, x, (i + 1) * LEVEL_HEIGHT * 0.25 - 0.04, -0.375 + i * 0.25, '#8E8A80', { ry: rnd() * 3, shadow: false });
    }
}

export { NIGHT_GLOW };
/** 光暈共用一份材質（不會被 disposeTree 釋放） */
const HALO = new THREE.MeshBasicMaterial({ color: '#FFB060', transparent: true, opacity: 0.13, depthWrite: false, blending: THREE.AdditiveBlending });
function halo(g: THREE.Object3D, r: number, x: number, y: number, z: number) {
    const m = part(g, 'ball', r, r, r, x, y, z, HALO, { center: true, shadow: false });
    m.name = NIGHT_GLOW;
    m.visible = false;
    m.receiveShadow = false;
    return m;
}

/** 石燈籠：石座、燈室（會發光）、屋頂形的蓋子；晚上有光暈 */
function buildLantern(g: THREE.Group, season: YardSeason, rnd: () => number) {
    const stone = rnd() > 0.5 ? '#A9A59B' : '#B5B0A2';
    box(g, 0.5, 0.12, 0.5, 0, 0, 0, '#9A958A');
    box(g, 0.18, 0.42, 0.18, 0, 0.12, 0, stone);
    box(g, 0.38, 0.08, 0.38, 0, 0.54, 0, stone);
    box(g, 0.3, 0.26, 0.3, 0, 0.62, 0, stone);
    box(g, 0.2, 0.18, 0.32, 0, 0.66, 0, glow('#FFB45C', 0.9), { shadow: false });
    box(g, 0.32, 0.18, 0.2, 0, 0.66, 0, glow('#FFB45C', 0.9), { shadow: false });
    part(g, 'pyramid', 0.62, 0.22, 0.62, 0, 0.88, 0, season === 'winter' ? '#E8F1EB' : stone, { ry: Math.PI / 4 });
    part(g, 'ball', 0.1, 0.1, 0.1, 0, 1.13, 0, stone, { center: true, shadow: false });
    halo(g, 1.3, 0, 0.75, 0);
}


/** 灌木叢：幾顆圓球疊成一團，春夏有小花或果子 */
function buildBush(g: THREE.Group, season: YardSeason, rnd: () => number) {
    const tones = { spring: ['#5FAE45', '#78C455', '#8CD062'], summer: ['#4FA23A', '#62B848', '#78C455'], autumn: ['#A9A44A', '#C9973C', '#D9B04C'], winter: ['#8FA58A', '#A3B59D', '#B5C4AF'] }[season];
    const balls = [
        [0, 0.32, 0, 0.78, 0],
        [0.3, 0.28, 0.18, 0.56, 1],
        [-0.3, 0.27, 0.15, 0.54, 1],
        [0.12, 0.3, -0.28, 0.56, 1],
        [-0.1, 0.55, 0.05, 0.52, 2],
    ] as const;
    for (const [x, y, z, r, tone] of balls) part(g, 'ball', r, r * 0.86, r, x + (rnd() - 0.5) * 0.06, y, z, tones[tone], { center: true, ry: rnd() * 3 });
    if (season === 'winter') part(g, 'ball', 0.6, 0.18, 0.55, 0, 0.72, 0, '#F1F7F3', { center: true, shadow: false });
    else if (season !== 'autumn') {
        const dot = season === 'spring' ? '#F6F0F7' : '#E2574C';
        for (let i = 0; i < 6; i++) {
            const a = rnd() * Math.PI * 2;
            part(g, 'ball', 0.07, 0.07, 0.07, Math.cos(a) * 0.36, 0.3 + rnd() * 0.35, Math.sin(a) * 0.32, dot, { center: true, shadow: false });
        }
    }
}

/** 木桶：深淺木條、兩圈鐵箍、蓋子 */
function buildBarrel(g: THREE.Group, season: YardSeason, rnd: () => number) {
    const wood = rnd() > 0.5 ? '#9A6A3E' : '#A8743F';
    part(g, 'cyl', 0.5, 0.62, 0.5, 0, 0, 0, wood);
    part(g, 'cyl', 0.56, 0.4, 0.56, 0, 0.11, 0, wood);
    for (const y of [0.1, 0.46]) part(g, 'cyl', 0.58, 0.05, 0.58, 0, y, 0, '#5B5550', { shadow: false });
    part(g, 'cyl', 0.46, 0.03, 0.46, 0, 0.62, 0, season === 'winter' ? '#F1F7F3' : '#7E5631', { shadow: false });
    for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        box(g, 0.03, 0.6, 0.02, Math.cos(a) * 0.285, 0.01, Math.sin(a) * 0.285, '#7E5631', { ry: -a, shadow: false });
    }
}

/** 木箱：木板拼的方箱子，正面有斜撐 */
function buildCrate(g: THREE.Group, season: YardSeason, rnd: () => number) {
    const s = 0.5 + rnd() * 0.08;
    box(g, s, s, s, 0, 0, 0, '#B7884F', { ry: (rnd() - 0.5) * 0.4 });
    const frame = new THREE.Group();
    frame.rotation.y = g.children[0].rotation.y;
    g.add(frame);
    for (const [x, z, w, d] of [[0, s / 2, s + 0.02, 0.04], [0, -s / 2, s + 0.02, 0.04], [s / 2, 0, 0.04, s + 0.02], [-s / 2, 0, 0.04, s + 0.02]] as const) {
        for (const y of [0, s - 0.06]) box(frame, w, 0.06, d, x, y, z, '#8A5E33', { shadow: false });
    }
    box(frame, 0.05, s * 1.25, 0.03, 0, s * 0.1, s / 2 + 0.01, '#8A5E33', { rz: 0.78, shadow: false });
    if (season === 'winter') box(frame, s - 0.04, 0.05, s - 0.04, 0, s, 0, '#F1F7F3', { shadow: false });
}

/** 小攤子：2×1（沿 x），木頭櫃台、四根柱子、紅白條紋的斜遮陽棚，櫃台上擺著水果籃（正面朝 +z） */
function buildStall(g: THREE.Group, season: YardSeason, rnd: () => number) {
    box(g, 1.7, 0.62, 0.6, 0, 0, 0.05, '#B07A45');
    box(g, 1.78, 0.06, 0.68, 0, 0.62, 0.05, '#8A5E33');
    for (let i = 0; i < 4; i++) box(g, 0.02, 0.5, 0.02, -0.6 + i * 0.4, 0.06, 0.36, '#8A5E33', { shadow: false });
    for (const [x, z, h] of [[-0.82, 0.32, 1.25], [0.82, 0.32, 1.25], [-0.82, -0.3, 1.5], [0.82, -0.3, 1.5]] as const) box(g, 0.08, h, 0.08, x, 0, z, '#7E5631');
    // 斜斜的條紋遮陽棚（後面高、前面低）
    const awning = new THREE.Group();
    awning.position.set(0, 1.38, 0.02);
    awning.rotation.x = 0.42;
    g.add(awning);
    for (let i = 0; i < 6; i++) box(awning, 0.32, 0.05, 0.9, -0.8 + i * 0.32, 0, 0, i % 2 ? '#F8F1E4' : '#D9503F', { center: true });
    if (season === 'winter') box(awning, 1.9, 0.05, 0.8, 0, 0.05, 0, '#F1F7F3', { center: true, shadow: false });
    for (let i = 0; i < 6; i++) part(g, 'cone', 0.2, 0.12, 0.08, -0.8 + i * 0.32, 0.98, 0.47, i % 2 ? '#F8F1E4' : '#D9503F', { rx: Math.PI, shadow: false });
    // 櫃台上的籃子
    const fruits = season === 'winter' ? ['#E8D9B0', '#C9A36A'] : season === 'autumn' ? ['#E08A3C', '#C9573C', '#F2C14E'] : ['#E2574C', '#F2C14E', '#7DBB4A'];
    for (const x of [-0.5, 0, 0.5]) {
        part(g, 'cyl', 0.34, 0.12, 0.28, x, 0.68, 0.12, '#C48A52', { shadow: false });
        for (let k = 0; k < 3; k++) part(g, 'ball', 0.1, 0.1, 0.1, x + (k - 1) * 0.09, 0.84, 0.12 + (rnd() - 0.5) * 0.08, fruits[(k + Math.round(x * 2)) % fruits.length], { center: true, shadow: false });
    }
    // 旁邊的小招牌
    box(g, 0.04, 0.5, 0.04, 0.98, 0, 0.42, '#7E5631', { shadow: false });
    box(g, 0.3, 0.2, 0.04, 0.98, 0.42, 0.44, '#F3E2C0', { shadow: false });
}

/** 長椅：木條座位和椅背，鐵腳（正面朝 +z，轉 rot × 90 度） */
function buildBench(g: THREE.Group, season: YardSeason) {
    for (const x of [-0.36, 0.36]) {
        box(g, 0.06, 0.3, 0.06, x, 0, 0.12, '#4F4A45');
        box(g, 0.06, 0.62, 0.06, x, 0, -0.14, '#4F4A45');
    }
    for (const z of [0.18, 0.06, -0.06]) box(g, 0.86, 0.05, 0.1, 0, 0.3, z, '#B07A45');
    for (const y of [0.44, 0.56]) box(g, 0.86, 0.08, 0.04, 0, y, -0.14, '#B07A45', { shadow: false });
    if (season === 'winter') box(g, 0.8, 0.04, 0.3, 0, 0.35, 0.06, '#F1F7F3', { shadow: false });
}

const BUILDERS = { pine: buildPine, oak: buildOak, sakura: buildSakura, rock: buildRock, flower: buildFlower, stairs: buildStairs, lantern: buildLantern, bush: buildBush, barrel: buildBarrel, crate: buildCrate, bench: buildBench, stall: buildStall } as const;
type BuilderKind = keyof typeof BUILDERS;

/** 一層高地有多高（世界座標） */
export const LEVEL_HEIGHT = 1;

/** 樹、石頭、花叢（新的 Group，用完記得 disposeTree） */
export function buildProp(item: PropShape, season: YardSeason): THREE.Group {
    const g = new THREE.Group();
    g.name = item.kind;
    g.userData.signature = propSignature(item, season);
    BUILDERS[item.kind](g, season, seeded(hashSeed(item.uid)));
    g.rotation.y = (item.rot * Math.PI) / 2;
    return g;
}
export const propSignature = (item: PropShape, season: YardSeason) => [item.kind, item.uid, item.rot, season].join('|');

/** 池塘：寬 w、深 d 的橢圓，外圍石岸和草邊；冬天結冰 */
export function buildPond(item: PondShape, season: YardSeason): THREE.Group {
    const g = new THREE.Group();
    g.name = 'pond';
    g.userData.signature = pondSignature(item, season);
    const { w, d } = item;
    part(g, 'cyl', w, 0.16, d, 0, 0.02, 0, '#9C8D65', { center: true, shadow: false });
    part(g, 'cyl', w - 0.3, 0.12, d - 0.3, 0, 0.08, 0, '#4D9A56', { center: true, shadow: false });
    part(g, 'cyl', w - 0.55, 0.1, d - 0.55, 0, 0.14, 0, season === 'winter' ? '#CFE6F0' : '#3F9BD3', { center: true, shadow: false });
    part(g, 'cyl', (w - 0.55) * 0.7, 0.04, (d - 0.55) * 0.65, -0.12, 0.2, -0.1, season === 'winter' ? '#E3F1F7' : '#5BB2E0', { center: true, shadow: false });
    const rnd = seeded(hashSeed(item.uid));
    // 石岸上的小石頭
    const stones = Math.round((w + d) * 1.2);
    for (let i = 0; i < stones; i++) {
        const a = rnd() * Math.PI * 2;
        part(g, 'rock', 0.26, 0.18, 0.22, Math.cos(a) * (w / 2 - 0.1), 0.02, Math.sin(a) * (d / 2 - 0.1), i % 2 ? '#A3A6A8' : '#BCB8A5', { ry: rnd() * 3, shadow: false });
    }
    if (season !== 'winter') {
        // 荷葉，有的開一朵粉紅色的花
        for (let i = 0; i < Math.min(3, w + d - 3); i++) {
            const x = (rnd() - 0.5) * (w - 1.2);
            const z = (rnd() - 0.5) * (d - 1.2);
            part(g, 'cyl', 0.36, 0.03, 0.36, x, 0.22, z, '#6FB03C', { center: true, shadow: false });
            if (i === 0) part(g, 'ball', 0.14, 0.12, 0.14, x + 0.05, 0.28, z, '#F6A6C1', { center: true, shadow: false });
        }
        // 岸邊的蘆葦
        for (let i = 0; i < 5; i++) {
            const a = -Math.PI * 0.75 + i * 0.12;
            part(g, 'cone', 0.07, 0.5 + rnd() * 0.25, 0.07, Math.cos(a) * (w / 2 - 0.3), 0.08, Math.sin(a) * (d / 2 - 0.3), i % 2 ? '#5FA63A' : '#7DBB4A', { shadow: false });
        }
        // 水面的反光
        part(g, 'cyl', 0.5, 0.02, 0.12, (w - 0.55) * 0.18, 0.205, (d - 0.55) * 0.12, '#A8DDF5', { center: true, shadow: false, ry: 0.4 });
    }
    return g;
}
export const pondSignature = (item: PondShape, season: YardSeason) => ['pond', item.uid, item.w, item.d, season].join('|');

type HillShape = Pick<HillItem, 'uid' | 'level'>;
const HILL_SIDES = ['#8A6A45', '#7D6248', '#6E5A4A'];

/** 高地：2×2、一層高的土塊，頂面是草地；疊得越高土越深色。原點在它底部的中心 */
export function buildHill(item: HillShape, season: YardSeason): THREE.Group {
    const g = new THREE.Group();
    g.name = 'hill';
    g.userData.signature = hillSignature(item, season);
    const h = LEVEL_HEIGHT;
    const side = HILL_SIDES[Math.min(HILL_SIDES.length, Math.max(1, item.level)) - 1];
    const top = { spring: '#7DBF4A', summer: '#6FAF3C', autumn: '#A9A44A', winter: '#E6EEE8' }[season];
    box(g, 2, h - 0.14, 2, 0, 0, 0, side);
    box(g, 2.02, 0.16, 2.02, 0, h - 0.16, 0, top);
    const rnd = seeded(hashSeed(item.uid));
    // 側面的石頭和垂下來的草
    for (let i = 0; i < 6; i++) {
        const face = i % 4;
        const along = (rnd() - 0.5) * 1.6;
        const y = 0.15 + rnd() * (h - 0.45);
        const [x, z] = face === 0 ? [along, 0.96] : face === 1 ? [0.96, along] : face === 2 ? [along, -0.96] : [-0.96, along];
        part(g, 'rock', 0.26, 0.2, 0.26, x, y, z, '#9A958A', { ry: rnd() * 3, shadow: false });
    }
    if (season !== 'winter') {
        for (let i = 0; i < 8; i++) {
            const face = i % 4;
            const along = (rnd() - 0.5) * 1.8;
            const [x, z] = face === 0 ? [along, 1.02] : face === 1 ? [1.02, along] : face === 2 ? [along, -1.02] : [-1.02, along];
            box(g, face % 2 ? 0.06 : 0.22, 0.18 + rnd() * 0.12, face % 2 ? 0.22 : 0.06, x, h - 0.42, z, top, { shadow: false });
        }
    }
    return g;
}
export const hillSignature = (item: HillShape, season: YardSeason) => ['hill', item.uid, item.level, season].join('|');

/* ============================================================
 * 瀑布：靠在懸崖上，從 drop 層高的地方流到腳下；模型往 +z 靠著懸崖（轉 rot × 90 度）
 * ============================================================ */
export interface WaterfallShape {
    uid: string;
    rot: number;
    /** 懸崖有幾層高 */
    drop: number;
    /** 下面是池塘：直接流進去，不另外做水潭 */
    intoPond: boolean;
}
export function buildWaterfall(item: WaterfallShape, season: YardSeason): THREE.Group {
    const g = new THREE.Group();
    g.name = 'waterfall';
    g.userData.signature = waterfallSignature(item, season);
    g.rotation.y = (item.rot * Math.PI) / 2;
    const frozen = season === 'winter';
    const top = Math.max(1, item.drop) * LEVEL_HEIGHT;
    const water = frozen ? '#CDE6F1' : '#4FA7D8';
    const light = frozen ? '#E6F3F8' : '#8FD0F0';
    const rnd = seeded(hashSeed(item.uid));
    // 懸崖頂的出水口和往下的水幕（貼著懸崖面 z = 0.5）
    box(g, 0.82, 0.06, 0.4, 0, top - 0.02, 0.66, light, { shadow: false });
    box(g, 0.78, top - 0.04, 0.1, 0, 0.04, 0.44, water, { shadow: false });
    box(g, 0.5, top - 0.1, 0.04, 0.06, 0.08, 0.38, light, { shadow: false });
    for (const x of [-0.46, 0.46]) part(g, 'rock', 0.22, 0.2, 0.24, x, top - 0.12, 0.5, '#8E8A80', { ry: rnd() * 3, shadow: false });
    if (frozen) {
        // 結冰：水幕停住，懸崖頂垂下冰柱
        for (let i = 0; i < 5; i++) part(g, 'cone', 0.08, 0.3 + rnd() * 0.25, 0.08, -0.3 + i * 0.15, top - 0.5, 0.36, '#F2F9FC', { rx: Math.PI, shadow: false });
    } else {
        // 往下流的白色水紋（會動）
        const streaks = new THREE.Group();
        streaks.name = 'streaks';
        const lines = [-0.26, -0.06, 0.14, 0.3].map((x) => {
            const m = box(streaks, 0.05, 0.36, 0.02, x, 0, 0.37, '#E8F7FF', { shadow: false });
            m.userData.phase = rnd();
            return m;
        });
        g.add(streaks);
        const span = top - 0.4;
        const place = (t: number) => {
            for (const m of lines) m.position.y = 0.2 + span - ((t * 0.9 + (m.userData.phase as number) * span) % span) + 0.18;
        };
        place(0);
        g.userData.animate = place;
    }
    if (!item.intoPond) {
        // 落水處的小水潭和石頭
        part(g, 'cyl', 1.0, 0.06, 0.86, 0, 0, 0.02, '#9C8D65', { center: false, shadow: false });
        part(g, 'cyl', 0.8, 0.06, 0.68, 0, 0.03, 0.04, water, { shadow: false });
        for (let i = 0; i < 4; i++) {
            const a = Math.PI * (0.2 + i * 0.2) + Math.PI;
            part(g, 'rock', 0.2, 0.14, 0.18, Math.cos(a) * 0.46, 0.01, 0.04 + Math.sin(a) * 0.4, '#A3A6A8', { ry: rnd() * 3, shadow: false });
        }
    }
    if (!frozen) {
        // 水花：幾顆白色小球，會一縮一放
        const splash = new THREE.Group();
        splash.name = 'splash';
        const drops = [[-0.2, 0.3], [0.05, 0.22], [0.24, 0.32]].map(([x, z]) => part(splash, 'ball', 0.18, 0.12, 0.18, x, 0.12, z, '#F2FBFF', { center: true, shadow: false }));
        g.add(splash);
        const flow = g.userData.animate as (t: number) => void;
        g.userData.animate = (t: number) => {
            flow(t);
            drops.forEach((m, i) => m.scale.setScalar(0.14 + 0.06 * Math.abs(Math.sin(t * 5 + i * 1.7))));
        };
    }
    return g;
}
export const waterfallSignature = (item: WaterfallShape, season: YardSeason) => ['waterfall', item.uid, item.rot, item.drop, item.intoPond, season].join('|');

/* ============================================================
 * 木圍籬：一格一段，中間一根柱子，往有圍籬的方向伸出橫木（自動連起來、轉角）
 * links 是 [+z, +x, -z, -x]；都沒有連的時候照 rot 擺一段直的
 * ============================================================ */
export interface FenceShape {
    uid: string;
    rot: number;
    links: readonly boolean[];
}
export function buildFence(item: FenceShape, season: YardSeason): THREE.Group {
    const g = new THREE.Group();
    g.name = 'fence';
    g.userData.signature = fenceSignature(item, season);
    const wood = hashSeed(item.uid) % 2 ? '#A0703F' : '#966A3D';
    box(g, 0.14, 0.72, 0.14, 0, 0, 0, '#7E5631');
    if (season === 'winter') box(g, 0.17, 0.06, 0.17, 0, 0.72, 0, '#EEF4F0', { shadow: false });
    const links = item.links.some(Boolean) ? item.links : item.rot % 2 ? [false, true, false, true] : [true, false, true, false];
    links.forEach((on, dir) => {
        if (!on) return;
        const alongX = dir % 2 === 1;
        const sign = dir === 0 || dir === 1 ? 1 : -1;
        for (const y of [0.24, 0.52]) {
            if (alongX) box(g, 0.5, 0.1, 0.06, sign * 0.25, y, 0, wood);
            else box(g, 0.06, 0.1, 0.5, 0, y, sign * 0.25, wood);
        }
    });
    return g;
}
export const fenceSignature = (item: FenceShape, season: YardSeason) => ['fence', item.uid, item.rot, item.links.map(Number).join(''), season].join('|');

/* ============================================================
 * 石板步道：一格一塊，往有步道的方向排石板；轉角（兩邊垂直）沿著弧線排，看起來是彎的路
 * links 是 [+z, +x, -z, -x]
 * ============================================================ */
export interface PathShape {
    uid: string;
    links: readonly boolean[];
}
export function buildPath(item: PathShape, season: YardSeason): THREE.Group {
    const g = new THREE.Group();
    g.name = 'path';
    g.userData.signature = pathSignature(item, season);
    const rnd = seeded(hashSeed(item.uid));
    const colors = season === 'winter' ? ['#D5D9DA', '#E2E5E5'] : ['#C2B9A3', '#B1A991', '#CFC6AE'];
    const stone = (x: number, z: number, size: number) =>
        part(g, 'cyl', size * (0.9 + rnd() * 0.25), 0.05, size * (0.8 + rnd() * 0.2), x + (rnd() - 0.5) * 0.05, 0, z + (rnd() - 0.5) * 0.05, colors[Math.floor(rnd() * colors.length)], { ry: rnd() * Math.PI, shadow: false });
    const on = [0, 1, 2, 3].filter((d) => item.links[d]);
    const dir = (d: number) => [[0, 1], [1, 0], [0, -1], [-1, 0]][d];
    if (!on.length) {
        // 單獨一塊：兩三塊石板
        stone(-0.18, -0.16, 0.46);
        stone(0.2, 0.18, 0.42);
        if (rnd() > 0.5) stone(0.28, -0.28, 0.22);
    } else if (on.length === 2 && (on[1] - on[0]) % 2 === 1) {
        // 轉角：以格子的角為圓心，從一邊的中點彎到另一邊的中點
        const [a, b] = on.map(dir);
        const cx = (a[0] + b[0]) * 0.5;
        const cz = (a[1] + b[1]) * 0.5;
        for (const t of [0.1, 0.5, 0.9]) {
            const angle = t * (Math.PI / 2);
            // 從 a 那邊的中點出發，繞著角轉到 b 那邊
            const ux = a[0] * 0.5 - cx;
            const uz = a[1] * 0.5 - cz;
            const vx = b[0] * 0.5 - cx;
            const vz = b[1] * 0.5 - cz;
            stone(cx + ux * Math.cos(angle) + vx * Math.sin(angle), cz + uz * Math.cos(angle) + vz * Math.sin(angle), 0.36);
        }
    } else {
        // 直的、T 字、十字：中間一塊，往每個方向再排一塊
        stone(0, 0, 0.42);
        for (const d of on) {
            const [dx, dz] = dir(d);
            stone(dx * 0.34, dz * 0.34, 0.3);
        }
        // 只連一邊（路的盡頭）：另一邊補一塊小的
        if (on.length === 1) {
            const [dx, dz] = dir(on[0]);
            stone(-dx * 0.26, -dz * 0.26, 0.24);
        }
    }
    if (season !== 'winter') for (let i = 0; i < 2; i++) box(g, 0.07, 0.06, 0.07, (rnd() - 0.5) * 0.9, 0, (rnd() - 0.5) * 0.9, '#5E9E44', { shadow: false });
    return g;
}
export const pathSignature = (item: PathShape, season: YardSeason) => ['path', item.uid, item.links.map(Number).join(''), season].join('|');
