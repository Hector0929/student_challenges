import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Archive, Check, Expand, Hammer, Lock, Maximize2, RotateCw, Star, ZoomIn, ZoomOut } from 'lucide-react';
import { formatStars } from '../../lib/formatStars';
import { cabinOptionLocked, cosmeticById, cosmeticId, currentSeason, nextYardUpgrade, taipeiMonth, type Cosmetic } from '../cosmetics/cosmetics';
import { toTaipei } from '../challengeIsland/model';
import { YardScene } from './YardScene';
import { YardWorld } from './YardWorld';
import { CabinInside } from './CabinInside';
import { CabinIcon, YardItemIcon, YardSizeIcon } from './yardArt';
import { YardItemOffer, YardShopOffer, type YardShop } from './YardShopOffer';
import { cabinRoofSwatch, cabinWallSwatch } from '../world3d/cabin3d';
import type { AvatarConfig } from '../avatar/avatarParts';
import {
    availableCount,
    CABIN_DOORS,
    CABIN_ENV_TEXT,
    CABIN_ROOFS,
    CABIN_WALLS,
    envOf,
    loadProblem,
    ITEM_PROBLEM_TEXT,
    itemProblem,
    MAX_HILL_LEVEL,
    MAX_YARD_ITEMS,
    newItem,
    normalizeInventory,
    normalizeYard,
    placedCount,
    settle,
    fallsIntoPond,
    waterfallDrop,
    withItem,
    yardItemInfo,
    YARD_ITEMS,
    yardSeason,
    YARD_SIZE,
    type Cabin,
    type CabinItem,
    type ItemProblem,
    type YardConfig,
    type YardInventory,
    type YardItem,
    type YardItemKind,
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
    /** profiles.yard_inventory：每一種東西買了幾個 */
    yardInventory?: unknown;
    /** 有給才可以佈置院子（拜訪別人時不給，只能看） */
    saveYard?: (yard: YardConfig) => Promise<void>;
    /** 有給才可以用星幣買東西、牆面、屋頂和院子擴建 */
    shop?: YardShop;
    onBack: () => void;
}

const EMPTY_OWNED: Set<string> = new Set();
const SLOT_OF = { wall: 'cabinWall', roof: 'cabinRoof' } as const;

type SaveState = 'idle' | 'saving' | 'saved' | 'error';
type Offer = { type: 'look'; item: Cosmetic; patch: Partial<Cabin> } | { type: 'expand'; item: Cosmetic } | { type: 'item'; kind: YardItemKind };
const CLOCK_UPDATE_MS = 60_000;
const SAVE_DELAY_MS = 400;

