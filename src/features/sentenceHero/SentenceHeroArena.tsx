import React, { useMemo } from 'react';
import { Shield, Volume2, VolumeX } from 'lucide-react';
import { DEFAULT_AVATAR, normalizeAvatar, renderAvatarSvg } from '../avatar/avatarParts';
import { ProfileAvatar } from '../avatar/ProfileAvatar';
import { WEAPONS } from './rpgMath';
import type { MonsterAppearance } from './monsterRoster';
import type { BattleState, StageType, WeaponId } from './types';
import './sentenceHero.css';

interface SentenceHeroArenaProps {
  battle: BattleState;
  eventSeq: number;
  heroName: string;
  heroLevel: number;
  weaponId: WeaponId;
  avatarProfile: { avatar_url?: string | null; avatar_config?: unknown } | null | undefined;
  partner: MonsterAppearance;
  enemyAppearance: MonsterAppearance;
  muted: boolean;
  onToggleMute: () => void;
}

const STAGE_BG: Record<StageType, string> = {
  stage1_monster: 'linear-gradient(180deg, #0ea5e9 0%, #38bdf8 44%, #86efac 70%, #365314 70%, #1a2e05 100%)',
  stage2_elite: 'linear-gradient(180deg, #431407 0%, #9a3412 46%, #ea580c 70%, #292524 70%, #1c1917 100%)',
  stage3_boss: 'linear-gradient(180deg, #1e1b4b 0%, #312e81 48%, #4c1d95 70%, #292524 70%, #1c1917 100%)',
};

const STAGE_LABEL: Record<StageType, string> = {
  stage1_monster: 'STAGE 1',
  stage2_elite: 'STAGE 2',
  stage3_boss: 'STAGE 3',
};

const WEAPON_ICON: Record<WeaponId, string> = {
  wooden_sword: '🪵',
  bronze_sword: '⚔️',
  star_wand: '🪄',
  legendary_sword: '🗡️',
};

const WEAPON_PROJECTILE: Record<WeaponId, string> = {
  wooden_sword: '💨',
  bronze_sword: '⚔️',
  star_wand: '✨',
  legendary_sword: '⚡',
};

