import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Check, Expand, Hammer, Lock, Maximize2, Star, ZoomIn, ZoomOut } from 'lucide-react';
import { formatStars } from '../../lib/formatStars';
import { cabinOptionLocked, cosmeticById, cosmeticId, currentSeason, nextYardUpgrade, taipeiMonth, type Cosmetic } from '../cosmetics/cosmetics';
import { toTaipei } from '../challengeIsland/model';
import { YardScene } from './YardScene';
import { YardWorld } from './YardWorld';
import { CabinInside } from './CabinInside';
import { CabinIcon, YardSizeIcon } from './yardArt';
import { YardShopOffer, type YardShop } from './YardShopOffer';
import { cabinRoofSwatch, cabinWallSwatch } from '../world3d/cabin3d';
import type { AvatarConfig } from '../avatar/avatarParts';
import {
    CABIN_DOORS,
    CABIN_ENV_TEXT,
    CABIN_PROBLEM_TEXT,
    CABIN_ROOFS,
    CABIN_WALLS,
    cabinProblem,
    DEFAULT_CABIN,
    envOf,
    findCabinSpot,
    normalizeYard,
    yardSeason,
    YARD_SIZE,
    type Cabin,
    type CabinProblem,
    type YardConfig,
} from './yardModel';
import './yard.css';

interface YardFullScreenProps {
    name: string;
    avatar: AvatarConfig | null;
    avatarEmoji?: string;
    roomSize: number;
    /** 院子的邊長（買過擴建會變大：24、28、32） */
    yardSize?: number;
    /** 存在 profiles.yard_config 的院子資料（讀進來一律經過 normalizeYard） */
    yardConfig?: unknown;
    /** 有給才可以蓋小木屋（拜訪別人時不給，只能看） */
    saveYard?: (yard: YardConfig) => Promise<void>;
    /** 有給才可以用星幣買牆面、屋頂和院子擴建 */
    shop?: YardShop;
    onBack: () => void;
}

const EMPTY_OWNED: Set<string> = new Set();
const SLOT_OF = { wall: 'cabinWall', roof: 'cabinRoof' } as const;

type SaveState = 'idle' | 'saving' | 'saved' | 'error';
const CLOCK_UPDATE_MS = 60_000;
const SAVE_DELAY_MS = 400;

