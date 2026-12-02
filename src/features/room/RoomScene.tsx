/**
 * 房間畫面（3D Low-Poly 島嶼佈景 ＋ 積木踏板地板 ＋ 1:3 全身角色）：
 * 一張 SVG 畫出外圍低多邊形草地、松樹、岩石、水岸，以及立體厚牆、3D 方塊地板、家具、怪獸和自己。
 * 可以直接拖拉東西；拖不太動的小朋友也可以「點一下選取 → 點空地」搬過去。
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Maximize2, ZoomIn, ZoomOut } from 'lucide-react';
import { MAX_ZOOM, ZOOM_STEP, clientToView, fullCamera, gestureCamera, viewBoxOf, zoomAt, type Box, type Camera } from './roomCamera';
import { renderAvatarSvg, type AvatarConfig } from '../avatar/avatarParts';
import { FurnitureArt, Shadow } from './roomArt';
import type { RoomMonster } from './roomMonsters';
import { WORLD_BOSSES } from '../cosmetics/cosmetics';
import {
    A,
    FLOORS,
    ORIGIN_X,
    ORIGIN_Y,
    WALL_H,
    WALLS,
    canPlace,
    drawOrder,
    roomScale,
    sizeOf,
    unscalePoint,
    isFlat,
    isMonsterKey,
    pointToTile,
    TROPHY_COLORS,
    shade,
    tileCenter,
    type RoomConfig,
} from './roomModel';
import './room.css';

export type ItemRef = number | 'me';

/** 擴展後的畫布 viewBox：保留原本 (ORIGIN_X=240, ORIGIN_Y=150) 座標系，四周留出 Low-Poly 草地與松樹空間 */
export const SCENE_VB_X = -84;
export const SCENE_VB_Y = -20;
export const SCENE_VB_W = 648;
export const SCENE_VB_H = 448;
const SCENE_BOX: Box = { x: SCENE_VB_X, y: SCENE_VB_Y, w: SCENE_VB_W, h: SCENE_VB_H };
/** 手指移動超過幾個螢幕像素才算「拖動畫面」，不然就是點一下 */
const PAN_SLOP = 6;

type Gesture =
    | { kind: 'pan'; start: Camera; startMid: [number, number]; moved: boolean; rect: DOMRect }
    | { kind: 'pinch'; start: Camera; startMid: [number, number]; startDist: number; rect: DOMRect };

interface RoomSceneProps {
    room: RoomConfig;
    monsters: Map<string, RoomMonster>;
    avatar: AvatarConfig | null;
    /** 頭像沒捏過時顯示的 emoji */
    avatarEmoji?: string;
    editable?: boolean;
    selected?: ItemRef | null;
    onSelect?: (ref: ItemRef | null) => void;
    onMove?: (ref: ItemRef, x: number, y: number) => void;
    /** 在單字闖關打倒過魔王的世界（world id）；有的話左牆會掛獎盃架 */
    bossesBeaten?: string[];
}

const SLOPE = (Math.atan(0.5) * 180) / Math.PI;
const tilePoly = (x: number, y: number, size = 1) => {
    const [cx, cy] = tileCenter(x, y);
    const top = cy - A / 2;
    return `${cx},${top} ${cx + A * size},${top + (A / 2) * size} ${cx},${top + A * size} ${cx - A * size},${top + (A / 2) * size}`;
};
/** 牆上的一點：t = 沿著牆走幾格，h = 離地多高 */
const wallPt = (side: 'L' | 'R', t: number, h: number) => `${ORIGIN_X + (side === 'R' ? t : -t) * A},${ORIGIN_Y + (t * A) / 2 - h}`;
const wallQuad = (side: 'L' | 'R', t0: number, t1: number, h0: number, h1: number) =>
    [wallPt(side, t0, h0), wallPt(side, t1, h0), wallPt(side, t1, h1), wallPt(side, t0, h1)].join(' ');

/** 物件的錨點：立著的東西在格子中心，地毯在 2×2 的中心 */
const anchorOf = (k: string, x: number, y: number): [number, number] => {
    const [cx, cy] = tileCenter(x, y);
    return isFlat(k) ? [cx, cy + A / 2] : [cx, cy];
};

/** Low-Poly 三角錐松樹（含斜向地面陰影、樹幹與三面明暗樹冠） */
function LowPolyTree({ x, y, s = 1 }: { x: number; y: number; s?: number }) {
    return (
        <g transform={`translate(${x} ${y}) scale(${s})`} pointerEvents="none">
            {/* 左上陽光往左下／後方投射的三角錐陰影 */}
            <polygon points="0,0 -52,-14 -22,-26" fill="#2A5416" opacity={0.32} />
            {/* 樹幹（左亮右暗） */}
            <polygon points="-5,2 0,4 0,-10 -5,-10" fill="#7C4D2B" />
            <polygon points="0,4 5,2 5,-10 0,-10" fill="#59351C" />
            {/* 多面體錐形樹冠（三塊明暗切面） */}
            <polygon points="0,-70 -26,-10 -6,-4" fill="#56A637" />
            <polygon points="0,-70 -6,-4 10,-5" fill="#46912B" />
            <polygon points="0,-70 10,-5 26,-11" fill="#33731D" />
        </g>
    );
}