export const SentenceHeroArena: React.FC<SentenceHeroArenaProps> = ({
  battle,
  eventSeq,
  heroName,
  heroLevel,
  weaponId,
  avatarProfile,
  partner,
  enemyAppearance,
  muted,
  onToggleMute,
}) => {
  const fullBodySvg = useMemo(() => {
    const config = normalizeAvatar(avatarProfile?.avatar_config) ?? DEFAULT_AVATAR;
    return renderAvatarSvg(config, { background: false, frame: { x: -40, y: -76, size: 80 } });
  }, [avatarProfile?.avatar_config]);

  const heroHpPct = Math.max(0, Math.min(100, Math.round((battle.heroHp / battle.heroMaxHp) * 100)));
  const enemyHpPct = Math.max(0, Math.min(100, Math.round((battle.enemy.hp / battle.enemy.maxHp) * 100)));
  const comboPct = Math.min(100, battle.combo * 20);

  const last = battle.lastEvent;
  const heroAttacked =
    eventSeq > 0 &&
    Boolean(last && (last.type === 'hit' || last.type === 'crit' || last.type === 'shield_hit' || last.type === 'shield_broken'));
  const enemyAttacked = eventSeq > 0 && last?.type === 'miss';
  const partnerComboAttack = heroAttacked && battle.combo >= 2;
  const isUltimate = heroAttacked && (last?.type === 'crit' || last?.type === 'shield_broken' || battle.combo >= 3);

  const moveBannerText = last?.type === 'shield_broken'
    ? '💥 護盾粉碎！SHIELD BREAK!'
    : last?.type === 'crit' || battle.combo >= 3
      ? '🔥 究極例句奧義！'
      : partnerComboAttack
        ? `🐾 ${partner.name}合體連擊！`
        : '⚔️ 語序斬擊！';

  return (
    <div
      key={heroAttacked ? `arena-shake-${eventSeq}` : 'arena-idle'}
      className={`relative h-[290px] sm:h-[330px] rounded-3xl border-2 border-slate-800 overflow-hidden select-none shadow-lg ${
        heroAttacked ? 'sh-arena-shake' : ''
      }`}
      style={{ background: STAGE_BG[battle.stage] }}
    >
      {/* 必殺技／受擊全場閃光 */}
      {isUltimate && (
        <div
          key={`uflash-${eventSeq}`}
          className="sh-ultimate-flash absolute inset-0 bg-amber-300/40 pointer-events-none z-20"
        />
      )}
      {enemyAttacked && (
        <div
          key={`mflash-${eventSeq}`}
          className="sh-ultimate-flash absolute inset-0 bg-rose-600/35 pointer-events-none z-20"
        />
      )}

      {/* 舞台地板格線與遠景光暈 */}
      <div className="absolute top-8 left-1/2 -translate-x-1/2 w-28 h-28 rounded-full bg-white/15 blur-xl pointer-events-none" />
      <div
        className="absolute bottom-0 inset-x-0 h-[30%] opacity-25 pointer-events-none"
        style={{
          backgroundImage:
            'linear-gradient(90deg, rgba(255,255,255,0.22) 1px, transparent 1px), linear-gradient(rgba(255,255,255,0.16) 1px, transparent 1px)',
          backgroundSize: '44px 22px',
        }}
      />

      {/* 頂部 KOF 街機血條 HUD */}
      <div className="relative z-20 px-3 pt-3 flex items-start justify-between gap-2">
        {/* 左側：我方頭像與斜切血條 */}
        <div className="flex-1 flex items-center gap-2 min-w-0">
          <div className="w-11 h-11 sm:w-12 sm:h-12 shrink-0 rounded-xl border-2 border-amber-300 bg-sky-900/90 overflow-hidden flex items-center justify-center shadow">
            <ProfileAvatar profile={avatarProfile} className="w-full h-full" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between text-xs font-black text-white drop-shadow mb-0.5">
              <span className="truncate">{heroName} Lv.{heroLevel}</span>
              <span>{battle.heroHp}/{battle.heroMaxHp}</span>
            </div>
            <div className="h-3.5 sm:h-4 bg-red-950/90 border-2 border-white/85 sh-skew-left overflow-hidden shadow">
              <div
                className="h-full bg-gradient-to-r from-emerald-400 to-lime-300 transition-all duration-300"
                style={{ width: `${heroHpPct}%` }}
              />
            </div>
            <div className="text-[11px] sm:text-xs font-bold text-amber-100 drop-shadow mt-1 truncate">
              {WEAPON_ICON[weaponId]} {WEAPONS[weaponId].name} ・ 夥伴：{partner.name}
            </div>
          </div>
        </div>

        {/* 中央 STAGE / VS 徽章 */}
        <div className="shrink-0 flex flex-col items-center px-1.5">
          <span className="px-2 py-0.5 rounded bg-amber-400 text-slate-950 font-black text-[11px] shadow">
            {STAGE_LABEL[battle.stage]}
          </span>
          <span className="text-lg sm:text-xl font-black text-white drop-shadow leading-tight mt-0.5">VS</span>
        </div>

        {/* 右側：怪獸圖鑑頭像與斜切血條 */}
        <div className="flex-1 flex items-center gap-2 flex-row-reverse min-w-0">
          <div className="w-11 h-11 sm:w-12 sm:h-12 shrink-0 rounded-xl border-2 border-rose-400 bg-purple-950/90 overflow-hidden flex items-center justify-center shadow">
            <img src={enemyAppearance.image} alt={enemyAppearance.name} className="w-10 h-10 object-contain" />
          </div>
          <div className="flex-1 min-w-0 text-right">
            <div className="flex items-center justify-between flex-row-reverse text-xs font-black text-white drop-shadow mb-0.5">
              <span className="truncate">{enemyAppearance.name}</span>
              <span>{battle.enemy.hp}/{battle.enemy.maxHp}</span>
            </div>
            <div className="h-3.5 sm:h-4 bg-red-950/90 border-2 border-white/85 sh-skew-right overflow-hidden shadow">
              <div
                className="h-full bg-gradient-to-l from-amber-400 to-rose-500 ml-auto transition-all duration-300"
                style={{ width: `${enemyHpPct}%` }}
              />
            </div>
            <div className="text-[11px] sm:text-xs font-bold text-indigo-100 drop-shadow mt-1 flex items-center justify-end gap-1">
              {battle.enemy.maxShield > 0 ? (
                <span className="inline-flex items-center gap-0.5">
                  <Shield size={12} /> 護盾 {battle.enemy.shield}/{battle.enemy.maxShield}
                </span>
              ) : (
                <span>ATK {battle.enemy.atk}</span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* 招式名稱斜切字卡（每次命中都演出不同招式） */}
      {heroAttacked && (
        <div
          key={`banner-${eventSeq}`}
          className={`sh-slash-banner absolute top-20 left-1/2 z-30 px-5 py-1.5 rounded-xl border-2 border-white text-white font-black text-xs sm:text-sm tracking-wider shadow-xl pointer-events-none ${
            isUltimate
              ? 'bg-gradient-to-r from-amber-500 via-orange-500 to-rose-500'
              : 'bg-gradient-to-r from-sky-600 to-indigo-600'
          }`}
        >
          {moveBannerText}
        </div>
      )}

      {/* 角色對峙區 */}
      <div className="absolute inset-x-0 bottom-10 flex items-end justify-between px-5 sm:px-14 z-10">
        {/* 左側我方：房間全身造型主角 + 武器 + 怪獸夥伴合擊 */}
        <div
          key={`hero-${eventSeq}`}
          className={`relative flex items-end ${
            heroAttacked ? 'sh-hero-dash' : enemyAttacked ? 'sh-hit-shake' : 'sh-idle-float'
          }`}
        >
          <div className="relative flex flex-col items-center">
            <div
              className="w-20 h-20 sm:w-24 sm:h-24 drop-shadow-[0_6px_8px_rgba(0,0,0,0.45)]"
              dangerouslySetInnerHTML={{ __html: fullBodySvg }}
            />
            <span className="absolute right-0 bottom-4 text-xl sm:text-2xl drop-shadow" aria-hidden="true">
              {WEAPON_ICON[weaponId]}
            </span>
            <div className="w-16 h-2.5 bg-black/40 rounded-full blur-[1px] -mt-2" />
          </div>

          <div
            className={`flex flex-col items-center -ml-4 ${
              partnerComboAttack ? 'sh-partner-dash' : ''
            }`}
          >
            <img
              src={partner.image}
              alt={partner.name}
              className="w-14 h-14 sm:w-16 sm:h-16 object-contain drop-shadow-[0_6px_8px_rgba(0,0,0,0.5)]"
            />
            <div className="w-12 h-2 bg-black/40 rounded-full blur-[1px] -mt-1" />
          </div>

          {/* 我方受擊／回血浮動數字 */}
          {eventSeq > 0 && (last?.type === 'miss' || last?.type === 'heal') && (
            <div
              key={`hdmg-${eventSeq}`}
              className={`sh-float-dmg absolute -top-6 left-1/2 font-black text-base sm:text-lg whitespace-nowrap drop-shadow pointer-events-none ${
                last.type === 'heal' ? 'text-emerald-300' : 'text-rose-400'
              }`}
            >
              {last.type === 'heal' ? `+${last.healedHp} HP` : `💢 -${last.damageTaken}`}
            </div>
          )}
        </div>

        {/* 武器劍氣 / 魔法飛彈 & 中央火花 */}
        {heroAttacked && (
          <>
            <div
              key={`proj-${eventSeq}`}
              className="sh-projectile-fly absolute left-1/2 bottom-16 text-3xl sm:text-4xl pointer-events-none z-20"
            >
              {WEAPON_PROJECTILE[weaponId]}
            </div>
            <div
              key={`spark-${eventSeq}`}
              className="sh-spark-pop absolute left-1/2 bottom-16 text-4xl sm:text-5xl pointer-events-none z-20"
            >
              {isUltimate ? '🔥' : '💥'}
            </div>
          </>
        )}

        {/* 右側敵方：怪獸圖鑑對手 */}
        <div
          key={`enemy-${eventSeq}`}
          className={`relative flex flex-col items-center ${
            enemyAttacked ? 'sh-enemy-lunge' : heroAttacked ? 'sh-hit-shake' : 'sh-idle-float'
          }`}
        >
          {battle.enemy.shield > 0 && (
            <div className="absolute -inset-2 rounded-full border-2 border-indigo-300/80 bg-indigo-500/20 animate-pulse pointer-events-none" />
          )}
          <img
            src={enemyAppearance.image}
            alt={enemyAppearance.name}
            className="relative w-24 h-24 sm:w-32 sm:h-32 object-contain drop-shadow-[0_10px_12px_rgba(0,0,0,0.6)]"
          />
          <div className="w-20 h-3 bg-black/45 rounded-full blur-[2px] -mt-2" />

          {/* 敵方受擊浮動數字 */}
          {heroAttacked && last && (
            <div
              key={`edmg-${eventSeq}`}
              className={`sh-float-dmg absolute -top-6 left-1/2 font-black text-base sm:text-lg whitespace-nowrap drop-shadow pointer-events-none ${
                last.type === 'crit'
                  ? 'text-amber-300'
                  : last.type === 'shield_hit' || last.type === 'shield_broken'
                    ? 'text-sky-300'
                    : 'text-white'
              }`}
            >
              {last.type === 'shield_broken' && '💥 破盾！'}
              {last.type === 'shield_hit' && '🛡️ -1 護盾'}
              {last.type === 'crit' && `⚡ CRIT -${last.damageDealt}`}
              {last.type === 'hit' && `⚔️ -${last.damageDealt}`}
            </div>
          )}
        </div>
      </div>

      {/* 底部 Combo 氣條與音效開關 */}
      <div className="absolute bottom-2 inset-x-3 z-20 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 w-44 sm:w-56">
          <span className="px-1.5 py-0.5 rounded bg-sky-500 text-white font-black text-[11px]">COMBO</span>
          <div className="flex-1 h-2.5 bg-slate-950/85 border border-white/60 rounded overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-amber-400 to-orange-500 transition-all duration-300"
              style={{ width: `${comboPct}%` }}
            />
          </div>
          <span className="text-xs font-black text-amber-300">×{battle.combo}</span>
        </div>

        <button
          type="button"
          onClick={onToggleMute}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-900/80 border border-white/30 text-white text-xs font-bold hover:bg-slate-800 cursor-pointer"
          aria-label={muted ? '開啟音效' : '靜音'}
        >
          {muted ? <VolumeX size={14} /> : <Volume2 size={14} />}
          {muted ? '靜音' : '音效開'}
        </button>
      </div>
    </div>
  );
};
