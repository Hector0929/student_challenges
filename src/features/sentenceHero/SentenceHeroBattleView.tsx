import React, { useEffect, useMemo, useState } from 'react';
import { Volume2, Sparkles, Heart, RotateCcw, ArrowLeft, ArrowRight, Shield, Zap, Swords } from 'lucide-react';
import { speak } from '../englishHarbour/speech';
import { MAX_HERO_SP } from './battleEngine';
import { SentenceHeroArena } from './SentenceHeroArena';
import type { MonsterAppearance } from './monsterRoster';
import type { AccessoryId, ArmorId, BattleAction, BattleState, WeaponId } from './types';

interface SentenceHeroBattleViewProps {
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
  onSubmitAnswer: (answer: string | string[], action: BattleAction) => void;
  onUseHint: () => void;
  onUsePotion: (kind: 'small_potion' | 'large_potion') => void;
  onAdvanceWave: () => void;
  onExit: () => void;
}

export const SentenceHeroBattleView: React.FC<SentenceHeroBattleViewProps> = ({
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
  onSubmitAnswer,
  onUseHint,
  onUsePotion,
  onAdvanceWave,
  onExit,
}) => {
  const question = battle.questions[battle.currentQuestionIndex];
  const [userTileIndices, setUserTileIndices] = useState<number[]>([]);

  const isPlayerTurn = battle.turnPhase === 'player';
  const isEnemyTurn = battle.turnPhase === 'enemy';
  const isWaveClear = battle.turnPhase === 'wave_clear';
  const isAdvancing = battle.turnPhase === 'advancing';
  const canUltimate = battle.heroSp >= MAX_HERO_SP;
  const lowHp = battle.heroHp / battle.heroMaxHp <= 0.45;
  const isDangerIntent =
    !battle.enemyStunned && (battle.enemyIntent.kind === 'heavy_attack' || battle.enemyIntent.kind === 'enrage_strike');
  const nextWavePreview = battle.waves[battle.currentWaveIndex + 1]?.[0];

  // 僅在玩家正式答題回合播放英文發音，避免在怪獸回合或向右推進轉場時搶話
  useEffect(() => {
    if (isPlayerTurn && question?.speechText) {
      speak(question.speechText);
    }
  }, [isPlayerTurn, question?.id, question?.speechText]);

  const revealedTileIndices = useMemo(() => {
    if (!question || !Array.isArray(question.answer) || !question.tiles || battle.revealedTileCount <= 0) {
      return [];
    }
    const used = new Set<number>();
    const indices: number[] = [];
    for (let i = 0; i < battle.revealedTileCount; i++) {
      const targetWord = question.answer[i];
      const idx = question.tiles.findIndex((t, ti) => t === targetWord && !used.has(ti));
      if (idx >= 0) {
        used.add(idx);
        indices.push(idx);
      }
    }
    return indices;
  }, [battle.revealedTileCount, question]);

  const selectedTileIndices = useMemo(() => {
    const merged = [...revealedTileIndices];
    for (const idx of userTileIndices) {
      if (!merged.includes(idx)) merged.push(idx);
    }
    return merged;
  }, [revealedTileIndices, userTileIndices]);

  if (!question) return null;

  const expectedCount = Array.isArray(question.answer) ? question.answer.length : 0;
  const readyToAct = !isEnemyTurn && selectedTileIndices.length === expectedCount;

  const handleToggleTile = (tileIdx: number) => {
    if (isEnemyTurn || revealedTileIndices.includes(tileIdx)) return;
    if (userTileIndices.includes(tileIdx)) {
      setUserTileIndices((prev) => prev.filter((i) => i !== tileIdx));
    } else {
      if (expectedCount > 0 && selectedTileIndices.length >= expectedCount) return;
      const word = question.tiles?.[tileIdx];
      if (word) speak(word);
      setUserTileIndices((prev) => [...prev, tileIdx]);
    }
  };

  const handleSubmitAction = (action: BattleAction) => {
    if (!question.tiles || isEnemyTurn) return;
    const words = selectedTileIndices.map((idx) => question.tiles![idx]);
    onSubmitAnswer(words, action);
  };

  const last = battle.lastEvent;

  return (
    <div className="max-w-3xl mx-auto p-3 sm:p-5 space-y-3">
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onExit}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border-2 border-slate-200 bg-white text-xs sm:text-sm font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
        >
          <ArrowLeft size={15} /> 撤退回營地
        </button>
        <span className="text-xs font-bold text-slate-500">
          已選擇 {selectedTileIndices.length} / {expectedCount}
          {question.tiles && question.tiles.length > expectedCount ? `（含 ${question.tiles.length - expectedCount} 干擾詞）` : ''}
        </span>
      </div>

      {/* KOF 街機對戰舞台 */}
      <SentenceHeroArena
        battle={battle}
        eventSeq={eventSeq}
        heroName={heroName}
        heroLevel={heroLevel}
        weaponId={weaponId}
        armorId={armorId}
        accessoryId={accessoryId}
        avatarProfile={avatarProfile}
        partner={partner}
        partnerLevel={partnerLevel}
        muted={muted}
        onToggleMute={onToggleMute}
      />

      {/* 下方操作台：波間整備／推進中／聽音排句戰術操作 */}
      {isWaveClear ? (
        <div className="rounded-3xl border-2 border-amber-300 bg-gradient-to-br from-amber-50 to-emerald-50 p-5 shadow-sm space-y-4 text-center">
          <div className="space-y-1">
            <h3 className="font-heading text-lg sm:text-xl font-black text-slate-900">
              ✨ 第 {battle.currentWaveIndex + 1} / {battle.waves.length} 波怪獸全數擊退！
            </h3>
            <p className="text-xs sm:text-sm font-bold text-slate-600">
              HP {battle.heroHp}/{battle.heroMaxHp} ・ 奧義氣條 {battle.heroSp}% ・ 連擊 ×{battle.combo}
              {nextWavePreview
                ? ` ｜ 前方偵測：${nextWavePreview.name} Lv.${nextWavePreview.level ?? 1}`
                : ''}
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              disabled={battle.smallPotionsRemaining <= 0 || battle.heroHp >= battle.heroMaxHp}
              onClick={() => onUsePotion('small_potion')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border-2 font-bold text-xs sm:text-sm cursor-pointer disabled:cursor-not-allowed disabled:opacity-40 ${
                lowHp && battle.smallPotionsRemaining > 0
                  ? 'border-rose-400 bg-rose-50 text-rose-700 ring-2 ring-rose-300 animate-pulse'
                  : 'border-emerald-300 bg-white hover:bg-emerald-50 text-emerald-800'
              }`}
            >
              <Heart size={15} /> 小紅藥水 +30% ({battle.smallPotionsRemaining})
            </button>
            <button
              type="button"
              disabled={battle.largePotionsRemaining <= 0 || battle.heroHp >= battle.heroMaxHp}
              onClick={() => onUsePotion('large_potion')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border-2 font-bold text-xs sm:text-sm cursor-pointer disabled:cursor-not-allowed disabled:opacity-40 ${
                lowHp && battle.largePotionsRemaining > 0
                  ? 'border-rose-400 bg-rose-50 text-rose-700 ring-2 ring-rose-300 animate-pulse'
                  : 'border-teal-300 bg-white hover:bg-teal-50 text-teal-800'
              }`}
            >
              <Heart size={15} /> 大治癒 +60% ({battle.largePotionsRemaining})
            </button>
          </div>

          <button
            type="button"
            onClick={onAdvanceWave}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-8 py-3 rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white font-black text-sm sm:text-base shadow-md cursor-pointer"
          >
            向右前進！迎戰第 {battle.currentWaveIndex + 2} / {battle.waves.length} 波 <ArrowRight size={18} />
          </button>
        </div>
      ) : isAdvancing ? (
        <div className="rounded-3xl border-2 border-sky-200 bg-sky-50 p-6 text-center shadow-sm space-y-2">
          <p className="text-base sm:text-lg font-black text-sky-900 animate-pulse">
            🏃 勇者與 {partner.name} 正在向右奔跑推進中…
          </p>
          <p className="text-xs font-bold text-sky-700">
            準備遭遇第 {battle.currentWaveIndex + 2} / {battle.waves.length} 波怪獸！
          </p>
        </div>
      ) : (
        <div className="rounded-3xl border-2 border-slate-200 bg-white p-4 sm:p-5 shadow-sm space-y-3">
        {/* 戰術情報提示條 */}
        {isEnemyTurn ? (
          <div className="px-3.5 py-2 rounded-2xl bg-rose-50 border-2 border-rose-300 text-rose-800 text-xs sm:text-sm font-bold animate-pulse">
            👾 怪獸回合！{battle.enemy.name} 正在發動行動…
          </div>
        ) : isDangerIntent ? (
          <div className="px-3.5 py-2 rounded-2xl bg-amber-50 border-2 border-rose-300 text-rose-800 text-xs sm:text-sm font-bold">
            ⚠️ 警告：{battle.enemy.name} 本回合準備「{battle.enemyIntent.label}」！建議使用「🛡️ 防禦反擊」減傷 60%
            {canUltimate ? '，或直接發動「⚡ 究極奧義」暈眩打斷！' : '！'}
          </div>
        ) : null}

        {/* 上一次事件戰報 */}
        {!isEnemyTurn && last?.type === 'enemy_heavy' && (
          <div className="px-3.5 py-2 rounded-2xl bg-rose-50 border-2 border-rose-200 text-rose-800 text-xs sm:text-sm font-bold">
            🔥 遭到怪獸重擊，受到 {last.damageTaken} 點傷害！{lowHp ? '血量偏低，記得喝藥水！' : ''}
          </div>
        )}
        {!isEnemyTurn && last?.type === 'enemy_attack' && (
          <div className="px-3.5 py-2 rounded-2xl bg-orange-50 border-2 border-orange-200 text-orange-900 text-xs sm:text-sm font-bold">
            💢 怪獸反擊造成 {last.damageTaken} 點傷害！
            {battle.wrongCount > 0 && battle.combo === 0 ? (
              <>
                {' '}
                正確順序：<span className="underline">{question.speechText}</span>
              </>
            ) : null}
          </div>
        )}
        {!isEnemyTurn && last?.type === 'enemy_fortify' && (
          <div className="px-3.5 py-2 rounded-2xl bg-indigo-50 border-2 border-indigo-200 text-indigo-900 text-xs sm:text-sm font-bold">
            🛡️ 怪獸強化了護盾並撞擊造成 {last.damageTaken} 點傷害！
          </div>
        )}
        {!isEnemyTurn && last?.type === 'enemy_blocked' && (
          <div className="px-3.5 py-2 rounded-2xl bg-cyan-50 border-2 border-cyan-200 text-cyan-900 text-xs sm:text-sm font-bold">
            🛡️ 防禦姿態生效！格擋 60% 傷害，僅受到 {last.damageTaken} 點傷害！
          </div>
        )}
        {!isEnemyTurn && last?.type === 'enemy_stunned' && (
          <div className="px-3.5 py-2 rounded-2xl bg-amber-50 border-2 border-amber-300 text-amber-900 text-xs sm:text-sm font-bold">
            💫 怪獸被奧義震暈，這回合無法反擊！趁現在全力輸出！
          </div>
        )}
        {!isEnemyTurn && last?.type === 'dodged' && (
          <div className="px-3.5 py-2 rounded-2xl bg-sky-50 border-2 border-sky-200 text-sky-800 text-xs sm:text-sm font-bold">
            💨 {partner.name} 發動閃避掩護！0 傷害！
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={isEnemyTurn}
              onClick={() => speak(question.speechText)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl bg-sky-500 hover:bg-sky-600 disabled:opacity-50 text-white font-bold text-xs sm:text-sm shadow-sm cursor-pointer disabled:cursor-not-allowed"
              aria-label="播放英文發音"
            >
              <Volume2 size={16} /> 再聽一次發音
            </button>
            <button
              type="button"
              disabled={isEnemyTurn}
              onClick={() => setUserTileIndices([])}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border-2 border-slate-200 text-slate-600 text-xs sm:text-sm font-bold hover:bg-slate-50 disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
            >
              <RotateCcw size={14} /> 重排
            </button>
          </div>

          {/* RPG 三大戰術指令按鈕 */}
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              disabled={!readyToAct}
              onClick={() => handleSubmitAction('attack')}
              className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 text-white font-bold text-xs sm:text-sm cursor-pointer disabled:cursor-not-allowed shadow-sm"
            >
              <Swords size={15} /> 猛攻
            </button>

            <button
              type="button"
              disabled={!readyToAct}
              onClick={() => handleSubmitAction('guard')}
              className={`inline-flex items-center gap-1 px-3.5 py-2 rounded-xl font-bold text-xs sm:text-sm cursor-pointer disabled:cursor-not-allowed shadow-sm transition-all ${
                !readyToAct
                  ? 'bg-slate-300 text-white'
                  : isDangerIntent
                    ? 'bg-cyan-600 hover:bg-cyan-700 text-white ring-2 ring-amber-300 animate-pulse'
                    : 'bg-sky-600 hover:bg-sky-700 text-white'
              }`}
              title="答對時反擊 60% 傷害，並減少本回合怪獸傷害 60%"
            >
              <Shield size={15} /> 防禦反擊
            </button>

            <button
              type="button"
              disabled={!readyToAct || !canUltimate}
              onClick={() => handleSubmitAction('ultimate')}
              className={`inline-flex items-center gap-1 px-3.5 py-2 rounded-xl font-bold text-xs sm:text-sm cursor-pointer disabled:cursor-not-allowed shadow-sm transition-all ${
                readyToAct && canUltimate
                  ? 'bg-gradient-to-r from-fuchsia-600 via-amber-500 to-rose-500 hover:brightness-110 text-white ring-2 ring-amber-200 animate-pulse'
                  : 'bg-slate-200 text-slate-400'
              }`}
              title="奧義氣條集滿 100% 時可發動：1.85x 傷害、破 2 層盾並暈眩怪獸 1 回合"
            >
              <Zap size={15} /> {canUltimate ? '究極奧義！' : `奧義 ${battle.heroSp}%`}
            </button>
          </div>
        </div>

        {question.tiles && (
          <div className="space-y-2.5">
            <div className="min-h-[52px] p-2.5 rounded-2xl border-2 border-dashed border-amber-300 bg-amber-50/40 flex flex-wrap gap-1.5 items-center">
              {selectedTileIndices.map((tileIdx) => (
                <button
                  key={`sel-${tileIdx}`}
                  type="button"
                  disabled={isEnemyTurn}
                  onClick={() => handleToggleTile(tileIdx)}
                  className="px-3 py-1.5 rounded-xl bg-amber-500 text-white font-bold text-sm shadow-sm cursor-pointer disabled:opacity-60"
                >
                  {question.tiles![tileIdx]}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap gap-2">
              {question.tiles.map((word, idx) => {
                const used = selectedTileIndices.includes(idx);
                return (
                  <button
                    key={`tile-${idx}-${word}`}
                    type="button"
                    disabled={used || isEnemyTurn}
                    onClick={() => handleToggleTile(idx)}
                    className={`px-3.5 py-2 rounded-xl border-2 font-bold text-sm cursor-pointer transition-all ${
                      used || isEnemyTurn
                        ? 'bg-slate-100 border-slate-200 text-slate-300 cursor-not-allowed'
                        : 'bg-white hover:bg-sky-50 border-slate-300 text-slate-800'
                    }`}
                  >
                    {word}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* 主動技能與背包藥水列（低血量時藥水會閃爍提醒） */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
          <span className="text-[11px] font-bold text-slate-400">
            💡 喝藥水與提示卷軸不消耗回合
          </span>
          <div className="flex flex-wrap gap-2 justify-end">
            <button
              type="button"
              disabled={isEnemyTurn || battle.hintsRemaining <= 0}
              onClick={onUseHint}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border-2 border-violet-200 bg-violet-50 hover:bg-violet-100 disabled:opacity-40 text-violet-800 font-bold text-xs cursor-pointer disabled:cursor-not-allowed"
            >
              <Sparkles size={14} /> 提示卷軸 ({battle.hintsRemaining})
            </button>
            <button
              type="button"
              disabled={isEnemyTurn || battle.smallPotionsRemaining <= 0 || battle.heroHp >= battle.heroMaxHp}
              onClick={() => onUsePotion('small_potion')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border-2 font-bold text-xs cursor-pointer disabled:cursor-not-allowed disabled:opacity-40 ${
                lowHp && battle.smallPotionsRemaining > 0 && !isEnemyTurn
                  ? 'border-rose-400 bg-rose-50 text-rose-700 ring-2 ring-rose-300 animate-pulse'
                  : 'border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800'
              }`}
            >
              <Heart size={14} /> 小紅藥水 +30% ({battle.smallPotionsRemaining})
            </button>
            <button
              type="button"
              disabled={isEnemyTurn || battle.largePotionsRemaining <= 0 || battle.heroHp >= battle.heroMaxHp}
              onClick={() => onUsePotion('large_potion')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border-2 font-bold text-xs cursor-pointer disabled:cursor-not-allowed disabled:opacity-40 ${
                lowHp && battle.largePotionsRemaining > 0 && !isEnemyTurn
                  ? 'border-rose-400 bg-rose-50 text-rose-700 ring-2 ring-rose-300 animate-pulse'
                  : 'border-teal-200 bg-teal-50 hover:bg-teal-100 text-teal-800'
              }`}
            >
              <Heart size={14} /> 大治癒 +60% ({battle.largePotionsRemaining})
            </button>
          </div>
        </div>
        </div>
      )}
    </div>
  );
};
