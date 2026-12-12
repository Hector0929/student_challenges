import React, { useEffect, useRef, useState } from 'react';
import { canUseWebGL } from '../room/three/RoomWorld';
import type { SeasonId } from '../cosmetics/cosmetics';
import { YardWorld } from './YardWorld';
import type { AvatarConfig } from '../avatar/avatarParts';
import { isResizable, isTileItem, itemProblem, moveItem, resizeItem, settle, yardItemInfo, YARD_SIZE, type ItemProblem, type YardItem, type YardSeason } from './yardModel';

interface YardSceneProps {
    season: YardSeason;
    festival: SeasonId | null;
    minute: number;
    avatar: AvatarConfig | null;
    avatarEmoji?: string;
    roomSize: number;
    /** 院子的邊長（24、28、32）；換大小會重建 3D 院子 */
    yardSize?: number;
    /** 院子裡的東西 */
    items?: YardItem[];
    /** 佈置模式：拖東西搬家、拉把手改大小 */
    building?: boolean;
    /** 佈置模式選到的東西 */
    selected?: string | null;
    onSelect?: (uid: string | null) => void;
    /** 佈置模式改了一個東西。commit = 放手或按鍵（要存檔）；false = 拖拉途中 */
    onItemChange?: (item: YardItem, commit: boolean) => void;
    /** 不能放的原因（null = 可以放），拖拉途中也會呼叫 */
    onItemProblem?: (problem: ItemProblem | null, reverted?: boolean) => void;
    onEnterCabin?: (uid: string) => void;
    /** 點了走不到的地方（higher：那裡比較高，要階梯） */
    onUnreachable?: (higher: boolean) => void;
    onReturn: () => void;
    onWorldReady: (world: YardWorld | null) => void;
}

const handleClass =
    'absolute z-10 grid h-11 w-11 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-[3px] border-[#604A30] bg-white font-heading text-lg text-[#604A30] shadow-lg cursor-grab touch-none select-none focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-[#FFE58A]';
const markerClass =
    'absolute z-10 h-11 w-11 -translate-x-1/2 -translate-y-1/2 rounded-full bg-transparent focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-[#FFE58A]';
const ARROWS: Record<string, [number, number]> = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
const NO_ITEMS: YardItem[] = [];