/** Low-Poly 多面體岩石（含斜向陰影與頂／左／右三個切面） */
function LowPolyRock({ x, y, s = 1 }: { x: number; y: number; s?: number }) {
    return (
        <g transform={`translate(${x} ${y}) scale(${s})`} pointerEvents="none">
            <polygon points="-14,2 -34,-5 -10,-12 10,-4" fill="#2A5416" opacity={0.3} />
            <polygon points="-16,2 -20,-9 -7,-16 3,-11 -2,4" fill="#9E9B98" />
            <polygon points="-7,-16 9,-15 16,-7 3,-11" fill="#B5B2AF" />
            <polygon points="3,-11 16,-7 14,3 -2,4" fill="#787572" />
        </g>
    );
}

/** 外圍 Low-Poly 綠地島嶼背景（對齊爬塔棋盤的幾何草地、水岸、樹木與岩石） */
function IslandBackground() {
    return (
        <g pointerEvents="none">
            {/* 底層草地主色 */}
            <rect x={SCENE_VB_X} y={SCENE_VB_Y} width={SCENE_VB_W} height={SCENE_VB_H} fill="#76B843" />
            {/* Low-Poly 多邊形地形切面 */}
            <polygon points="-84,-20 210,-20 90,110 -84,170" fill="#68AA36" />
            <polygon points="210,-20 564,-20 390,95 240,18" fill="#88C651" />
            <polygon points="390,95 564,-20 564,210 450,240" fill="#94CF5B" />
            <polygon points="-84,170 90,110 20,295 -84,330" fill="#5D9D2D" />
            <polygon points="-84,330 20,295 240,392 140,428 -84,428" fill="#6FB03C" />
            <polygon points="240,392 450,240 564,210 564,428 240,428" fill="#7EC049" />
            <polygon points="140,428 240,392 370,428" fill="#63A332" />

            {/* 左上角 Low-Poly 幾何水岸 */}
            <polygon points="-84,-20 96,-20 -84,96" fill="#3B90CA" />
            <polygon points="-84,-20 24,-20 -25,38 -84,45" fill="#489DD7" />
            <polygon points="24,-20 96,-20 -25,38" fill="#3282BC" />
            <polygon points="-84,45 -25,38 -84,96" fill="#2B77AF" />
            {/* 水岸草坡邊緣切面 */}
            <polygon points="96,-20 112,-20 -84,108 -84,96" fill="#549127" />

            {/* 房間左後方的背景樹木與岩石（在牆體後面） */}
            <LowPolyTree x={68} y={46} s={0.78} />
            <LowPolyTree x={115} y={76} s={0.72} />
            <LowPolyRock x={92} y={88} s={0.85} />
            <LowPolyTree x={22} y={136} s={0.95} />
            <LowPolyRock x={-8} y={188} s={1.05} />
            <LowPolyTree x={-34} y={168} s={0.92} />
        </g>
    );
}

/** 房間前景與兩側的 Low-Poly 樹木與岩石（在牆體與地板之後繪製，營造環繞立體感） */
function IslandForeground() {
    return (
        <g pointerEvents="none">
            <LowPolyTree x={-26} y={266} s={1.05} />
            <LowPolyRock x={-44} y={322} s={1.1} />
            <LowPolyTree x={118} y={396} s={0.95} />
            <LowPolyTree x={508} y={214} s={0.96} />
            <LowPolyTree x={496} y={292} s={1.06} />
            <LowPolyTree x={402} y={376} s={0.88} />
            <LowPolyRock x={448} y={384} s={1.0} />
        </g>
    );
}