export const YardFullScreen: React.FC<YardFullScreenProps> = ({ name, avatar, avatarEmoji, roomSize, yardSize = YARD_SIZE, yardConfig, saveYard, shop, onBack }) => {
    const worldRef = useRef<YardWorld | null>(null);
    const leaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const [now, setNow] = useState(() => Date.now());
    const [leaving, setLeaving] = useState(false);
    const initial = useMemo(() => normalizeYard(yardConfig, yardSize), [yardConfig, yardSize]);
    const [cabin, setCabin] = useState<Cabin | null>(initial.cabin);
    /** 拖拉途中畫面上的樣子（標籤用）；沒在拖就是 cabin */
    const [preview, setPreview] = useState<Cabin | null>(null);
    const [building, setBuilding] = useState(false);
    const [inside, setInside] = useState(false);
    const [problem, setProblem] = useState<string | null>(null);
    const [saveState, setSaveState] = useState<SaveState>('idle');
    /** 點了還沒買的東西：等小孩確認；patch 是買了之後要套用（也是現在試看看）的樣子 */
    const [offer, setOffer] = useState<{ item: Cosmetic; patch?: Partial<Cabin> } | null>(null);
    const editable = !!saveYard;
    const owned = shop?.owned ?? EMPTY_OWNED;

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

    /* ---------- 自動存檔：改完稍等一下再存，離開前一定存 ---------- */
    const pending = useRef<YardConfig | null>(null);
    const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const saveRef = useRef(saveYard);
    useEffect(() => {
        saveRef.current = saveYard;
    }, [saveYard]);
    const flush = useCallback(() => {
        if (saveTimer.current) clearTimeout(saveTimer.current);
        saveTimer.current = null;
        const next = pending.current;
        const save = saveRef.current;
        pending.current = null;
        if (!next || !save) return;
        setSaveState('saving');
        save(next).then(
            () => setSaveState((s) => (s === 'saving' ? 'saved' : s)),
            () => setSaveState('error'),
        );
    }, []);
    useEffect(() => () => flush(), [flush]);
    const commit = useCallback(
        (next: Cabin | null) => {
            setCabin(next);
            setPreview(null);
            if (!saveRef.current) return;
            pending.current = { v: 1, cabin: next };
            setSaveState('saving');
            if (saveTimer.current) clearTimeout(saveTimer.current);
            saveTimer.current = setTimeout(flush, SAVE_DELAY_MS);
        },
        [flush],
    );

    const back = () => {
        if (leaving) return;
        flush();
        setLeaving(true);
        leaveTimer.current = setTimeout(onBack, 180);
    };

    const startBuilding = () => {
        if (!cabin) commit(findCabinSpot(DEFAULT_CABIN, roomSize, yardSize) ?? DEFAULT_CABIN);
        setProblem(null);
        setBuilding(true);
    };
    const stopBuilding = useCallback(() => {
        setBuilding(false);
        setProblem(null);
        setPreview(null);
        setOffer(null);
        flush();
    }, [flush]);

    // 建造模式按 Esc：只結束建造，不要離開院子（外層也在聽 Esc）
    useEffect(() => {
        if (!building) return;
        const onKey = (event: KeyboardEvent) => {
            if (event.key !== 'Escape') return;
            event.stopPropagation();
            stopBuilding();
        };
        window.addEventListener('keydown', onKey, true);
        return () => window.removeEventListener('keydown', onKey, true);
    }, [building, stopBuilding]);

    const onCabinChange = useCallback(
        (next: Cabin, done: boolean) => {
            // 試看看還沒買的樣子時去搬家或改大小：先收掉確認框，存檔一律用原本買過的牆面、屋頂
            if (offer?.patch && cabin) {
                next = { ...next, wall: cabin.wall, roof: cabin.roof };
                setOffer(null);
            }
            if (done) commit(next);
            else setPreview(next);
        },
        [commit, offer, cabin],
    );
    const onCabinProblem = useCallback((reason: CabinProblem | null, reverted?: boolean) => {
        if (reverted) setProblem('那裡蓋不了，小木屋回到原來的位置');
        else setProblem(reason ? CABIN_PROBLEM_TEXT[reason] : null);
    }, []);
    const onEnterCabin = useCallback(() => setInside(true), []);
    const leaveCabin = useCallback(() => setInside(false), []);

    const shown = preview ?? cabin;
    const update = (patch: Partial<Cabin>) => cabin && commit({ ...cabin, ...patch });
    /** 試看看還沒買的牆面／屋頂：只改畫面，不存檔 */
    const sceneCabin = cabin && offer?.patch ? { ...cabin, ...offer.patch } : cabin;
    const pickLook = (key: 'wall' | 'roof', id: string) => {
        if (!cabin || cabin[key] === id) return;
        const patch = { [key]: id } as Partial<Cabin>;
        const item = cosmeticById(cosmeticId(SLOT_OF[key], id));
        if (!item || !cabinOptionLocked(SLOT_OF[key], id, owned)) {
            setOffer(null);
            return update(patch);
        }
        setOffer({ item, patch });
    };
    const offerDone = (bought: boolean) => {
        if (bought && offer?.patch) update(offer.patch);
        setOffer(null);
    };
    const yardUpgrade = shop ? nextYardUpgrade(owned) : null;
    const nextYardSize = yardUpgrade ? Number(yardUpgrade.partId.replace('size', '')) : yardSize;
    const lookName = (list: readonly { id: string; name: string }[], id: string) => list.find((o) => o.id === id)?.name ?? '';
    const buttonClass =
        'grid h-11 w-11 shrink-0 place-items-center rounded-full border-[3px] border-white bg-[#FFF9E8] text-[#58432D] shadow-md cursor-pointer hover:bg-white disabled:opacity-45 disabled:cursor-not-allowed';
    const choiceClass = (on: boolean) =>
        `flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border-[3px] px-3 font-heading text-sm cursor-pointer focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-[#E6A942] ${on ? 'border-[#604A30] bg-[#FFE7A8] text-[#3F3427]' : 'border-[#D9C6A2] bg-white text-[#6B5A44] hover:bg-[#FFF3D6]'}`;
    const saveLabel = saveState === 'error' ? '存檔失敗' : saveState === 'saving' ? '儲存中…' : saveState === 'saved' ? '已自動儲存' : '';
    const hint = building
        ? problem ?? (shown ? `${CABIN_ENV_TEXT[envOf(shown, yardSize)]}（寬 ${shown.w}・深 ${shown.d}）` : '')
        : !editable
          ? cabin
              ? `${name} 的院子${yardSize > YARD_SIZE ? `（${yardSize}×${yardSize}）` : ''}有一棟${lookName(CABIN_WALLS, cabin.wall)}牆、${lookName(CABIN_ROOFS, cabin.roof)}屋頂的小木屋，點它可以進去參觀。`
              : `${name} 還沒蓋小木屋喔！`
          : cabin
            ? '點小木屋可以走進去'
            : '點選草地，讓小人去探險';

    return (
        <div
            role="dialog"
            aria-modal="true"
            aria-label={`${name} 的院子`}
            data-cabin={cabin ? `${cabin.x},${cabin.z},${cabin.w},${cabin.d},${cabin.wall},${cabin.roof},${cabin.door}` : ''}
            data-yard-size={yardSize}
            className={`yard-fullscreen fixed inset-0 z-[70] flex flex-col ${leaving ? 'is-leaving' : ''}`}
        >
            <header className="relative z-10 flex min-h-16 items-center gap-2 border-b-[3px] border-[#604A30] bg-[#FFF8E9] px-3 py-2 shadow-sm">
                <button type="button" onClick={back} className="flex h-11 shrink-0 items-center gap-1.5 rounded-full border-[3px] border-[#604A30] bg-white px-3 font-heading text-sm text-[#3F3427] cursor-pointer hover:bg-[#F6E5C5] focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-[#E6A942]">
                    <ArrowLeft size={17} aria-hidden="true" /> 回房間
                </button>
                <h1 className="min-w-0 flex-1 truncate text-center font-heading text-base font-bold text-[#3F3427] sm:text-lg">🌳 {name} 的院子</h1>
                {!editable && <span className="hidden shrink-0 rounded-full border-2 border-sky-200 bg-sky-50 px-2.5 py-1 font-heading text-xs text-sky-800 sm:inline">參觀中・只能看</span>}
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
                <YardScene
                    season={yardSeason(taipeiMonth(new Date(now)))}
                    festival={season?.id ?? null}
                    minute={minute}
                    avatar={avatar}
                    avatarEmoji={avatarEmoji}
                    roomSize={roomSize}
                    yardSize={yardSize}
                    cabin={sceneCabin}
                    building={building}
                    onCabinChange={onCabinChange}
                    onCabinProblem={onCabinProblem}
                    onEnterCabin={onEnterCabin}
                    onReturn={back}
                    onWorldReady={handleWorldReady}
                />
                {editable && !building && (
                    <button
                        type="button"
                        onClick={startBuilding}
                        className="absolute left-3 top-3 z-10 flex min-h-11 items-center gap-1.5 rounded-full border-[3px] border-[#604A30] bg-[#FFE7A8] px-4 font-heading text-sm text-[#3F3427] shadow-md cursor-pointer hover:bg-[#FFDC85] focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-[#E6A942]"
                    >
                        <Hammer size={17} aria-hidden="true" /> {cabin ? '改造小木屋' : '蓋小木屋'}
                    </button>
                )}
                {saveLabel && (
                    <p role="status" className={`absolute right-3 top-3 z-10 rounded-full border-2 px-3 py-1 font-heading text-xs shadow-sm ${saveState === 'error' ? 'border-red-300 bg-red-50 text-red-700' : 'border-[#604A30]/40 bg-white/90 text-[#51422F]'}`}>
                        {saveLabel}
                    </p>
                )}
                <div
                    role={building || !editable ? 'status' : undefined}
                    className={`pointer-events-none absolute left-1/2 -translate-x-1/2 rounded-full border-2 px-4 py-2 text-center font-body text-xs shadow-md sm:text-sm ${building ? 'bottom-2' : 'bottom-3'} ${problem ? 'border-red-400 bg-red-50 text-red-700' : 'border-[#604A30]/70 bg-[#FFF8E9]/90 text-[#51422F]'}`}
                >
                    {hint}
                </div>
            </main>

            {building && cabin && (
                <section aria-label="小木屋的樣子" className="relative z-10 flex flex-col gap-2 border-t-[3px] border-[#604A30] bg-[#FFF8E9] px-3 py-2">
                    {offer && shop && (
                        <div className="absolute bottom-full left-2 right-2 mb-2 sm:left-auto sm:w-96">
                            <YardShopOffer
                                shop={shop}
                                item={offer.item}
                                icon={offer.patch ? <CabinIcon wall={offer.patch.wall ?? cabin.wall} roof={offer.patch.roof ?? cabin.roof} /> : <YardSizeIcon n={nextYardSize} from={yardSize} />}
                                note={offer.patch ? '小木屋現在是試看看的樣子。' : `院子會變成 ${nextYardSize}×${nextYardSize}，四周多出新的空地。`}
                                onDone={offerDone}
                            />
                        </div>
                    )}
                    <div className="flex items-center justify-between gap-2">
                        <p className="font-body text-xs text-[#6B5A44]">拖小木屋可以搬家，拉 ↔ ↕ 圓鈕改大小</p>
                        <button
                            type="button"
                            onClick={stopBuilding}
                            className="flex min-h-11 shrink-0 items-center gap-1 rounded-full border-[3px] border-[#604A30] bg-white px-4 font-heading text-sm text-[#3F3427] cursor-pointer hover:bg-[#F6E5C5] focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-[#E6A942]"
                        >
                            <Check size={17} aria-hidden="true" /> 蓋好了
                        </button>
                    </div>
                    <div role="group" aria-label="牆面" className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                        <span className="sticky left-0 z-10 w-10 shrink-0 self-stretch bg-[#FFF8E9] py-3 font-heading text-xs text-[#6B5A44]">牆面</span>
                        {CABIN_WALLS.map((o) => (
                            <LookButton key={o.id} name={o.name} swatch={cabinWallSwatch(o.id)} on={(sceneCabin ?? cabin).wall === o.id} price={priceIfLocked('cabinWall', o.id, owned)} className={choiceClass((sceneCabin ?? cabin).wall === o.id)} onClick={() => pickLook('wall', o.id)} />
                        ))}
                    </div>
                    <div role="group" aria-label="屋頂" className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                        <span className="sticky left-0 z-10 w-10 shrink-0 self-stretch bg-[#FFF8E9] py-3 font-heading text-xs text-[#6B5A44]">屋頂</span>
                        {CABIN_ROOFS.map((o) => (
                            <LookButton key={o.id} name={o.name} swatch={cabinRoofSwatch(o.id)} on={(sceneCabin ?? cabin).roof === o.id} price={priceIfLocked('cabinRoof', o.id, owned)} className={choiceClass((sceneCabin ?? cabin).roof === o.id)} onClick={() => pickLook('roof', o.id)} />
                        ))}
                    </div>
                    <div role="group" aria-label="門的方向" className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                        <span className="sticky left-0 z-10 w-10 shrink-0 self-stretch bg-[#FFF8E9] py-3 font-heading text-xs text-[#6B5A44]">門</span>
                        {CABIN_DOORS.map((o) => {
                            const blocked = cabin.door !== o.id && !!findDoorProblem(cabin, o.id, roomSize, yardSize);
                            return (
                                <button
                                    key={o.id}
                                    type="button"
                                    aria-pressed={cabin.door === o.id}
                                    disabled={blocked}
                                    title={blocked ? '這邊的門口被擋住了' : undefined}
                                    onClick={() => update({ door: o.id })}
                                    className={`${choiceClass(cabin.door === o.id)} disabled:cursor-not-allowed disabled:opacity-45`}
                                >
                                    {o.name}
                                </button>
                            );
                        })}
                    </div>
                    {shop && (
                        <div className="flex items-center gap-1.5">
                            <span className="sticky left-0 z-10 w-10 shrink-0 self-stretch bg-[#FFF8E9] py-3 font-heading text-xs text-[#6B5A44]">院子</span>
                            <span className="font-body text-xs text-[#6B5A44]">現在是 {yardSize}×{yardSize}</span>
                            {yardUpgrade ? (
                                <button type="button" onClick={() => setOffer({ item: yardUpgrade })} className={choiceClass(false)}>
                                    <Expand size={15} aria-hidden="true" /> 擴建成 {nextYardSize}×{nextYardSize}
                                    <span className="flex items-center gap-0.5 text-amber-800">
                                        <Star size={12} className="text-yellow-500" fill="currentColor" aria-hidden="true" />
                                        {formatStars(yardUpgrade.price)}
                                    </span>
                                </button>
                            ) : (
                                <span className="font-body text-xs text-[#6B5A44]">（已經是最大的院子了）</span>
                            )}
                        </div>
                    )}
                </section>
            )}

            {inside && cabin && <CabinInside name={name} cabin={cabin} onLeave={leaveCabin} />}
            {leaving && <div aria-hidden="true" className="yard-transition absolute inset-0 z-20 bg-[#20354A]" />}
        </div>
    );
};

