import React, { useEffect, useRef, useState } from 'react';
import { canUseWebGL } from '../room/three/RoomWorld';
import type { SeasonId } from '../cosmetics/cosmetics';
import { YardWorld } from './YardWorld';
import type { AvatarConfig } from '../avatar/avatarParts';
import type { YardSeason } from './yardModel';

interface YardSceneProps {
    season: YardSeason;
    festival: SeasonId | null;
    minute: number;
    avatar: AvatarConfig | null;
    avatarEmoji?: string;
    roomSize: number;
    onReturn: () => void;
    onWorldReady: (world: YardWorld | null) => void;
}

export const YardScene: React.FC<YardSceneProps> = ({ season, festival, minute, avatar, avatarEmoji, roomSize, onReturn, onWorldReady }) => {
    const mountRef = useRef<HTMLDivElement>(null);
    const doorRef = useRef<HTMLButtonElement>(null);
    const playerRef = useRef<HTMLDivElement>(null);
    const worldRef = useRef<YardWorld | null>(null);
    const returnRef = useRef(onReturn);
    const environmentRef = useRef({ season, festival, minute });
    const [webgl] = useState(canUseWebGL);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        returnRef.current = onReturn;
    }, [onReturn]);

    useEffect(() => {
        const container = mountRef.current;
        if (!container || !webgl) return;
        try {
            const world = new YardWorld(
                container,
                { onReturn: () => returnRef.current(), onError: (reason) => setError(reason) },
                { reducedMotion: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches, avatar, avatarEmoji, roomSize, doorMarker: doorRef.current ?? undefined, playerMarker: playerRef.current ?? undefined },
            );
            worldRef.current = world;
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
    }, [webgl, onWorldReady, avatar, avatarEmoji, roomSize]);

    useEffect(() => {
        environmentRef.current = { season, festival, minute };
        worldRef.current?.setEnvironment(season, festival, minute);
    }, [season, festival, minute]);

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
                className={`absolute z-10 flex h-11 w-11 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-transparent focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-[#FFE58A] ${webgl && !error ? '' : 'hidden'}`}
            />
            <div ref={playerRef} aria-label="院子裡的我" className="pointer-events-none absolute" />
        </div>
    );
};
