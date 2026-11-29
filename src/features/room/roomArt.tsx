/**
 * 房間的家具圖：和捏臉頭像同一套扁平插畫＋咖啡色外框。
 * 每件家具畫在「格子中心＝(0,0)、地板高度＝0」的座標裡，RoomScene 再移到對應的格子。
 */
import React from 'react';
import { A } from './roomModel';

export const LINE = '#5D4037';
const SW = 2;

const shade = (hex: string, k: number) =>
    '#' + [1, 3, 5].map((i) => Math.min(255, Math.round(parseInt(hex.slice(i, i + 2), 16) * k)).toString(16).padStart(2, '0')).join('');

/** 格子裡的一點：u 往右下、v 往左下（1 = 一整格），z 往上（像素） */
const P = (u: number, v: number, z = 0) => `${((u - v) * A).toFixed(1)},${((u + v) * (A / 2) - z).toFixed(1)}`;
const poly = (pts: string[], fill: string, extra: React.SVGProps<SVGPolygonElement> = {}) => (
    <polygon points={pts.join(' ')} fill={fill} stroke={LINE} strokeWidth={SW} strokeLinejoin="round" {...extra} />
);

/** 等角方塊：中心 (cu, cv)，半寬 su、半深 sv，從 z0 往上 h */
function Box({ cu = 0, cv = 0, su, sv, z0 = 0, h, color, top }: { cu?: number; cv?: number; su: number; sv: number; z0?: number; h: number; color: string; top?: string }) {
    const u0 = cu - su, u1 = cu + su, v0 = cv - sv, v1 = cv + sv, z1 = z0 + h;
    return (
        <g>
            {poly([P(u1, v0, z0), P(u1, v1, z0), P(u1, v1, z1), P(u1, v0, z1)], shade(color, 0.86))}
            {poly([P(u0, v1, z0), P(u1, v1, z0), P(u1, v1, z1), P(u0, v1, z1)], shade(color, 0.72))}
            {poly([P(u0, v0, z1), P(u1, v0, z1), P(u1, v1, z1), P(u0, v1, z1)], top ?? color)}
        </g>
    );
}

/** 地上的影子（橢圓） */
export const Shadow = ({ r = 0.36 }: { r?: number }) => <ellipse cx={0} cy={0} rx={A * r * 2} ry={A * r} fill="#3A2A24" opacity={0.16} />;

