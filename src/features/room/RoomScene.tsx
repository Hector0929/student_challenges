/**
 * 房間畫面（three.js 低多邊形積木風）：外圍草地、松樹、水岸，加上厚牆、方塊地板、家具、怪獸和自己。
 * 可以直接拖拉東西；拖不太動的小朋友也可以「點一下選取 → 點空地」搬過去。
 *
 * 畫面由 three/RoomWorld.ts 負責；這個元件只把 props 交給引擎、顯示放大鏡按鈕和無障礙標籤。
 * 鏡頭照舊用 viewBox 單位（roomCamera.ts），外層版面和以前的 SVG 版一樣大。
 */
import React, { useEffect, useRef, useState } from 'react';
import { DoorOpen, Maximize2, ZoomIn, ZoomOut } from 'lucide-react';
import { MAX_ZOOM, ZOOM_STEP, fullCamera, viewBoxOf, type Box, type Camera } from './roomCamera';
import type { AvatarConfig } from '../avatar/avatarParts';
import type { RoomMonster } from './roomMonsters';
import type { RoomConfig } from './roomModel';
import { RoomWorld, canUseWebGL, type ItemRef } from './three/RoomWorld';
import './room.css';

export type { ItemRef } from './three/RoomWorld';

/** 畫面範圍（viewBox 單位）：保留原本 (ORIGIN_X=240, ORIGIN_Y=150) 座標系，四周留出草地與松樹 */
export const SCENE_VB_X = -84;
export const SCENE_VB_Y = -20;
export const SCENE_VB_W = 648;
export const SCENE_VB_H = 448;
const SCENE_BOX: Box = { x: SCENE_VB_X, y: SCENE_VB_Y, w: SCENE_VB_W, h: SCENE_VB_H };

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
    onEnterYard?: () => void;
}

const NO_BOSSES: string[] = [];

export const RoomScene: React.FC<RoomSceneProps> = ({ room, monsters, avatar, avatarEmoji, editable = false, selected = null, onSelect, onMove, bossesBeaten = NO_BOSSES, onEnterYard }) => {
    const mountRef = useRef<HTMLDivElement>(null);
    const meRef = useRef<HTMLDivElement>(null);
    const doorRef = useRef<HTMLButtonElement>(null);
    const worldRef = useRef<RoomWorld | null>(null);
    const [cam, setCam] = useState<Camera>(() => fullCamera(SCENE_BOX));
    const [webgl] = useState(canUseWebGL);

    // 引擎回呼用最新的 props（不用每次重建引擎）
    const handlers = useRef({ onSelect, onMove, onEnterYard });
    useEffect(() => {
        handlers.current = { onSelect, onMove, onEnterYard };
    }, [onSelect, onMove, onEnterYard]);

    useEffect(() => {
        const el = mountRef.current;
        if (!el || !webgl) return;
        let world: RoomWorld;
        try {
            world = new RoomWorld(
                el,
                SCENE_BOX,
                {
                    onSelect: (ref) => handlers.current.onSelect?.(ref),
                    onMove: (ref, x, y) => handlers.current.onMove?.(ref, x, y),
                    onCamera: setCam,
                    onEnterYard: () => handlers.current.onEnterYard?.(),
                },
                {
                    reducedMotion: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
                    meMarker: meRef.current ?? undefined,
                    doorMarker: doorRef.current ?? undefined,
                },
            );
        } catch {
            return;
        }
        worldRef.current = world;
        return () => {
            world.dispose();
            worldRef.current = null;
        };
    }, [webgl]);

    useEffect(() => {
        worldRef.current?.update({ room, monsters, avatar, avatarEmoji, editable, selected, bossesBeaten });
    }, [room, monsters, avatar, avatarEmoji, editable, selected, bossesBeaten]);

    const vb = viewBoxOf(cam, SCENE_BOX);
    const zoomBtn = 'flex items-center justify-center w-9 h-9 rounded-full border-2 border-line bg-white/95 text-ink shadow-soft cursor-pointer hover:bg-surface disabled:opacity-40 disabled:cursor-not-allowed';

    return (
        <div className="relative w-full h-full">
            <div
                ref={mountRef}
                role="img"
                aria-label="我的房間"
                data-viewbox={`${vb.x} ${vb.y} ${vb.w} ${vb.h}`}
                className={`room-scene relative block w-full h-full rounded-3xl overflow-hidden shadow-soft bg-[#76B843] ${editable ? 'is-editable' : ''}${cam.z > 1 ? ' is-zoomed' : ''}`}
            >
                {!webgl && <p className="absolute inset-0 grid place-items-center p-4 text-center font-body text-sm text-white">這台裝置沒辦法顯示 3D 房間</p>}
                {/* 對齊「自己」的透明標記：讀屏工具和自動測試用，手指會穿過去 */}
                <div ref={meRef} aria-label="我自己" className="absolute pointer-events-none" style={{ left: 0, top: 0, width: 1, height: 1 }} />
            </div>
            {onEnterYard && (
                <button
                    ref={doorRef}
                    type="button"
                    onClick={onEnterYard}
                    aria-label="出門到院子"
                    title="出門到院子"
                    style={!webgl ? { left: '50%', top: '50%' } : undefined}
                    className="absolute z-10 flex h-11 w-11 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-[3px] border-white bg-[#9D5E37] text-white shadow-lg cursor-pointer hover:bg-[#7D462A] focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-[#FFE58A]"
                >
                    <DoorOpen size={20} aria-hidden="true" />
                </button>
            )}
            {bossesBeaten.length > 0 && <span role="img" aria-label={`魔王獎盃：打倒了 ${bossesBeaten.length} 隻魔王`} className="sr-only" />}
            {/* 放大鏡按鈕：用滑鼠或不會兩指縮放的小朋友也能放大 */}
            <div role="group" aria-label="放大縮小" className="absolute top-2 right-2 flex flex-col gap-1.5">
                <button type="button" onClick={() => worldRef.current?.zoomBy(ZOOM_STEP)} disabled={cam.z >= MAX_ZOOM - 0.01} aria-label="放大" className={zoomBtn}>
                    <ZoomIn size={18} />
                </button>
                <button type="button" onClick={() => worldRef.current?.zoomBy(1 / ZOOM_STEP)} disabled={cam.z <= 1.01} aria-label="縮小" className={zoomBtn}>
                    <ZoomOut size={18} />
                </button>
                {cam.z > 1.01 && (
                    <button type="button" onClick={() => worldRef.current?.resetCamera()} aria-label="看整個房間" className={zoomBtn}>
                        <Maximize2 size={16} />
                    </button>
                )}
            </div>
        </div>
    );
};
