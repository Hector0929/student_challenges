import React from 'react';
import { Shield, Volume2, VolumeX } from 'lucide-react';
import { ProfileAvatar } from '../avatar/ProfileAvatar';
import { HeroPaperdoll } from './HeroPaperdoll';
import type { MonsterAppearance } from './monsterRoster';
import type { AccessoryId, ArmorId, BattleState, StageType, WeaponId, WorldId } from './types';
import './sentenceHero.css';

interface SentenceHeroArenaProps {
  battle: BattleState;
  eventSeq: number;
  heroName: string;
  heroLevel: number;
  weaponId: WeaponId;
  armorId: ArmorId;
  accessoryId: AccessoryId;
  avatarProfile: { avatar_url?: string | null; avatar_config?: unknown } | null | undefined;
  partner: MonsterAppearance;
  partnerLevel: number;
  muted: boolean;
  onToggleMute: () => void;
}

const WORLD_BG: Record<WorldId, string> = {
  forest: 'linear-gradient(180deg, #0284c7 0%, #38bdf8 46%, #86efac 70%, #365314 70%, #1a2e05 100%)',
  volcano: 'linear-gradient(180deg, #431407 0%, #9a3412 46%, #f97316 70%, #292524 70%, #1c1917 100%)',
  sky: 'linear-gradient(180deg, #0369a1 0%, #0ea5e9 46%, #bae6fd 70%, #334155 70%, #1e293b 100%)',
  abyss: 'linear-gradient(180deg, #1e1b4b 0%, #312e81 48%, #581c87 70%, #1c1917 70%, #09090b 100%)',
};

const STAGE_FALLBACK_WORLD: Record<StageType, WorldId> = {
  stage1_monster: 'forest',
  stage2_elite: 'volcano',
  stage3_boss: 'abyss',
};

const WEAPON_PROJECTILE: Record<WeaponId, string> = {
  wooden_sword: '💨',
  bronze_sword: '⚔️',
  star_wand: '✨',
  flame_blade: '🔥',
  legendary_sword: '🗡️',
  abyss_excalibur: '⚡',
};