function Bed() {
    return (
        <g>
            <Box su={0.46} sv={0.34} h={10} color="#C8935F" />
            <Box su={0.44} sv={0.32} z0={10} h={8} color="#FFFFFF" top="#FFFDF8" />
            <Box cu={0.1} su={0.34} sv={0.33} z0={13} h={6} color="#6FA8DC" />
            <Box cu={-0.3} su={0.1} sv={0.22} z0={18} h={7} color="#FFF4D6" />
            <Box cu={-0.49} su={0.04} sv={0.34} h={30} color="#C8935F" top="#D9A66B" />
        </g>
    );
}
function Desk() {
    const leg = (cu: number, cv: number) => <Box cu={cu} cv={cv} su={0.04} sv={0.04} h={26} color="#9A6640" />;
    return (
        <g>
            {leg(-0.34, -0.26)}
            {leg(0.34, -0.26)}
            {leg(-0.34, 0.26)}
            {leg(0.34, 0.26)}
            <Box su={0.42} sv={0.32} z0={26} h={5} color="#C8935F" />
            <Box cu={-0.12} cv={-0.06} su={0.12} sv={0.09} z0={31} h={4} color="#FF7A6B" />
            <Box cu={-0.12} cv={-0.06} su={0.11} sv={0.08} z0={35} h={3} color="#4FA3E0" />
            <Box cu={0.2} cv={0.05} su={0.05} sv={0.05} z0={31} h={10} color="#FFD23F" />
        </g>
    );
}
function Chair() {
    return (
        <g>
            <Box cu={-0.2} su={0.04} sv={0.2} z0={0} h={40} color="#E88A5A" />
            {[[-0.16, -0.16], [0.16, -0.16], [-0.16, 0.16], [0.16, 0.16]].map(([u, v]) => (
                <Box key={`${u}${v}`} cu={u} cv={v} su={0.035} sv={0.035} h={16} color="#B9683E" />
            ))}
            <Box su={0.22} sv={0.22} z0={16} h={5} color="#F2A06E" />
        </g>
    );
}
function Shelf() {
    const books = ['#FF7A6B', '#4FA3E0', '#FFD23F', '#6CC56E', '#9C7BE6', '#FF8FB8'];
    return (
        <g>
            <Box su={0.18} sv={0.44} h={70} color="#B07A4F" />
            {[8, 30, 52].map((z, row) =>
                books.slice(row, row + 4).map((c, i) => {
                    const u0 = -0.14 + i * 0.075;
                    const hh = 14 + ((i + row) % 2) * 3;
                    return <polygon key={`${row}${i}`} points={[P(u0, 0.44, z), P(u0 + 0.06, 0.44, z), P(u0 + 0.06, 0.44, z + hh), P(u0, 0.44, z + hh)].join(' ')} fill={c} stroke={LINE} strokeWidth={1.2} />;
                }),
            )}
        </g>
    );
}
function Plant() {
    return (
        <g>
            <Box su={0.16} sv={0.16} h={18} color="#E07B53" />
            <g transform={`translate(0 ${-30})`}>
                <ellipse cx={-9} cy={-4} rx={10} ry={14} fill="#6CC56E" stroke={LINE} strokeWidth={SW} transform="rotate(-25 -9 -4)" />
                <ellipse cx={9} cy={-4} rx={10} ry={14} fill="#5BB55E" stroke={LINE} strokeWidth={SW} transform="rotate(25 9 -4)" />
                <ellipse cx={0} cy={-12} rx={9} ry={16} fill="#7ED17F" stroke={LINE} strokeWidth={SW} />
            </g>
        </g>
    );
}
function Lamp() {
    return (
        <g>
            <ellipse cx={0} cy={0} rx={12} ry={6} fill="#8C7A6B" stroke={LINE} strokeWidth={SW} />
            <rect x={-2} y={-62} width={4} height={62} fill="#8C7A6B" stroke={LINE} strokeWidth={1.5} />
            <path d="M-16 -58 L16 -58 L10 -82 L-10 -82 Z" fill="#FFE08A" stroke={LINE} strokeWidth={SW} strokeLinejoin="round" />
            <ellipse cx={0} cy={-58} rx={16} ry={4} fill="#FFF3C4" stroke={LINE} strokeWidth={1.5} />
        </g>
    );
}
function ToyBox() {
    return (
        <g>
            <Box su={0.3} sv={0.24} h={22} color="#4FA3E0" />
            <Box su={0.32} sv={0.26} z0={22} h={5} color="#FFD23F" />
            <path d="M3 -2 l3 6 6 1 -4.5 4.5 1 6.5 -5.5 -3 -5.5 3 1 -6.5 -4.5 -4.5 6 -1 Z" transform={`translate(${A * 0.3} ${-8}) scale(0.7)`} fill="#FFFFFF" stroke={LINE} strokeWidth={1.4} />
        </g>
    );
}
function Beanbag() {
    return (
        <g>
            <path d="M-26 0 C-30 -18 -18 -34 0 -34 C18 -34 30 -18 26 0 C18 8 -18 8 -26 0 Z" fill="#FF8FB8" stroke={LINE} strokeWidth={SW} />
            <path d="M-16 -8 C-10 -16 10 -16 16 -8" fill="none" stroke={shade('#FF8FB8', 0.8)} strokeWidth={3} strokeLinecap="round" />
        </g>
    );
}
function Teddy() {
    const fur = '#C98B5A';
    return (
        <g>
            <ellipse cx={0} cy={-12} rx={14} ry={13} fill={fur} stroke={LINE} strokeWidth={SW} />
            <ellipse cx={0} cy={-10} rx={7} ry={7} fill="#F2CFA6" />
            <circle cx={-11} cy={-38} r={5} fill={fur} stroke={LINE} strokeWidth={SW} />
            <circle cx={11} cy={-38} r={5} fill={fur} stroke={LINE} strokeWidth={SW} />
            <circle cx={0} cy={-32} r={12} fill={fur} stroke={LINE} strokeWidth={SW} />
            <ellipse cx={0} cy={-28} rx={5} ry={4} fill="#F2CFA6" />
            <circle cx={-4.5} cy={-34} r={1.6} fill={LINE} />
            <circle cx={4.5} cy={-34} r={1.6} fill={LINE} />
            <circle cx={0} cy={-29} r={1.5} fill={LINE} />
            <path d="M-8 -21 L0 -18 L8 -21 L8 -16 L0 -19 L-8 -16 Z" fill="#FF7A6B" stroke={LINE} strokeWidth={1.2} />
        </g>
    );
}
function Globe() {
    return (
        <g>
            <Box su={0.12} sv={0.12} h={6} color="#9A6640" />
            <rect x={-1.5} y={-24} width={3} height={18} fill="#9A6640" stroke={LINE} strokeWidth={1} />
            <circle cx={0} cy={-38} r={15} fill="#6FB8E8" stroke={LINE} strokeWidth={SW} />
            <path d="M-9 -46 C-4 -50 2 -46 0 -40 C-3 -36 -10 -40 -9 -46 Z M3 -34 C8 -36 12 -32 9 -28 C5 -27 2 -30 3 -34 Z" fill="#6CC56E" />
            <path d="M-16 -46 A18 18 0 0 1 14 -24" fill="none" stroke="#C8935F" strokeWidth={3} strokeLinecap="round" />
        </g>
    );
}
function Ball() {
    return (
        <g>
            <circle cx={0} cy={-12} r={12} fill="#FF7A6B" stroke={LINE} strokeWidth={SW} />
            <path d="M-12 -12 Q0 -4 12 -12" fill="none" stroke="#FFFFFF" strokeWidth={3} />
            <path d="M-4 -23 Q4 -12 -2 -1" fill="none" stroke="#FFD23F" strokeWidth={3} />
        </g>
    );
}

