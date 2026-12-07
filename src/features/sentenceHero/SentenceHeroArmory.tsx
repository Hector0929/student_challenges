import React, { useMemo, useState } from 'react';
import { ArrowLeft, Check, Hammer, Lock, Shield, Sparkles, Star, Swords } from 'lucide-react';
import { EquipmentIcon } from './EquipmentIcon';
import { HeroPaperdoll } from './HeroPaperdoll';
import { HERO_PARTNERS, getPartnerById } from './monsterRoster';
import {
  ACCESSORIES,
  ARMORS,
  CONSUMABLE_SHOP,
  WEAPONS,
  computeCritChance,
  computeTotalHeroStats,
  partnerExpToNextLevel,
} from './rpgMath';
import type { AccessoryId, ArmorId, ConsumableId, SentenceHeroSave, WeaponId } from './types';

type ArmoryTab = 'weapon' | 'armor' | 'accessory' | 'partner' | 'potion';

interface SentenceHeroArmoryProps {
  save: SentenceHeroSave;
  starBalance: number;
  avatarProfile: { avatar_url?: string | null; avatar_config?: unknown } | null | undefined;
  heroName: string;
  onEquipWeapon: (id: WeaponId) => void;
  onEquipArmor: (id: ArmorId) => void;
  onEquipAccessory: (id: AccessoryId) => void;
  onSelectPartner: (id: string) => void;
  onCraftWeapon: (id: WeaponId) => boolean;
  onBuyConsumable: (id: ConsumableId) => Promise<{ ok: boolean; message: string }>;
  onClose: () => void;
}

