/**
 * 房間畫面：一張 SVG 畫出地板、牆壁、家具、怪獸和自己。
 * 可以直接拖拉東西；拖不太動的小朋友也可以「點一下選取 → 點空地」搬過去。
 */
import React, { useMemo, useRef, useState } from 'react';
import { CLOTH, renderAvatarSvg, type AvatarConfig } from '../avatar/avatarParts';
import { FurnitureArt, LINE, Shadow } from './roomArt';
import type { RoomMonster } from './roomMonsters';
import {
    A,
    FLOORS,
    GRID,
    ORIGIN_X,
    ORIGIN_Y,
    VIEW_H,
    VIEW_W,
    WALL_H,
    WALLS,
    canPlace,
    drawOrder,
    isFlat,
    isMonsterKey,
    pointToTile,
    tileCenter,
    type RoomConfig,
} from './roomModel';
import './room.css';

export type ItemRef = number | 'me';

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

function Floor({ style }: { style: (typeof FLOORS)[number] }) {
    const tiles: React.ReactNode[] = [];
    for (let x = 0; x < GRID; x++)
        for (let y = 0; y < GRID; y++) {
            const fill = style.style === 'check' ? ((x + y) % 2 ? style.b : style.a) : style.style === 'plank' ? (y % 2 ? style.b : style.a) : style.a;
            tiles.push(<polygon key={`${x},${y}`} points={tilePoly(x, y)} fill={fill} stroke={style.style === 'solid' ? style.b : 'rgba(93,64,55,.12)'} strokeWidth={1} />);
        }
    const L = [ORIGIN_X - GRID * A, ORIGIN_Y + (GRID * A) / 2];
    const B = [ORIGIN_X, ORIGIN_Y + GRID * A];
    const R = [ORIGIN_X + GRID * A, ORIGIN_Y + (GRID * A) / 2];
    const T = 12;
    return (
        <g>
            <polygon points={`${L[0]},${L[1]} ${B[0]},${B[1]} ${B[0]},${B[1] + T} ${L[0]},${L[1] + T}`} fill="#A87650" stroke={LINE} strokeWidth={2.5} strokeLinejoin="round" />
            <polygon points={`${R[0]},${R[1]} ${B[0]},${B[1]} ${B[0]},${B[1] + T} ${R[0]},${R[1] + T}`} fill="#8E6243" stroke={LINE} strokeWidth={2.5} strokeLinejoin="round" />
            {tiles}
            <polygon points={`${ORIGIN_X},${ORIGIN_Y} ${R[0]},${R[1]} ${B[0]},${B[1]} ${L[0]},${L[1]}`} fill="none" stroke={LINE} strokeWidth={2.5} strokeLinejoin="round" />
        </g>
    );
}