function Trophy() {
    return (
        <g>
            <Box su={0.16} sv={0.16} h={10} color="#8C5A3C" />
            <Box su={0.1} sv={0.1} z0={10} h={4} color="#E8B83A" />
            <rect x={-2.5} y={-24} width={5} height={10} fill="#E8B83A" stroke={LINE} strokeWidth={1.4} />
            <path d="M-12 -44 L12 -44 C12 -30 6 -24 0 -24 C-6 -24 -12 -30 -12 -44 Z" fill="#FFD23F" stroke={LINE} strokeWidth={SW} strokeLinejoin="round" />
            <path d="M-12 -41 C-20 -41 -20 -31 -9 -30 M12 -41 C20 -41 20 -31 9 -30" fill="none" stroke={LINE} strokeWidth={SW} strokeLinecap="round" />
            <path d="M0 -40 l1.8 3.6 4 .6 -2.9 2.8 .7 4 -3.6 -1.9 -3.6 1.9 .7 -4 -2.9 -2.8 4 -.6 Z" fill="#FFFFFF" />
        </g>
    );
}
function Aquarium() {
    const glass = { su: 0.36, sv: 0.22, z0: 22, h: 28 };
    const fish = (x: number, y: number, c: string, flip = false) => (
        <g transform={`translate(${x} ${y}) scale(${flip ? -1 : 1} 1)`}>
            <ellipse cx={0} cy={0} rx={5} ry={3.2} fill={c} stroke={LINE} strokeWidth={1} />
            <path d="M4.5 0 L9 -3 L9 3 Z" fill={c} stroke={LINE} strokeWidth={1} strokeLinejoin="round" />
            <circle cx={-2.2} cy={-0.6} r={0.9} fill={LINE} />
        </g>
    );
    return (
        <g>
            <Box su={0.38} sv={0.24} h={22} color="#9A6640" />
            <Box {...glass} color="#9FD8F5" top="#C8ECFB" />
            <g opacity={0.95}>
                {fish(-6, -38, '#FF8A4C')}
                {fish(10, -46, '#FFD23F', true)}
                <path d="M-14 -24 C-16 -30 -12 -34 -14 -40 M-10 -24 C-8 -30 -12 -32 -10 -36" fill="none" stroke="#5BB55E" strokeWidth={2.4} strokeLinecap="round" />
                <circle cx={4} cy={-56} r={1.6} fill="#FFFFFF" />
                <circle cx={7} cy={-61} r={1.1} fill="#FFFFFF" />
            </g>
        </g>
    );
}
function Piano() {
    const keys = 9;
    return (
        <g>
            {[[-0.38, -0.22], [0.38, -0.22], [-0.38, 0.14], [0.38, 0.14]].map(([u, v]) => (
                <Box key={`${u}${v}`} cu={u} cv={v} su={0.04} sv={0.04} h={20} color="#2E2A36" />
            ))}
            <Box cv={-0.08} su={0.44} sv={0.2} z0={20} h={42} color="#3A3546" top="#4A4458" />
            <Box cv={0.18} su={0.42} sv={0.08} z0={30} h={6} color="#3A3546" />
            {Array.from({ length: keys }, (_, i) => {
                const u0 = -0.4 + (i * 0.8) / keys;
                const u1 = u0 + 0.8 / keys;
                return <polygon key={i} points={[P(u0, 0.12, 36), P(u1, 0.12, 36), P(u1, 0.26, 36), P(u0, 0.26, 36)].join(' ')} fill="#FFFDF8" stroke={LINE} strokeWidth={0.8} />;
            })}
            {[1, 2, 4, 5, 6].map((i) => {
                const u = -0.4 + (i * 0.8) / keys - 0.025;
                return <polygon key={`b${i}`} points={[P(u, 0.12, 37), P(u + 0.05, 0.12, 37), P(u + 0.05, 0.2, 37), P(u, 0.2, 37)].join(' ')} fill="#2E2A36" />;
            })}
            <path d="M-4 -78 L-4 -90 L6 -93 L6 -81" fill="none" stroke="#FFD23F" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" />
            <circle cx={-6.5} cy={-78} r={3} fill="#FFD23F" />
            <circle cx={3.5} cy={-81} r={3} fill="#FFD23F" />
        </g>
    );
}
function Tent() {
    const s = 0.46;
    const H = 44;
    const ridgeBack = P(0, -s, H);
    const ridgeFront = P(0, s, H);
    const stripe = (k: number) => [P(s * k, -s, H * (1 - k)), P(s * k, s, H * (1 - k))];
    return (
        <g>
            {poly([P(-s, -s), ridgeBack, ridgeFront, P(-s, s)], '#E8735F')}
            {poly([P(s, -s), ridgeBack, ridgeFront, P(s, s)], '#FF8A73')}
            <polygon points={[...stripe(0.45), ...stripe(0.62).reverse()].join(' ')} fill="#FFF1D6" opacity={0.85} />
            {poly([P(-s, s), ridgeFront, P(s, s)], '#FFB547')}
            {poly([P(-0.2, s), P(0, s, H * 0.62), P(0.2, s)], '#5A3B2E')}
            <path d={`M${ridgeBack.replace(',', ' ')} l0 -12`} stroke={LINE} strokeWidth={SW} strokeLinecap="round" />
            <path d={`M${ridgeBack.replace(',', ' ')} m0 -12 l10 3 -10 4 Z`} fill="#FFD23F" stroke={LINE} strokeWidth={1.4} strokeLinejoin="round" />
        </g>
    );
}