/** 還沒買就回傳價格（買過或免費的回傳 null） */
function priceIfLocked(slot: 'cabinWall' | 'cabinRoof', id: string, owned: Set<string>) {
    return cabinOptionLocked(slot, id, owned) ? cosmeticById(cosmeticId(slot, id))?.price ?? null : null;
}

/** 牆面／屋頂的選項：還沒買的會有鎖和價格 */
const LookButton: React.FC<{ name: string; swatch: string; on: boolean; price: number | null; className: string; onClick: () => void }> = ({ name, swatch, on, price, className, onClick }) => (
    <button type="button" aria-pressed={on} aria-label={price != null ? `${name}（要 ${price} 星幣）` : name} onClick={onClick} className={className}>
        <span aria-hidden="true" className="h-4 w-4 rounded-full border-2 border-[#604A30]/50" style={{ background: swatch }} />
        {name}
        {price != null && (
            <span aria-hidden="true" className="flex items-center gap-0.5 text-xs text-amber-800">
                <Lock size={11} />
                {formatStars(price)}
            </span>
        )}
    </button>
);

const doorCache = new Map<string, CabinProblem | null>();
/** 把門換到另一邊之後，門口還走不走得到（每次畫面更新都會問，所以記起來） */
function findDoorProblem(cabin: Cabin, door: Cabin['door'], roomSize: number, yardSize: number) {
    const key = [cabin.x, cabin.z, cabin.w, cabin.d, door, roomSize, yardSize].join('|');
    if (!doorCache.has(key)) {
        if (doorCache.size > 200) doorCache.clear();
        doorCache.set(key, cabinProblem({ ...cabin, door }, roomSize, yardSize));
    }
    return doorCache.get(key) ?? null;
}