function Walls({ theme }: { theme: (typeof WALLS)[number] }) {
    const dark = theme.pattern === 'star';
    const pattern = (id: string, angle: number) => (
        <pattern id={id} width={24} height={24} patternUnits="userSpaceOnUse" patternTransform={`skewY(${angle})`}>
            {theme.pattern === 'stripe' && <rect x={0} y={0} width={10} height={24} fill={theme.ink} />}
            {theme.pattern === 'dot' && <circle cx={12} cy={12} r={3} fill={theme.ink} />}
            {theme.pattern === 'star' && (
                <>
                    <circle cx={6} cy={8} r={1.4} fill={theme.ink} />
                    <circle cx={18} cy={19} r={1} fill="#FFFFFF" opacity={0.8} />
                </>
            )}
        </pattern>
    );
    const N = GRID;
    return (
        <g>
            <defs>
                {pattern('room-wall-l', -SLOPE)}
                {pattern('room-wall-r', SLOPE)}
            </defs>
            <polygon points={wallQuad('L', 0, N, 0, WALL_H)} fill={theme.left} />
            <polygon points={wallQuad('R', 0, N, 0, WALL_H)} fill={theme.right} />
            {theme.pattern !== 'none' && (
                <>
                    <polygon points={wallQuad('L', 0, N, 0, WALL_H)} fill="url(#room-wall-l)" />
                    <polygon points={wallQuad('R', 0, N, 0, WALL_H)} fill="url(#room-wall-r)" />
                </>
            )}
            {/* 踢腳板 */}
            <polygon points={wallQuad('L', 0, N, 0, 9)} fill="#FFFFFF" opacity={0.75} />
            <polygon points={wallQuad('R', 0, N, 0, 9)} fill="#FFFFFF" opacity={0.6} />
            {/* 右牆的窗戶 */}
            <polygon points={wallQuad('R', 2.6, 4.6, 52, 112)} fill="#FFFFFF" stroke={LINE} strokeWidth={2.5} strokeLinejoin="round" />
            <polygon points={wallQuad('R', 2.75, 4.45, 58, 106)} fill={dark ? '#26235A' : '#BDE6FF'} stroke={LINE} strokeWidth={1.5} />
            {dark ? (
                <circle cx={ORIGIN_X + 4 * A} cy={ORIGIN_Y + 2 * A - 92} r={7} fill="#FFE58A" />
            ) : (
                <ellipse cx={ORIGIN_X + 3.3 * A} cy={ORIGIN_Y + 1.65 * A - 92} rx={10} ry={5} fill="#FFFFFF" />
            )}
            <polyline points={`${wallPt('R', 3.6, 58)} ${wallPt('R', 3.6, 106)}`} stroke="#FFFFFF" strokeWidth={4} />
            <polyline points={`${wallPt('R', 2.75, 82)} ${wallPt('R', 4.45, 82)}`} stroke="#FFFFFF" strokeWidth={4} />
            <polygon points={wallQuad('R', 2.5, 4.7, 48, 53)} fill="#E9D7BF" stroke={LINE} strokeWidth={2} strokeLinejoin="round" />
            {/* 左牆的畫 */}
            <polygon points={wallQuad('L', 2.6, 4.2, 60, 100)} fill="#C8935F" stroke={LINE} strokeWidth={2.5} strokeLinejoin="round" />
            <polygon points={wallQuad('L', 2.75, 4.05, 64, 96)} fill="#FFF6E2" />
            <polygon points={[wallPt('L', 2.8, 66), wallPt('L', 3.3, 84), wallPt('L', 3.7, 72), wallPt('L', 4.0, 80), wallPt('L', 4.0, 66)].join(' ')} fill="#6CC56E" />
            <circle cx={ORIGIN_X - 3.05 * A} cy={ORIGIN_Y + 1.52 * A - 88} r={4} fill="#FFB547" />
            {/* 牆的外框和上緣 */}
            <polygon points={wallQuad('L', 0, N, 0, WALL_H)} fill="none" stroke={LINE} strokeWidth={2.5} strokeLinejoin="round" />
            <polygon points={wallQuad('R', 0, N, 0, WALL_H)} fill="none" stroke={LINE} strokeWidth={2.5} strokeLinejoin="round" />
            <polygon points={wallQuad('L', 0, N, WALL_H, WALL_H + 7)} fill="#FFFFFF" stroke={LINE} strokeWidth={2} strokeLinejoin="round" />
            <polygon points={wallQuad('R', 0, N, WALL_H, WALL_H + 7)} fill="#FFFFFF" stroke={LINE} strokeWidth={2} strokeLinejoin="round" />
        </g>
    );
}