function Fireplace() {
    const su = 0.22, sv = 0.42;
    const face = (v0: number, v1: number, z0: number, z1: number) => [P(su, v0, z0), P(su, v1, z0), P(su, v1, z1), P(su, v0, z1)].join(' ');
    return (
        <g>
            <Box su={su} sv={sv} h={44} color="#C8654B" />
            {[10, 22, 34].map((z) => (
                <line key={z} x1={P(su, -sv, z).split(',')[0]} y1={P(su, -sv, z).split(',')[1]} x2={P(su, sv, z).split(',')[0]} y2={P(su, sv, z).split(',')[1]} stroke={shade('#C8654B', 0.7)} strokeWidth={1.2} />
            ))}
            <polygon points={face(-0.24, 0.24, 2, 28)} fill="#3A2A24" stroke={LINE} strokeWidth={SW} strokeLinejoin="round" />
            <g transform={`translate(${((su - 0) * A).toFixed(1)} ${(su * (A / 2) - 8).toFixed(1)})`}>
                <path d="M-9 0 C-12 -8 -6 -12 -5 -18 C-2 -12 0 -14 0 -22 C5 -15 9 -12 8 -6 C10 -8 11 -4 9 0 Z" fill="#FF8A3D" stroke={LINE} strokeWidth={1.4} strokeLinejoin="round" />
                <path d="M-4 0 C-6 -5 -2 -8 0 -12 C2 -8 5 -6 4 0 Z" fill="#FFD23F" />
            </g>
            <Box su={su + 0.04} sv={sv + 0.04} z0={44} h={5} color="#8C5A3C" />
            <Box cv={-0.18} su={0.06} sv={0.06} z0={49} h={9} color="#FFD23F" />
        </g>
    );
}
function Rocket() {
    return (
        <g>
            <ellipse cx={0} cy={0} rx={16} ry={8} fill="#8C7A6B" stroke={LINE} strokeWidth={SW} />
            <rect x={-1.5} y={-14} width={3} height={14} fill="#8C7A6B" stroke={LINE} strokeWidth={1} />
            <path d="M-11 -28 L-20 -14 L-11 -18 Z M11 -28 L20 -14 L11 -18 Z" fill="#FF6B6B" stroke={LINE} strokeWidth={SW} strokeLinejoin="round" />
            <path d="M-11 -16 L-11 -62 C-11 -76 -4 -86 0 -90 C4 -86 11 -76 11 -62 L11 -16 Z" fill="#F7F3FF" stroke={LINE} strokeWidth={SW} strokeLinejoin="round" />
            <path d="M-9 -72 C-6 -80 -3 -86 0 -90 C3 -86 6 -80 9 -72 Z" fill="#FF6B6B" stroke={LINE} strokeWidth={1.6} strokeLinejoin="round" />
            <circle cx={0} cy={-52} r={6} fill="#6FB8E8" stroke={LINE} strokeWidth={SW} />
            <circle cx={-2} cy={-54} r={1.6} fill="#FFFFFF" />
            <path d="M-5 -16 L0 -8 L5 -16 Z" fill="#FFB547" stroke={LINE} strokeWidth={1.2} strokeLinejoin="round" />
        </g>
    );
}