export const YardScene: React.FC<YardSceneProps> = ({
    season,
    festival,
    minute,
    avatar,
    avatarEmoji,
    roomSize,
    yardSize = YARD_SIZE,
    items = NO_ITEMS,
    building = false,
    selected = null,
    onSelect,
    onItemChange,
    onItemProblem,
    onEnterCabin,
    onUnreachable,
    onReturn,
    onWorldReady,
}) => {
    const mountRef = useRef<HTMLDivElement>(null);
    const doorRef = useRef<HTMLButtonElement>(null);
    const playerRef = useRef<HTMLDivElement>(null);
    const widthRef = useRef<HTMLButtonElement>(null);
    const depthRef = useRef<HTMLButtonElement>(null);
    const [itemMarkers] = useState(() => new Map<string, HTMLElement>());
    const worldRef = useRef<YardWorld | null>(null);
    const handlers = useRef({ onReturn, onEnterCabin, onSelect, onItemChange, onItemProblem, onUnreachable });
    const environmentRef = useRef({ season, festival, minute });
    const itemsRef = useRef(items);
    const buildingRef = useRef(building);
    const selectedRef = useRef(selected);
    const resizeRef = useRef<{ axis: 'w' | 'd'; base: YardItem; grab: number; last: YardItem } | null>(null);
    const [webgl] = useState(canUseWebGL);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        handlers.current = { onReturn, onEnterCabin, onSelect, onItemChange, onItemProblem, onUnreachable };
    }, [onReturn, onEnterCabin, onSelect, onItemChange, onItemProblem, onUnreachable]);

    useEffect(() => {
        const container = mountRef.current;
        if (!container || !webgl) return;
        try {
            const world = new YardWorld(
                container,
                {
                    onReturn: () => handlers.current.onReturn(),
                    onError: (reason) => setError(reason),
                    onEnterCabin: (uid) => handlers.current.onEnterCabin?.(uid),
                    onSelect: (uid) => handlers.current.onSelect?.(uid),
                    onUnreachable: (higher) => handlers.current.onUnreachable?.(higher),
                    onItemDrag: (next, problem) => {
                        handlers.current.onItemChange?.(next, false);
                        handlers.current.onItemProblem?.(problem);
                    },
                    onItemDrop: (next, reverted) => {
                        handlers.current.onItemChange?.(next, true);
                        if (reverted) handlers.current.onItemProblem?.(null, true);
                    },
                },
                {
                    reducedMotion: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
                    avatar,
                    avatarEmoji,
                    roomSize,
                    yardSize,
                    items: itemsRef.current,
                    markers: {
                        door: doorRef.current ?? undefined,
                        player: playerRef.current ?? undefined,
                        widthHandle: widthRef.current ?? undefined,
                        depthHandle: depthRef.current ?? undefined,
                        items: itemMarkers,
                    },
                },
            );
            worldRef.current = world;
            // 院子擴建後會重建：還在佈置就接著佈置
            world.setBuildMode(buildingRef.current);
            world.setSelected(selectedRef.current);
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
    }, [webgl, onWorldReady, avatar, avatarEmoji, roomSize, yardSize, itemMarkers]);

    useEffect(() => {
        environmentRef.current = { season, festival, minute };
        worldRef.current?.setEnvironment(season, festival, minute);
    }, [season, festival, minute]);

    useEffect(() => {
        itemsRef.current = items;
        worldRef.current?.setItems(items);
    }, [items]);

    useEffect(() => {
        buildingRef.current = building;
        worldRef.current?.setBuildMode(building);
    }, [building]);

    useEffect(() => {
        selectedRef.current = selected;
        worldRef.current?.setSelected(selected);
    }, [selected]);

    /** 試著換成 next：能放就套用，不能放就說原因 */
    const tryItem = (moved: YardItem, commit: boolean) => {
        // 高地自動算疊在第幾層、階梯自動轉向高地
        const next = settle(itemsRef.current, moved);
        const problem = itemProblem(itemsRef.current, next, roomSize, yardSize);
        handlers.current.onItemProblem?.(problem);
        if (problem) return false;
        if (!commit) worldRef.current?.previewItem(next);
        handlers.current.onItemChange?.(next, commit);
        return true;
    };
    const current = () => itemsRef.current.find((i) => i.uid === selectedRef.current) ?? null;

    /* ---------- 改大小的把手（小木屋、池塘）：拖拉或方向鍵 ---------- */
    const startResize = (axis: 'w' | 'd') => (event: React.PointerEvent<HTMLButtonElement>) => {
        const item = current();
        const p = worldRef.current?.pickFloor(event.clientX, event.clientY);
        if (!item || !p) return;
        event.preventDefault();
        event.currentTarget.setPointerCapture?.(event.pointerId);
        resizeRef.current = { axis, base: item, grab: axis === 'w' ? p.x : p.z, last: item };
    };
    const moveResize = (event: React.PointerEvent<HTMLButtonElement>) => {
        const drag = resizeRef.current;
        const p = drag && worldRef.current?.pickFloor(event.clientX, event.clientY);
        if (!drag || !p || !isResizable(drag.base)) return;
        const size = drag.base[drag.axis] + ((drag.axis === 'w' ? p.x : p.z) - drag.grab);
        const next = resizeItem(drag.base, drag.axis, size);
        if (isResizable(drag.last) && next[drag.axis] === drag.last[drag.axis]) return;
        if (tryItem(next, false)) drag.last = next;
    };
    const endResize = () => {
        const drag = resizeRef.current;
        resizeRef.current = null;
        if (drag && drag.last !== drag.base) handlers.current.onItemChange?.(drag.last, true);
        handlers.current.onItemProblem?.(null);
    };
    const keyResize = (axis: 'w' | 'd') => (event: React.KeyboardEvent<HTMLButtonElement>) => {
        const arrow = ARROWS[event.key];
        const item = current();
        if (!arrow || !item || !isResizable(item)) return;
        event.preventDefault();
        const delta = event.key === 'ArrowRight' || event.key === 'ArrowUp' ? 1 : -1;
        tryItem(resizeItem(item, axis, item[axis] + delta), true);
    };
    const keyMove = (uid: string) => (event: React.KeyboardEvent<HTMLButtonElement>) => {
        const arrow = ARROWS[event.key];
        const item = itemsRef.current.find((i) => i.uid === uid);
        if (!arrow || !item || !building) return;
        event.preventDefault();
        if (selectedRef.current !== uid) handlers.current.onSelect?.(uid);
        if (item.kind === 'hill') {
            // 高地一次一整格；半路高低不平就直接跳到下一個 2 格的位置（疊上旁邊的高地）
            const step = (n: number) => settle(itemsRef.current, moveItem(item, item.x + arrow[0] * n, item.z + arrow[1] * n));
            const one = step(1);
            const target = itemProblem(itemsRef.current, one, roomSize, yardSize) === 'uneven' ? step(2) : one;
            tryItem(target, true);
            return;
        }
        // 階梯、瀑布、步道、圍籬對齊格子中心：一次一整格（走半格往回會被吸回原地）
        const n = isTileItem(item) ? 1 : 0.5;
        tryItem(moveItem(item, item.x + arrow[0] * n, item.z + arrow[1] * n), true);
    };

    const ready = webgl && !error;
    const chosen = building ? items.find((i) => i.uid === selected) : undefined;
    const sized = ready && !!chosen && isResizable(chosen) ? chosen : null;
    const sizedName = sized ? yardItemInfo(sized.kind).name : '';
    let cabinNumber = 0;

    return (
        <div className="relative h-full w-full overflow-hidden">
            <div ref={mountRef} role="img" aria-label="院子地圖，可點選地面讓小人走過去" className="yard-scene relative h-full w-full overflow-hidden">
                {!webgl && <p className="absolute inset-0 grid place-items-center p-4 text-center font-body text-white">這台裝置沒辦法顯示 3D 院子</p>}
                {error && <p role="alert" className="absolute inset-0 grid place-items-center p-4 text-center font-body text-white">{error}</p>}
                <p className="sr-only">點選院子中的位置可以移動。房子、小木屋、樹、石頭和池塘無法穿越；高地要走階梯上去。</p>
            </div>
            <button
                ref={doorRef}
                type="button"
                aria-label="走到房子門口"
                title="走到房子門口"
                onClick={() => worldRef.current?.walkHome()}
                className={`${markerClass} ${ready && !building ? '' : 'hidden'}`}
            />
            {items.map((item) => {
                const name = yardItemInfo(item.kind).name;
                const isCabin = item.kind === 'cabin';
                if (isCabin) cabinNumber++;
                const walkLabel = cabinNumber > 1 ? `走進第 ${cabinNumber} 棟小木屋` : '走進小木屋';
                // 平常只有小木屋的門可以按；其他東西佈置時才有按鈕
                if (!building && !isCabin) return null;
                const shown = ready && (building || !!onEnterCabin);
                return (
                    <button
                        key={item.uid}
                        ref={(el) => {
                            if (el) itemMarkers.set(item.uid, el);
                            else itemMarkers.delete(item.uid);
                        }}
                        type="button"
                        aria-label={building ? `${name}${selected === item.uid ? '（選好了，用方向鍵移動）' : ''}` : walkLabel}
                        aria-pressed={building ? selected === item.uid : undefined}
                        onClick={() => (building ? handlers.current.onSelect?.(item.uid) : worldRef.current?.walkToCabin(item.uid))}
                        onKeyDown={keyMove(item.uid)}
                        className={`${markerClass} ${building ? 'pointer-events-none' : ''} ${shown ? '' : 'hidden'}`}
                    />
                );
            })}
            <button
                ref={widthRef}
                type="button"
                aria-label={`${sizedName}的寬：${sized?.w ?? 0} 格（拖拉或用方向鍵改）`}
                title="拉這個圓鈕改寬度"
                onPointerDown={startResize('w')}
                onPointerMove={moveResize}
                onPointerUp={endResize}
                onPointerCancel={endResize}
                onKeyDown={keyResize('w')}
                className={`${handleClass} ${sized ? '' : 'hidden'}`}
            >
                ↔
            </button>
            <button
                ref={depthRef}
                type="button"
                aria-label={`${sizedName}的深：${sized?.d ?? 0} 格（拖拉或用方向鍵改）`}
                title="拉這個圓鈕改深度"
                onPointerDown={startResize('d')}
                onPointerMove={moveResize}
                onPointerUp={endResize}
                onPointerCancel={endResize}
                onKeyDown={keyResize('d')}
                className={`${handleClass} ${sized ? '' : 'hidden'}`}
            >
                ↕
            </button>
            <div ref={playerRef} aria-label="院子裡的我" className="pointer-events-none absolute" />
        </div>
    );
};