/** 房間裡的自己：捏好的胸像接上短短的腿（Q 版全身） */
function Me({ avatar, emoji }: { avatar: AvatarConfig | null; emoji?: string }) {
    const bust = useMemo(() => (avatar ? renderAvatarSvg(avatar, { background: false, frame: { x: -29, y: -80, size: 58 } }) : null), [avatar]);
    if (!avatar || !bust) {
        return (
            <g>
                <Shadow r={0.3} />
                <text x={0} y={-8} textAnchor="middle" fontSize={40}>
                    {emoji || '🙂'}
                </text>
            </g>
        );
    }
    const pants = avatar.outfit === 'overall' ? CLOTH[avatar.outfitColor] : '#5A6A92';
    return (
        <g>
            <Shadow r={0.3} />
            <rect x={-11} y={-27} width={9.5} height={23} rx={3} fill={pants} stroke={LINE} strokeWidth={2} />
            <rect x={1.5} y={-27} width={9.5} height={23} rx={3} fill={pants} stroke={LINE} strokeWidth={2} />
            <ellipse cx={-7} cy={-3} rx={7} ry={3.8} fill="#FFFFFF" stroke={LINE} strokeWidth={2} />
            <ellipse cx={7} cy={-3} rx={7} ry={3.8} fill="#FFFFFF" stroke={LINE} strokeWidth={2} />
            <g dangerouslySetInnerHTML={{ __html: bust }} />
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

export const RoomScene: React.FC<RoomSceneProps> = ({ room, monsters, avatar, avatarEmoji, editable = false, selected = null, onSelect, onMove }) => {
    const svgRef = useRef<SVGSVGElement>(null);
    const [drag, setDrag] = useState<{ ref: ItemRef; dx: number; dy: number; sx: number; sy: number; px: number; py: number; moved: boolean; id: number } | null>(null);

    const toSvg = (e: React.PointerEvent): [number, number] => {
        const svg = svgRef.current;
        const ctm = svg?.getScreenCTM();
        if (!svg || !ctm) return [0, 0];
        const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(ctm.inverse());
        return [p.x, p.y];
    };
    const keyOf = (ref: ItemRef) => (ref === 'me' ? 'me' : room.items[ref]?.k ?? '');
    const posOf = (ref: ItemRef): [number, number] => (ref === 'me' ? room.me : [room.items[ref].x, room.items[ref].y]);
    const dropTile = (ref: ItemRef, ax: number, ay: number) => (isFlat(keyOf(ref)) ? pointToTile(ax, ay - A / 2) : pointToTile(ax, ay));

    const startDrag = (ref: ItemRef) => (e: React.PointerEvent) => {
        if (!editable) return;
        e.stopPropagation();
        const [px, py] = toSvg(e);
        const [x, y] = posOf(ref);
        const [ax, ay] = anchorOf(keyOf(ref), x, y);
        svgRef.current?.setPointerCapture(e.pointerId);
        setDrag({ ref, dx: ax - px, dy: ay - py, sx: px, sy: py, px, py, moved: false, id: e.pointerId });
    };
    const onPointerMove = (e: React.PointerEvent) => {
        if (!drag || e.pointerId !== drag.id) return;
        const [px, py] = toSvg(e);
        setDrag((d) => (d ? { ...d, px, py, moved: d.moved || Math.hypot(px - d.sx, py - d.sy) > 6 } : d));
    };
    const onPointerUp = (e: React.PointerEvent) => {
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
        if (tx >= 0 && ty >= 0 && tx + size <= GRID && ty + size <= GRID) {
            hint = (
                <polygon
                    points={tilePoly(tx, ty, size)}
                    fill={ok ? 'rgba(108,197,110,.35)' : 'rgba(226,80,74,.3)'}
                    stroke={ok ? '#3E9A47' : '#C0392B'}
                    strokeWidth={2}
                    strokeDasharray={drag?.moved ? undefined : '6 4'}
                    pointerEvents="none"
                />
            );
        }
    }

    const flats = room.items.map((it, i) => (isFlat(it.k) ? i : -1)).filter((i) => i >= 0);
    const draggingRef = drag?.moved ? drag.ref : null;

    return (
        <svg
            ref={svgRef}
            viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
            className={`room-scene block w-full h-full ${editable ? 'is-editable' : ''}`}
            role="img"
            aria-label="我的房間"
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={() => setDrag(null)}
        >
            <Walls theme={theme} />
            <Floor style={floor} />
            {flats.filter((i) => i !== draggingRef).map((i) => renderItem(i, i))}
            {hint}
            {order.filter((ref) => ref !== draggingRef).map((ref, i) => renderItem(ref, i))}
            {draggingRef !== null && renderItem(draggingRef, 0)}
        </svg>
    );
};
