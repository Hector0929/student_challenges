/**
 * 院子和小木屋的小圖（SVG，不用圖片檔）：商店的商品圖、建造面板用。
 */
import { cabinRoofSwatch, cabinWallSwatch } from '../world3d/cabin3d';
import type { CabinRoof, CabinWall } from './yardModel';

/** 一棟正面的小木屋：牆面和屋頂換成指定的顏色 */
export function CabinIcon({ wall = 'log', roof = 'shingle' }: { wall?: CabinWall; roof?: CabinRoof }) {
    const body = cabinWallSwatch(wall);
    const top = cabinRoofSwatch(roof);
    return (
        <svg viewBox="0 0 100 80" className="block w-full h-full" aria-hidden="true">
            <ellipse cx="50" cy="72" rx="38" ry="5" fill="#000" opacity="0.12" />
            <rect x="20" y="36" width="60" height="36" rx="2" fill={body} stroke="#5B4130" strokeWidth="2.5" />
            {wall === 'log' && [44, 52, 60, 68].map((y) => <line key={y} x1="21" x2="79" y1={y} y2={y} stroke="#6B3E22" strokeWidth="1.6" />)}
            {wall === 'plank' && [32, 44, 56, 68].map((x) => <line key={x} x1={x} x2={x} y1="37" y2="71" stroke="#7A4A2A" strokeWidth="1.4" />)}
            {wall === 'stone' && (
                <g fill="#8E8A80" opacity="0.8">
                    <rect x="24" y="40" width="10" height="6" rx="2" />
                    <rect x="62" y="44" width="12" height="6" rx="2" />
                    <rect x="28" y="58" width="9" height="6" rx="2" />
                    <rect x="64" y="60" width="10" height="6" rx="2" />
                </g>
            )}
            <rect x="43" y="50" width="14" height="22" rx="1.5" fill="#7C492E" stroke="#5B4130" strokeWidth="2" />
            <rect x="26" y="44" width="11" height="10" fill="#7FC4DA" stroke="#5B4130" strokeWidth="2" />
            <rect x="63" y="44" width="11" height="10" fill="#7FC4DA" stroke="#5B4130" strokeWidth="2" />
            <polygon points="12,39 50,12 88,39" fill={top} stroke="#5B4130" strokeWidth="2.5" strokeLinejoin="round" />
            {roof === 'redtile' && [22, 30].map((y) => <line key={y} x1={50 - (y - 12) * 1.35} x2={50 + (y - 12) * 1.35} y1={y} y2={y} stroke="#8E3428" strokeWidth="1.6" />)}
            {roof === 'thatch' && <polyline points="14,39 20,43 26,39 32,43 38,39 44,43 50,39 56,43 62,39 68,43 74,39 80,43 86,39" fill="none" stroke="#B8914A" strokeWidth="2" />}
            {roof === 'moss' && [[34, 28], [55, 22], [66, 31]].map(([x, y]) => <circle key={x} cx={x} cy={y} r="3.5" fill="#58763A" />)}
            <rect x="64" y="14" width="7" height="14" fill="#9B573A" stroke="#5B4130" strokeWidth="2" />
        </svg>
    );
}

/** 院子變大：舊的範圍是深綠色，擴建多出來的一圈是亮綠色 */
export function YardSizeIcon({ n, from = n }: { n: number; from?: number }) {
    const outer = 64;
    const inner = (outer * from) / n;
    const pt = (x: number, y: number) => `${50 + (x - y) * 0.75},${38 + (x + y) * 0.375}`;
    const diamond = (s: number) => {
        const h = s / 2;
        return [pt(-h, -h), pt(h, -h), pt(h, h), pt(-h, h)].join(' ');
    };
    return (
        <svg viewBox="0 0 100 76" className="block w-full h-full" aria-hidden="true">
            <polygon points={diamond(outer)} fill={from < n ? '#B7E27A' : '#76B843'} stroke="#FFFFFF" strokeWidth="1.5" />
            {from < n && <polygon points={diamond(inner)} fill="#76B843" stroke="#FFFFFF" strokeWidth="1.2" strokeDasharray="3 2" />}
            <polygon points={`${pt(-4, -10)} ${pt(4, -10)} ${pt(4, -2)} ${pt(-4, -2)}`} fill="#E7C893" stroke="#7A4A2C" strokeWidth="1" />
            <circle cx={50 - 14} cy="40" r="4" fill="#3C91C0" />
            <path d={`M${50 + 18} 34 l4 -9 l4 9 z`} fill="#3E8D3A" />
        </svg>
    );
}
