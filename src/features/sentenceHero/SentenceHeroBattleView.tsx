import React, { useEffect, useMemo, useState } from 'react';
import { Volume2, Sparkles, Heart, RotateCcw, ArrowLeft } from 'lucide-react';
import { speak } from '../englishHarbour/speech';
import { SentenceHeroArena } from './SentenceHeroArena';
import type { MonsterAppearance } from './monsterRoster';
import type { AccessoryId, ArmorId, BattleState, WeaponId } from './types';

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
  onSubmitAnswer: (answer: string | string[]) => void;
  onUseHint: () => void;
  onUsePotion: (kind: 'small_potion' | 'large_potion') => void;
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
  onExit,
}) => {
  const question = battle.questions[battle.currentQuestionIndex];
  const [userTileIndices, setUserTileIndices] = useState<number[]>([]);

  // 切換新題目時自動播放英文發音
  useEffect(() => {
    if (question?.speechText) {
      speak(question.speechText);
    }
  }, [question?.id, question?.speechText]);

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

  const handleToggleTile = (tileIdx: number) => {
    if (revealedTileIndices.includes(tileIdx)) return;
    if (userTileIndices.includes(tileIdx)) {
      setUserTileIndices((prev) => prev.filter((i) => i !== tileIdx));
    } else {
      if (expectedCount > 0 && selectedTileIndices.length >= expectedCount) return;
      const word = question.tiles?.[tileIdx];
      if (word) speak(word);
      setUserTileIndices((prev) => [...prev, tileIdx]);
    }
  };

  const handleSubmitScramble = () => {
    if (!question.tiles) return;
    const words = selectedTileIndices.map((idx) => question.tiles![idx]);
    onSubmitAnswer(words);
  };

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

      {/* 下方聽音排句操作台 */}
      <div className="rounded-3xl border-2 border-slate-200 bg-white p-4 sm:p-5 shadow-sm space-y-3">
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => speak(question.speechText)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-2xl bg-sky-500 hover:bg-sky-600 text-white font-bold text-sm shadow-sm cursor-pointer"
            aria-label="播放英文發音"
          >
            <Volume2 size={18} /> 再聽一次發音
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setUserTileIndices([])}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border-2 border-slate-200 text-slate-600 text-xs sm:text-sm font-bold hover:bg-slate-50 cursor-pointer"
            >
              <RotateCcw size={14} /> 重排
            </button>
            <button
              type="button"
              disabled={selectedTileIndices.length !== expectedCount}
              onClick={handleSubmitScramble}
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 text-white font-bold text-xs sm:text-sm cursor-pointer disabled:cursor-not-allowed"
            >
              ⚔️ 攻擊
            </button>
          </div>
        </div>

        {battle.lastEvent?.type === 'miss' && (
          <div className="px-3.5 py-2 rounded-2xl bg-rose-50 border-2 border-rose-200 text-rose-800 text-xs sm:text-sm font-bold">
            💢 受到 {battle.lastEvent.damageTaken} 點傷害！再聽一次，正確順序：<span className="underline">{question.speechText}</span>
          </div>
        )}
        {battle.lastEvent?.type === 'dodged' && (
          <div className="px-3.5 py-2 rounded-2xl bg-sky-50 border-2 border-sky-200 text-sky-800 text-xs sm:text-sm font-bold">
            💨 夥伴發動閃避！0 傷害！正確順序：<span className="underline">{question.speechText}</span>
          </div>
        )}

        {question.tiles && (
          <div className="space-y-2.5">
            <div className="min-h-[52px] p-2.5 rounded-2xl border-2 border-dashed border-amber-300 bg-amber-50/40 flex flex-wrap gap-1.5 items-center">
              {selectedTileIndices.map((tileIdx) => (
                <button
                  key={`sel-${tileIdx}`}
                  type="button"
                  onClick={() => handleToggleTile(tileIdx)}
                  className="px-3 py-1.5 rounded-xl bg-amber-500 text-white font-bold text-sm shadow-sm cursor-pointer"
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
                    disabled={used}
                    onClick={() => handleToggleTile(idx)}
                    className={`px-3.5 py-2 rounded-xl border-2 font-bold text-sm cursor-pointer transition-all ${
                      used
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

        {/* 主動技能與背包藥水列 */}
        <div className="flex flex-wrap gap-2 justify-end pt-1 border-t border-slate-100">
          <button
            type="button"
            disabled={battle.hintsRemaining <= 0}
            onClick={onUseHint}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border-2 border-violet-200 bg-violet-50 hover:bg-violet-100 disabled:opacity-40 text-violet-800 font-bold text-xs cursor-pointer disabled:cursor-not-allowed"
          >
            <Sparkles size={14} /> 提示卷軸 ({battle.hintsRemaining})
          </button>
          <button
            type="button"
            disabled={battle.smallPotionsRemaining <= 0 || battle.heroHp >= battle.heroMaxHp}
            onClick={() => onUsePotion('small_potion')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border-2 border-emerald-200 bg-emerald-50 hover:bg-emerald-100 disabled:opacity-40 text-emerald-800 font-bold text-xs cursor-pointer disabled:cursor-not-allowed"
          >
            <Heart size={14} /> 小紅藥水 +30% ({battle.smallPotionsRemaining})
          </button>
          <button
            type="button"
            disabled={battle.largePotionsRemaining <= 0 || battle.heroHp >= battle.heroMaxHp}
            onClick={() => onUsePotion('large_potion')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border-2 border-teal-200 bg-teal-50 hover:bg-teal-100 disabled:opacity-40 text-teal-800 font-bold text-xs cursor-pointer disabled:cursor-not-allowed"
          >
            <Heart size={14} /> 大治癒 +60% ({battle.largePotionsRemaining})
          </button>
        </div>
      </div>
    </div>
  );
};