/** 地毯：佔 2×2 格，(0,0) 是四格交會的中心 */
function RugRound() {
    return (
        <g>
            <ellipse cx={0} cy={0} rx={A * 1.7} ry={A * 0.85} fill="#F6B26B" stroke={LINE} strokeWidth={SW} />
            <ellipse cx={0} cy={0} rx={A * 1.2} ry={A * 0.6} fill="none" stroke="#FFF1D6" strokeWidth={4} strokeDasharray="8 6" />
            <ellipse cx={0} cy={0} rx={A * 0.6} ry={A * 0.3} fill="#FFD9A0" />
        </g>
    );
}
function RugStripe() {
    const s = 0.9;
    const band = (v0: number, v1: number, c: string) => <polygon key={v0} points={[P(-s, v0), P(s, v0), P(s, v1), P(-s, v1)].join(' ')} fill={c} />;
    const colors = ['#9C7BE6', '#FFFFFF', '#4FA3E0', '#FFFFFF', '#6CC56E', '#FFFFFF', '#FFD23F', '#FFFFFF', '#FF7A6B'];
    const step = (2 * s) / colors.length;
    return (
        <g>
            {colors.map((c, i) => band(-s + i * step, -s + (i + 1) * step, c))}
            <polygon points={[P(-s, -s), P(s, -s), P(s, s), P(-s, s)].join(' ')} fill="none" stroke={LINE} strokeWidth={SW} strokeLinejoin="round" />
        </g>
    );
}

const ART: Record<string, React.FC> = {
    bed: Bed,
    desk: Desk,
    chair: Chair,
    shelf: Shelf,
    plant: Plant,
    lamp: Lamp,
    toybox: ToyBox,
    beanbag: Beanbag,
    teddy: Teddy,
    globe: Globe,
    ball: Ball,
    rug_round: RugRound,
    rug_stripe: RugStripe,
    trophy: Trophy,
    aquarium: Aquarium,
    piano: Piano,
    tent: Tent,
    fireplace: Fireplace,
    rocket: Rocket,
};

export const FurnitureArt: React.FC<{ id: string }> = ({ id }) => {
    const Art = ART[id];
    return Art ? <Art /> : null;
};

/** 家具選單的縮圖 */
export const FurnitureThumb: React.FC<{ id: string; flat?: boolean }> = ({ id, flat }) => (
    <svg viewBox={flat ? '-62 -34 124 68' : '-40 -96 80 108'} className="w-full h-full" aria-hidden="true" focusable="false">
        {!flat && <Shadow />}
        <FurnitureArt id={id} />
    </svg>
);