export const YardFullScreen: React.FC<YardFullScreenProps> = ({ name, avatar, avatarEmoji, roomSize, yardSize = YARD_SIZE, yardConfig, yardInventory, saveYard, shop, onBack }) => {
    const worldRef = useRef<YardWorld | null>(null);
    const leaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const [now, setNow] = useState(() => Date.now());
    const [leaving, setLeaving] = useState(false);
    const initial = useMemo(() => normalizeYard(yardConfig, yardSize), [yardConfig, yardSize]);
    const [items, setItems] = useState<YardItem[]>(initial.items);
    const [inventory, setInventory] = useState<YardInventory>(() => normalizeInventory(yardInventory));
    /** 拖拉途中畫面上的樣子（標籤用） */
    const [preview, setPreview] = useState<YardItem | null>(null);
    const [selected, setSelected] = useState<string | null>(null);
    const [building, setBuilding] = useState(false);
    const [insideUid, setInsideUid] = useState<string | null>(null);
    const [problem, setProblem] = useState<string | null>(null);
    const [saveState, setSaveState] = useState<SaveState>('idle');
    const [offer, setOffer] = useState<Offer | null>(null);
    /** 走不到時的提示（幾秒後消失） */
    const [notice, setNotice] = useState<string | null>(null);
    const noticeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const onUnreachable = useCallback((higher: boolean) => {
        setNotice(higher ? '那裡比較高，要有階梯才走得上去' : '那裡走不過去喔');
        if (noticeTimer.current) clearTimeout(noticeTimer.current);
        noticeTimer.current = setTimeout(() => setNotice(null), 2500);
    }, []);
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
        if (noticeTimer.current) clearTimeout(noticeTimer.current);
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
        (next: YardItem[]) => {
            setItems(next);
            setPreview(null);
            if (!saveRef.current) return;
            pending.current = { v: 2, items: next };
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

    const select = useCallback((uid: string | null) => {
        setSelected(uid);
        setOffer((o) => (o?.type === 'look' ? null : o));
        setProblem(null);
    }, []);
    const startBuilding = () => {
        setProblem(null);
        setBuilding(true);
    };
    const stopBuilding = useCallback(() => {
        setBuilding(false);
        setSelected(null);
        setProblem(null);
        setPreview(null);
        setOffer(null);
        flush();
    }, [flush]);

    // 佈置時按 Esc：只結束佈置，不要離開院子（外層也在聽 Esc）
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

    const onItemChange = useCallback(
        (next: YardItem, done: boolean) => {
            // 試看看還沒買的樣子時去搬家或改大小：先收掉確認框，存檔一律用原本買過的牆面、屋頂
            const saved = items.find((i) => i.uid === next.uid);
            if (offer?.type === 'look' && next.kind === 'cabin' && saved?.kind === 'cabin') {
                next = { ...next, wall: saved.wall, roof: saved.roof };
                setOffer(null);
            }
            if (done) commit(withItem(items, next));
            else setPreview(next);
        },
        [commit, offer, items],
    );
    const onItemProblem = useCallback((reason: ItemProblem | null, reverted?: boolean) => {
        if (reverted) setProblem('那裡放不下，回到原來的位置');
        else setProblem(reason ? ITEM_PROBLEM_TEXT[reason] : null);
    }, []);
    const onEnterCabin = useCallback((uid: string) => setInsideUid(uid), []);
    const leaveCabin = useCallback(() => setInsideUid(null), []);

    /** 從倉庫拿一個出來放在空地上，並選好它 */
    const takeOut = (kind: YardItemKind, stock: YardInventory = inventory) => {
        if (availableCount(kind, stock, items) < 1) return;
        if (items.length >= MAX_YARD_ITEMS) return setProblem(`院子最多放 ${MAX_YARD_ITEMS} 個東西`);
        // 階梯、瀑布放在最近放的那塊高地旁邊
        const leans = kind === 'stairs' || kind === 'waterfall';
        const lastHill = [...items].reverse().find((i) => i.kind === 'hill');
        const near = leans && lastHill ? { x: lastHill.x, z: lastHill.z + 1.5 } : { x: 0.5, z: 2 };
        const item = newItem(items, kind, near, roomSize, yardSize);
        if (!item) return setProblem(leans ? `先放一塊高地，${yardItemInfo(kind).name}才有地方靠` : '院子沒有空地了，先收一些東西吧');
        commit([...items, item]);
        setSelected(item.uid);
        setProblem(null);
    };
    const pickKind = (kind: YardItemKind) => {
        setOffer(null);
        if (availableCount(kind, inventory, items) > 0) takeOut(kind);
        else if (shop) setOffer({ type: 'item', kind });
    };
    const itemBought = (stock: YardInventory | null) => {
        const kind = offer?.type === 'item' ? offer.kind : null;
        setOffer(null);
        if (!stock || !kind) return;
        setInventory(stock);
        takeOut(kind, stock);
    };

    const chosen = building ? items.find((i) => i.uid === selected) ?? null : null;
    const chosenCabin = chosen?.kind === 'cabin' ? chosen : null;
    /** 選到的高地上面或旁邊有東西靠著：不能收 */
    const chosenLoad = chosen ? loadProblem(items, chosen) : null;
    const storeChosen = () => {
        if (!chosen) return;
        if (chosenLoad) return setProblem(ITEM_PROBLEM_TEXT[chosenLoad]);
        commit(items.filter((i) => i.uid !== chosen.uid));
        select(null);
    };
    const rotateChosen = () => {
        if (!chosen || chosen.kind === 'cabin' || chosen.kind === 'pond' || chosen.kind === 'hill') return;
        // 階梯、瀑布只能轉到也靠得上高地的方向（只有一邊靠得上就不會變）
        const next = settle(items, { ...chosen, rot: (chosen.rot + 1) % 4 });
        // 小攤子轉了會變成直的：碰到東西就不轉，說原因
        const problem = itemProblem(items, next, roomSize, yardSize);
        if (problem) return setProblem(ITEM_PROBLEM_TEXT[problem]);
        commit(withItem(items, next));
        setProblem(null);
    };

    /* ---------- 小木屋的樣子：牆面、屋頂（沒買的先試看看）、門 ---------- */
    const updateCabin = (patch: Partial<Cabin>) => chosenCabin && commit(withItem(items, { ...chosenCabin, ...patch }));
    /** 試看看還沒買的牆面／屋頂：只改畫面，不存檔 */
    const sceneItems = useMemo(() => {
        const cabin = building ? items.find((i) => i.uid === selected && i.kind === 'cabin') : undefined;
        return offer?.type === 'look' && cabin ? withItem(items, { ...cabin, ...offer.patch } as CabinItem) : items;
    }, [items, offer, selected, building]);
    const tryOn = offer?.type === 'look' && chosenCabin ? { ...chosenCabin, ...offer.patch } : null;
    const pickLook = (key: 'wall' | 'roof', id: string) => {
        if (!chosenCabin || chosenCabin[key] === id) return setOffer(null);
        const patch = { [key]: id } as Partial<Cabin>;
        const item = cosmeticById(cosmeticId(SLOT_OF[key], id));
        if (!item || !cabinOptionLocked(SLOT_OF[key], id, owned)) {
            setOffer(null);
            return updateCabin(patch);
        }
        setOffer({ type: 'look', item, patch });
    };
    const lookDone = (bought: boolean) => {
        if (bought && offer?.type === 'look') updateCabin(offer.patch);
        setOffer(null);
    };
    /** 門換到另一邊之後門口還走不走得到（每次畫面更新都會用到，所以記起來） */
    const doorProblems = useMemo(() => {
        const cabin = building ? items.find((i): i is CabinItem => i.uid === selected && i.kind === 'cabin') : undefined;
        if (!cabin) return {} as Record<string, ItemProblem | null>;
        return Object.fromEntries(CABIN_DOORS.map((o) => [o.id, o.id === cabin.door ? null : itemProblem(items, { ...cabin, door: o.id }, roomSize, yardSize)]));
    }, [items, selected, building, roomSize, yardSize]);

    const yardUpgrade = shop ? nextYardUpgrade(owned) : null;
    const nextYardSize = yardUpgrade ? Number(yardUpgrade.partId.replace('size', '')) : yardSize;
    const shown = preview && preview.uid === selected ? preview : chosen;
    const buttonClass =
        'grid h-11 w-11 shrink-0 place-items-center rounded-full border-[3px] border-white bg-[#FFF9E8] text-[#58432D] shadow-md cursor-pointer hover:bg-white disabled:opacity-45 disabled:cursor-not-allowed';
    const choiceClass = (on: boolean) =>
        `flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border-[3px] px-3 font-heading text-sm cursor-pointer focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-[#E6A942] disabled:cursor-not-allowed disabled:opacity-45 ${on ? 'border-[#604A30] bg-[#FFE7A8] text-[#3F3427]' : 'border-[#D9C6A2] bg-white text-[#6B5A44] hover:bg-[#FFF3D6]'}`;
    const labelClass = 'sticky left-0 z-10 w-10 shrink-0 self-stretch bg-[#FFF8E9] py-3 font-heading text-xs text-[#6B5A44]';
    const saveLabel = saveState === 'error' ? '存檔失敗' : saveState === 'saving' ? '儲存中…' : saveState === 'saved' ? '已自動儲存' : '';
    const hasCabin = items.some((i) => i.kind === 'cabin');
    const hint = building
        ? problem ?? (shown ? describe(shown, items) : '點下面的東西放進院子，拖它可以搬家')
        : notice
          ? notice
          : !editable
          ? visitSummary(name, items, yardSize)
          : hasCabin
            ? '點小木屋可以走進去'
            : items.length
              ? '點選草地，讓小人去散步'
              : '院子還是一片空地，按「佈置院子」蓋小木屋吧！';
    const firstCabin = items.find((i): i is CabinItem => i.kind === 'cabin');
    const inside = items.find((i): i is CabinItem => i.uid === insideUid && i.kind === 'cabin');

    return (
        <div
            role="dialog"
            aria-modal="true"
            aria-label={`${name} 的院子`}
            data-cabin={firstCabin ? `${firstCabin.x},${firstCabin.z},${firstCabin.w},${firstCabin.d},${firstCabin.wall},${firstCabin.roof},${firstCabin.door}` : ''}
            data-items={items.map((i) => `${i.kind}@${i.x},${i.z}`).join(' ')}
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
                    items={sceneItems}
                    building={building}
                    selected={selected}
                    onSelect={select}
                    onItemChange={onItemChange}
                    onItemProblem={onItemProblem}
                    onEnterCabin={onEnterCabin}
                    onUnreachable={onUnreachable}
                    onReturn={back}
                    onWorldReady={handleWorldReady}
                />
                {editable && !building && (
                    <button
                        type="button"
                        onClick={startBuilding}
                        className="absolute left-3 top-3 z-10 flex min-h-11 items-center gap-1.5 rounded-full border-[3px] border-[#604A30] bg-[#FFE7A8] px-4 font-heading text-sm text-[#3F3427] shadow-md cursor-pointer hover:bg-[#FFDC85] focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-[#E6A942]"
                    >
                        <Hammer size={17} aria-hidden="true" /> 佈置院子
                    </button>
                )}
                {saveLabel && (
                    <p role="status" className={`absolute right-3 top-3 z-10 rounded-full border-2 px-3 py-1 font-heading text-xs shadow-sm ${saveState === 'error' ? 'border-red-300 bg-red-50 text-red-700' : 'border-[#604A30]/40 bg-white/90 text-[#51422F]'}`}>
                        {saveLabel}
                    </p>
                )}
                <div
                    role={building || !editable || notice ? 'status' : undefined}
                    className={`pointer-events-none absolute left-1/2 max-w-[92%] -translate-x-1/2 rounded-full border-2 px-4 py-2 text-center font-body text-xs shadow-md sm:text-sm ${building ? 'bottom-2' : 'bottom-3'} ${problem ? 'border-red-400 bg-red-50 text-red-700' : 'border-[#604A30]/70 bg-[#FFF8E9]/90 text-[#51422F]'}`}
                >
                    {hint}
                </div>
            </main>

            {building && (
                <section aria-label="佈置院子" className="relative z-10 flex flex-col gap-2 border-t-[3px] border-[#604A30] bg-[#FFF8E9] px-3 py-2">
                    {offer && shop && (
                        <div className="absolute bottom-full left-2 right-2 mb-2 sm:left-auto sm:w-96">
                            {offer.type === 'item' ? (
                                <YardItemOffer key={offer.kind} shop={shop} kind={offer.kind} icon={<YardItemIcon kind={offer.kind} />} onDone={itemBought} />
                            ) : offer.type === 'look' ? (
                                <YardShopOffer shop={shop} item={offer.item} icon={<CabinIcon wall={offer.patch.wall ?? chosenCabin?.wall} roof={offer.patch.roof ?? chosenCabin?.roof} />} note="小木屋現在是試看看的樣子。" onDone={lookDone} />
                            ) : (
                                <YardShopOffer shop={shop} item={offer.item} icon={<YardSizeIcon n={nextYardSize} from={yardSize} />} note={`院子會變成 ${nextYardSize}×${nextYardSize}，四周多出新的空地。`} onDone={() => setOffer(null)} />
                            )}
                        </div>
                    )}
                    <div className="flex items-center justify-between gap-2">
                        <p className="font-body text-xs text-[#6B5A44]">{chosen ? `選到${yardItemInfo(chosen.kind).name}：拖它搬家${chosen.kind === 'cabin' || chosen.kind === 'pond' ? '，拉 ↔ ↕ 圓鈕改大小' : ''}` : '點院子裡的東西可以選它；點下面的東西放進院子'}</p>
                        <button
                            type="button"
                            onClick={chosen ? () => select(null) : stopBuilding}
                            className="flex min-h-11 shrink-0 items-center gap-1 rounded-full border-[3px] border-[#604A30] bg-white px-4 font-heading text-sm text-[#3F3427] cursor-pointer hover:bg-[#F6E5C5] focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-[#E6A942]"
                        >
                            <Check size={17} aria-hidden="true" /> {chosen ? '放好了' : '佈置好了'}
                        </button>
                    </div>

                    {chosen ? (
                        <>
                            <div role="group" aria-label={`${yardItemInfo(chosen.kind).name}的動作`} className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                                {chosen.kind !== 'cabin' && chosen.kind !== 'pond' && chosen.kind !== 'hill' && (
                                    <button type="button" onClick={rotateChosen} className={choiceClass(false)}>
                                        <RotateCw size={15} aria-hidden="true" /> {chosen.kind === 'stairs' || chosen.kind === 'waterfall' ? '換方向' : '轉一轉'}
                                    </button>
                                )}
                                <button type="button" onClick={storeChosen} disabled={!!chosenLoad} title={chosenLoad ? ITEM_PROBLEM_TEXT[chosenLoad] : undefined} className={choiceClass(false)}>
                                    <Archive size={15} aria-hidden="true" /> 收回倉庫
                                </button>
                                {chosenLoad && <span className="font-body text-xs text-[#6B5A44]">{chosenLoad === 'onTop' ? '上面還有東西，先收上面的' : '旁邊有階梯或瀑布靠著，先收它們'}</span>}
                            </div>
                            {chosenCabin && (
                                <>
                                    <div role="group" aria-label="牆面" className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                                        <span className={labelClass}>牆面</span>
                                        {CABIN_WALLS.map((o) => (
                                            <LookButton key={o.id} name={o.name} swatch={cabinWallSwatch(o.id)} on={(tryOn ?? chosenCabin).wall === o.id} price={priceIfLocked('cabinWall', o.id, owned)} className={choiceClass((tryOn ?? chosenCabin).wall === o.id)} onClick={() => pickLook('wall', o.id)} />
                                        ))}
                                    </div>
                                    <div role="group" aria-label="屋頂" className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                                        <span className={labelClass}>屋頂</span>
                                        {CABIN_ROOFS.map((o) => (
                                            <LookButton key={o.id} name={o.name} swatch={cabinRoofSwatch(o.id)} on={(tryOn ?? chosenCabin).roof === o.id} price={priceIfLocked('cabinRoof', o.id, owned)} className={choiceClass((tryOn ?? chosenCabin).roof === o.id)} onClick={() => pickLook('roof', o.id)} />
                                        ))}
                                    </div>
                                    <div role="group" aria-label="門的方向" className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                                        <span className={labelClass}>門</span>
                                        {CABIN_DOORS.map((o) => {
                                            const blocked = !!doorProblems[o.id];
                                            return (
                                                <button
                                                    key={o.id}
                                                    type="button"
                                                    aria-pressed={chosenCabin.door === o.id}
                                                    disabled={blocked}
                                                    title={blocked ? '這邊的門口被擋住了' : undefined}
                                                    onClick={() => updateCabin({ door: o.id })}
                                                    className={choiceClass(chosenCabin.door === o.id)}
                                                >
                                                    {o.name}
                                                </button>
                                            );
                                        })}
                                    </div>
                                </>
                            )}
                        </>
                    ) : (
                        <>
                            <div role="group" aria-label="院子小舖" className="flex items-stretch gap-1.5 overflow-x-auto pb-1">
                                {YARD_ITEMS.map((info) => {
                                    const stock = availableCount(info.kind, inventory, items);
                                    const free = info.kind === 'cabin' && stock > 0 && !(inventory.cabin ?? 0) && placedCount('cabin', items) === 0;
                                    const bundled = 'bundled' in info;
                                    const status = stock > 0 ? (free ? '免費' : `倉庫 ${stock}`) : bundled ? '買高地送' : `要 ${info.price} 星幣`;
                                    const disabled = stock < 1 && (!shop || bundled);
                                    return (
                                        <button
                                            key={info.kind}
                                            type="button"
                                            aria-label={`${info.name}（${status}）`}
                                            disabled={disabled}
                                            onClick={() => pickKind(info.kind)}
                                            className="flex w-[4.5rem] shrink-0 flex-col items-center gap-0.5 rounded-2xl border-[3px] border-[#D9C6A2] bg-white px-1 py-1 font-heading text-xs text-[#4F4030] cursor-pointer hover:bg-[#FFF3D6] focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-[#E6A942] disabled:cursor-not-allowed disabled:opacity-45"
                                        >
                                            <span aria-hidden="true" className="block h-9 w-11">
                                                <YardItemIcon kind={info.kind} />
                                            </span>
                                            <span aria-hidden="true">{info.name}</span>
                                            <span aria-hidden="true" className={`flex items-center gap-0.5 text-[11px] ${stock > 0 ? 'text-green-800' : 'text-amber-800'}`}>
                                                {stock > 0 || bundled ? (
                                                    status
                                                ) : (
                                                    <>
                                                        <Star size={10} className="text-yellow-500" fill="currentColor" />
                                                        {formatStars(info.price)}
                                                    </>
                                                )}
                                            </span>
                                        </button>
                                    );
                                })}
                            </div>
                            {shop && (
                                <div className="flex items-center gap-1.5">
                                    <span className={labelClass}>院子</span>
                                    <span className="font-body text-xs text-[#6B5A44]">現在是 {yardSize}×{yardSize}</span>
                                    {yardUpgrade ? (
                                        <button type="button" onClick={() => setOffer({ type: 'expand', item: yardUpgrade })} className={choiceClass(false)}>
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
                        </>
                    )}
                </section>
            )}

            {inside && <CabinInside name={name} cabin={inside} onLeave={leaveCabin} />}
            {leaving && <div aria-hidden="true" className="yard-transition absolute inset-0 z-20 bg-[#20354A]" />}
        </div>
    );
};

/** 選到的東西的說明（佈置時下方的提示） */
function describe(item: YardItem, items: YardItem[]) {
    if (item.kind === 'cabin') return `${CABIN_ENV_TEXT[envOf(item, items)]}（寬 ${item.w}・深 ${item.d}）`;
    if (item.kind === 'pond') return `池塘（寬 ${item.w}・深 ${item.d}）`;
    if (item.kind === 'hill') return `高地（第 ${item.level} 層）：上面可以放東西，最多疊 ${MAX_HILL_LEVEL} 層`;
    if (item.kind === 'stairs') return '階梯：靠在高地旁邊，小人走這裡上去';
    if (item.kind === 'waterfall') {
        const drop = waterfallDrop(items, item);
        return `瀑布：從 ${drop} 層高的懸崖流下來${fallsIntoPond(items, item) ? '，流進池塘' : ''}`;
    }
    if (item.kind === 'lantern') return '石燈籠：天黑了會亮起來';
    if (item.kind === 'path') return '石板步道：一格一格接成一條路，轉彎的地方會自己變彎，小人可以走';
    if (item.kind === 'fence') return '木圍籬：排在一起會自己連起來';
    if (item.kind === 'stall') return '小攤子：兩格寬，按「轉一轉」可以轉成直的';
    return `${yardItemInfo(item.kind).name}：拖它可以搬家`;
}

/** 拜訪時的介紹句：院子裡有什麼 */
function visitSummary(name: string, items: YardItem[], yardSize: number) {
    const where = `${name} 的院子${yardSize > YARD_SIZE ? `（${yardSize}×${yardSize}）` : ''}`;
    if (!items.length) return `${where}還是一片空地喔！`;
    const parts = YARD_ITEMS.map((info) => {
        const n = placedCount(info.kind, items);
        return n ? `${n} ${info.unit}${info.name}` : '';
    }).filter(Boolean);
    const cabin = items.some((i) => i.kind === 'cabin');
    return `${where}有 ${parts.join('、')}${cabin ? '，點小木屋可以進去參觀' : ''}。`;
}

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
