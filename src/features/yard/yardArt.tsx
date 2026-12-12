/**
 * 院子和小木屋的小圖（SVG，不用圖片檔）：商店的商品圖、建造面板用。
 */
import { cabinRoofSwatch, cabinWallSwatch } from '../world3d/cabin3d';
import type { CabinRoof, CabinWall, YardItemKind } from './yardModel';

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

/** 院子小舖的商品小圖：松樹、圓圓樹、櫻花樹、石頭、花叢、池塘、高地、階梯、瀑布、石燈籠、步道、圍籬（小木屋用 CabinIcon） */
export function YardItemIcon({ kind }: { kind: YardItemKind }) {
    if (kind === 'cabin') return <CabinIcon />;
    return (
        <svg viewBox="0 0 100 80" className="block w-full h-full" aria-hidden="true">
            <ellipse cx="50" cy="72" rx={kind === 'pond' ? 42 : 26} ry="6" fill="#000" opacity="0.12" />
            {kind === 'pine' && (
                <g stroke="#2F5E2B" strokeWidth="2" strokeLinejoin="round">
                    <rect x="45" y="56" width="10" height="16" fill="#76502F" stroke="#5B4130" />
                    <polygon points="50,14 74,60 26,60" fill="#3E8D3A" />
                    <polygon points="50,6 66,38 34,38" fill="#5AA241" />
                </g>
            )}
            {kind === 'oak' && (
                <g stroke="#2F5E2B" strokeWidth="2">
                    <rect x="45" y="48" width="10" height="24" fill="#7A5232" stroke="#5B4130" />
                    <circle cx="50" cy="34" r="22" fill="#4F9E3C" />
                    <circle cx="62" cy="24" r="12" fill="#5FAE45" />
                    <circle cx="38" cy="28" r="10" fill="#5FAE45" />
                </g>
            )}
            {kind === 'sakura' && (
                <g stroke="#B5677A" strokeWidth="2">
                    <rect x="46" y="46" width="8" height="26" fill="#5E3B2E" stroke="#3F2A20" />
                    <circle cx="50" cy="32" r="21" fill="#F6B9C8" />
                    <circle cx="65" cy="26" r="11" fill="#F9CFD9" />
                    <circle cx="35" cy="27" r="11" fill="#F9CFD9" />
                    <circle cx="30" cy="70" r="2.5" fill="#F6B9C8" stroke="none" />
                    <circle cx="70" cy="68" r="2.5" fill="#F6B9C8" stroke="none" />
                </g>
            )}
            {kind === 'rock' && (
                <g stroke="#5E5E5A" strokeWidth="2" strokeLinejoin="round">
                    <polygon points="26,70 32,46 50,36 68,44 76,70" fill="#A3A6A8" />
                    <polygon points="62,70 66,58 76,56 82,70" fill="#BCB8A5" />
                    <ellipse cx="44" cy="40" rx="8" ry="3" fill="#6E9A45" stroke="none" />
                </g>
            )}
            {kind === 'flower' && (
                <g>
                    <ellipse cx="50" cy="62" rx="26" ry="12" fill="#5E9E44" stroke="#3E6E2E" strokeWidth="2" />
                    {[[36, 54, '#F28E87'], [50, 48, '#F3CC67'], [64, 54, '#EBDDF7'], [43, 60, '#F6A6C1'], [58, 61, '#F28E87']].map(([x, y, c]) => (
                        <circle key={`${x}${y}`} cx={x as number} cy={y as number} r="6" fill={c as string} stroke="#8A5A4A" strokeWidth="1.2" />
                    ))}
                </g>
            )}
            {kind === 'hill' && (
                <g stroke="#5B4130" strokeWidth="2" strokeLinejoin="round">
                    <polygon points="14,52 50,70 86,52 86,34 50,52 14,34" fill="#8A6A45" />
                    <polygon points="50,52 86,34 86,52 50,70" fill="#6E5A4A" />
                    <polygon points="14,34 50,16 86,34 50,52" fill="#6FAF3C" />
                    <circle cx="30" cy="50" r="3" fill="#9A958A" stroke="none" />
                    <circle cx="70" cy="56" r="3" fill="#9A958A" stroke="none" />
                </g>
            )}
            {kind === 'stairs' && (
                <g stroke="#5B4130" strokeWidth="2" strokeLinejoin="round" fill="#B8A383">
                    {[0, 1, 2, 3].map((i) => (
                        <rect key={i} x={26 + i * 10} y={62 - (i + 1) * 11} width="48" height="8" rx="1.5" fill={i % 2 ? '#A89374' : '#B8A383'} />
                    ))}
                    <polyline points="22,70 78,70" fill="none" />
                </g>
            )}
            {kind === 'waterfall' && (
                <g strokeLinejoin="round">
                    <polygon points="20,12 80,12 80,58 20,58" fill="#7D6248" stroke="#5B4130" strokeWidth="2" />
                    <rect x="20" y="8" width="60" height="8" fill="#6FAF3C" stroke="#4E7F2E" strokeWidth="2" />
                    <rect x="38" y="12" width="24" height="52" fill="#4FA7D8" />
                    <line x1="44" y1="20" x2="44" y2="34" stroke="#E8F7FF" strokeWidth="3" strokeLinecap="round" />
                    <line x1="54" y1="30" x2="54" y2="48" stroke="#E8F7FF" strokeWidth="3" strokeLinecap="round" />
                    <ellipse cx="50" cy="66" rx="24" ry="7" fill="#4FA7D8" stroke="#2F7AA8" strokeWidth="2" />
                    <circle cx="40" cy="62" r="3.5" fill="#F2FBFF" />
                    <circle cx="60" cy="61" r="3" fill="#F2FBFF" />
                </g>
            )}
            {kind === 'lantern' && (
                <g stroke="#5E5E5A" strokeWidth="2" strokeLinejoin="round">
                    <circle cx="50" cy="38" r="24" fill="#FFC46B" opacity="0.25" stroke="none" />
                    <rect x="36" y="64" width="28" height="7" fill="#9A958A" />
                    <rect x="45" y="44" width="10" height="20" fill="#B5B0A2" />
                    <rect x="38" y="40" width="24" height="5" fill="#B5B0A2" />
                    <rect x="40" y="27" width="20" height="13" fill="#FFB45C" />
                    <polygon points="30,28 50,14 70,28" fill="#A9A59B" />
                    <circle cx="50" cy="12" r="3" fill="#A9A59B" />
                </g>
            )}
            {kind === 'path' && (
                <g stroke="#7A715E" strokeWidth="2">
                    <ellipse cx="30" cy="62" rx="14" ry="7" fill="#C2B9A3" />
                    <ellipse cx="54" cy="52" rx="13" ry="6" fill="#CFC6AE" />
                    <ellipse cx="74" cy="40" rx="12" ry="6" fill="#B1A991" />
                    <ellipse cx="70" cy="64" rx="6" ry="3" fill="#5E9E44" stroke="none" />
                </g>
            )}
            {kind === 'fence' && (
                <g stroke="#5B4130" strokeWidth="2" strokeLinejoin="round">
                    <rect x="14" y="44" width="72" height="7" fill="#A0703F" />
                    <rect x="14" y="58" width="72" height="7" fill="#A0703F" />
                    {[20, 50, 80].map((x) => (
                        <polygon key={x} points={`${x - 5},70 ${x - 5},34 ${x},28 ${x + 5},34 ${x + 5},70`} fill="#7E5631" />
                    ))}
                </g>
            )}
            {kind === 'bush' && (
                <g stroke="#3E6E2E" strokeWidth="2">
                    <circle cx="34" cy="54" r="16" fill="#62B848" />
                    <circle cx="66" cy="54" r="16" fill="#62B848" />
                    <circle cx="50" cy="44" r="20" fill="#78C455" />
                    {[[38, 46], [58, 40], [64, 58], [44, 60]].map(([x, y]) => (
                        <circle key={`${x}${y}`} cx={x} cy={y} r="3" fill="#E2574C" stroke="none" />
                    ))}
                </g>
            )}
            {kind === 'barrel' && (
                <g stroke="#5B4130" strokeWidth="2">
                    <path d="M32 22 Q28 46 32 70 L68 70 Q72 46 68 22 Z" fill="#A8743F" />
                    <ellipse cx="50" cy="22" rx="18" ry="5" fill="#7E5631" />
                    <line x1="30" y1="34" x2="70" y2="34" stroke="#5B5550" strokeWidth="4" />
                    <line x1="30" y1="58" x2="70" y2="58" stroke="#5B5550" strokeWidth="4" />
                    <line x1="44" y1="24" x2="43" y2="70" stroke="#7E5631" />
                    <line x1="56" y1="24" x2="57" y2="70" stroke="#7E5631" />
                </g>
            )}
            {kind === 'crate' && (
                <g stroke="#6B4626" strokeWidth="2" strokeLinejoin="round">
                    <rect x="26" y="26" width="48" height="44" fill="#B7884F" />
                    <rect x="26" y="26" width="48" height="44" fill="none" strokeWidth="5" stroke="#8A5E33" />
                    <line x1="28" y1="68" x2="72" y2="28" stroke="#8A5E33" strokeWidth="5" />
                </g>
            )}
            {kind === 'bench' && (
                <g stroke="#5B4130" strokeWidth="2" strokeLinejoin="round">
                    <rect x="18" y="24" width="64" height="8" rx="2" fill="#B07A45" />
                    <rect x="18" y="36" width="64" height="8" rx="2" fill="#B07A45" />
                    <rect x="14" y="50" width="72" height="9" rx="2" fill="#C48A52" />
                    {[22, 74].map((x) => (
                        <rect key={x} x={x} y="24" width="5" height="46" fill="#4F4A45" stroke="none" />
                    ))}
                </g>
            )}
            {kind === 'stall' && (
                <g stroke="#5B4130" strokeWidth="2" strokeLinejoin="round">
                    <rect x="18" y="26" width="5" height="44" fill="#7E5631" stroke="none" />
                    <rect x="77" y="26" width="5" height="44" fill="#7E5631" stroke="none" />
                    {[0, 1, 2, 3, 4, 5].map((i) => (
                        <polygon key={i} points={`${12 + i * 12.7},30 ${24.7 + i * 12.7},30 ${22 + i * 12.7},14 ${14 + i * 12.7},14`} fill={i % 2 ? '#F8F1E4' : '#D9503F'} />
                    ))}
                    <rect x="16" y="48" width="68" height="22" fill="#B07A45" />
                    <circle cx="34" cy="45" r="5" fill="#E2574C" />
                    <circle cx="50" cy="45" r="5" fill="#F2C14E" />
                    <circle cx="66" cy="45" r="5" fill="#7DBB4A" />
                </g>
            )}
            {kind === 'pond' && (
                <g>
                    <ellipse cx="50" cy="56" rx="42" ry="18" fill="#9C8D65" />
                    <ellipse cx="50" cy="55" rx="36" ry="14" fill="#3C91C0" />
                    <ellipse cx="44" cy="52" rx="20" ry="6" fill="#55A9D4" />
                    <ellipse cx="66" cy="58" rx="6" ry="3" fill="#6FAF3C" />
                </g>
            )}
        </svg>
    );
}
