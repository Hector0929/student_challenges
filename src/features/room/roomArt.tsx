/**
 * 房間的家具圖（3D Low-Poly 積木切面風格，無深色外框）：
 * 透過受光頂面、側亮面、背光暗面的三階明暗色塊與斜向落地投影表現立體感。
 * 每件家具畫在「格子中心＝(0,0)、地板高度＝0」的座標裡，RoomScene 再移到對應的格子。
 */
import React from 'react';
import { A, shade } from './roomModel';

export const LINE = '#5D4037';



/** 格子裡的一點：u 往右下、v 往左下（1 = 一整格），z 往上（像素） */
const P = (u: number, v: number, z = 0) => `${((u - v) * A).toFixed(1)},${((u + v) * (A / 2) - z).toFixed(1)}`;
const poly = (pts: string[], fill: string, extra: React.SVGProps<SVGPolygonElement> = {}) => (
    <polygon points={pts.join(' ')} fill={fill} stroke="none" {...extra} />
);

/** 等角 3D 積木方塊：中心 (cu, cv)，半寬 su、半深 sv，從 z0 往上 h（無黑框，三面明暗切面＋高光稜線） */
function Box({ cu = 0, cv = 0, su, sv, z0 = 0, h, color, top }: { cu?: number; cv?: number; su: number; sv: number; z0?: number; h: number; color: string; top?: string }) {
    const u0 = cu - su,
        u1 = cu + su,
        v0 = cv - sv,
        v1 = cv + sv,
        z1 = z0 + h;
    const topFill = top ?? shade(color, 1.12);
    const leftFill = shade(color, 0.92);
    const rightFill = shade(color, 0.72);
    return (
        <g>
            {/* 右前背光面 (u1) */}
            {poly([P(u1, v0, z0), P(u1, v1, z0), P(u1, v1, z1), P(u1, v0, z1)], rightFill)}
            {/* 左前受光側面 (v1) */}
            {poly([P(u0, v1, z0), P(u1, v1, z0), P(u1, v1, z1), P(u0, v1, z1)], leftFill)}
            {/* 頂面 (z1) */}
            {poly([P(u0, v0, z1), P(u1, v0, z1), P(u1, v1, z1), P(u0, v1, z1)], topFill)}
            {/* 前方頂部微高光倒角稜線 */}
            <polyline
                points={`${P(u0, v1, z1)} ${P(u1, v1, z1)} ${P(u1, v0, z1)}`}
                fill="none"
                stroke="#FFFFFF"
                strokeOpacity={0.28}
                strokeWidth={0.9}
                strokeLinejoin="round"
            />
        </g>
    );
}

/** 地上的斜向投影（左上陽光往左下／前方投射的 Low-Poly 陰影） */
export const Shadow = ({ r = 0.36 }: { r?: number }) => (
    <g>
        <ellipse cx={-A * r * 0.35} cy={A * r * 0.15} rx={A * r * 2.15} ry={A * r * 1.05} fill="#182C3C" opacity={0.22} />
    </g>
);

