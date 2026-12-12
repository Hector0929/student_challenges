import React, { useEffect } from 'react';
import { ArrowLeft } from 'lucide-react';
import { cabinRoofSwatch, cabinWallSwatch } from '../world3d/cabin3d';
import { CABIN_WALLS, type Cabin } from './yardModel';

interface CabinInsideProps {
    name: string;
    cabin: Cabin;
    onLeave: () => void;
}

/** 等角圖上的一點：格子 (x, z) → SVG 座標 */
const iso = (x: number, z: number, y = 0): [number, number] => [(x - z) * 28, (x + z) * 14 - y * 28];
const pts = (list: [number, number][]) => list.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');

/** 走進小木屋：先是一個空房間（之後可以擺家具）。大小、牆面顏色跟外面的小木屋一樣。 */
export const CabinInside: React.FC<CabinInsideProps> = ({ name, cabin, onLeave }) => {
    // Esc 只離開小木屋，不要連院子一起關掉（外層也在聽 Esc）
    useEffect(() => {
        const onKey = (event: KeyboardEvent) => {
            if (event.key !== 'Escape') return;
            event.stopPropagation();
            onLeave();
        };
        window.addEventListener('keydown', onKey, true);
        return () => window.removeEventListener('keydown', onKey, true);
    }, [onLeave]);

    const { w, d } = cabin;
    const wall = cabinWallSwatch(cabin.wall);
    const H = 2.2;
    const floor: [number, number][] = [iso(0, 0), iso(w, 0), iso(w, d), iso(0, d)];
    const back: [number, number][] = [iso(0, 0), iso(w, 0), iso(w, 0, H), iso(0, 0, H)];
    const left: [number, number][] = [iso(0, 0), iso(0, d), iso(0, d, H), iso(0, 0, H)];
    const all = [...floor, ...back, ...left];
    const minX = Math.min(...all.map((p) => p[0])) - 12;
    const maxX = Math.max(...all.map((p) => p[0])) + 12;
    const minY = Math.min(...all.map((p) => p[1])) - 12;
    const maxY = Math.max(...all.map((p) => p[1])) + 12;
    const planks = Array.from({ length: w + d - 1 }, (_, i) => i + 1);
    const wallName = CABIN_WALLS.find((o) => o.id === cabin.wall)?.name ?? '';

    return (
        <div role="dialog" aria-modal="true" aria-label={`${name} 的小木屋`} className="yard-fullscreen fixed inset-0 z-[80] flex flex-col bg-[#3B2A1E]">
            <header className="relative z-10 flex min-h-16 items-center gap-2 border-b-[3px] border-[#604A30] bg-[#FFF8E9] px-3 py-2 shadow-sm">
                <button
                    type="button"
                    onClick={onLeave}
                    className="flex h-11 shrink-0 items-center gap-1.5 rounded-full border-[3px] border-[#604A30] bg-white px-3 font-heading text-sm text-[#3F3427] cursor-pointer hover:bg-[#F6E5C5] focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-[#E6A942]"
                >
                    <ArrowLeft size={17} aria-hidden="true" /> 回院子
                </button>
                <h1 className="min-w-0 flex-1 truncate text-center font-heading text-base font-bold text-[#3F3427] sm:text-lg">🛖 {name} 的小木屋</h1>
                <span className="w-11 shrink-0" aria-hidden="true" />
            </header>
            <main className="relative grid min-h-0 flex-1 place-items-center p-4">
                <svg viewBox={`${minX} ${minY} ${maxX - minX} ${maxY - minY}`} className="h-full max-h-[70vh] w-full max-w-[640px]" role="img" aria-label={`小木屋裡面：寬 ${w} 格、深 ${d} 格，${wallName}牆，還是空的`}>
                    <polygon points={pts(back)} fill={wall} stroke="#3F2A1C" strokeWidth="2" />
                    <polygon points={pts(left)} fill={wall} stroke="#3F2A1C" strokeWidth="2" style={{ filter: 'brightness(0.82)' }} />
                    <polygon points={pts([iso(0, 0, H), iso(w, 0, H), iso(w, 0, H + 0.12), iso(0, 0, H + 0.12)])} fill={cabinRoofSwatch(cabin.roof)} />
                    <polygon points={pts(floor)} fill="#C99A63" stroke="#3F2A1C" strokeWidth="2" />
                    {planks.map((i) => {
                        const a = i <= w ? iso(i, 0) : iso(w, i - w);
                        const b = i <= d ? iso(0, i) : iso(i - d, d);
                        return <line key={i} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke="#A97B48" strokeWidth="1.5" />;
                    })}
                    {/* 後牆的窗戶 */}
                    <polygon points={pts([iso(w / 2 - 0.4, 0, 1), iso(w / 2 + 0.4, 0, 1), iso(w / 2 + 0.4, 0, 1.7), iso(w / 2 - 0.4, 0, 1.7)])} fill="#9FD8F5" stroke="#F8E7C3" strokeWidth="3" />
                </svg>
                <p className="absolute bottom-4 left-1/2 -translate-x-1/2 rounded-full border-2 border-[#604A30]/70 bg-[#FFF8E9]/95 px-4 py-2 text-center font-body text-xs text-[#51422F] shadow-md sm:text-sm">
                    小木屋裡面還是空的，之後可以擺家具喔！
                </p>
            </main>
        </div>
    );
};
