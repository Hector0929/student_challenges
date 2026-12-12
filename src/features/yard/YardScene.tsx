import React, { useEffect, useRef, useState } from 'react';
import { canUseWebGL } from '../room/three/RoomWorld';
import type { SeasonId } from '../cosmetics/cosmetics';
import { YardWorld } from './YardWorld';
import type { AvatarConfig } from '../avatar/avatarParts';
import { cabinProblem, moveCabin, resizeCabin, YARD_SIZE, type Cabin, type CabinProblem, type YardSeason } from './yardModel';

interface YardSceneProps {
    season: YardSeason;
    festival: SeasonId | null;
    minute: number;
    avatar: AvatarConfig | null;
    avatarEmoji?: string;
    roomSize: number;
    /** 院子的邊長（24、28、32）；換大小會重建 3D 院子 */
    yardSize?: number;
    cabin?: Cabin | null;
    /** 建造模式：拖小木屋搬家、拉把手改大小 */
    building?: boolean;
    /** 建造模式改了小木屋。commit = 放手或按鍵（要存檔）；false = 拖拉途中 */
    onCabinChange?: (cabin: Cabin, commit: boolean) => void;
    /** 不能蓋的原因（null = 可以蓋），拖拉途中也會呼叫 */
    onCabinProblem?: (problem: CabinProblem | null, reverted?: boolean) => void;
    onEnterCabin?: () => void;
    onReturn: () => void;
    onWorldReady: (world: YardWorld | null) => void;
}

const handleClass =
    'absolute z-10 grid h-11 w-11 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-[3px] border-[#604A30] bg-white font-heading text-lg text-[#604A30] shadow-lg cursor-grab touch-none select-none focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-[#FFE58A]';
const ARROWS: Record<string, [number, number]> = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