function Bed() {
    return (
        <g>
            <Box su={0.46} sv={0.34} h={10} color="#B87E4A" />
            <Box su={0.44} sv={0.32} z0={10} h={8} color="#F2EFE9" top="#FFFFFF" />
            <Box cu={0.1} su={0.34} sv={0.33} z0={13} h={7} color="#5B9BD5" top="#75B4EC" />
            <Box cu={-0.3} su={0.11} sv={0.22} z0={18} h={7} color="#FFF3D1" top="#FFFDF5" />
            <Box cu={-0.49} su={0.05} sv={0.34} h={32} color="#B87E4A" top="#D29860" />
        </g>
    );
}
function Desk() {
    const leg = (cu: number, cv: number) => <Box cu={cu} cv={cv} su={0.045} sv={0.045} h={26} color="#8D5B36" />;
    return (
        <g>
            {leg(-0.34, -0.26)}
            {leg(0.34, -0.26)}
            {leg(-0.34, 0.26)}
            {leg(0.34, 0.26)}
            <Box su={0.42} sv={0.32} z0={26} h={6} color="#C88E55" top="#DBA268" />
            <Box cu={-0.12} cv={-0.06} su={0.12} sv={0.09} z0={32} h={4} color="#FF7A6B" />
            <Box cu={-0.12} cv={-0.06} su={0.11} sv={0.08} z0={36} h={3} color="#4FA3E0" />
            <Box cu={0.2} cv={0.05} su={0.05} sv={0.05} z0={32} h={10} color="#FFD23F" />
        </g>
    );
}
function Chair() {
    return (
        <g>
            <Box cu={-0.2} su={0.045} sv={0.2} z0={0} h={40} color="#E08352" />
            {[
                [-0.16, -0.16],
                [0.16, -0.16],
                [-0.16, 0.16],
                [0.16, 0.16],
            ].map(([u, v]) => (
                <Box key={`${u}${v}`} cu={u} cv={v} su={0.04} sv={0.04} h={16} color="#AA5E35" />
            ))}
            <Box su={0.22} sv={0.22} z0={16} h={5} color="#EE9866" />
        </g>
    );
}
function Shelf() {
    const books = ['#FF7A6B', '#4FA3E0', '#FFD23F', '#6CC56E', '#9C7BE6', '#FF8FB8'];
    return (
        <g>
            <Box su={0.19} sv={0.44} h={70} color="#A67044" top="#BE8658" />
            {[8, 30, 52].map((z, row) =>
                books.slice(row, row + 4).map((c, i) => {
                    const u0 = -0.14 + i * 0.075;
                    const hh = 14 + ((i + row) % 2) * 3;
                    return (
                        <polygon
                            key={`${row}${i}`}
                            points={[P(u0, 0.44, z), P(u0 + 0.06, 0.44, z), P(u0 + 0.06, 0.44, z + hh), P(u0, 0.44, z + hh)].join(' ')}
                            fill={c}
                        />
                    );
                }),
            )}
        </g>
    );
}
function Plant() {
    return (
        <g>
            {/* 3D 方塊花盆 */}
            <Box su={0.17} sv={0.17} h={16} color="#C96A42" top="#B35834" />
            <Box su={0.19} sv={0.19} z0={15} h={4} color="#DF7B52" />
            {/* Low-Poly 多面體綠植 */}
            <g transform="translate(0 -30)">
                <polygon points="-4,14 -20,2 -18,-12 -6,-18 0,-4" fill="#6CC56E" />
                <polygon points="0,-4 6,-18 18,-12 20,2 4,14" fill="#4CA34F" />
                <polygon points="0,12 -10,-6 0,-26 10,-6" fill="#7ED17F" />
                <polygon points="0,12 0,-26 10,-6" fill="#5BB55E" />
            </g>
        </g>
    );
}
function Lamp() {
    return (
        <g>
            {/* 立體底座與燈柱 */}
            <polygon points="-14,0 0,-6 14,0 0,6" fill="#9E8C7A" />
            <polygon points="-14,0 0,6 0,9 -14,3" fill="#857464" />
            <polygon points="14,0 0,6 0,9 14,3" fill="#6E5E50" />
            <polygon points="-2.5,0 0,1 0,-62 -2.5,-62" fill="#A89684" />
            <polygon points="0,1 2.5,0 2.5,-62 0,-62" fill="#7D6C5C" />
            {/* Low-Poly 多面體燈罩 */}
            <polygon points="-16,-58 0,-53 0,-82 -10,-82" fill="#FFF0AD" />
            <polygon points="0,-53 16,-58 10,-82 0,-82" fill="#E8CA6B" />
            <polygon points="-10,-82 0,-85 10,-82 0,-79" fill="#FFF8D4" />
        </g>
    );
}
function ToyBox() {
    return (
        <g>
            <Box su={0.3} sv={0.24} h={22} color="#4FA3E0" />
            <Box su={0.32} sv={0.26} z0={22} h={5} color="#FFD23F" />
            <path d="M3 -2 l3 6 6 1 -4.5 4.5 1 6.5 -5.5 -3 -5.5 3 1 -6.5 -4.5 -4.5 6 -1 Z" transform={`translate(${A * 0.3} ${-8}) scale(0.7)`} fill="#FFFFFF" />
        </g>
    );
}
function Beanbag() {
    return (
        <g>
            <polygon points="-26,0 -22,-22 -8,-34 8,-34 22,-22 26,0 10,7 -10,7" fill="#FF8FB8" />
            <polygon points="0,-34 8,-34 22,-22 26,0 10,7 0,7" fill={shade('#FF8FB8', 0.82)} />
            <polygon points="-16,-14 0,-22 16,-14 0,-8" fill={shade('#FF8FB8', 1.12)} />
        </g>
    );
}
function Teddy() {
    const fur = '#C98B5A';
    const furDk = shade(fur, 0.82);
    return (
        <g>
            <polygon points="-14,-4 -12,-22 0,-26 12,-22 14,-4 0,2" fill={fur} />
            <polygon points="0,-26 12,-22 14,-4 0,2" fill={furDk} />
            <polygon points="-7,-6 -6,-16 0,-18 6,-16 7,-6 0,-2" fill="#F2CFA6" />
            <circle cx={-11} cy={-38} r={5} fill={fur} />
            <circle cx={11} cy={-38} r={5} fill={furDk} />
            <polygon points="-12,-28 -10,-40 0,-44 10,-40 12,-28 0,-20" fill={fur} />
            <polygon points="0,-44 10,-40 12,-28 0,-20" fill={furDk} />
            <ellipse cx={0} cy={-28} rx={5} ry={4} fill="#F2CFA6" />
            <circle cx={-4.5} cy={-34} r={1.6} fill={LINE} />
            <circle cx={4.5} cy={-34} r={1.6} fill={LINE} />
            <circle cx={0} cy={-29} r={1.5} fill={LINE} />
            <polygon points="-8,-21 0,-18 8,-21 8,-16 0,-19 -8,-16" fill="#FF7A6B" />
        </g>
    );
}
function Globe() {
    return (
        <g>
            <Box su={0.12} sv={0.12} h={6} color="#9A6640" />
            <rect x={-1.8} y={-24} width={3.6} height={18} fill="#855634" />
            <circle cx={0} cy={-38} r={15} fill="#5EAEE2" />
            <path d="M0 -53 A15 15 0 0 1 0 -23 Z" fill="#4A96C9" />
            <polygon points="-10,-45 -3,-49 2,-43 -2,-36 -9,-38" fill="#6CC56E" />
            <polygon points="3,-35 10,-37 12,-30 6,-27 2,-30" fill="#58B05A" />
            <path d="M-16 -46 A18 18 0 0 1 14 -24" fill="none" stroke="#C8935F" strokeWidth={3} strokeLinecap="round" />
        </g>
    );
}
function Ball() {
    return (
        <g>
            <circle cx={0} cy={-12} r={12} fill="#FF7A6B" />
            <path d="M0 -24 A12 12 0 0 1 0 0 Z" fill="#E06253" />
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
            <rect x={-2.5} y={-24} width={5} height={10} fill="#D4A22A" />
            <polygon points="-12,-44 0,-44 0,-24 -8,-28" fill="#FFE055" />
            <polygon points="0,-44 12,-44 8,-28 0,-24" fill="#E5B526" />
            <path d="M-12 -41 C-20 -41 -20 -31 -9 -30 M12 -41 C20 -41 20 -31 9 -30" fill="none" stroke="#E5B526" strokeWidth={2.5} strokeLinecap="round" />
            <path d="M0 -40 l1.8 3.6 4 .6 -2.9 2.8 .7 4 -3.6 -1.9 -3.6 1.9 .7 -4 -2.9 -2.8 4 -.6 Z" fill="#FFFFFF" />
        </g>
    );
}
function Aquarium() {
    const glass = { su: 0.36, sv: 0.22, z0: 22, h: 28 };
    const fish = (x: number, y: number, c: string, flip = false) => (
        <g transform={`translate(${x} ${y}) scale(${flip ? -1 : 1} 1)`}>
            <polygon points="-5,0 0,-3.5 5,0 0,3.5" fill={c} />
            <polygon points="4.5,0 9,-3 9,3" fill={shade(c, 0.85)} />
            <circle cx={-2} cy={-0.6} r={0.9} fill={LINE} />
        </g>
    );
    return (
        <g>
            <Box su={0.38} sv={0.24} h={22} color="#9A6640" />
            <Box {...glass} color="#8ED0F2" top="#C5EBFB" />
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
            {[
                [-0.38, -0.22],
                [0.38, -0.22],
                [-0.38, 0.14],
                [0.38, 0.14],
            ].map(([u, v]) => (
                <Box key={`${u}${v}`} cu={u} cv={v} su={0.04} sv={0.04} h={20} color="#2E2A36" />
            ))}
            <Box cv={-0.08} su={0.44} sv={0.2} z0={20} h={42} color="#3A3546" top="#4A4458" />
            <Box cv={0.18} su={0.42} sv={0.08} z0={30} h={6} color="#3A3546" />
            {Array.from({ length: keys }, (_, i) => {
                const u0 = -0.4 + (i * 0.8) / keys;
                const u1 = u0 + 0.8 / keys - 0.008;
                return <polygon key={i} points={[P(u0, 0.12, 36), P(u1, 0.12, 36), P(u1, 0.26, 36), P(u0, 0.26, 36)].join(' ')} fill="#FFFDF8" />;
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
            {poly([P(-s, -s), ridgeBack, ridgeFront, P(-s, s)], '#E06B56')}
            {poly([P(s, -s), ridgeBack, ridgeFront, P(s, s)], '#FF8A73')}
            <polygon points={[...stripe(0.45), ...stripe(0.62).reverse()].join(' ')} fill="#FFF1D6" opacity={0.85} />
            {poly([P(-s, s), ridgeFront, P(s, s)], '#EEAB3E')}
            {poly([P(-0.2, s), P(0, s, H * 0.62), P(0.2, s)], '#4E3227')}
            <path d={`M${ridgeBack.replace(',', ' ')} l0 -12`} stroke="#8C5A3C" strokeWidth={2} strokeLinecap="round" />
            <path d={`M${ridgeBack.replace(',', ' ')} m0 -12 l10 3 -10 4 Z`} fill="#FFD23F" />
        </g>
    );
}

function Fireplace() {
    const su = 0.22,
        sv = 0.42;
    const face = (v0: number, v1: number, z0: number, z1: number) => [P(su, v0, z0), P(su, v1, z0), P(su, v1, z1), P(su, v0, z1)].join(' ');
    return (
        <g>
            <Box su={su} sv={sv} h={44} color="#C8654B" />
            {[10, 22, 34].map((z) => (
                <line
                    key={z}
                    x1={P(su, -sv, z).split(',')[0]}
                    y1={P(su, -sv, z).split(',')[1]}
                    x2={P(su, sv, z).split(',')[0]}
                    y2={P(su, sv, z).split(',')[1]}
                    stroke={shade('#C8654B', 0.7)}
                    strokeWidth={1.2}
                />
            ))}
            <polygon points={face(-0.24, 0.24, 2, 28)} fill="#2E201B" />
            <g transform={`translate(${((su - 0) * A).toFixed(1)} ${(su * (A / 2) - 8).toFixed(1)})`}>
                <polygon points="-9,0 -11,-10 -4,-18 0,-12 3,-22 9,-11 9,0" fill="#FF8A3D" />
                <polygon points="-4,0 -5,-7 0,-13 5,-6 4,0" fill="#FFD23F" />
            </g>
            <Box su={su + 0.04} sv={sv + 0.04} z0={44} h={5} color="#8C5A3C" />
            <Box cv={-0.18} su={0.06} sv={0.06} z0={49} h={9} color="#FFD23F" />
        </g>
    );
}
function Rocket() {
    return (
        <g>
            <ellipse cx={0} cy={0} rx={16} ry={8} fill="#8C7A6B" />
            <rect x={-1.5} y={-14} width={3} height={14} fill="#78685A" />
            <polygon points="-11,-28 -20,-14 -11,-18" fill="#FF6B6B" />
            <polygon points="11,-28 20,-14 11,-18" fill="#D95353" />
            <polygon points="-11,-16 -11,-62 -6,-80 0,-90 0,-16" fill="#FFFFFF" />
            <polygon points="0,-16 0,-90 6,-80 11,-62 11,-16" fill="#E3E6F0" />
            <polygon points="-8,-72 0,-90 0,-72" fill="#FF6B6B" />
            <polygon points="0,-72 0,-90 8,-72" fill="#D95353" />
            <circle cx={0} cy={-52} r={6} fill="#5EAEE2" />
            <circle cx={-2} cy={-54} r={1.6} fill="#FFFFFF" />
            <polygon points="-5,-16 0,-8 5,-16" fill="#FFB547" />
        </g>
    );
}

/** 地毯：佔 2×2 格，(0,0) 是四格交會的中心（無黑邊、帶 3D 積木微厚度） */
function RugRound() {
    return (
        <g>
            {/* 底部 3D 厚度暗邊 */}
            <ellipse cx={0} cy={3.5} rx={A * 1.7} ry={A * 0.85} fill="#C9833E" />
            {/* 地毯主體面 */}
            <ellipse cx={0} cy={0} rx={A * 1.7} ry={A * 0.85} fill="#F2A85B" />
            <ellipse cx={0} cy={0} rx={A * 1.2} ry={A * 0.6} fill="none" stroke="#FFF1D6" strokeWidth={4} strokeDasharray="8 6" />
            <ellipse cx={0} cy={0} rx={A * 0.6} ry={A * 0.3} fill="#FFD596" />
        </g>
    );
}
function RugStripe() {
    const s = 0.9;
    const band = (v0: number, v1: number, c: string) => <polygon key={v0} points={[P(-s, v0, 3), P(s, v0, 3), P(s, v1, 3), P(-s, v1, 3)].join(' ')} fill={c} />;
    const colors = ['#9C7BE6', '#FFFFFF', '#4FA3E0', '#FFFFFF', '#6CC56E', '#FFFFFF', '#FFD23F', '#FFFFFF', '#FF7A6B'];
    const step = (2 * s) / colors.length;
    return (
        <g>
            {/* 地毯左右前側 3D 厚度邊 */}
            <polygon points={[P(-s, s, 0), P(s, s, 0), P(s, s, 3), P(-s, s, 3)].join(' ')} fill="#C76A60" />
            <polygon points={[P(s, -s, 0), P(s, s, 0), P(s, s, 3), P(s, -s, 3)].join(' ')} fill="#B0584E" />
            {colors.map((c, i) => band(-s + i * step, -s + (i + 1) * step, c))}
        </g>
    );
}

/* ---------- 季節限定 ---------- */
function Lantern() {
    // 紅燈籠：木頭架子上掛一顆大燈籠，底下有金色流蘇
    return (
        <g>
            <polygon points="-12,0 0,-6 12,0 0,6" fill="#9C6B43" />
            <polygon points="-12,0 0,6 0,9 -12,3" fill="#8C5A3C" />
            <polygon points="12,0 0,6 0,9 12,3" fill="#6E452D" />
            <rect x={-2} y={-78} width={4} height={78} fill="#8C5A3C" />
            <rect x={-2} y={-80} width={16} height={3.5} fill="#6E452D" />
            <line x1={12} y1={-77} x2={12} y2={-70} stroke="#3A2820" strokeWidth={1.4} />
            <rect x={6} y={-71} width={12} height={4} fill="#FFD23F" />
            <ellipse cx={12} cy={-54} rx={15} ry={15} fill="#E2504A" />
            <path d="M12 -69 A15 15 0 0 1 12 -39 Z" fill="#C23B36" />
            <path d="M12 -69 C4 -64 4 -44 12 -39 M12 -69 C20 -64 20 -44 12 -39" fill="none" stroke="#FFB547" strokeWidth={1.2} opacity={0.8} />
            <text x={12} y={-49.5} textAnchor="middle" fontSize={12} fontWeight={700} fill="#FFD23F" fontFamily="sans-serif">福</text>
            <rect x={6} y={-41} width={12} height={4} fill="#FFD23F" />
            <path d="M8 -37 L7 -26 M12 -37 L12 -24 M16 -37 L17 -26" stroke="#FFB547" strokeWidth={2} strokeLinecap="round" />
        </g>
    );
}
function MoonLamp() {
    // 月亮燈：小木座上一顆發光的月亮球，旁邊有隻小兔子
    return (
        <g>
            <Box su={0.2} sv={0.2} h={8} color="#B87E4A" />
            <circle cx={0} cy={-34} r={26} fill="#FFF3B0" opacity={0.35} />
            <circle cx={0} cy={-32} r={20} fill="#FFE58A" />
            <path d="M0 -52 A20 20 0 0 1 0 -12 A26 20 0 0 0 0 -52 Z" fill="#F2CC5A" />
            <circle cx={-7} cy={-38} r={3.5} fill="#F2CC5A" />
            <circle cx={5} cy={-26} r={2.5} fill="#F2CC5A" />
            <circle cx={-4} cy={-22} r={1.8} fill="#F2CC5A" />
            {/* 小兔子 */}
            <g transform="translate(14 -6)">
                <ellipse cx={0} cy={0} rx={6} ry={5} fill="#FFFFFF" />
                <circle cx={-3} cy={-6} r={4} fill="#FFFFFF" />
                <ellipse cx={-4.5} cy={-13} rx={1.6} ry={4.5} fill="#FFFFFF" />
                <ellipse cx={-1.5} cy={-13} rx={1.6} ry={4.5} fill="#F1ECF7" />
                <circle cx={-4.5} cy={-6.5} r={0.9} fill="#3A2820" />
            </g>
        </g>
    );
}
function Pumpkin() {
    // 南瓜燈：一瓣一瓣的大南瓜，刻了會發光的笑臉
    return (
        <g>
            <ellipse cx={-13} cy={-18} rx={11} ry={17} fill="#E0761F" />
            <ellipse cx={13} cy={-18} rx={11} ry={17} fill="#C9621A" />
            <ellipse cx={-5} cy={-19} rx={11} ry={19} fill="#F58A2A" />
            <ellipse cx={6} cy={-19} rx={11} ry={19} fill="#E87A22" />
            <polygon points="-2,-37 2,-37 5,-46 0,-47" fill="#5B8C3A" />
            <polygon points="-12,-24 -6,-24 -9,-30" fill="#FFD23F" />
            <polygon points="6,-24 12,-24 9,-30" fill="#FFD23F" />
            <polygon points="-13,-14 -8,-10 -3,-13 2,-10 7,-13 12,-10 14,-15 7,-6 -7,-6" fill="#FFD23F" />
        </g>
    );
}
function XmasTree() {
    // 聖誕樹：三層綠色樹葉、頂端星星、彩球和底下的禮物
    const tier = (y: number, w: number, h: number) => (
        <g>
            <polygon points={`0,${y - h} ${-w},${y} 0,${y + 4}`} fill="#4CA34F" />
            <polygon points={`0,${y - h} ${w},${y} 0,${y + 4}`} fill="#3B8A3F" />
        </g>
    );
    return (
        <g>
            <Box su={0.12} sv={0.12} h={12} color="#B35834" />
            {tier(-12, 30, 30)}
            {tier(-34, 24, 28)}
            {tier(-56, 17, 26)}
            <path d={star(0, -84, 8, 3.5)} fill="#FFD23F" />
            {[
                [-14, -20, '#E2504A'],
                [12, -16, '#4FA3E0'],
                [-6, -42, '#FFD23F'],
                [9, -40, '#E2504A'],
                [-3, -62, '#4FA3E0'],
            ].map(([x, y, c]) => (
                <circle key={`${x},${y}`} cx={x as number} cy={y as number} r={3} fill={c as string} />
            ))}
            <Box cu={0.32} cv={0.1} su={0.1} sv={0.1} h={10} color="#E2504A" />
            <Box cu={-0.1} cv={0.34} su={0.09} sv={0.09} h={8} color="#4FA3E0" />
        </g>
    );
}

/** 星星的路徑（五角） */
function star(cx: number, cy: number, R: number, r: number) {
    let d = '';
    for (let k = 0; k < 10; k++) {
        const a = -Math.PI / 2 + (k * Math.PI) / 5;
        const rr = k % 2 ? r : R;
        d += `${k ? 'L' : 'M'}${(cx + Math.cos(a) * rr).toFixed(1)} ${(cy + Math.sin(a) * rr).toFixed(1)} `;
    }
    return d + 'Z';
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
    lantern: Lantern,
    moonlamp: MoonLamp,
    pumpkin: Pumpkin,
    xmastree: XmasTree,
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

/** 房間擴建的小圖：n×n 的等角地板，外圍多出來的那一圈用亮色標出來 */
export function RoomSizeIcon({ n, from = n }: { n: number; from?: number }) {
    const s = 40 / n; // 半格寬，讓不同大小的地板畫出來一樣大
    const pt = (x: number, y: number) => `${50 + (x - y) * s},${20 + (x + y) * (s / 2)}`;
    const tiles: React.ReactNode[] = [];
    for (let x = 0; x < n; x++) {
        for (let y = 0; y < n; y++) {
            const added = x >= from || y >= from;
            tiles.push(
                <polygon
                    key={`${x},${y}`}
                    points={[pt(x, y), pt(x + 1, y), pt(x + 1, y + 1), pt(x, y + 1)].join(' ')}
                    fill={added ? ((x + y) % 2 ? '#FFC94D' : '#FFB547') : (x + y) % 2 ? '#C9A47A' : '#D8B68C'}
                    stroke="#FFFFFF"
                    strokeWidth={0.6}
                />,
            );
        }
    }
    return (
        <svg viewBox="0 0 100 70" className="block w-full h-full" aria-hidden="true">
            <polygon points={`${pt(0, 0)} ${pt(n, 0)} ${50 + n * s},${20 + n * (s / 2) + 6} 50,${20 + n * s + 6} ${50 - n * s},${20 + n * (s / 2) + 6} ${pt(0, n)}`} fill="#8B8884" />
            {tiles}
        </svg>
    );
}
