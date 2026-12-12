/**
 * 去兄弟姊妹的房間逛逛：只能看、不能動。
 * 蓋在自己的房間上面打開，關掉就回到自己的房間（自己的佈置和自動存檔都不受影響）。
 */
import React, { useEffect, useMemo } from 'react';
import { ArrowLeft } from 'lucide-react';
import { normalizeAvatar } from '../avatar/avatarParts';
import { ProfileAvatar } from '../avatar/ProfileAvatar';
import { RoomScene, SCENE_VB_H, SCENE_VB_W } from './RoomScene';
import { useRoomMonsters } from './useRoomData';
import { bossesBeatenFromSave, normalizeOwned, roomSizeFromOwned, yardSizeFromOwned } from '../cosmetics/cosmetics';
import { useWordQuestSave } from '../cosmetics/useWordQuestSave';
import { DEFAULT_ROOM, normalizeRoom, roomSummary } from './roomModel';
import { YardFullScreen } from '../yard/YardFullScreen';
import { useYardNavigation } from '../yard/useYardNavigation';

export interface VisitProfile {
    id: string;
    name: string;
    avatar_url?: string | null;
    avatar_config?: unknown;
    room_config?: unknown;
    yard_config?: unknown;
    owned_cosmetics?: unknown;
}

interface RoomVisitProps {
    host: VisitProfile;
    /** 其他可以接著去拜訪的人（不含自己和正在拜訪的人） */
    others: VisitProfile[];
    onVisit: (p: VisitProfile) => void;
    onBack: () => void;
    /** 返回按鈕的文字（從自己的房間來是「回我的房間」） */
    backLabel?: string;
}

export const RoomVisit: React.FC<RoomVisitProps> = ({ host, others, onVisit, onBack, backLabel = '回我的房間' }) => {
    const { yardOpen, leavingRoom, enterYard, returnRoom } = useYardNavigation();
    const avatar = useMemo(() => normalizeAvatar(host.avatar_config), [host.avatar_config]);
    const hostOwned = normalizeOwned(host.owned_cosmetics);
    const size = roomSizeFromOwned(hostOwned);
    const saved = normalizeRoom(host.room_config, size);
    const room = saved ?? normalizeRoom(DEFAULT_ROOM, size) ?? DEFAULT_ROOM;
    const monsters = useRoomMonsters(host.id);
    const monsterMap = useMemo(() => new Map(monsters.list.map((m) => [m.key, m])), [monsters.list]);
    const { furniture, monsters: placed } = roomSummary(room);
    const { data: wqSave } = useWordQuestSave(host.id);
    const bossesBeaten = useMemo(() => bossesBeatenFromSave(wqSave), [wqSave]);
    const bossLine = bossesBeaten.length ? `牆上有 ${bossesBeaten.length} 座魔王獎盃！` : '';

    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                e.stopImmediatePropagation();
                if (yardOpen || leavingRoom) returnRoom();
                else onBack();
            }
        };
        // capture：比自己房間的 Escape（關掉整個房間）先處理
        window.addEventListener('keydown', onKey, true);
        return () => window.removeEventListener('keydown', onKey, true);
    }, [onBack, yardOpen, leavingRoom, returnRoom]);

    return (
        <div className="fixed inset-0 z-[60] flex flex-col bg-[#FFF8EE]" role="dialog" aria-modal="true" aria-label={`參觀 ${host.name} 的房間`}>
            <header className="flex items-center gap-2 px-3 py-2 border-b-[3px] border-line bg-white">
                <button type="button" onClick={onBack} className="flex items-center gap-1 px-3 py-2 rounded-control border-2 border-line bg-white font-heading text-sm text-ink cursor-pointer hover:bg-surface">
                    <ArrowLeft size={16} /> {backLabel}
                </button>
                <h1 className="font-heading text-lg font-bold text-ink truncate flex-1 text-center">🚪 {host.name} 的房間</h1>
                <span className="hidden sm:inline px-2.5 py-1 rounded-full bg-sky-50 border-2 border-sky-200 font-heading text-xs text-sky-800">參觀中・只能看</span>
            </header>

            <div className="relative flex-1 min-h-0 flex items-center justify-center p-2 sm:p-4 bg-[#6CAE38]">
                <div className="w-full h-full max-w-[980px] flex items-center justify-center">
                    <div className="w-full max-h-full" style={{ aspectRatio: `${SCENE_VB_W} / ${SCENE_VB_H}`, maxWidth: `calc((100dvh - 200px) * ${SCENE_VB_W / SCENE_VB_H})`, minWidth: 'min(100%, 320px)' }}>
                        {!yardOpen && <RoomScene room={room} monsters={monsterMap} avatar={avatar} avatarEmoji={host.avatar_url ?? undefined} bossesBeaten={bossesBeaten} onEnterYard={enterYard} />}
                    </div>
                </div>
                <p role="status" className="absolute left-1/2 -translate-x-1/2 bottom-2 px-4 py-2 rounded-full border-2 border-line bg-white shadow-soft font-body text-xs sm:text-sm text-ink-soft text-center max-w-[calc(100%-16px)]">
                    {saved ? `${host.name} 的房間${size > 7 ? `（${size}×${size}）` : ''}有 ${furniture} 件家具、${placed} 隻怪獸。` : `${host.name} 還沒開始佈置房間喔！`}
                    {bossLine}
                </p>
            </div>

            {others.length > 0 && (
                <nav aria-label="去別人的房間" className="flex items-center gap-2 px-3 py-2 border-t-[3px] border-line bg-white overflow-x-auto">
                    <span className="shrink-0 font-heading text-sm text-ink-soft">接著去：</span>
                    {others.map((p) => (
                        <button
                            key={p.id}
                            type="button"
                            onClick={() => onVisit(p)}
                            className="shrink-0 flex items-center gap-1.5 pl-1 pr-3 py-1 rounded-full border-2 border-line bg-white font-heading text-sm text-ink cursor-pointer hover:bg-surface"
                        >
                            <ProfileAvatar profile={p} className="w-7 h-7" emojiClassName="text-lg" />
                            {p.name}
                        </button>
                    ))}
                </nav>
            )}
            {yardOpen && (
                <YardFullScreen name={host.name} avatar={avatar} avatarEmoji={host.avatar_url ?? undefined} roomSize={size} yardSize={yardSizeFromOwned(hostOwned)} yardConfig={host.yard_config} onBack={returnRoom} />
            )}
            {leavingRoom && <div aria-hidden="true" className="yard-transition fixed inset-0 z-[70] bg-[#20354A]" />}
        </div>
    );
};
