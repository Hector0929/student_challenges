/**
 * 院子裡買來的擺設：松樹、圓圓樹、櫻花樹、石頭、花叢、池塘（積木風，和小木屋同一套 kit）。
 * 原點在格子中心的地面，同一個編號每次長得一樣（用 uid 當亂數種子）。
 */
import * as THREE from 'three';
import { box, hashSeed, part, seeded } from './kit';
import type { HillItem, PondItem, PropItem, YardSeason } from '../yard/yardModel';

type PropShape = Pick<PropItem, 'uid' | 'kind' | 'rot'>;
type PondShape = Pick<PondItem, 'uid' | 'w' | 'd'>;

function buildPine(g: THREE.Group, season: YardSeason, rnd: () => number) {
    const s = 0.92 + rnd() * 0.2;
    part(g, 'cyl', 0.36 * s, 0.85 * s, 0.36 * s, 0, 0, 0, '#76502F');
    const lower = season === 'autumn' ? '#8E9A3E' : rnd() > 0.5 ? '#3E8D3A' : '#4C9A3E';
    const upper = season === 'autumn' ? '#A7A64A' : '#5AA241';
    part(g, 'cone', 1.6 * s, 2.2 * s, 1.6 * s, 0, 0.5 * s, 0, lower, { ry: rnd() * Math.PI });
    part(g, 'cone', 1.12 * s, 1.65 * s, 1.12 * s, 0, 1.15 * s, 0, upper, { ry: rnd() * Math.PI });
    if (season === 'winter') part(g, 'cone', 0.8 * s, 1.05 * s, 0.8 * s, 0, 1.78 * s, 0, '#E8F1EB');
}

function buildOak(g: THREE.Group, season: YardSeason, rnd: () => number) {
    const s = 0.9 + rnd() * 0.2;
    part(g, 'cyl', 0.34 * s, 1.1 * s, 0.34 * s, 0, 0, 0, '#7A5232');
    const leaves = { spring: ['#79C04E', '#8ACB57'], summer: ['#4F9E3C', '#5FAE45'], autumn: ['#D9832F', '#E6A93A'], winter: ['#9C8F74', '#AFA389'] }[season];
    part(g, 'ball', 1.5 * s, 1.3 * s, 1.5 * s, 0, 1.55 * s, 0, leaves[0], { center: true });
    part(g, 'ball', 0.95 * s, 0.85 * s, 0.95 * s, 0.42 * s, 2.0 * s, -0.2 * s, leaves[1], { center: true });
    part(g, 'ball', 0.8 * s, 0.7 * s, 0.8 * s, -0.45 * s, 1.85 * s, 0.25 * s, leaves[1], { center: true });
    if (season === 'winter') part(g, 'ball', 1.0 * s, 0.45 * s, 1.0 * s, 0.05 * s, 2.25 * s, 0, '#EEF4F0', { center: true, shadow: false });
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
    const color = rnd() > 0.5 ? '#A3A6A8' : '#BCB8A5';
    part(g, 'rock', 0.85, 0.55, 0.7, 0, -0.02, 0, color, { ry: rnd() * Math.PI });
    part(g, 'rock', 0.42, 0.3, 0.38, 0.36, -0.02, 0.26, color, { ry: rnd() * Math.PI });
    if (season === 'winter') part(g, 'ball', 0.5, 0.14, 0.4, -0.05, 0.47, 0, '#EEF4F0', { center: true, shadow: false });
    else part(g, 'ball', 0.3, 0.08, 0.26, -0.12, 0.48, 0.05, '#6E9A45', { center: true, shadow: false });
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

const BUILDERS = { pine: buildPine, oak: buildOak, sakura: buildSakura, rock: buildRock, flower: buildFlower, stairs: buildStairs } as const;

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
    part(g, 'cyl', w - 0.55, 0.1, d - 0.55, 0, 0.14, 0, season === 'winter' ? '#BFDDEB' : '#3C91C0', { center: true, shadow: false });
    part(g, 'cyl', (w - 0.55) * 0.7, 0.04, (d - 0.55) * 0.65, -0.12, 0.2, -0.1, season === 'winter' ? '#DDEEF5' : '#55A9D4', { center: true, shadow: false });
    const rnd = seeded(hashSeed(item.uid));
    // 石岸上的小石頭
    const stones = Math.round((w + d) * 1.2);
    for (let i = 0; i < stones; i++) {
        const a = rnd() * Math.PI * 2;
        part(g, 'rock', 0.26, 0.18, 0.22, Math.cos(a) * (w / 2 - 0.1), 0.02, Math.sin(a) * (d / 2 - 0.1), i % 2 ? '#A3A6A8' : '#BCB8A5', { ry: rnd() * 3, shadow: false });
    }
    if (season !== 'winter') {
        // 荷葉
        for (let i = 0; i < Math.min(3, w + d - 3); i++) {
            part(g, 'cyl', 0.34, 0.03, 0.34, (rnd() - 0.5) * (w - 1.2), 0.22, (rnd() - 0.5) * (d - 1.2), '#6FAF3C', { center: true, shadow: false });
        }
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
