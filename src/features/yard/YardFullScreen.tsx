import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, Maximize2, ZoomIn, ZoomOut } from 'lucide-react';
import { currentSeason, taipeiMonth } from '../cosmetics/cosmetics';
import { toTaipei } from '../challengeIsland/model';
import { YardScene } from './YardScene';
import { YardWorld } from './YardWorld';
import type { AvatarConfig } from '../avatar/avatarParts';
import { yardSeason } from './yardModel';
import './yard.css';

interface YardFullScreenProps {
    name: string;
    avatar: AvatarConfig | null;
    avatarEmoji?: string;
    roomSize: number;
    onBack: () => void;
}

const CLOCK_UPDATE_MS = 60_000;

export const YardFullScreen: React.FC<YardFullScreenProps> = ({ name, avatar, avatarEmoji, roomSize, onBack }) => {
    const worldRef = useRef<YardWorld | null>(null);
    const leaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const [now, setNow] = useState(() => Date.now());
    const [leaving, setLeaving] = useState(false);
    const handleWorldReady = useCallback((world: YardWorld | null) => {
        worldRef.current = world;
    }, []);
    const season = currentSeason(new Date(now));
    const minute = toTaipei(now).minute;

    useEffect(() => {
        const timer = window.setInterval(() => setNow(Date.now()), CLOCK_UPDATE_MS);
        return () => window.clearInterval(timer);
    }, []);

    useEffect(() => () => {
        if (leaveTimer.current) clearTimeout(leaveTimer.current);
    }, []);

    const back = () => {
        if (leaving) return;
        setLeaving(true);
        leaveTimer.current = setTimeout(onBack, 180);
    };

    const buttonClass = 'grid h-11 w-11 shrink-0 place-items-center rounded-full border-[3px] border-white bg-[#FFF9E8] text-[#58432D] shadow-md cursor-pointer hover:bg-white disabled:opacity-45 disabled:cursor-not-allowed';

    return (
        <div role="dialog" aria-modal="true" aria-label={`${name} 的院子`} className={`yard-fullscreen fixed inset-0 z-[70] flex flex-col ${leaving ? 'is-leaving' : ''}`}>
            <header className="relative z-10 flex min-h-16 items-center gap-2 border-b-[3px] border-[#604A30] bg-[#FFF8E9] px-3 py-2 shadow-sm">
                <button type="button" onClick={back} className="flex h-11 shrink-0 items-center gap-1.5 rounded-full border-[3px] border-[#604A30] bg-white px-3 font-heading text-sm text-[#3F3427] cursor-pointer hover:bg-[#F6E5C5] focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-[#E6A942]">
                    <ArrowLeft size={17} aria-hidden="true" /> 回房間
                </button>
                <h1 className="min-w-0 flex-1 truncate text-center font-heading text-base font-bold text-[#3F3427] sm:text-lg">🌳 {name} 的院子</h1>
                <div role="group" aria-label="院子縮放" className="flex gap-1">
                    <button type="button" onClick={() => worldRef.current?.zoomBy(1.2)} aria-label="放大院子" className={buttonClass}>
                        <ZoomIn size={19} aria-hidden="true" />
                    </button>
                    <button type="button" onClick={() => worldRef.current?.zoomBy(1 / 1.2)} aria-label="縮小院子" className={buttonClass}>
                        <ZoomOut size={19} aria-hidden="true" />
                    </button>
                    <button type="button" onClick={() => worldRef.current?.resetCamera()} aria-label="看整個院子" className={buttonClass}>
                        <Maximize2 size={17} aria-hidden="true" />
                    </button>
                </div>
            </header>

            <main className="relative min-h-0 flex-1 overflow-hidden">
                <YardScene season={yardSeason(taipeiMonth(new Date(now)))} festival={season?.id ?? null} minute={minute} avatar={avatar} avatarEmoji={avatarEmoji} roomSize={roomSize} onReturn={back} onWorldReady={handleWorldReady} />
                <div className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full border-2 border-[#604A30]/70 bg-[#FFF8E9]/90 px-4 py-2 text-center font-body text-xs text-[#51422F] shadow-md sm:text-sm">
                    點選草地，讓小人去探險
                </div>
            </main>

            {leaving && <div aria-hidden="true" className="yard-transition absolute inset-0 z-20 bg-[#20354A]" />}
        </div>
    );
};