/** 3D 積木踏板式地板磚（對齊遊戲棋盤格的灰色石頭底座＋內嵌亮色立體方塊） */
function Floor({ style, n }: { style: (typeof FLOORS)[number]; n: number }) {
    const tiles: React.ReactNode[] = [];
    const inset = 0.82; // 內嵌亮色方塊比例
    const lift = 2.4; // 方塊微凸高度

    for (let x = 0; x < n; x++) {
        for (let y = 0; y < n; y++) {
            const [cx, cy] = tileCenter(x, y);
            const baseFill =
                style.style === 'check'
                    ? (x + y) % 2
                        ? style.b
                        : style.a
                    : style.style === 'plank'
                      ? y % 2
                          ? style.b
                          : style.a
                      : (x + y) % 2
                        ? shade(style.a, 0.96)
                        : style.a;
            const leftSide = shade(baseFill, 0.84);
            const rightSide = shade(baseFill, 0.7);
            const w = A * inset;
            const h = (A / 2) * inset;

            // 外圈石質溝槽底板
            const outerPts = tilePoly(x, y);
            // 內嵌方塊頂面（微向上位移 lift）
            const topPts = `${cx},${cy - h - lift} ${cx + w},${cy - lift} ${cx},${cy + h - lift} ${cx - w},${cy - lift}`;
            // 內嵌方塊左前厚度邊
            const leftRim = `${cx - w},${cy - lift} ${cx},${cy + h - lift} ${cx},${cy + h} ${cx - w},${cy}`;
            // 內嵌方塊右前厚度邊
            const rightRim = `${cx},${cy + h - lift} ${cx + w},${cy - lift} ${cx + w},${cy} ${cx},${cy + h}`;

            tiles.push(
                <g key={`${x},${y}`}>
                    <polygon points={outerPts} fill="#727A82" />
                    <polygon points={leftRim} fill={leftSide} />
                    <polygon points={rightRim} fill={rightSide} />
                    <polygon points={topPts} fill={baseFill} />
                    <polyline
                        points={`${cx - w},${cy - lift} ${cx},${cy - h - lift} ${cx + w},${cy - lift}`}
                        fill="none"
                        stroke="#FFFFFF"
                        strokeOpacity={0.35}
                        strokeWidth={0.9}
                    />
                </g>,
            );
        }
    }

    const L = [ORIGIN_X - n * A, ORIGIN_Y + (n * A) / 2];
    const B = [ORIGIN_X, ORIGIN_Y + n * A];
    const R = [ORIGIN_X + n * A, ORIGIN_Y + (n * A) / 2];
    const T = 16; // 地基石座厚度
    return (
        <g>
            {/* 房間地基投射在草地上的大斜向陰影 */}
            <polygon
                points={`${L[0]},${L[1] + T} ${B[0]},${B[1] + T} ${B[0] - 28},${B[1] + T + 12} ${L[0] - 46},${L[1] + T - 10} ${L[0] - 32},${L[1] - 48}`}
                fill="#295216"
                opacity={0.35}
            />
            {/* 左前地基石座側面（受光面） */}
            <polygon points={`${L[0]},${L[1]} ${B[0]},${B[1]} ${B[0]},${B[1] + T} ${L[0]},${L[1] + T}`} fill="#8B8884" />
            {/* 右前地基石座側面（背光暗面） */}
            <polygon points={`${R[0]},${R[1]} ${B[0]},${B[1]} ${B[0]},${B[1] + T} ${R[0]},${R[1] + T}`} fill="#6A6764" />
            {tiles}
            {/* 左牆投射在地板內側的斜向半透明陰影 */}
            <polygon
                points={`${ORIGIN_X},${ORIGIN_Y} ${ORIGIN_X + 1.8 * A},${ORIGIN_Y + 0.9 * A} ${L[0] + 1.8 * A},${L[1] + 0.9 * A} ${L[0]},${L[1]}`}
                fill="#10253A"
                opacity={0.14}
                pointerEvents="none"
            />
        </g>
    );
}