export const SentenceHeroArmory: React.FC<SentenceHeroArmoryProps> = ({
  save,
  starBalance,
  avatarProfile,
  heroName,
  onEquipWeapon,
  onEquipArmor,
  onEquipAccessory,
  onSelectPartner,
  onCraftWeapon,
  onBuyConsumable,
  onClose,
}) => {
  const [tab, setTab] = useState<ArmoryTab>('weapon');
  const [previewWeapon, setPreviewWeapon] = useState<WeaponId | null>(null);
  const [previewArmor, setPreviewArmor] = useState<ArmorId | null>(null);
  const [previewAccessory, setPreviewAccessory] = useState<AccessoryId | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [buying, setBuying] = useState(false);

  const currentStats = useMemo(() => computeTotalHeroStats(save), [save]);
  const previewSave: SentenceHeroSave = useMemo(
    () => ({
      ...save,
      weaponId: previewWeapon ?? save.weaponId,
      armorId: previewArmor ?? save.armorId,
      accessoryId: previewAccessory ?? save.accessoryId,
    }),
    [previewAccessory, previewArmor, previewWeapon, save],
  );
  const previewStats = useMemo(() => computeTotalHeroStats(previewSave), [previewSave]);
  const hasPreviewDiff =
    previewStats.atk !== currentStats.atk ||
    previewStats.def !== currentStats.def ||
    previewStats.maxHp !== currentStats.maxHp ||
    previewStats.critBonus !== currentStats.critBonus;

  const activePartner = getPartnerById(save.partnerId);

  const renderDiff = (before: number, after: number, suffix = '') => {
    const diff = after - before;
    if (diff === 0) return <span className="text-slate-900">{before}{suffix}</span>;
    return (
      <span className="inline-flex items-center gap-1">
        <span className="text-slate-400 line-through">{before}{suffix}</span>
        <span className={diff > 0 ? 'text-emerald-600' : 'text-rose-600'}>
          {after}{suffix} ({diff > 0 ? `+${diff}` : diff})
        </span>
      </span>
    );
  };

  const handleBuy = async (id: ConsumableId) => {
    if (buying) return;
    setBuying(true);
    const res = await onBuyConsumable(id);
    setNotice(res.message);
    setBuying(false);
  };

  // 只顯示「已獲得」或「已有碎片進度」的裝備，未獲得的不劇透
  const unlockedWeapons = Object.values(WEAPONS).filter((w) => save.unlockedWeapons.includes(w.id));
  const shardWeaponsInProgress = Object.values(WEAPONS).filter(
    (w) => !save.unlockedWeapons.includes(w.id) && w.shardsRequired && (save.weaponShards[w.id] ?? 0) > 0,
  );
  const hiddenWeaponCount =
    Object.values(WEAPONS).length - unlockedWeapons.length - shardWeaponsInProgress.length;

  const unlockedArmors = Object.values(ARMORS).filter((a) => save.unlockedArmors.includes(a.id));
  const hiddenArmorCount = Object.values(ARMORS).length - unlockedArmors.length;

  const unlockedAccessories = Object.values(ACCESSORIES).filter((acc) => save.unlockedAccessories.includes(acc.id));
  const hiddenAccessoryCount = Object.values(ACCESSORIES).length - unlockedAccessories.length;

  return (
    <div className="max-w-4xl mx-auto p-4 sm:p-6 space-y-4">
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onClose}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border-2 border-slate-200 bg-white text-sm font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
        >
          <ArrowLeft size={16} /> 返回冒險地圖
        </button>
        <div className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-amber-100 border-2 border-amber-300 text-amber-900 text-sm font-bold">
          <Star size={15} className="fill-amber-500 text-amber-500" /> {starBalance} 星幣
        </div>
      </div>

      {/* 主角紙娃娃即時預覽 + ATK / DEF / HP 差異面板 */}
      <section className="rounded-3xl border-2 border-amber-200 bg-white p-5 shadow-sm grid grid-cols-1 md:grid-cols-[200px_1fr] gap-5 items-center">
        <div className="flex flex-col items-center justify-center p-4 rounded-2xl bg-gradient-to-b from-sky-100 to-emerald-100 border-2 border-slate-200">
          <HeroPaperdoll
            avatarProfile={avatarProfile}
            weaponId={previewSave.weaponId}
            armorId={previewSave.armorId}
            accessoryId={previewSave.accessoryId}
            className="w-28 h-28"
          />
          <p className="font-heading font-bold text-slate-900 mt-2">
            {heroName} Lv.{save.level}
          </p>
          <p className="text-xs text-slate-600 mt-0.5">夥伴：{activePartner.name} Lv.{currentStats.partnerLevel}</p>
        </div>

        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-heading text-lg font-bold text-slate-900">🎒 主角裝備室</h2>
            {hasPreviewDiff && (
              <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                預覽穿戴能力變化
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="p-3 rounded-2xl bg-rose-50/70 border border-rose-200">
              <div className="text-xs font-bold text-rose-700 flex items-center gap-1"><Swords size={13} /> 攻擊力 ATK</div>
              <div className="text-base font-black mt-1">{renderDiff(currentStats.atk, previewStats.atk)}</div>
            </div>
            <div className="p-3 rounded-2xl bg-sky-50/70 border border-sky-200">
              <div className="text-xs font-bold text-sky-700 flex items-center gap-1"><Shield size={13} /> 防禦力 DEF</div>
              <div className="text-base font-black mt-1">{renderDiff(currentStats.def, previewStats.def)}</div>
            </div>
            <div className="p-3 rounded-2xl bg-emerald-50/70 border border-emerald-200">
              <div className="text-xs font-bold text-emerald-700">❤️ 最大 HP</div>
              <div className="text-base font-black mt-1">{renderDiff(currentStats.maxHp, previewStats.maxHp)}</div>
            </div>
            <div className="p-3 rounded-2xl bg-purple-50/70 border border-purple-200">
              <div className="text-xs font-bold text-purple-700 flex items-center gap-1"><Sparkles size={13} /> 爆擊 / 閃避</div>
              <div className="text-sm font-black mt-1">
                {renderDiff(
                  Math.round(computeCritChance(0, currentStats.critBonus) * 100),
                  Math.round(computeCritChance(0, previewStats.critBonus) * 100),
                  '%',
                )} / {Math.round(currentStats.dodgeChance * 100)}%
              </div>
            </div>
          </div>

          {notice && (
            <div role="status" className="px-3.5 py-2 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs font-bold">
              {notice}
            </div>
          )}
        </div>
      </section>

      {/* 分類頁籤 */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            ['weapon', '⚔️ 武器'],
            ['armor', '🛡️ 防具'],
            ['accessory', '👑 飾品'],
            ['partner', '🐾 怪獸夥伴'],
            ['potion', '🧪 藥水補給 (星幣)'],
          ] as Array<[ArmoryTab, string]>
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => {
              setTab(key);
              setPreviewWeapon(null);
              setPreviewArmor(null);
              setPreviewAccessory(null);
            }}
            className={`px-4 py-2 rounded-2xl border-2 text-sm font-bold cursor-pointer transition-all ${
              tab === key
                ? 'bg-slate-900 border-slate-900 text-white'
                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* 武器分頁：只顯示已擁有與已發現碎片的神秘武器 */}
      {tab === 'weapon' && (
        <div className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {unlockedWeapons.map((w) => {
              const equipped = save.weaponId === w.id;
              return (
                <div
                  key={w.id}
                  onMouseEnter={() => setPreviewWeapon(w.id)}
                  onMouseLeave={() => setPreviewWeapon(null)}
                  className={`rounded-2xl border-2 p-4 flex items-center justify-between gap-3 bg-white ${
                    equipped ? 'border-amber-500 ring-2 ring-amber-200' : 'border-slate-200'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <EquipmentIcon kind="weapon" id={w.id} className="w-12 h-12 rounded-xl bg-amber-50 p-1.5 border border-amber-200" />
                    <div>
                      <div className="font-bold text-slate-900">{w.name}</div>
                      <p className="text-xs text-slate-500">攻擊力 +{w.atkBonus}</p>
                    </div>
                  </div>
                  {equipped ? (
                    <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-amber-100 text-amber-800 text-xs font-bold">
                      <Check size={14} /> 裝備中
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onEquipWeapon(w.id)}
                      className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
                    >
                      穿戴
                    </button>
                  )}
                </div>
              );
            })}

            {shardWeaponsInProgress.map((w, idx) => {
              const shards = save.weaponShards[w.id] ?? 0;
              const need = w.shardsRequired ?? 3;
              const canCraft = shards >= need;

              return (
                <div
                  key={w.id}
                  className="rounded-2xl border-2 border-dashed border-purple-300 bg-purple-50/50 p-4 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-xl bg-purple-100 border border-purple-200 flex items-center justify-center text-xl">
                      ❓
                    </div>
                    <div>
                      <div className="font-bold text-purple-900">神秘武器碎片 #{idx + 1}</div>
                      <p className="text-xs font-bold text-purple-700">收集進度：{shards} / {need}</p>
                    </div>
                  </div>
                  {canCraft ? (
                    <button
                      type="button"
                      onClick={() => {
                        if (onCraftWeapon(w.id)) setNotice(`✨ 神秘碎片合成成功！獲得「${w.name}」(ATK +${w.atkBonus})！`);
                      }}
                      className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold cursor-pointer"
                    >
                      <Hammer size={14} /> 立即合成
                    </button>
                  ) : (
                    <span className="text-xs font-bold text-purple-600">打怪掉碎片</span>
                  )}
                </div>
              );
            })}
          </div>

          {hiddenWeaponCount > 0 && (
            <div className="px-4 py-3 rounded-2xl bg-slate-100 border border-slate-200 text-xs font-bold text-slate-500 flex items-center gap-2">
              <Lock size={14} /> 還有 {hiddenWeaponCount} 把未知武器或碎片尚未發現，快去挑戰關卡打倒怪獸吧！
            </div>
          )}
        </div>
      )}

      {/* 防具分頁：只顯示已解鎖防具 */}
      {tab === 'armor' && (
        <div className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {unlockedArmors.map((a) => {
              const equipped = save.armorId === a.id;
              return (
                <div
                  key={a.id}
                  onMouseEnter={() => setPreviewArmor(a.id)}
                  onMouseLeave={() => setPreviewArmor(null)}
                  className={`rounded-2xl border-2 p-4 flex items-center justify-between gap-3 bg-white ${
                    equipped ? 'border-sky-500 ring-2 ring-sky-200' : 'border-slate-200'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <EquipmentIcon kind="armor" id={a.id} className="w-12 h-12 rounded-xl bg-sky-50 p-1.5 border border-sky-200" />
                    <div>
                      <div className="font-bold text-slate-900">{a.name}</div>
                      <p className="text-xs text-slate-500 mt-0.5">防禦 +{a.defBonus} ・ Max HP +{a.hpBonus}</p>
                    </div>
                  </div>
                  {equipped ? (
                    <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-sky-100 text-sky-800 text-xs font-bold">
                      <Check size={14} /> 裝備中
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onEquipArmor(a.id)}
                      className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
                    >
                      穿戴
                    </button>
                  )}
                </div>
              );
            })}
          </div>
          {hiddenArmorCount > 0 && (
            <div className="px-4 py-3 rounded-2xl bg-slate-100 border border-slate-200 text-xs font-bold text-slate-500 flex items-center gap-2">
              <Lock size={14} /> 還有 {hiddenArmorCount} 件未知防具藏在各世界關卡中，打倒怪獸後解鎖！
            </div>
          )}
        </div>
      )}

      {/* 飾品分頁：只顯示已解鎖飾品 */}
      {tab === 'accessory' && (
        <div className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {unlockedAccessories.map((acc) => {
              const equipped = save.accessoryId === acc.id;
              return (
                <div
                  key={acc.id}
                  onMouseEnter={() => setPreviewAccessory(acc.id)}
                  onMouseLeave={() => setPreviewAccessory(null)}
                  className={`rounded-2xl border-2 p-4 flex items-center justify-between gap-3 bg-white ${
                    equipped ? 'border-purple-500 ring-2 ring-purple-200' : 'border-slate-200'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <EquipmentIcon kind="accessory" id={acc.id} className="w-12 h-12 rounded-xl bg-purple-50 p-1.5 border border-purple-200" />
                    <div>
                      <div className="font-bold text-slate-900">{acc.name}</div>
                      <p className="text-xs text-slate-500 mt-0.5">
                        攻擊 +{acc.atkBonus}・防禦 +{acc.defBonus}・爆擊 +{Math.round(acc.critBonus * 100)}%
                        {acc.expBonus > 0 ? `・EXP +${Math.round(acc.expBonus * 100)}%` : ''}
                      </p>
                    </div>
                  </div>
                  {equipped ? (
                    <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-purple-100 text-purple-800 text-xs font-bold">
                      <Check size={14} /> 裝備中
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onEquipAccessory(acc.id)}
                      className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
                    >
                      穿戴
                    </button>
                  )}
                </div>
              );
            })}
          </div>
          {hiddenAccessoryCount > 0 && (
            <div className="px-4 py-3 rounded-2xl bg-slate-100 border border-slate-200 text-xs font-bold text-slate-500 flex items-center gap-2">
              <Lock size={14} /> 還有 {hiddenAccessoryCount} 件神秘飾品等待打敗世界魔王掉落！
            </div>
          )}
        </div>
      )}

      {/* 怪獸夥伴分頁 */}
      {tab === 'partner' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {HERO_PARTNERS.map((p) => {
            const prog = save.partnerLevels[p.id] ?? { level: 1, exp: 0 };
            const need = partnerExpToNextLevel(prog.level);
            const active = save.partnerId === p.id;
            const bonusText =
              p.id === 'phoenix_chick'
                ? `攻擊 +${5 + (prog.level - 1) * 2}`
                : p.id === 'moon_bunny'
                  ? `閃避 +${Math.min(40, 10 + (prog.level - 1) * 2)}%`
                  : p.id === 'thunder_mouse'
                    ? `攻擊 +${3 + (prog.level - 1)}・閃避 +${Math.min(30, 6 + Math.round((prog.level - 1) * 1.5))}%`
                    : p.id === 'temple_cat'
                      ? `攻擊 +${3 + (prog.level - 1)}・防禦 +${3 + (prog.level - 1)}`
                      : `防禦 +${4 + (prog.level - 1) * 2}`;

            return (
              <div
                key={p.id}
                className={`rounded-2xl border-2 p-4 flex items-center justify-between gap-3 bg-white ${
                  active ? 'border-sky-500 ring-2 ring-sky-200' : 'border-slate-200'
                }`}
              >
                <div className="flex items-center gap-3">
                  <img src={p.image} alt={p.name} className="w-12 h-12 object-contain" />
                  <div>
                    <div className="font-bold text-slate-900">
                      {p.name} <span className="text-xs text-sky-700">Lv.{prog.level}</span>
                    </div>
                    <p className="text-xs font-bold text-emerald-700">{bonusText}</p>
                    <p className="text-[11px] text-slate-400">
                      EXP {need > 0 ? `${prog.exp}/${need}` : 'MAX'}（並肩戰鬥升級）
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onSelectPartner(p.id)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                    active ? 'bg-sky-600 text-white' : 'bg-slate-900 hover:bg-slate-800 text-white'
                  }`}
                >
                  {active ? '出戰中' : '選擇出戰'}
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* 藥水補給分頁 */}
      {tab === 'potion' && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {Object.values(CONSUMABLE_SHOP).map((item) => {
            const owned = save.potions[item.id] ?? 0;
            return (
              <div key={item.id} className="rounded-2xl border-2 border-slate-200 bg-white p-4 flex flex-col justify-between gap-3">
                <div>
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-900">{item.icon} {item.name}</span>
                    <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                      持有 {owned}/{item.maxStack}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-1">{item.desc}</p>
                </div>
                <button
                  type="button"
                  disabled={buying || owned >= item.maxStack || starBalance < item.starCost}
                  onClick={() => void handleBuy(item.id)}
                  className="w-full py-2 rounded-xl bg-amber-500 hover:bg-amber-600 disabled:bg-slate-200 disabled:text-slate-400 text-white font-bold text-xs cursor-pointer disabled:cursor-not-allowed"
                >
                  ⭐ {item.starCost} 星幣購買
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