export const YardScene: React.FC<YardSceneProps> = ({
    season,
    festival,
    minute,
    avatar,
    avatarEmoji,
    roomSize,
    yardSize = YARD_SIZE,
    cabin = null,
    building = false,
    onCabinChange,
    onCabinProblem,
    onEnterCabin,
    onReturn,
    onWorldReady,
}) => {
    const mountRef = useRef<HTMLDivElement>(null);
    const doorRef = useRef<HTMLButtonElement>(null);
    const playerRef = useRef<HTMLDivElement>(null);
    const cabinDoorRef = useRef<HTMLButtonElement>(null);
    const cabinBodyRef = useRef<HTMLButtonElement>(null);
    const widthRef = useRef<HTMLButtonElement>(null);
    const depthRef = useRef<HTMLButtonElement>(null);
    const worldRef = useRef<YardWorld | null>(null);
    const handlers = useRef({ onReturn, onEnterCabin, onCabinChange, onCabinProblem });
    const environmentRef = useRef({ season, festival, minute });
    const cabinRef = useRef(cabin);
    const buildingRef = useRef(building);
    const resizeRef = useRef<{ axis: 'w' | 'd'; base: Cabin; grab: number; last: Cabin } | null>(null);
    const [webgl] = useState(canUseWebGL);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        handlers.current = { onReturn, onEnterCabin, onCabinChange, onCabinProblem };
    }, [onReturn, onEnterCabin, onCabinChange, onCabinProblem]);

    useEffect(() => {
        const container = mountRef.current;
        if (!container || !webgl) return;
        try {
            const world = new YardWorld(
                container,
                {
                    onReturn: () => handlers.current.onReturn(),
                    onError: (reason) => setError(reason),
                    onEnterCabin: () => handlers.current.onEnterCabin?.(),
                    onCabinDrag: (next, problem) => {
                        handlers.current.onCabinChange?.(next, false);
                        handlers.current.onCabinProblem?.(problem);
                    },
                    onCabinDrop: (next, reverted) => {
                        handlers.current.onCabinChange?.(next, true);
                        if (reverted) handlers.current.onCabinProblem?.(null, true);
                    },
                },
                {
                    reducedMotion: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
                    avatar,
                    avatarEmoji,
                    roomSize,
                    yardSize,
                    cabin: cabinRef.current,
                    markers: {
                        door: doorRef.current ?? undefined,
                        player: playerRef.current ?? undefined,
                        cabinDoor: cabinDoorRef.current ?? undefined,
                        cabinBody: cabinBodyRef.current ?? undefined,
                        widthHandle: widthRef.current ?? undefined,
                        depthHandle: depthRef.current ?? undefined,
                    },
                },
            );
            worldRef.current = world;
            // 院子擴建後會重建：還在建造模式就接著建造
            world.setBuildMode(buildingRef.current);
            const environment = environmentRef.current;
            world.setEnvironment(environment.season, environment.festival, environment.minute);
            onWorldReady(world);
            return () => {
                world.dispose();
                worldRef.current = null;
                onWorldReady(null);
            };
        } catch (reason) {
            const timer = window.setTimeout(() => setError(reason instanceof Error ? reason.message : '院子載入失敗'), 0);
            return () => window.clearTimeout(timer);
        }
    }, [webgl, onWorldReady, avatar, avatarEmoji, roomSize, yardSize]);

    useEffect(() => {
        environmentRef.current = { season, festival, minute };
        worldRef.current?.setEnvironment(season, festival, minute);
    }, [season, festival, minute]);

    useEffect(() => {
        cabinRef.current = cabin;
        worldRef.current?.setCabin(cabin);
    }, [cabin]);

    useEffect(() => {
        buildingRef.current = building;
        worldRef.current?.setBuildMode(building);
    }, [building]);

    /** 試著換成 next：能蓋就套用，不能蓋就說原因 */
    const tryCabin = (next: Cabin, commit: boolean) => {
        const problem = cabinProblem(next, roomSize, yardSize);
        handlers.current.onCabinProblem?.(problem);
        if (problem) return false;
        if (!commit) worldRef.current?.previewCabin(next);
        handlers.current.onCabinChange?.(next, commit);
        return true;
    };

    /* ---------- 改大小的把手：拖拉或方向鍵 ---------- */
    const startResize = (axis: 'w' | 'd') => (event: React.PointerEvent<HTMLButtonElement>) => {
        const current = cabinRef.current;
        const p = worldRef.current?.pickFloor(event.clientX, event.clientY);
        if (!current || !p) return;
        event.preventDefault();
        event.currentTarget.setPointerCapture?.(event.pointerId);
        resizeRef.current = { axis, base: current, grab: axis === 'w' ? p.x : p.z, last: current };
    };
    const moveResize = (event: React.PointerEvent<HTMLButtonElement>) => {
        const drag = resizeRef.current;
        const p = drag && worldRef.current?.pickFloor(event.clientX, event.clientY);
        if (!drag || !p) return;
        const size = drag.base[drag.axis] + ((drag.axis === 'w' ? p.x : p.z) - drag.grab);
        const next = resizeCabin(drag.base, drag.axis, size);
        if (next[drag.axis] === drag.last[drag.axis]) return;
        if (tryCabin(next, false)) drag.last = next;
    };
    const endResize = () => {
        const drag = resizeRef.current;
        resizeRef.current = null;
        if (drag && drag.last !== drag.base) handlers.current.onCabinChange?.(drag.last, true);
        handlers.current.onCabinProblem?.(null);
    };
    const keyResize = (axis: 'w' | 'd') => (event: React.KeyboardEvent<HTMLButtonElement>) => {
        const arrow = ARROWS[event.key];
        const current = cabinRef.current;
        if (!arrow || !current) return;
        event.preventDefault();
        const delta = event.key === 'ArrowRight' || event.key === 'ArrowUp' ? 1 : -1;
        tryCabin(resizeCabin(current, axis, current[axis] + delta), true);
    };
    const keyMove = (event: React.KeyboardEvent<HTMLButtonElement>) => {
        const arrow = ARROWS[event.key];
        const current = cabinRef.current;
        if (!arrow || !current) return;
        event.preventDefault();
        tryCabin(moveCabin(current, current.x + arrow[0] * 0.5, current.z + arrow[1] * 0.5), true);
    };

    const ready = webgl && !error;
    const editing = ready && building && !!cabin;

    return (
        <div className="relative h-full w-full overflow-hidden">
            <div ref={mountRef} role="img" aria-label="院子地圖，可點選地面讓小人走過去" className="yard-scene relative h-full w-full overflow-hidden">
                {!webgl && <p className="absolute inset-0 grid place-items-center p-4 text-center font-body text-white">這台裝置沒辦法顯示 3D 院子</p>}
                {error && <p role="alert" className="absolute inset-0 grid place-items-center p-4 text-center font-body text-white">{error}</p>}
                <p className="sr-only">點選院子中的位置可以移動。池塘、樹木、稻田和房子無法穿越。</p>
            </div>
            <button
                ref={doorRef}
                type="button"
                aria-label="走到房子門口"
                title="走到房子門口"
                onClick={() => worldRef.current?.walkHome()}
                className={`absolute z-10 flex h-11 w-11 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-transparent focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-[#FFE58A] ${ready && !building ? '' : 'hidden'}`}
            />
            <button
                ref={cabinDoorRef}
                type="button"
                aria-label="走進小木屋"
                title="走進小木屋"
                onClick={() => worldRef.current?.walkToCabin()}
                className={`absolute z-10 flex h-11 w-11 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-transparent focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-[#FFE58A] ${ready && cabin && !building && onEnterCabin ? '' : 'hidden'}`}
            />
            <button
                ref={cabinBodyRef}
                type="button"
                aria-label="移動小木屋（用方向鍵）"
                onKeyDown={keyMove}
                className={`pointer-events-none absolute z-10 h-11 w-11 -translate-x-1/2 -translate-y-1/2 rounded-full bg-transparent focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-[#FFE58A] ${editing ? '' : 'hidden'}`}
            />
            <button
                ref={widthRef}
                type="button"
                aria-label={`小木屋的寬：${cabin?.w ?? 0} 格（拖拉或用方向鍵改）`}
                title="拉這個圓鈕改寬度"
                onPointerDown={startResize('w')}
                onPointerMove={moveResize}
                onPointerUp={endResize}
                onPointerCancel={endResize}
                onKeyDown={keyResize('w')}
                className={`${handleClass} ${editing ? '' : 'hidden'}`}
            >
                ↔
            </button>
            <button
                ref={depthRef}
                type="button"
                aria-label={`小木屋的深：${cabin?.d ?? 0} 格（拖拉或用方向鍵改）`}
                title="拉這個圓鈕改深度"
                onPointerDown={startResize('d')}
                onPointerMove={moveResize}
                onPointerUp={endResize}
                onPointerCancel={endResize}
                onKeyDown={keyResize('d')}
                className={`${handleClass} ${editing ? '' : 'hidden'}`}
            >
                ↕
            </button>
            <div ref={playerRef} aria-label="院子裡的我" className="pointer-events-none absolute" />
        </div>
    );
};