/** 3D 立體厚牆體（無黑邊，含牆頂厚度蓋板、前端立體牆厚切面與斜向內牆陰影） */
function Walls({ theme, n }: { theme: (typeof WALLS)[number]; n: number }) {
    const dark = theme.pattern === 'star';
    const pattern = (id: string, angle: number) => (
        <pattern id={id} width={24} height={24} patternUnits="userSpaceOnUse" patternTransform={`skewY(${angle})`}>
            {theme.pattern === 'stripe' && <rect x={0} y={0} width={10} height={24} fill={theme.ink} />}
            {theme.pattern === 'dot' && <circle cx={12} cy={12} r={3} fill={theme.ink} />}
            {theme.pattern === 'star' && (
                <>
                    <circle cx={6} cy={8} r={1.5} fill={theme.ink} />
                    <circle cx={18} cy={19} r={1.1} fill="#FFFFFF" opacity={0.85} />
                </>
            )}
        </pattern>
    );
    const N = n;
    const W_THICK = 10; // 牆頂與側邊立體厚度
    const LEnd = [ORIGIN_X - N * A, ORIGIN_Y + (N * A) / 2];
    const REnd = [ORIGIN_X + N * A, ORIGIN_Y + (N * A) / 2];

    return (
        <g>
            <defs>
                {pattern('room-wall-l', -SLOPE)}
                {pattern('room-wall-r', SLOPE)}
            </defs>

            {/* 左牆面與右牆面（右牆背光稍深，形成自然 3D 轉角） */}
            <polygon points={wallQuad('L', 0, N, 0, WALL_H)} fill={theme.left} />
            <polygon points={wallQuad('R', 0, N, 0, WALL_H)} fill={shade(theme.right, dark ? 0.78 : 0.88)} />
            {theme.pattern !== 'none' && (
                <>
                    <polygon points={wallQuad('L', 0, N, 0, WALL_H)} fill="url(#room-wall-l)" />
                    <polygon points={wallQuad('R', 0, N, 0, WALL_H)} fill="url(#room-wall-r)" />
                </>
            )}

            {/* 牆角斜向陽光陰影（左上陽光在左牆角落形成的斜切暗部） */}
            <polygon points={`${wallPt('L', 0, 0)} ${wallPt('L', 1.4, 0)} ${wallPt('L', 0, WALL_H)}`} fill="#0D1333" opacity={0.22} />

            {/* 立體踢腳板 */}
            <polygon points={wallQuad('L', 0, N, 0, 9)} fill="#E9EDF5" opacity={0.85} />
            <polygon points={wallQuad('R', 0, N, 0, 9)} fill="#C5CCE0" opacity={0.75} />

            {/* 右牆的 3D 嵌框窗戶 */}
            <polygon points={wallQuad('R', 2.55, 4.65, 50, 114)} fill="#C7D0E0" />
            <polygon points={wallQuad('R', 2.62, 4.58, 52, 112)} fill="#EEF2F8" />
            <polygon points={wallQuad('R', 2.75, 4.45, 58, 106)} fill={dark ? '#1B1A47' : '#8FD4FA'} />
            {dark ? (
                <circle cx={ORIGIN_X + 4 * A} cy={ORIGIN_Y + 2 * A - 92} r={7.5} fill="#FFE58A" />
            ) : (
                <polygon
                    points={`${ORIGIN_X + 3.1 * A},${ORIGIN_Y + 1.55 * A - 90} ${ORIGIN_X + 3.35 * A},${ORIGIN_Y + 1.65 * A - 96} ${ORIGIN_X + 3.6 * A},${ORIGIN_Y + 1.65 * A - 90}`}
                    fill="#FFFFFF"
                />
            )}
            {/* 窗格立體十字木條 */}
            <polyline points={`${wallPt('R', 3.6, 58)} ${wallPt('R', 3.6, 106)}`} stroke="#DCE3EE" strokeWidth={4} />
            <polyline points={`${wallPt('R', 2.75, 82)} ${wallPt('R', 4.45, 82)}`} stroke="#DCE3EE" strokeWidth={4} />
            {/* 3D 窗台凸出板 */}
            <polygon points={wallQuad('R', 2.48, 4.72, 47, 53)} fill="#B8C2D4" />
            <polygon points={wallQuad('R', 2.48, 4.72, 51, 54)} fill="#F5F7FB" />

            {/* 左牆的 3D 木框風景畫 */}
            <polygon points={wallQuad('L', 2.56, 4.24, 58, 102)} fill="#9C6B3B" />
            <polygon points={wallQuad('L', 2.62, 4.18, 60, 100)} fill="#C8935F" />
            <polygon points={wallQuad('L', 2.75, 4.05, 64, 96)} fill="#FFF8E8" />
            <polygon points={[wallPt('L', 2.8, 66), wallPt('L', 3.25, 84), wallPt('L', 3.6, 71), wallPt('L', 4.0, 66)].join(' ')} fill="#6CC56E" />
            <polygon points={[wallPt('L', 3.45, 66), wallPt('L', 3.82, 81), wallPt('L', 4.02, 74), wallPt('L', 4.02, 66)].join(' ')} fill="#52A854" />
            <circle cx={ORIGIN_X - 3.05 * A} cy={ORIGIN_Y + 1.52 * A - 88} r={4} fill="#FFB547" />

            {/* 牆頂 3D 白色立體蓋板（Top Coping Ledge） */}
            <polygon points={wallQuad('L', 0, N, WALL_H, WALL_H + 7)} fill="#E5EAF3" />
            <polygon points={wallQuad('R', 0, N, WALL_H, WALL_H + 7)} fill="#C8D0E0" />
            {/* 左牆頂部斜向厚度頂面 */}
            <polygon
                points={`${ORIGIN_X},${ORIGIN_Y - WALL_H - 7} ${LEnd[0]},${LEnd[1] - WALL_H - 7} ${LEnd[0] - W_THICK},${LEnd[1] - WALL_H - 12} ${ORIGIN_X},${ORIGIN_Y - WALL_H - 17}`}
                fill="#FFFFFF"
            />
            {/* 右牆頂部斜向厚度頂面 */}
            <polygon
                points={`${ORIGIN_X},${ORIGIN_Y - WALL_H - 7} ${REnd[0]},${REnd[1] - WALL_H - 7} ${REnd[0] + W_THICK},${REnd[1] - WALL_H - 12} ${ORIGIN_X},${ORIGIN_Y - WALL_H - 17}`}
                fill="#F4F7FC"
            />
            {/* 左牆前端立體側面厚度條 */}
            <polygon
                points={`${LEnd[0]},${LEnd[1]} ${LEnd[0]},${LEnd[1] - WALL_H - 7} ${LEnd[0] - W_THICK},${LEnd[1] - WALL_H - 12} ${LEnd[0] - W_THICK},${LEnd[1] - 5}`}
                fill="#D4DAE8"
            />
            {/* 右牆前端立體側面厚度條 */}
            <polygon
                points={`${REnd[0]},${REnd[1]} ${REnd[0]},${REnd[1] - WALL_H - 7} ${REnd[0] + W_THICK},${REnd[1] - WALL_H - 12} ${REnd[0] + W_THICK},${REnd[1] - 5}`}
                fill="#B0B8CA"
            />
        </g>
    );
}

