/**
 * 我的房間（全螢幕）：佈置家具、擺上收服的怪獸、換牆壁和地板。
 * 孩子從儀表板點自己的頭像進來；家長也能從「管理孩子」幫忙佈置。
 * 每次改動後自動存檔（set_room_config）。
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, DoorOpen, FlipHorizontal2, PackageOpen, Shirt, Star, X } from 'lucide-react';
import { useCosmeticsRules } from '../cosmetics/useCosmeticsRules';
import { formatStars } from '../../lib/formatStars';
import { normalizeAvatar } from '../avatar/avatarParts';
import { AvatarEditor } from '../avatar/AvatarEditor';
import { bossRewardById, bossesBeatenFromSave, buyBlock, normalizeOwned, roomSizeFromOwned, yardSizeFromOwned, cosmeticById, cosmeticId, isHiddenNow, isLocked, type Cosmetic } from '../cosmetics/cosmetics';
import { BossTag, PriceTag } from '../cosmetics/PriceTag';
import { buyErrorMessage, useBuyCosmetics } from '../cosmetics/useBuyCosmetics';
import { useOwnedCosmetics } from '../cosmetics/useOwnedCosmetics';
import { useWordQuestSave } from '../cosmetics/useWordQuestSave';
import { FurnitureThumb3D as FurnitureThumb } from './three/FurnitureThumb3D';
import { RoomSizeUpgrade } from './RoomSizeUpgrade';
import { RoomScene, SCENE_VB_H, SCENE_VB_W, type ItemRef } from './RoomScene';
import { useFamilyChildren, useRoomMonsters, useSaveRoom } from './useRoomData';
import { RoomVisit, type VisitProfile } from './RoomVisit';
import { YardFullScreen } from '../yard/YardFullScreen';
import { useYardNavigation } from '../yard/useYardNavigation';
import { useSaveYard } from '../yard/useYardData';
import type { YardConfig } from '../yard/yardModel';
import type { YardShop } from '../yard/YardShopOffer';
import { ProfileAvatar } from '../avatar/ProfileAvatar';
import {
    DEFAULT_ROOM,
    FLOORS,
    FURNITURE,
    MAX_ITEMS,
    WALLS,
    findFreeTile,
    furnitureDef,
    isMonsterKey,
    normalizeRoom,
    sizeOf,
    type RoomConfig,
} from './roomModel';

interface RoomProfile {
    id: string;
    name: string;
    avatar_url?: string | null;
    avatar_config?: unknown;
    room_config?: unknown;
    yard_config?: unknown;
    yard_inventory?: unknown;
    owned_cosmetics?: unknown;
}

interface RoomFullScreenProps {
    isOpen: boolean;
    onClose: () => void;
    profile: RoomProfile;
}

type Tab = 'furniture' | 'monsters' | 'theme';
type SaveState = 'idle' | 'pending' | 'saving' | 'saved' | 'error';
const SAVE_DELAY_MS = 900;

export const RoomFullScreen: React.FC<RoomFullScreenProps> = ({ isOpen, onClose, profile }) => {
    useEffect(() => {
        if (!isOpen) return;
        const prev = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        return () => {
            document.body.style.overflow = prev;
        };
    }, [isOpen]);

    if (!isOpen) return null;
    const view = <RoomView profile={profile} onClose={onClose} />;
    return typeof document !== 'undefined' ? createPortal(view, document.body) : view;
};

const RoomView: React.FC<{ profile: RoomProfile; onClose: () => void }> = ({ profile, onClose }) => {
    const [room, setRoom] = useState<RoomConfig>(() => {
        const n = roomSizeFromOwned(normalizeOwned(profile.owned_cosmetics));
        return normalizeRoom(profile.room_config, n) ?? normalizeRoom(DEFAULT_ROOM, n) ?? DEFAULT_ROOM;
    });
    const [selected, setSelected] = useState<ItemRef | null>(null);
    const [tab, setTab] = useState<Tab>('furniture');
    const [toast, setToast] = useState<string | null>(null);
    const [avatarOpen, setAvatarOpen] = useState(false);
    const [saveState, setSaveState] = useState<SaveState>('idle');
    const monsters = useRoomMonsters(profile.id);
    const monsterMap = useMemo(() => new Map(monsters.list.map((m) => [m.key, m])), [monsters.list]);
    const avatar = useMemo(() => normalizeAvatar(profile.avatar_config), [profile.avatar_config]);
    const [owned, addOwned] = useOwnedCosmetics(profile);
    const { data: wqSave } = useWordQuestSave(profile.id);
    // 剛買了擴建：房間馬上變大（東西都留在原位，多出來的格子在前面）
    const ownedSize = roomSizeFromOwned(owned);
    if (ownedSize > sizeOf(room)) setRoom({ ...room, n: ownedSize });
    const bossesBeaten = useMemo(() => bossesBeatenFromSave(wqSave), [wqSave]);
    const { rules } = useCosmeticsRules(profile.id);
    const buy = useBuyCosmetics();
    /** 點了還沒買的家具，等小孩確認要不要買 */
    const [offer, setOffer] = useState<Cosmetic | null>(null);
    /** 去兄弟姊妹的房間逛逛 */
    const { data: children } = useFamilyChildren();
    const siblings = useMemo(() => (children ?? []).filter((c) => c.id !== profile.id), [children, profile.id]);
    const [pickingVisit, setPickingVisit] = useState(false);
    const [visiting, setVisiting] = useState<VisitProfile | null>(null);
    const { yardOpen, leavingRoom, enterYard, returnRoom } = useYardNavigation();

    const offerBlock = offer ? buyBlock(rules, offer.price) : null;

    /* ---------- 自動存檔 ---------- */
    const { mutate: saveRoom } = useSaveRoom();
    const { mutateAsync: saveYardMutation } = useSaveYard();
    const saveYard = useCallback((yard: YardConfig) => saveYardMutation({ profileId: profile.id, yard }), [profile.id, saveYardMutation]);
    const yardShop = useMemo<YardShop>(() => ({ profileId: profile.id, owned, rules, onBought: addOwned }), [profile.id, owned, rules, addOwned]);
    const dirty = useRef<RoomConfig | null>(null);
    const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const flush = useCallback(() => {
        if (timer.current) clearTimeout(timer.current);
        timer.current = null;
        const next = dirty.current;
        if (!next) return;
        dirty.current = null;
        setSaveState('saving');
        saveRoom(
            { profileId: profile.id, room: next },
            { onSuccess: () => setSaveState((s) => (s === 'saving' ? 'saved' : s)), onError: () => setSaveState('error') },
        );
    }, [profile.id, saveRoom]);
    /** 所有佈置動作都從這裡改房間，順便排定自動存檔 */
    const update = (fn: (r: RoomConfig) => RoomConfig) => {
        const next = fn(room);
        if (next === room) return;
        setRoom(next);
        dirty.current = next;
        setSaveState('pending');
        if (timer.current) clearTimeout(timer.current);
        timer.current = setTimeout(flush, SAVE_DELAY_MS);
    };
    useEffect(() => () => flush(), [flush]); // 關掉房間時把還沒存的存起來

    const endVisit = useCallback(() => setVisiting(null), []);
    const startVisit = (p: VisitProfile) => {
        flush(); // 先把自己的房間存好
        setPickingVisit(false);
        setSelected(null);
        setVisiting(p);
    };
    const close = useCallback(() => {
        flush();
        onClose();
    }, [flush, onClose]);
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if (e.key !== 'Escape' || avatarOpen || visiting) return;
            if (yardOpen || leavingRoom) returnRoom();
            else if (pickingVisit) setPickingVisit(false);
            else close();
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [close, avatarOpen, visiting, pickingVisit, yardOpen, leavingRoom, returnRoom]);

    useEffect(() => {
        if (!toast) return;
        const t = setTimeout(() => setToast(null), 2200);
        return () => clearTimeout(t);
    }, [toast]);

    /* ---------- 佈置動作 ---------- */
    const add = (k: string) => {
        if (room.items.length >= MAX_ITEMS) return setToast('房間的東西太多了，先收起一些吧！');
        const spot = findFreeTile(room, k);
        if (!spot) return setToast('房間放滿了，先收起一些東西吧！');
        update((r) => ({ ...r, items: [...r.items, { k, x: spot[0], y: spot[1] }] }));
        setSelected(room.items.length);
    };
    const move = (ref: ItemRef, x: number, y: number) =>
        update((r) => (ref === 'me' ? { ...r, me: [x, y] } : { ...r, items: r.items.map((it, i) => (i === ref ? { ...it, x, y } : it)) }));
    const flip = (ref: number) =>
        update((r) => ({
            ...r,
            items: r.items.map((it, i) => {
                if (i !== ref) return it;
                const { f, ...rest } = it;
                return f ? rest : { ...rest, f: 1 as const };
            }),
        }));
    const pickFurniture = (id: string, later?: boolean, boss?: string) => {
        if (!isLocked('furniture', { id, later, boss }, owned)) return add(id);
        const reward = bossRewardById(cosmeticId('furniture', id));
        if (reward) {
            setOffer(null);
            return setToast(`打倒單字闖關的「${reward.bossName}」就能得到${reward.name}！`);
        }
        buy.reset();
        setOffer(cosmeticById(cosmeticId('furniture', id)) ?? null);
    };
    const confirmBuy = () => {
        if (!offer) return;
        buy.mutate(
            { profileId: profile.id, itemIds: [offer.id] },
            {
                onSuccess: (r) => {
                    addOwned(r.owned);
                    setOffer(null);
                    setToast(`買到${offer.name}了！`);
                    add(offer.partId);
                },
            },
        );
    };
    const remove = (ref: number) => {
        update((r) => ({ ...r, items: r.items.filter((_, i) => i !== ref) }));
        setSelected(null);
    };

    const sel = selected === null ? null : selected === 'me' ? 'me' : room.items[selected] ? selected : null;
    const selName =
        sel === null ? '' : sel === 'me' ? '你自己' : isMonsterKey(room.items[sel].k) ? monsterMap.get(room.items[sel].k)?.name ?? '怪獸' : furnitureDef(room.items[sel].k)?.name ?? '';
    const placedMonsters = new Map(room.items.map((it, i) => [it.k, i]).filter(([k]) => isMonsterKey(k as string)) as [string, number][]);

    const saveLabel =
        saveState === 'error' ? '存檔失敗' : saveState === 'saving' || saveState === 'pending' ? '儲存中…' : saveState === 'saved' ? '已自動儲存' : '';

    return (
        <div className="fixed inset-0 z-50 flex flex-col bg-[#FFF8EE]" role="dialog" aria-modal="true" aria-label={`${profile.name} 的房間`}>
            {/* 上方列 */}
            <header className="flex items-center gap-2 px-3 py-2 border-b-[3px] border-line bg-white">
                <button type="button" onClick={close} className="flex items-center gap-1 px-3 py-2 rounded-control border-2 border-line bg-white font-heading text-sm text-ink cursor-pointer hover:bg-surface">
                    <ArrowLeft size={16} /> 回去
                </button>
                <h1 className="font-heading text-lg font-bold text-ink truncate flex-1 text-center">🏠 {profile.name} 的房間</h1>
                <span role="status" className={`hidden sm:inline font-body text-xs ${saveState === 'error' ? 'text-danger-dark' : 'text-ink-muted'}`}>
                    {saveLabel}
                </span>
                {siblings.length > 0 && (
                    <div className="relative">
                        <button
                            type="button"
                            onClick={() => setPickingVisit((v) => !v)}
                            aria-expanded={pickingVisit}
                            aria-haspopup="true"
                            className="flex items-center gap-1 px-3 py-2 rounded-control border-2 border-line bg-white font-heading text-sm text-ink cursor-pointer hover:bg-surface"
                        >
                            <DoorOpen size={16} /> 拜訪
                        </button>
                        {pickingVisit && (
                            <div role="group" aria-label="去誰的房間" className="absolute right-0 top-full mt-2 z-20 w-56 p-2 rounded-2xl border-2 border-line bg-white shadow-lg grid gap-1">
                                <p className="px-2 pt-1 pb-1.5 font-heading text-xs text-ink-soft">去誰的房間逛逛？</p>
                                {siblings.map((c) => (
                                    <button
                                        key={c.id}
                                        type="button"
                                        onClick={() => startVisit(c)}
                                        className="flex items-center gap-2 px-2 py-1.5 rounded-xl font-heading text-sm text-ink text-left cursor-pointer hover:bg-surface"
                                    >
                                        <ProfileAvatar profile={c} className="w-8 h-8" emojiClassName="text-xl" />
                                        {c.name}
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>
                )}
                <button type="button" onClick={() => setAvatarOpen(true)} className="flex items-center gap-1 px-3 py-2 rounded-control border-2 border-line bg-white font-heading text-sm text-ink cursor-pointer hover:bg-surface">
                    <Shirt size={16} /> 換造型
                </button>
            </header>
            {saveState === 'error' && (
                <p role="alert" className="px-4 py-2 font-body text-sm text-danger-dark bg-red-50 border-b-2 border-line">
                    房間沒有存起來。如果是第一次使用，請家長先在 Supabase SQL Editor 執行 supabase/add_room_config.sql。
                </p>
            )}

            <div className="flex-1 min-h-0 flex flex-col lg:flex-row">
                {/* 房間 */}
                <div className="relative flex-1 min-h-0 flex items-center justify-center p-2 sm:p-4 bg-[#6CAE38]">
                    <div className="w-full h-full max-w-[980px] flex items-center justify-center">
                        <div className="w-full max-h-full" style={{ aspectRatio: `${SCENE_VB_W} / ${SCENE_VB_H}`, maxWidth: `calc((100dvh - 280px) * ${SCENE_VB_W / SCENE_VB_H})`, minWidth: 'min(100%, 320px)' }}>
                            {!yardOpen && <RoomScene
                                room={room}
                                monsters={monsterMap}
                                avatar={avatar}
                                avatarEmoji={profile.avatar_url ?? undefined}
                                editable
                                selected={sel}
                                onSelect={setSelected}
                                onMove={move}
                                bossesBeaten={bossesBeaten}
                                onEnterYard={() => {
                                    flush();
                                    enterYard();
                                }}
                            />}
                        </div>
                    </div>

                    {/* 選取中的工具列 */}
                    <div className="absolute left-1/2 -translate-x-1/2 bottom-2 flex items-center gap-2 px-3 py-2 rounded-full border-2 border-line bg-white shadow-soft max-w-[calc(100%-16px)]">
                        {sel === null ? (
                            <span className="font-body text-xs sm:text-sm text-ink-soft px-1">點一下東西可以選取，拖拉或點地板就能搬家；兩指張開可以放大</span>
                        ) : (
                            <>
                                <span className="font-heading text-sm text-ink truncate max-w-[9rem]">{selName}</span>
                                {sel !== 'me' && (
                                    <>
                                        <button type="button" onClick={() => flip(sel)} className="flex items-center gap-1 px-2.5 py-1.5 rounded-full border-2 border-line bg-white font-heading text-xs text-ink cursor-pointer hover:bg-surface">
                                            <FlipHorizontal2 size={14} /> 翻面
                                        </button>
                                        <button type="button" onClick={() => remove(sel)} className="flex items-center gap-1 px-2.5 py-1.5 rounded-full border-2 border-line bg-white font-heading text-xs text-ink cursor-pointer hover:bg-surface">
                                            <PackageOpen size={14} /> 收起來
                                        </button>
                                    </>
                                )}
                                <button type="button" onClick={() => setSelected(null)} aria-label="取消選取" className="p-1.5 rounded-full border-2 border-line bg-white text-ink cursor-pointer hover:bg-surface">
                                    <X size={14} />
                                </button>
                            </>
                        )}
                    </div>
                    {toast && (
                        <div role="status" className="absolute left-1/2 -translate-x-1/2 top-3 px-4 py-2 rounded-full bg-ink text-white font-heading text-sm shadow-soft">
                            {toast}
                        </div>
                    )}
                </div>

                {/* 收納抽屜 */}
                <aside className="relative shrink-0 border-t-[3px] lg:border-t-0 lg:border-l-[3px] border-line bg-white lg:w-[340px] flex flex-col max-h-[40dvh] lg:max-h-none">
                    <div role="tablist" aria-label="收納" className="flex gap-1.5 p-2 border-b-2 border-line/30">
                        {(
                            [
                                ['furniture', '家具'],
                                ['monsters', `怪獸${monsters.list.length ? ` ${monsters.list.length}` : ''}`],
                                ['theme', '牆壁地板'],
                            ] as [Tab, string][]
                        ).map(([key, label]) => (
                            <button
                                key={key}
                                type="button"
                                role="tab"
                                aria-selected={tab === key}
                                onClick={() => setTab(key)}
                                className={`flex-1 px-3 py-1.5 rounded-full border-2 font-heading text-sm cursor-pointer transition-colors ${tab === key ? 'bg-accent border-accent text-white' : 'bg-white border-line text-ink-soft hover:bg-surface'}`}
                            >
                                {label}
                            </button>
                        ))}
                    </div>
                    <div role="tabpanel" className="overflow-y-auto p-2">
                        {tab === 'furniture' && (
                            <div className="grid grid-cols-5 sm:grid-cols-7 lg:grid-cols-3 gap-1.5 sm:gap-2">
                                {FURNITURE.filter((f) => !isHiddenNow('furniture', f, owned)).map((f) => {
                                    const locked = isLocked('furniture', f, owned);
                                    const price = locked ? cosmeticById(cosmeticId('furniture', f.id))?.price : undefined;
                                    const reward = locked ? bossRewardById(cosmeticId('furniture', f.id)) : undefined;
                                    return (
                                        <button
                                            key={f.id}
                                            type="button"
                                            onClick={() => pickFurniture(f.id, f.later, f.boss)}
                                            aria-label={price !== undefined ? `${f.name}（${price} 星幣）` : reward ? `${f.name}（打倒${reward.bossName}才能拿到）` : undefined}
                                            className={`relative flex flex-col items-center gap-0.5 p-1 rounded-2xl border-2 bg-white cursor-pointer ${reward ? 'border-dashed border-violet-400 hover:bg-violet-50' : locked ? 'border-dashed border-amber-400 hover:bg-amber-50' : 'border-line hover:bg-surface'}`}
                                        >
                                            <span className={`block w-full aspect-square ${locked ? 'opacity-70' : ''}`}>
                                                <FurnitureThumb id={f.id} flat={f.flat} />
                                            </span>
                                            <span className="font-body text-xs font-bold text-ink-soft">{f.name}</span>
                                            {price !== undefined && <PriceTag price={price} className="absolute top-1 right-1" />}
                                            {reward && <BossTag className="absolute top-1 right-1" />}
                                        </button>
                                    );
                                })}
                            </div>
                        )}
                        {tab === 'monsters' &&
                            (monsters.isLoading ? (
                                <p className="font-body text-sm text-ink-soft p-3">正在找你的怪獸…</p>
                            ) : monsters.list.length === 0 ? (
                                <p className="font-body text-sm text-ink-soft p-3 leading-relaxed">還沒有收服的怪獸。去「怪獸單字闖關」或「怪獸塔」收服怪獸，就能請牠們來房間玩！</p>
                            ) : (
                                <div className="grid grid-cols-5 sm:grid-cols-7 lg:grid-cols-3 gap-1.5 sm:gap-2">
                                    {monsters.list.map((m) => {
                                        const at = placedMonsters.get(m.key);
                                        return (
                                            <button
                                                key={m.key}
                                                type="button"
                                                onClick={() => (at === undefined ? add(m.key) : setSelected(at))}
                                                aria-pressed={at !== undefined}
                                                className={`relative flex flex-col items-center gap-0.5 p-1 rounded-2xl border-2 cursor-pointer ${at !== undefined ? 'border-primary bg-green-50' : 'border-line bg-white hover:bg-surface'}`}
                                            >
                                                <img src={m.img} alt="" className="w-full aspect-square object-contain" loading="lazy" draggable={false} />
                                                <span className="font-body text-[11px] font-bold text-ink-soft truncate max-w-full">{m.name}</span>
                                                {at !== undefined && <span className="absolute top-1 right-1 text-xs" aria-label="已經在房間裡">✅</span>}
                                            </button>
                                        );
                                    })}
                                </div>
                            ))}
                        {tab === 'theme' && (
                            <div className="grid gap-3">
                                <ThemeRow
                                    label="牆壁"
                                    options={WALLS.map((w) => ({ name: w.name, a: w.right, b: w.ink }))}
                                    value={room.wall}
                                    onPick={(i) => update((r) => (r.wall === i ? r : { ...r, wall: i }))}
                                />
                                <ThemeRow
                                    label="地板"
                                    options={FLOORS.map((f) => ({ name: f.name, a: f.a, b: f.b }))}
                                    value={room.floor}
                                    onPick={(i) => update((r) => (r.floor === i ? r : { ...r, floor: i }))}
                                />
                                <RoomSizeUpgrade
                                    profileId={profile.id}
                                    owned={owned}
                                    rules={rules}
                                    onBought={(list) => {
                                        addOwned(list);
                                        const n = roomSizeFromOwned(normalizeOwned(list));
                                        setToast(`房間擴建成 ${n}×${n} 了！`);
                                    }}
                                />
                            </div>
                        )}
                    </div>
                    {/* 浮在抽屜上，不會把家具格子往下推（避免手指點到別的東西） */}
                    {tab === 'furniture' && offer && (
                        <div role="group" aria-label={`買${offer.name}`} className="absolute left-2 right-2 bottom-2 z-10 p-2.5 rounded-2xl border-2 border-amber-300 bg-amber-50 grid gap-2 shadow-lg">
                            <div className="flex items-center gap-2">
                                <span className="block w-12 h-12 shrink-0">
                                    <FurnitureThumb id={offer.partId} />
                                </span>
                                <p className="font-body text-sm text-amber-900 leading-snug">
                                    要用 <b className="inline-flex items-center gap-0.5"><Star size={12} className="text-yellow-500" fill="currentColor" aria-hidden="true" />{formatStars(offer.price)}</b> 星幣買<b>{offer.name}</b>嗎？
                                    <span className="block text-xs text-amber-700">你有 {formatStars(rules.balance)} 星幣</span>
                                </p>
                            </div>
                            {buy.isError && <p role="alert" className="font-body text-xs text-danger-dark">{buyErrorMessage(buy.error)}</p>}
                            {!buy.isError && offerBlock && <p className="font-body text-xs text-danger-dark">{offerBlock.message}</p>}
                            <div className="flex gap-2">
                                <button type="button" onClick={() => setOffer(null)} className="flex-1 py-1.5 rounded-full border-2 border-line bg-white font-heading text-sm text-ink cursor-pointer hover:bg-surface">
                                    先不要
                                </button>
                                <button
                                    type="button"
                                    onClick={confirmBuy}
                                    disabled={buy.isPending || !!offerBlock}
                                    className="flex-1 py-1.5 rounded-full border-2 border-primary bg-primary font-heading text-sm text-white cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                                >
                                    {buy.isPending ? '購買中…' : '買下來'}
                                </button>
                            </div>
                        </div>
                    )}
                </aside>
            </div>

            {avatarOpen && <AvatarEditor isOpen onClose={() => setAvatarOpen(false)} profile={profile} />}
            {visiting && (
                <RoomVisit
                    key={visiting.id}
                    host={visiting}
                    others={siblings.filter((c) => c.id !== visiting.id)}
                    onVisit={setVisiting}
                    onBack={endVisit}
                />
            )}
            {yardOpen && (
                <YardFullScreen
                    name={profile.name}
                    avatar={avatar}
                    avatarEmoji={profile.avatar_url ?? undefined}
                    roomSize={sizeOf(room)}
                    yardSize={yardSizeFromOwned(owned)}
                    yardConfig={profile.yard_config}
                    yardInventory={profile.yard_inventory}
                    saveYard={saveYard}
                    shop={yardShop}
                    onBack={returnRoom}
                />
            )}
            {leavingRoom && <div aria-hidden="true" className="yard-transition fixed inset-0 z-[70] bg-[#20354A]" />}
        </div>
    );
};

function ThemeRow({ label, options, value, onPick }: { label: string; options: { name: string; a: string; b: string }[]; value: number; onPick: (i: number) => void }) {
    return (
        <div role="group" aria-label={label}>
            <p className="font-heading text-sm text-ink-soft mb-1.5">{label}</p>
            <div className="grid grid-cols-3 sm:grid-cols-6 lg:grid-cols-3 gap-2">
                {options.map((o, i) => (
                    <button
                        key={o.name}
                        type="button"
                        aria-pressed={value === i}
                        onClick={() => onPick(i)}
                        className={`flex flex-col items-center gap-1 p-1.5 rounded-2xl border-2 bg-white cursor-pointer ${value === i ? 'border-primary bg-green-50' : 'border-line hover:bg-surface'}`}
                    >
                        <span className="block w-full h-8 rounded-lg border-2 border-line" style={{ background: `repeating-linear-gradient(135deg, ${o.a} 0 10px, ${o.b} 10px 14px)` }} />
                        <span className={`font-body text-xs font-bold ${value === i ? 'text-primary-dark' : 'text-ink-soft'}`}>{o.name}</span>
                    </button>
                ))}
            </div>
        </div>
    );
}
