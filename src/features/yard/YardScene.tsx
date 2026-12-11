import React, { useEffect, useRef, useState } from 'react';
import { canUseWebGL } from '../room/three/RoomWorld';
import type { SeasonId } from '../cosmetics/cosmetics';
import { YardWorld } from './YardWorld';

interface YardSceneProps {
    season: SeasonId | null;
    minute: number;
    onReturn: () => void;
    onWorldReady: (world: YardWorld | null) => void;
}

export const YardScene: React.FC<YardSceneProps> = ({ season, minute, onReturn, onWorldReady }) => {
    const mountRef = useRef<HTMLDivElement>(null);
    const worldRef = useRef<YardWorld | null>(null);
    const returnRef = useRef(onReturn);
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
                { onReturn: () => returnRef.current() },
                { reducedMotion: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches },
            );
            worldRef.current = world;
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
    }, [webgl, onWorldReady]);

    useEffect(() => {
        worldRef.current?.setEnvironment(season, minute);
    }, [season, minute]);

    return (
        <div ref={mountRef} role="img" aria-label="院子地圖，可點選地面讓小人走過去" className="yard-scene relative h-full w-full overflow-hidden">
            {!webgl && <p className="absolute inset-0 grid place-items-center p-4 text-center font-body text-white">這台裝置沒辦法顯示 3D 院子</p>}
            {error && <p role="alert" className="absolute inset-0 grid place-items-center p-4 text-center font-body text-white">{error}</p>}
            <p className="sr-only">點選院子中的位置可以移動。池塘、樹木、稻田和房子無法穿越。</p>
        </div>
    );
};