/** 一座獎盃（原點在底座正中間的底部）：打倒了就是世界顏色的杯子，還沒打倒是淡淡的影子 */
function Trophy({ color, x, title }: { color?: string; x: number; title: string }) {
    if (!color) {
        return (
            <g transform={`translate(${x} 0)`} opacity={0.16}>
                <title>{title}</title>
                <polygon points="-7,-21 7,-21 4,-10 1,-8 1,-4 5,-3 5,0 -5,0 -5,-3 -1,-4 -1,-8 -4,-10" fill="#2E2A40" />
            </g>
        );
    }
    return (
        <g transform={`translate(${x} 0)`}>
            <title>{title}</title>
            {/* 木頭底座 */}
            <polygon points="-6,-4 6,-4 6,0 -6,0" fill="#7A4E30" />
            <polygon points="-6,-4 6,-4 5,-5.5 -5,-5.5" fill="#9C6B43" />
            {/* 金色杯腳 */}
            <polygon points="-1.5,-10 1.5,-10 2.5,-5.5 -2.5,-5.5" fill="#E0A82E" />
            <polygon points="0,-10 1.5,-10 2.5,-5.5 0,-5.5" fill="#C48A1C" />
            {/* 把手 */}
            <polygon points="-7,-20 -10,-19 -9.5,-14 -5.5,-12 -6,-14 -8,-15 -8,-18.5" fill={shade(color, 0.8)} />
            <polygon points="7,-20 10,-19 9.5,-14 5.5,-12 6,-14 8,-15 8,-18.5" fill={shade(color, 0.7)} />
            {/* 杯身：左亮右暗的兩個切面 */}
            <polygon points="-7.5,-22 0,-22 0,-10 -4,-11" fill={color} />
            <polygon points="0,-22 7.5,-22 4,-11 0,-10" fill={shade(color, 0.78)} />
            <polygon points="-7.5,-22 7.5,-22 6.5,-23.5 -6.5,-23.5" fill={shade(color, 1.18)} />
            {/* 星星 */}
            <polygon points="0,-19.5 1.1,-17 3.6,-17 1.6,-15.3 2.4,-12.8 0,-14.3 -2.4,-12.8 -1.6,-15.3 -3.6,-17 -1.1,-17" fill="#FFF4C2" />
        </g>
    );
}

/** 左牆角落的魔王獎盃架：兩層，每層三個世界 */
function BossShelf({ beaten }: { beaten: string[] }) {
    const worlds = Object.keys(WORLD_BOSSES);
    const done = new Set(beaten);
    const T0 = 2.35; // 架子左端（沿著左牆從牆角算幾格）
    const LEN = 2 * A; // 架子長度（畫面上的水平距離）
    const shelf = (h: number, row: string[]) => {
        const [ox, oy] = wallPt('L', T0, h).split(',').map(Number);
        return (
            <g key={h} transform={`matrix(1 -0.5 0 1 ${ox} ${oy})`}>
                {/* 層板投在牆上的影子、層板正面、層板頂面 */}
                <polygon points={`2,3 ${LEN - 2},3 ${LEN - 2},8 2,8`} fill="#0D1333" opacity={0.1} />
                <polygon points={`0,0 ${LEN},0 ${LEN},4 0,4`} fill="#8A5A36" />
                <polygon points={`0,0 ${LEN},0 ${LEN + 2},-3 2,-3`} fill="#B07C4F" />
                {row.map((w, i) => {
                    const won = done.has(w);
                    return <Trophy key={w} x={LEN * ((i + 0.5) / row.length) + 1} color={won ? TROPHY_COLORS[w] : undefined} title={won ? `打倒了${WORLD_BOSSES[w]}` : '還沒打倒的魔王'} />;
                })}
            </g>
        );
    };
    return (
        <g role="img" aria-label={`魔王獎盃：打倒了 ${beaten.length} 隻魔王`}>
            {shelf(104, worlds.slice(0, 3))}
            {shelf(72, worlds.slice(3, 6))}
        </g>
    );
}

