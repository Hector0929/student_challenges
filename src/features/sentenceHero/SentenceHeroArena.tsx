import React from 'react';
import { Shield, Volume2, VolumeX, Zap } from 'lucide-react';
import { ProfileAvatar } from '../avatar/ProfileAvatar';
import { MAX_HERO_SP } from './battleEngine';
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
  const spPct = Math.min(100, Math.round((battle.heroSp / MAX_HERO_SP) * 100));
  const worldKey: WorldId = battle.worldId ?? STAGE_FALLBACK_WORLD[battle.stage];
  const isWaveClear = battle.turnPhase === 'wave_clear';
  const isAdvancing = battle.turnPhase === 'advancing';
  const totalWaves = battle.waves.length;
  const currentWaveNo = battle.currentWaveIndex + 1;

  const last = battle.lastEvent;
  const justEnteredWave = eventSeq > 0 && last?.type === 'wave_advanced';
  const heroAttacked =
    eventSeq > 0 &&
    Boolean(
      last &&
        (last.type === 'hit' ||
          last.type === 'crit' ||
          last.type === 'guard_counter' ||
          last.type === 'ultimate' ||
          last.type === 'shield_hit' ||
          last.type === 'shield_broken' ||
          last.type === 'wave_cleared'),
    );
  const enemyAttacked =
    eventSeq > 0 &&
    Boolean(
      last &&
        (last.type === 'enemy_attack' ||
          last.type === 'enemy_heavy' ||
          last.type === 'enemy_fortify' ||
          last.type === 'enemy_blocked' ||
          last.type === 'dodged'),
    );
  const heroTookHit =
    eventSeq > 0 &&
    Boolean(
      last &&
        (last.type === 'enemy_attack' ||
          last.type === 'enemy_heavy' ||
          last.type === 'enemy_fortify' ||
          last.type === 'enemy_blocked'),
    );
  const partnerComboAttack = heroAttacked && battle.combo >= 2;
  const isUltimate =
    heroAttacked && (last?.type === 'ultimate' || last?.type === 'crit' || last?.type === 'shield_broken' || battle.combo >= 3);
  const isHeavyEnemyHit = eventSeq > 0 && last?.type === 'enemy_heavy';
  const shakeArena = heroAttacked || isHeavyEnemyHit;

  const isDangerIntent =
    !battle.enemyStunned && (battle.enemyIntent.kind === 'heavy_attack' || battle.enemyIntent.kind === 'enrage_strike');

  let moveBannerText = '';
  let moveBannerStyle = 'bg-gradient-to-r from-sky-600 to-indigo-600';

  if (isAdvancing) {
    moveBannerText = `🏃 向右推進！前往第 ${Math.min(totalWaves, currentWaveNo + 1)}/${totalWaves} 波…`;
    moveBannerStyle = 'bg-gradient-to-r from-emerald-500 via-teal-500 to-sky-500';
  } else if (isWaveClear) {
    moveBannerText = `✨ 第 ${currentWaveNo}/${totalWaves} 波突破！向右前進！`;
    moveBannerStyle = 'bg-gradient-to-r from-amber-500 via-yellow-500 to-emerald-500';
  } else if (justEnteredWave) {
    moveBannerText = `⚔️ WAVE ${currentWaveNo}/${totalWaves}！${battle.enemy.name} 出現了！`;
    moveBannerStyle = 'bg-gradient-to-r from-rose-600 via-orange-500 to-amber-500';
  } else if (heroAttacked && last) {
    if (last.enemyDefeated) {
      moveBannerText = '💥 K.O.！下一隻怪獸登場！';
      moveBannerStyle = 'bg-gradient-to-r from-amber-500 via-orange-500 to-rose-500';
    } else if (last.type === 'ultimate') {
      moveBannerText = '⚡ 究極例句奧義！暈眩怪獸！';
      moveBannerStyle = 'bg-gradient-to-r from-fuchsia-600 via-amber-500 to-rose-500';
    } else if (last.type === 'shield_broken') {
      moveBannerText = '💥 護盾粉碎！SHIELD BREAK!';
      moveBannerStyle = 'bg-gradient-to-r from-amber-500 via-orange-500 to-rose-500';
    } else if (last.type === 'guard_counter') {
      moveBannerText = '🛡️ 舉盾反擊！防禦姿態展開！';
      moveBannerStyle = 'bg-gradient-to-r from-sky-600 to-cyan-500';
    } else if (last.type === 'crit' || battle.combo >= 3) {
      moveBannerText = '🔥 會心一擊！CRITICAL!';
      moveBannerStyle = 'bg-gradient-to-r from-amber-500 via-orange-500 to-rose-500';
    } else if (partnerComboAttack) {
      moveBannerText = `🐾 ${partner.name}合體連擊！`;
    } else {
      moveBannerText = '⚔️ 語序斬擊！';
    }
  } else if (eventSeq > 0 && last?.type === 'miss') {
    moveBannerText = '⚠️ 語序失誤！怪獸準備趁隙反擊！';
    moveBannerStyle = 'bg-gradient-to-r from-rose-700 to-red-600';
  } else if (eventSeq > 0 && last?.type === 'enemy_stunned') {
    moveBannerText = '💫 怪獸暈眩中！跳過攻擊回合！';
    moveBannerStyle = 'bg-gradient-to-r from-amber-500 to-yellow-500';
  } else if (enemyAttacked && last) {
    if (last.type === 'dodged') {
      moveBannerText = `💨 ${partner.name}掩護閃避！0 傷害！`;
      moveBannerStyle = 'bg-gradient-to-r from-sky-500 to-teal-500';
    } else if (last.type === 'enemy_blocked') {
      moveBannerText = '🛡️ 完美格擋！傷害大幅減免！';
      moveBannerStyle = 'bg-gradient-to-r from-cyan-600 to-blue-600';
    } else if (last.type === 'enemy_heavy') {
      moveBannerText = `🔥 ${battle.enemy.name} 蓄力重擊！`;
      moveBannerStyle = 'bg-gradient-to-r from-rose-600 via-red-600 to-orange-600';
    } else if (last.type === 'enemy_fortify') {
      moveBannerText = `🛡️ ${battle.enemy.name} 強化護盾並撞擊！`;
      moveBannerStyle = 'bg-gradient-to-r from-indigo-700 to-purple-700';
    } else {
      moveBannerText = `👾 ${battle.enemy.name} 發動反擊！`;
      moveBannerStyle = 'bg-gradient-to-r from-rose-600 to-pink-600';
    }
  }

  const enemyImg = battle.enemy.image || '/images/monsters/slime_new.png';

  return (
    <div
      key={shakeArena ? `arena-shake-${eventSeq}` : 'arena-idle'}
      className={`relative h-[320px] sm:h-[360px] rounded-3xl border-2 border-slate-800 overflow-hidden select-none shadow-lg ${
        shakeArena ? 'sh-arena-shake' : ''
      }`}
      style={{ background: WORLD_BG[worldKey] }}
    >
      {/* 依主題世界變化的遠景裝飾（向右推進時產生視差捲動） */}
      <div className={`absolute inset-0 pointer-events-none ${isAdvancing ? 'sh-bg-scroll' : ''}`}>
        {worldKey === 'forest' && (
          <>
            <div className="absolute top-20 left-12 w-20 h-6 rounded-full bg-white/35 blur-[1px]" />
            <div className="absolute bottom-[30%] left-8 text-3xl opacity-45">🌲</div>
            <div className="absolute bottom-[30%] right-1/3 text-2xl opacity-40">🌳</div>
            <div className="absolute bottom-[30%] right-12 text-3xl opacity-40">🌲</div>
          </>
        )}
        {worldKey === 'volcano' && (
          <>
            <div className="absolute top-16 left-1/2 -translate-x-1/2 w-28 h-28 rounded-full bg-amber-400/25 blur-xl" />
            <div className="absolute bottom-[30%] left-10 text-3xl opacity-45">🌋</div>
            <div className="absolute bottom-[32%] right-28 text-xl opacity-60 animate-pulse">🔥</div>
          </>
        )}
        {worldKey === 'sky' && (
          <>
            <div className="absolute top-16 left-1/4 w-24 h-7 rounded-full bg-white/45 blur-[1px]" />
            <div className="absolute top-24 right-1/4 text-xl opacity-65 animate-pulse">⚡</div>
            <div className="absolute bottom-[30%] left-10 text-3xl opacity-40">☁️</div>
          </>
        )}
        {worldKey === 'abyss' && (
          <>
            <div className="absolute top-14 left-1/2 -translate-x-1/2 w-24 h-24 rounded-full bg-amber-200/20 blur-md" />
            <div className="absolute bottom-[30%] left-8 text-3xl opacity-40">🏰</div>
            <div className="absolute top-24 right-1/4 text-xl opacity-55 animate-pulse">🌌</div>
          </>
        )}
      </div>

      {/* 必殺技／受擊全場閃光 */}
      {isUltimate && (
        <div
          key={`uflash-${eventSeq}`}
          className="sh-ultimate-flash absolute inset-0 bg-amber-300/40 pointer-events-none z-20"
        />
      )}
      {(isHeavyEnemyHit || last?.type === 'enemy_attack') && (
        <div
          key={`mflash-${eventSeq}`}
          className="sh-ultimate-flash absolute inset-0 bg-rose-600/35 pointer-events-none z-20"
        />
      )}

      {/* 舞台地板格線（推進時高速向左捲動） */}
      <div
        className={`absolute bottom-0 inset-x-0 h-[30%] opacity-25 pointer-events-none ${
          isAdvancing ? 'sh-ground-scroll' : ''
        }`}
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
              <span className={`shrink-0 ${heroHpPct <= 35 ? 'text-rose-300 animate-pulse' : ''}`}>
                {battle.heroHp}/{battle.heroMaxHp}
              </span>
            </div>
            <div className="h-3.5 sm:h-4 bg-red-950/90 border-2 border-white/85 sh-skew-left overflow-hidden shadow">
              <div
                className={`h-full transition-all duration-300 ${
                  heroHpPct <= 35
                    ? 'bg-gradient-to-r from-rose-500 to-amber-400'
                    : 'bg-gradient-to-r from-emerald-400 to-lime-300'
                }`}
                style={{ width: `${heroHpPct}%` }}
              />
            </div>
            <div className="text-[10px] sm:text-xs font-bold text-amber-100 drop-shadow mt-1 truncate">
              ATK {battle.heroAtk}・DEF {battle.heroDef}・{partner.name} Lv.{partnerLevel}
            </div>
          </div>
        </div>

        {/* 中央回合指示 / 波次進度 / VS 徽章 */}
        <div className="shrink-0 flex flex-col items-center px-1">
          <span
            className={`px-2 py-0.5 rounded-full font-black text-[10px] shadow border ${
              battle.turnPhase === 'enemy'
                ? 'bg-rose-600 text-white border-rose-200 animate-pulse'
                : isAdvancing
                  ? 'bg-sky-500 text-white border-sky-200 animate-pulse'
                  : isWaveClear
                    ? 'bg-amber-400 text-slate-950 border-white'
                    : 'bg-emerald-500 text-white border-emerald-200'
            }`}
          >
            {battle.turnPhase === 'enemy'
              ? '👾 怪獸回合'
              : isAdvancing
                ? '🏃 前進中'
                : isWaveClear
                  ? '➡️ 準備推進'
                  : `⚔️ T${battle.turnNumber} 我方`}
          </span>
          <span className="text-sm sm:text-base font-black text-white drop-shadow leading-tight mt-0.5">VS</span>
          <span className="px-1.5 py-0.2 rounded bg-amber-400 text-slate-950 font-black text-[10px] shadow">
            WAVE {currentWaveNo}/{totalWaves}
          </span>
          {totalWaves > 1 && (
            <div className="flex items-center gap-1 mt-0.5" aria-label={`波次進度 ${currentWaveNo} / ${totalWaves}`}>
              {battle.waves.map((_, wi) => (
                <span
                  key={`wave-dot-${wi}`}
                  className={`w-2 h-2 rounded-full border border-white/80 ${
                    wi < battle.currentWaveIndex
                      ? 'bg-emerald-400'
                      : wi === battle.currentWaveIndex
                        ? 'bg-amber-300 scale-110'
                        : 'bg-slate-800/70'
                  }`}
                />
              ))}
            </div>
          )}
        </div>

        {/* 右側怪獸小隊 HUD */}
        <div className="flex-1 flex items-center gap-1.5 sm:gap-2 flex-row-reverse min-w-0">
          <div className="w-10 h-10 sm:w-12 sm:h-12 shrink-0 rounded-xl border-2 border-rose-400 bg-purple-950/90 overflow-hidden flex items-center justify-center shadow">
            <img src={enemyImg} alt={battle.enemy.name} className="w-9 h-9 sm:w-10 sm:h-10 object-contain" />
          </div>
          <div className="flex-1 min-w-0 text-right">
            <div className="flex items-center justify-between gap-1 flex-row-reverse text-[11px] sm:text-xs font-black text-white drop-shadow mb-0.5">
              <span className="truncate">
                {battle.enemy.enraged ? '💢 ' : ''}
                {battle.enemy.name} Lv.{battle.enemy.level ?? 1}
              </span>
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

      {/* 招式／回合戰報斜切字卡 */}
      {moveBannerText && (
        <div
          key={`banner-${eventSeq}`}
          className={`sh-slash-banner absolute top-[88px] left-1/2 z-30 px-4 py-1 rounded-xl border-2 border-white text-white font-black text-xs sm:text-sm tracking-wider shadow-xl pointer-events-none whitespace-nowrap ${moveBannerStyle}`}
        >
          {moveBannerText}
        </div>
      )}

      {/* 角色對峙區 */}
      <div className="absolute inset-x-0 bottom-11 flex items-end justify-between px-4 sm:px-12 z-10">
        {/* 左側我方：穿戴裝備的主角紙娃娃 + 怪獸夥伴 */}
        <div
          key={`hero-${isAdvancing ? 'run' : eventSeq}`}
          className={`relative flex items-end ${
            isAdvancing
              ? 'sh-hero-run-right'
              : heroAttacked
                ? 'sh-hero-dash'
                : heroTookHit
                  ? 'sh-hit-shake'
                  : 'sh-idle-float'
          }`}
        >
          {/* 防禦姿態防護罩光環 */}
          {battle.heroGuarding && (
            <div className="absolute -inset-2.5 rounded-full border-2 border-cyan-300 bg-cyan-400/20 animate-pulse pointer-events-none z-20" />
          )}
          <div className="relative flex flex-col items-center">
            {battle.heroGuarding && (
              <span className="mb-0.5 px-2 py-0.5 rounded-full bg-cyan-600 text-white text-[10px] font-black shadow">
                🛡️ 防禦中 -60%
              </span>
            )}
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

          {/* 我方受擊／格擋／閃避／回血浮動數字 */}
          {eventSeq > 0 && (heroTookHit || last?.type === 'dodged' || last?.type === 'heal') && last && (
            <div
              key={`hdmg-${eventSeq}`}
              className={`sh-float-dmg absolute -top-6 left-1/2 font-black text-base sm:text-lg whitespace-nowrap drop-shadow pointer-events-none z-30 ${
                last.type === 'heal'
                  ? 'text-emerald-300'
                  : last.type === 'dodged'
                    ? 'text-sky-300'
                    : last.type === 'enemy_blocked'
                      ? 'text-cyan-200'
                      : 'text-rose-400'
              }`}
            >
              {last.type === 'heal'
                ? `+${last.healedHp} HP`
                : last.type === 'dodged'
                  ? '💨 閃避成功！'
                  : last.type === 'enemy_blocked'
                    ? `🛡️ 格擋 -${last.damageTaken}`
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
              {last?.type === 'ultimate' ? '⚡' : WEAPON_PROJECTILE[weaponId]}
            </div>
            <div
              key={`spark-${eventSeq}`}
              className="sh-spark-pop absolute left-1/2 bottom-16 text-4xl sm:text-5xl pointer-events-none z-20"
            >
              {last?.type === 'ultimate' ? '🌟' : isUltimate ? '🔥' : '💥'}
            </div>
          </>
        )}

        {/* 右側敵方：多怪獸小隊並排站位（波間清除／推進時顯示前進路標） */}
        <div className="relative flex items-end justify-end">
          {isWaveClear || isAdvancing ? (
            <div className="flex flex-col items-center justify-center px-4 py-3 rounded-2xl bg-slate-900/55 border-2 border-amber-300/80 text-amber-200 font-black text-xs sm:text-sm shadow-lg animate-pulse">
              <span className="text-2xl sm:text-3xl mb-1">{isAdvancing ? '💨' : '➡️'}</span>
              <span>{isAdvancing ? '深入下一區…' : '前方有下一波怪獸！'}</span>
            </div>
          ) : (
            battle.enemies.map((unit, idx) => {
              const isTarget = idx === battle.activeEnemyIndex;
              const isDead = unit.hp <= 0;
              const img = unit.image || '/images/monsters/slime_new.png';

              return (
                <div
                  key={`unit-${battle.currentWaveIndex}-${idx}-${isTarget ? eventSeq : 'wait'}`}
                  className={`relative flex flex-col items-center transition-all duration-300 ${
                    idx > 0 ? '-ml-4 sm:-ml-3' : ''
                  } ${
                    isDead
                      ? 'opacity-20 scale-75 grayscale'
                      : isTarget
                        ? `z-20 ${
                            justEnteredWave
                              ? 'sh-enemy-enter-right'
                              : enemyAttacked
                                ? 'sh-enemy-lunge'
                                : heroAttacked
                                  ? 'sh-hit-shake'
                                  : 'sh-idle-float'
                          }`
                        : 'z-10 opacity-85 scale-90 sh-idle-float'
                  }`}
                >
                {/* 當前目標怪獸頭上顯示下回合意圖預告氣泡 */}
                {isTarget && !isDead && (
                  <div
                    className={`mb-1 px-2 py-0.5 rounded-full text-[10px] sm:text-[11px] font-black whitespace-nowrap shadow-md border ${
                      battle.enemyStunned
                        ? 'bg-amber-300 text-slate-900 border-white'
                        : isDangerIntent
                          ? 'bg-rose-600 text-white border-amber-300 sh-danger-pulse'
                          : battle.enemyIntent.kind === 'fortify'
                            ? 'bg-indigo-600 text-white border-indigo-200'
                            : 'bg-slate-900/90 text-amber-200 border-amber-300/70'
                    }`}
                  >
                    {battle.enemyStunned ? '💫 暈眩（無法行動）' : battle.enemyIntent.label}
                  </div>
                )}

                {isTarget && unit.enraged && !isDead && (
                  <div className="absolute -inset-2 rounded-full border-2 border-rose-500/90 bg-rose-600/20 animate-pulse pointer-events-none" />
                )}
                {isTarget && unit.shield > 0 && !isDead && (
                  <div className="absolute -inset-2 rounded-full border-2 border-indigo-300/80 bg-indigo-500/20 animate-pulse pointer-events-none" />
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
                    className={`sh-float-dmg absolute -top-4 left-1/2 font-black text-base sm:text-lg whitespace-nowrap drop-shadow pointer-events-none z-30 ${
                      last.type === 'ultimate'
                        ? 'text-fuchsia-200'
                        : last.type === 'crit'
                          ? 'text-amber-300'
                          : last.type === 'shield_hit' || last.type === 'shield_broken'
                            ? 'text-sky-300'
                            : 'text-white'
                    }`}
                  >
                    {last.type === 'ultimate' && `⚡ 奧義 -${last.damageDealt}`}
                    {last.type === 'shield_broken' && '💥 破盾！'}
                    {last.type === 'shield_hit' && '🛡️ -1 護盾'}
                    {last.type === 'crit' && `⚡ CRIT -${last.damageDealt}`}
                    {last.type === 'guard_counter' && `🛡️ 反擊 -${last.damageDealt}`}
                    {last.type === 'hit' && `⚔️ -${last.damageDealt}`}
                  </div>
                )}

                  {isTarget && eventSeq > 0 && last?.type === 'enemy_stunned' && (
                    <div
                      key={`estun-${eventSeq}`}
                      className="sh-float-dmg absolute -top-4 left-1/2 font-black text-base text-amber-300 whitespace-nowrap drop-shadow pointer-events-none z-30"
                    >
                      💫 暈眩跳過！
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* 底部 Combo 氣條、必殺 SP 氣條與音效開關 */}
      <div className="absolute bottom-2 inset-x-3 z-20 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 sm:gap-3 flex-wrap">
          <div className="flex items-center gap-1.5 w-32 sm:w-40">
            <span className="px-1.5 py-0.5 rounded bg-sky-500 text-white font-black text-[10px]">COMBO</span>
            <div className="flex-1 h-2.5 bg-slate-950/85 border border-white/60 rounded overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-amber-400 to-orange-500 transition-all duration-300"
                style={{ width: `${comboPct}%` }}
              />
            </div>
            <span className="text-[11px] font-black text-amber-300">×{battle.combo}</span>
          </div>

          <div className="flex items-center gap-1.5 w-36 sm:w-44">
            <span
              className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded font-black text-[10px] ${
                spPct >= 100 ? 'bg-fuchsia-500 text-white animate-pulse' : 'bg-indigo-600 text-white'
              }`}
            >
              <Zap size={10} /> 奧義
            </span>
            <div className="flex-1 h-2.5 bg-slate-950/85 border border-white/60 rounded overflow-hidden">
              <div
                className={`h-full transition-all duration-300 ${
                  spPct >= 100
                    ? 'bg-gradient-to-r from-fuchsia-400 via-amber-300 to-yellow-200'
                    : 'bg-gradient-to-r from-indigo-400 to-fuchsia-500'
                }`}
                style={{ width: `${spPct}%` }}
              />
            </div>
            <span className="text-[11px] font-black text-fuchsia-200">{spPct >= 100 ? 'MAX!' : `${spPct}%`}</span>
          </div>
        </div>

        <button
          type="button"
          onClick={onToggleMute}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-900/80 border border-white/30 text-white text-xs font-bold hover:bg-slate-800 cursor-pointer shrink-0"
          aria-label={muted ? '開啟音效' : '靜音'}
        >
          {muted ? <VolumeX size={14} /> : <Volume2 size={14} />}
          {muted ? '靜音' : '音效開'}
        </button>
      </div>
    </div>
  );
};