export const SentenceHeroArena: React.FC<SentenceHeroArenaProps> = ({
  battle,
  eventSeq,
  heroName,
  heroLevel,
  weaponId,
  armorId,
  accessoryId,
  avatarProfile,
  partner,
  partnerLevel,
  muted,
  onToggleMute,
}) => {
  const heroHpPct = Math.max(0, Math.min(100, Math.round((battle.heroHp / battle.heroMaxHp) * 100)));
  const enemyHpPct = Math.max(0, Math.min(100, Math.round((battle.enemy.hp / battle.enemy.maxHp) * 100)));
  const comboPct = Math.min(100, battle.combo * 20);
  const worldKey: WorldId = battle.worldId ?? STAGE_FALLBACK_WORLD[battle.stage];

  const last = battle.lastEvent;
  const heroAttacked =
    eventSeq > 0 &&
    Boolean(last && (last.type === 'hit' || last.type === 'crit' || last.type === 'shield_hit' || last.type === 'shield_broken'));
  const enemyAttacked = eventSeq > 0 && (last?.type === 'miss' || last?.type === 'dodged');
  const partnerComboAttack = heroAttacked && battle.combo >= 2;
  const isUltimate = heroAttacked && (last?.type === 'crit' || last?.type === 'shield_broken' || battle.combo >= 3);

  const moveBannerText = last?.enemyDefeated
    ? '💥 K.O.！下一隻怪獸登場！'
    : last?.type === 'shield_broken'
      ? '💥 護盾粉碎！SHIELD BREAK!'
      : last?.type === 'crit' || battle.combo >= 3
        ? '🔥 究極例句奧義！'
        : partnerComboAttack
          ? `🐾 ${partner.name}合體連擊！`
          : '⚔️ 語序斬擊！';

  const enemyImg = battle.enemy.image || '/images/monsters/slime_new.png';

  return (
    <div
      key={heroAttacked ? `arena-shake-${eventSeq}` : 'arena-idle'}
      className={`relative h-[300px] sm:h-[340px] rounded-3xl border-2 border-slate-800 overflow-hidden select-none shadow-lg ${
        heroAttacked ? 'sh-arena-shake' : ''
      }`}
      style={{ background: WORLD_BG[worldKey] }}
    >
      {/* 依主題世界變化的遠景裝飾 */}
      {worldKey === 'forest' && (
        <>
          <div className="absolute top-20 left-12 w-20 h-6 rounded-full bg-white/35 blur-[1px] pointer-events-none" />
          <div className="absolute bottom-[30%] left-8 text-3xl opacity-45 pointer-events-none">🌲</div>
          <div className="absolute bottom-[30%] right-1/3 text-2xl opacity-40 pointer-events-none">🌳</div>
        </>
      )}
      {worldKey === 'volcano' && (
        <>
          <div className="absolute top-16 left-1/2 -translate-x-1/2 w-28 h-28 rounded-full bg-amber-400/25 blur-xl pointer-events-none" />
          <div className="absolute bottom-[30%] left-10 text-3xl opacity-45 pointer-events-none">🌋</div>
          <div className="absolute bottom-[32%] right-28 text-xl opacity-60 animate-pulse pointer-events-none">🔥</div>
        </>
      )}
      {worldKey === 'sky' && (
        <>
          <div className="absolute top-16 left-1/4 w-24 h-7 rounded-full bg-white/45 blur-[1px] pointer-events-none" />
          <div className="absolute top-24 right-1/4 text-xl opacity-65 animate-pulse pointer-events-none">⚡</div>
          <div className="absolute bottom-[30%] left-10 text-3xl opacity-40 pointer-events-none">☁️</div>
        </>
      )}
      {worldKey === 'abyss' && (
        <>
          <div className="absolute top-14 left-1/2 -translate-x-1/2 w-24 h-24 rounded-full bg-amber-200/20 blur-md pointer-events-none" />
          <div className="absolute bottom-[30%] left-8 text-3xl opacity-40 pointer-events-none">🏰</div>
          <div className="absolute top-24 right-1/4 text-xl opacity-55 animate-pulse pointer-events-none">🌌</div>
        </>
      )}

      {/* 必殺技／受擊全場閃光 */}
      {isUltimate && (
        <div
          key={`uflash-${eventSeq}`}
          className="sh-ultimate-flash absolute inset-0 bg-amber-300/40 pointer-events-none z-20"
        />
      )}
      {last?.type === 'miss' && (
        <div
          key={`mflash-${eventSeq}`}
          className="sh-ultimate-flash absolute inset-0 bg-rose-600/35 pointer-events-none z-20"
        />
      )}

      {/* 舞台地板格線 */}
      <div
        className="absolute bottom-0 inset-x-0 h-[30%] opacity-25 pointer-events-none"
        style={{
          backgroundImage:
            'linear-gradient(90deg, rgba(255,255,255,0.22) 1px, transparent 1px), linear-gradient(rgba(255,255,255,0.16) 1px, transparent 1px)',
          backgroundSize: '44px 22px',
        }}
      />

      {/* 頂部 KOF 街機血條 HUD */}
      <div className="relative z-20 px-2.5 sm:px-3 pt-2.5 flex items-start justify-between gap-2">
        <div className="flex-1 flex items-center gap-1.5 sm:gap-2 min-w-0">
          <div className="w-10 h-10 sm:w-12 sm:h-12 shrink-0 rounded-xl border-2 border-amber-300 bg-sky-900/90 overflow-hidden flex items-center justify-center shadow">
            <ProfileAvatar profile={avatarProfile} className="w-full h-full" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between gap-1 text-[11px] sm:text-xs font-black text-white drop-shadow mb-0.5">
              <span className="truncate">{heroName} Lv.{heroLevel}</span>
              <span className="shrink-0">{battle.heroHp}/{battle.heroMaxHp}</span>
            </div>
            <div className="h-3.5 sm:h-4 bg-red-950/90 border-2 border-white/85 sh-skew-left overflow-hidden shadow">
              <div
                className="h-full bg-gradient-to-r from-emerald-400 to-lime-300 transition-all duration-300"
                style={{ width: `${heroHpPct}%` }}
              />
            </div>
            <div className="text-[10px] sm:text-xs font-bold text-amber-100 drop-shadow mt-1 truncate">
              ATK {battle.heroAtk}・DEF {battle.heroDef}・{partner.name} Lv.{partnerLevel}
            </div>
          </div>
        </div>

        {/* 中央小隊進度 / VS 徽章 */}
        <div className="shrink-0 flex flex-col items-center px-1">
          <span className="px-2 py-0.5 rounded bg-amber-400 text-slate-950 font-black text-[10px] sm:text-[11px] shadow">
            {battle.activeEnemyIndex + 1}/{battle.enemies.length} 怪
          </span>
          <span className="text-base sm:text-xl font-black text-white drop-shadow leading-tight mt-0.5">VS</span>
        </div>

        {/* 右側怪獸小隊 HUD */}
        <div className="flex-1 flex items-center gap-1.5 sm:gap-2 flex-row-reverse min-w-0">
          <div className="w-10 h-10 sm:w-12 sm:h-12 shrink-0 rounded-xl border-2 border-rose-400 bg-purple-950/90 overflow-hidden flex items-center justify-center shadow">
            <img src={enemyImg} alt={battle.enemy.name} className="w-9 h-9 sm:w-10 sm:h-10 object-contain" />
          </div>
          <div className="flex-1 min-w-0 text-right">
            <div className="flex items-center justify-between gap-1 flex-row-reverse text-[11px] sm:text-xs font-black text-white drop-shadow mb-0.5">
              <span className="truncate">{battle.enemy.name}</span>
              <span className="shrink-0">{battle.enemy.hp}/{battle.enemy.maxHp}</span>
            </div>
            <div className="h-3.5 sm:h-4 bg-red-950/90 border-2 border-white/85 sh-skew-right overflow-hidden shadow">
              <div
                className="h-full bg-gradient-to-l from-amber-400 to-rose-500 ml-auto transition-all duration-300"
                style={{ width: `${enemyHpPct}%` }}
              />
            </div>
            <div className="mt-1 flex items-center justify-end gap-1.5">
              {battle.enemy.maxShield > 0 && (
                <span className="inline-flex items-center gap-0.5 text-[10px] sm:text-xs font-bold text-indigo-100">
                  <Shield size={11} /> {battle.enemy.shield}/{battle.enemy.maxShield}
                </span>
              )}
              <div className="flex items-center gap-1">
                {battle.enemies.map((unit, idx) => {
                  const dead = unit.hp <= 0;
                  const active = idx === battle.activeEnemyIndex;
                  return (
                    <span
                      key={`${unit.name}-${idx}`}
                      className={`w-5 h-5 rounded-md border flex items-center justify-center overflow-hidden ${
                        dead
                          ? 'opacity-30 grayscale border-slate-500 bg-slate-900'
                          : active
                            ? 'border-amber-300 bg-rose-900/80 ring-1 ring-amber-300'
                            : 'border-white/40 bg-slate-900/60'
                      }`}
                    >
                      {unit.image ? (
                        <img src={unit.image} alt={unit.name} className="w-4 h-4 object-contain" />
                      ) : (
                        <span className="text-[10px]">👾</span>
                      )}
                    </span>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 招式名稱斜切字卡 */}
      {heroAttacked && (
        <div
          key={`banner-${eventSeq}`}
          className={`sh-slash-banner absolute top-20 left-1/2 z-30 px-4 py-1 rounded-xl border-2 border-white text-white font-black text-xs sm:text-sm tracking-wider shadow-xl pointer-events-none whitespace-nowrap ${
            isUltimate || last?.enemyDefeated
              ? 'bg-gradient-to-r from-amber-500 via-orange-500 to-rose-500'
              : 'bg-gradient-to-r from-sky-600 to-indigo-600'
          }`}
        >
          {moveBannerText}
        </div>
      )}

      {/* 角色對峙區 */}
      <div className="absolute inset-x-0 bottom-10 flex items-end justify-between px-4 sm:px-12 z-10">
        {/* 左側我方：穿戴裝備的主角紙娃娃 + 怪獸夥伴 */}
        <div
          key={`hero-${eventSeq}`}
          className={`relative flex items-end ${
            heroAttacked ? 'sh-hero-dash' : last?.type === 'miss' ? 'sh-hit-shake' : 'sh-idle-float'
          }`}
        >
          <div className="relative flex flex-col items-center">
            <HeroPaperdoll
              avatarProfile={avatarProfile}
              weaponId={weaponId}
              armorId={armorId}
              accessoryId={accessoryId}
              className="w-20 h-20 sm:w-24 sm:h-24 drop-shadow-[0_6px_8px_rgba(0,0,0,0.45)]"
            />
            <div className="w-16 h-2.5 bg-black/40 rounded-full blur-[1px] -mt-2" />
          </div>

          <div className={`flex flex-col items-center -ml-3 ${partnerComboAttack ? 'sh-partner-dash' : ''}`}>
            <img
              src={partner.image}
              alt={partner.name}
              className="w-14 h-14 sm:w-16 sm:h-16 object-contain drop-shadow-[0_6px_8px_rgba(0,0,0,0.5)]"
            />
            <div className="w-12 h-2 bg-black/40 rounded-full blur-[1px] -mt-1" />
          </div>

          {/* 我方受擊／閃避／回血浮動數字 */}
          {eventSeq > 0 && (last?.type === 'miss' || last?.type === 'dodged' || last?.type === 'heal') && (
            <div
              key={`hdmg-${eventSeq}`}
              className={`sh-float-dmg absolute -top-6 left-1/2 font-black text-base sm:text-lg whitespace-nowrap drop-shadow pointer-events-none ${
                last.type === 'heal'
                  ? 'text-emerald-300'
                  : last.type === 'dodged'
                    ? 'text-sky-300'
                    : 'text-rose-400'
              }`}
            >
              {last.type === 'heal'
                ? `+${last.healedHp} HP`
                : last.type === 'dodged'
                  ? '💨 閃避成功！'
                  : `💢 -${last.damageTaken}`}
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

        {/* 右側敵方：多怪獸小隊並排站位 */}
        <div className="relative flex items-end justify-end">
          {battle.enemies.map((unit, idx) => {
            const isTarget = idx === battle.activeEnemyIndex;
            const isDead = unit.hp <= 0;
            const img = unit.image || '/images/monsters/slime_new.png';

            return (
              <div
                key={`unit-${idx}-${isTarget ? eventSeq : 'wait'}`}
                className={`relative flex flex-col items-center transition-all duration-300 ${
                  idx > 0 ? '-ml-4 sm:-ml-3' : ''
                } ${
                  isDead
                    ? 'opacity-20 scale-75 grayscale'
                    : isTarget
                      ? `z-20 ${enemyAttacked ? 'sh-enemy-lunge' : heroAttacked ? 'sh-hit-shake' : 'sh-idle-float'}`
                      : 'z-10 opacity-85 scale-90 sh-idle-float'
                }`}
              >
                {isTarget && unit.shield > 0 && (
                  <div className="absolute -inset-2 rounded-full border-2 border-indigo-300/80 bg-indigo-500/20 animate-pulse pointer-events-none" />
                )}
                {isTarget && !isDead && (
                  <span className="text-[11px] font-black text-amber-300 drop-shadow mb-0.5">🎯</span>
                )}
                <img
                  src={img}
                  alt={unit.name}
                  className={`relative object-contain drop-shadow-[0_10px_12px_rgba(0,0,0,0.6)] ${
                    isTarget ? 'w-22 h-22 sm:w-28 sm:h-28' : 'w-16 h-16 sm:w-20 sm:h-20'
                  }`}
                />
                <div className="w-16 h-2.5 bg-black/45 rounded-full blur-[2px] -mt-2" />

                {isTarget && heroAttacked && last && (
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
            );
          })}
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