/** 房間裡的自己：直接繪製 1:3 全身 Low-Poly 頭像（包含全身服裝、斗篷、手臂、長褲與球鞋） */
function Me({ avatar, emoji }: { avatar: AvatarConfig | null; emoji?: string }) {
    const fullBody = useMemo(() => (avatar ? renderAvatarSvg(avatar, { background: false, frame: { x: -40, y: -76, size: 80 } }) : null), [avatar]);
    if (!avatar || !fullBody) {
        return (
            <g>
                <Shadow r={0.34} />
                <text x={0} y={-8} textAnchor="middle" fontSize={40}>
                    {emoji || '🙂'}
                </text>
            </g>
        );
    }
    return (
        <g>
            <Shadow r={0.36} />
            <g dangerouslySetInnerHTML={{ __html: fullBody }} />
        </g>
    );
}

function Monster({ mon, delay }: { mon: RoomMonster; delay: number }) {
    const big = mon.key.startsWith('wq:boss_');
    const s = big ? 86 : 64;
    return (
        <g>
            <Shadow r={big ? 0.42 : 0.32} />
            <g className="room-bob" style={{ animationDelay: `${delay}s` }}>
                <image href={mon.img} x={-s / 2} y={-s + 4} width={s} height={s} preserveAspectRatio="xMidYMax meet" />
            </g>
        </g>
    );
}

export const RoomScene: React.FC<RoomSceneProps> = ({ room, monsters, avatar, avatarEmoji, editable = false, selected = null, onSelect, onMove, bossesBeaten = [] }) => {
    const svgRef = useRef<SVGSVGElement>(null);
    const n = sizeOf(room);
    const [drag, setDrag] = useState<{ ref: ItemRef; dx: number; dy: number; sx: number; sy: number; px: number; py: number; moved: boolean; id: number } | null>(null);

    /* ---------- 鏡頭：兩指縮放、拖空地移動畫面、滾輪、按鈕 ---------- */
    const [cam, setCam] = useState<Camera>(() => fullCamera(SCENE_BOX));
    const pointers = useRef(new Map<number, [number, number]>());
    const gesture = useRef<Gesture | null>(null);
    const twoFingers = (): { mid: [number, number]; dist: number } | null => {
        const pts = [...pointers.current.values()];
        if (pts.length < 2) return null;
        const [a, b] = pts;
        return { mid: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], dist: Math.max(1, Math.hypot(a[0] - b[0], a[1] - b[1])) };
    };
    const rectOf = () => svgRef.current?.getBoundingClientRect() ?? null;
    const zoomBy = (factor: number) => setCam((c) => zoomAt(c, factor, c.cx, c.cy, SCENE_BOX));
    useEffect(() => {
        const svg = svgRef.current;
        if (!svg) return;
        // 滾輪（或觸控板捏合）以游標為中心縮放；要 passive: false 才能擋住頁面捲動
        const onWheel = (e: WheelEvent) => {
            e.preventDefault();
            const rect = svg.getBoundingClientRect();
            const factor = Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0025));
            setCam((c) => {
                const [px, py] = clientToView(c, SCENE_BOX, rect, e.clientX, e.clientY);
                return zoomAt(c, factor, px, py, SCENE_BOX);
            });
        };
        svg.addEventListener('wheel', onWheel, { passive: false });
        return () => svg.removeEventListener('wheel', onWheel);
    }, []);

    /** 每一根手指一放下就記住（capture：比家具的拖曳先知道）；第二根手指放下就變成兩指縮放 */
    const onPointerDownCapture = (e: React.PointerEvent) => {
        pointers.current.set(e.pointerId, [e.clientX, e.clientY]);
        const two = twoFingers();
        const rect = rectOf();
        if (two && rect) {
            setDrag(null); // 兩指時取消拖家具
            gesture.current = { kind: 'pinch', start: cam, startMid: two.mid, startDist: two.dist, rect };
        }
    };
    /** 一根手指按在空地（家具會自己攔下來）：準備拖動畫面 */
    const onPointerDown = (e: React.PointerEvent) => {
        const rect = rectOf();
        if (pointers.current.size !== 1 || gesture.current || !rect) return;
        gesture.current = { kind: 'pan', start: cam, startMid: [e.clientX, e.clientY], moved: false, rect };
        svgRef.current?.setPointerCapture?.(e.pointerId);
    };

    const toSvg = (e: React.PointerEvent): [number, number] => {
        const svg = svgRef.current;
        const ctm = svg?.getScreenCTM();
        if (!svg || !ctm) return [0, 0];
        const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(ctm.inverse());
        // 房間擴建後整個房間有縮放，換回縮放前的座標再算格子
        return unscalePoint(p.x, p.y, n);
    };
    const keyOf = (ref: ItemRef) => (ref === 'me' ? 'me' : room.items[ref]?.k ?? '');
    const posOf = (ref: ItemRef): [number, number] => (ref === 'me' ? room.me : [room.items[ref].x, room.items[ref].y]);
    const dropTile = (ref: ItemRef, ax: number, ay: number) => (isFlat(keyOf(ref)) ? pointToTile(ax, ay - A / 2) : pointToTile(ax, ay));

    const startDrag = (ref: ItemRef) => (e: React.PointerEvent) => {
        if (!editable) return;
        e.stopPropagation();
        if (gesture.current?.kind === 'pinch') return;
        const [px, py] = toSvg(e);
        const [x, y] = posOf(ref);
        const [ax, ay] = anchorOf(keyOf(ref), x, y);
        svgRef.current?.setPointerCapture(e.pointerId);
        setDrag({ ref, dx: ax - px, dy: ay - py, sx: px, sy: py, px, py, moved: false, id: e.pointerId });
    };
    const onPointerMove = (e: React.PointerEvent) => {
        if (pointers.current.has(e.pointerId)) pointers.current.set(e.pointerId, [e.clientX, e.clientY]);
        const g = gesture.current;
        if (g?.kind === 'pinch') {
            const two = twoFingers();
            if (two) setCam(gestureCamera(g.start, SCENE_BOX, g.rect, g.startMid, two.mid, two.dist / g.startDist));
            return;
        }
        if (g?.kind === 'pan') {
            if (!g.moved && Math.hypot(e.clientX - g.startMid[0], e.clientY - g.startMid[1]) > PAN_SLOP) g.moved = true;
            if (g.moved) setCam(gestureCamera(g.start, SCENE_BOX, g.rect, g.startMid, [e.clientX, e.clientY], 1));
            return;
        }
        if (!drag || e.pointerId !== drag.id) return;
        const [px, py] = toSvg(e);
        setDrag((d) => (d ? { ...d, px, py, moved: d.moved || Math.hypot(px - d.sx, py - d.sy) > 6 } : d));
    };
    const onPointerUp = (e: React.PointerEvent) => {
        pointers.current.delete(e.pointerId);
        const g = gesture.current;
        if (g?.kind === 'pinch') {
            // 兩指縮放結束：等所有手指都放開才恢復，剩下那根手指不算點一下
            if (pointers.current.size === 0) gesture.current = null;
            return;
        }
        if (g?.kind === 'pan') {
            gesture.current = null;
            if (g.moved) return; // 拖動畫面，不算點一下
        }
        if (drag && e.pointerId === drag.id) {
            const { ref, moved } = drag;
            if (moved) {
                const [tx, ty] = dropTile(ref, drag.px + drag.dx, drag.py + drag.dy);
                if (canPlace(room, keyOf(ref), tx, ty, ref)) onMove?.(ref, tx, ty);
                onSelect?.(ref);
            } else {
                onSelect?.(selected === ref ? null : ref);
            }
            setDrag(null);
            return;
        }
        if (!editable) return;
        // 點到空地：有選東西就搬過去，沒有就取消選取
        const [px, py] = toSvg(e);
        if (selected !== null) {
            const [tx, ty] = dropTile(selected, px, py + (isFlat(keyOf(selected)) ? A / 2 : 0));
            if (canPlace(room, keyOf(selected), tx, ty, selected)) {
                onMove?.(selected, tx, ty);
                return;
            }
        }
        onSelect?.(null);
    };

    const theme = WALLS[room.wall] ?? WALLS[0];
    const scale = roomScale(n);
    const floor = FLOORS[room.floor] ?? FLOORS[0];
    const order = drawOrder(room);

    const renderItem = (ref: ItemRef, i: number) => {
        const k = keyOf(ref);
        const dragging = drag?.ref === ref && drag.moved;
        const [x, y] = posOf(ref);
        const [ax, ay] = dragging ? [drag.px + drag.dx, drag.py + drag.dy] : anchorOf(k, x, y);
        const flip = ref !== 'me' && room.items[ref].f === 1;
        let art: React.ReactNode = null;
        let label = '';
        if (ref === 'me') {
            art = <Me avatar={avatar} emoji={avatarEmoji} />;
            label = '我自己';
        } else if (isMonsterKey(k)) {
            const mon = monsters.get(k);
            if (!mon) return null;
            art = <Monster mon={mon} delay={(i % 5) * 0.37} />;
            label = mon.name;
        } else {
            art = <FurnitureArt id={k} />;
        }
        return (
            <g
                key={ref === 'me' ? 'me' : `i${ref}`}
                transform={`translate(${ax} ${ay})`}
                onPointerDown={startDrag(ref)}
                className={editable ? `room-item${dragging ? ' is-dragging' : ''}` : undefined}
                aria-label={label || undefined}
            >
                <g transform={flip ? 'scale(-1 1)' : undefined}>{art}</g>
            </g>
        );
    };

    // 拖曳中或選取中的落點提示
    let hint: React.ReactNode = null;
    const target = drag?.moved ? drag.ref : selected;
    if (editable && target !== null && target !== undefined && (target === 'me' || room.items[target])) {
        const k = keyOf(target);
        const size = isFlat(k) ? 2 : 1;
        const [tx, ty] = drag?.moved ? dropTile(target, drag.px + drag.dx, drag.py + drag.dy) : posOf(target);
        const ok = drag?.moved ? canPlace(room, k, tx, ty, target) : true;
        if (tx >= 0 && ty >= 0 && tx + size <= n && ty + size <= n) {
            hint = (
                <polygon
                    points={tilePoly(tx, ty, size)}
                    fill={ok ? 'rgba(108,197,110,.38)' : 'rgba(226,80,74,.32)'}
                    stroke={ok ? '#FFFFFF' : '#FFD2D0'}
                    strokeWidth={2}
                    strokeDasharray={drag?.moved ? undefined : '6 4'}
                    pointerEvents="none"
                />
            );
        }
    }

    const flats = room.items.map((it, i) => (isFlat(it.k) ? i : -1)).filter((i) => i >= 0);
    const draggingRef = drag?.moved ? drag.ref : null;

    const vb = viewBoxOf(cam, SCENE_BOX);
    const zoomBtn = 'flex items-center justify-center w-9 h-9 rounded-full border-2 border-line bg-white/95 text-ink shadow-soft cursor-pointer hover:bg-surface disabled:opacity-40 disabled:cursor-not-allowed';

    return (
        <div className="relative w-full h-full">
        <svg
            ref={svgRef}
            viewBox={`${vb.x} ${vb.y} ${vb.w} ${vb.h}`}
            className={`room-scene block w-full h-full rounded-3xl overflow-hidden shadow-soft ${editable ? 'is-editable' : ''}${cam.z > 1 ? ' is-zoomed' : ''}`}
            role="img"
            aria-label="我的房間"
            onPointerDownCapture={onPointerDownCapture}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={(e) => {
                pointers.current.delete(e.pointerId);
                if (pointers.current.size === 0) gesture.current = null;
                setDrag(null);
            }}
        >
            <IslandBackground />
            {/* 房間擴建後格子變多，整個房間縮小到和 7×7 一樣大（以牆角為中心） */}
            <g transform={scale === 1 ? undefined : `translate(${ORIGIN_X} ${ORIGIN_Y}) scale(${scale}) translate(${-ORIGIN_X} ${-ORIGIN_Y})`}>
                <Walls theme={theme} n={n} />
                {bossesBeaten.length > 0 && <BossShelf beaten={bossesBeaten} />}
                <Floor style={floor} n={n} />
                {flats.filter((i) => i !== draggingRef).map((i) => renderItem(i, i))}
                {hint}
                {order.filter((ref) => ref !== draggingRef).map((ref, i) => renderItem(ref, i))}
                {draggingRef !== null && renderItem(draggingRef, 0)}
            </g>
            <IslandForeground />
        </svg>
            {/* 放大鏡按鈕：用滑鼠或不會兩指縮放的小朋友也能放大 */}
            <div role="group" aria-label="放大縮小" className="absolute top-2 right-2 flex flex-col gap-1.5">
                <button type="button" onClick={() => zoomBy(ZOOM_STEP)} disabled={cam.z >= MAX_ZOOM - 0.01} aria-label="放大" className={zoomBtn}>
                    <ZoomIn size={18} />
                </button>
                <button type="button" onClick={() => zoomBy(1 / ZOOM_STEP)} disabled={cam.z <= 1.01} aria-label="縮小" className={zoomBtn}>
                    <ZoomOut size={18} />
                </button>
                {cam.z > 1.01 && (
                    <button type="button" onClick={() => setCam(fullCamera(SCENE_BOX))} aria-label="看整個房間" className={zoomBtn}>
                        <Maximize2 size={16} />
                    </button>
                )}
            </div>
        </div>
    );
};
