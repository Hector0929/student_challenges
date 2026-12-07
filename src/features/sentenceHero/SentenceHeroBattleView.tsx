import React, { useMemo, useState } from 'react';
import { Volume2, Sparkles, Heart, RotateCcw, ArrowLeft } from 'lucide-react';
import { speak } from '../englishHarbour/speech';
import { SentenceHeroArena } from './SentenceHeroArena';
import type { MonsterAppearance } from './monsterRoster';
import type { BattleState, WeaponId } from './types';

interface SentenceHeroBattleViewProps {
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
  onSubmitAnswer: (answer: string | string[]) => void;
  onUseHint: () => void;
  onUseHeal: () => void;
  onExit: () => void;
}

const KIND_BADGE: Record<string, string> = {
  vocab_choice: '例句重組',
  cloze: '例句重組',
  scramble: '例句排列組合（1.5×）',
  listen_zh: '例句重組',
};

export const SentenceHeroBattleView: React.FC<SentenceHeroBattleViewProps> = ({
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
  onSubmitAnswer,
  onUseHint,
  onUseHeal,
  onExit,
}) => {
  const question = battle.questions[battle.currentQuestionIndex];
  const [userTileIndices, setUserTileIndices] = useState<number[]>([]);

  // 提示卷軸揭示的前 N 個單字位置（直接於 render 推導）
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
      {/* 頂部返回與題型標籤 */}
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onExit}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border-2 border-slate-200 bg-white text-xs sm:text-sm font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
        >
          <ArrowLeft size={15} /> 撤退回營地
        </button>
        <span className="px-3 py-1 rounded-full bg-sky-100 border-2 border-sky-200 text-sky-800 text-xs font-bold">
          {KIND_BADGE[question.kind] ?? question.kind}
        </span>
      </div>

      {/* KOF 街機對戰舞台 */}
      <SentenceHeroArena
        battle={battle}
        eventSeq={eventSeq}
        heroName={heroName}
        heroLevel={heroLevel}
        weaponId={weaponId}
        avatarProfile={avatarProfile}
        partner={partner}
        enemyAppearance={enemyAppearance}
        muted={muted}
        onToggleMute={onToggleMute}
      />

      {/* 下方精簡答題指令台 */}
      <div className="rounded-3xl border-2 border-slate-200 bg-white p-4 sm:p-5 shadow-sm space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-0.5">
            <p className="text-xs font-bold text-amber-600">
              {question.kind === 'listen_zh' ? '🎧 聽音辨義' : `中文提示：${question.zhHint}`}
            </p>
            <p className="text-base sm:text-lg font-bold text-slate-900">{question.prompt}</p>
          </div>
          <button
            type="button"
            onClick={() => speak(question.speechText)}
            className="shrink-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-sky-50 hover:bg-sky-100 border-2 border-sky-200 text-sky-700 font-bold text-xs sm:text-sm cursor-pointer"
            aria-label="播放英文發音"
          >
            <Volume2 size={16} /> 唸一遍
          </button>
        </div>

        {/* 選擇題模式（vocab_choice / cloze / listen_zh） */}
        {question.options && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
            {question.options.map((opt) => {
              const eliminated = battle.eliminatedOptions.includes(opt);
              return (
                <button
                  key={opt}
                  type="button"
                  disabled={eliminated}
                  onClick={() => onSubmitAnswer(opt)}
                  className={`p-3 rounded-2xl border-2 text-left font-bold text-sm sm:text-base transition-all cursor-pointer ${
                    eliminated
                      ? 'bg-slate-100 border-slate-200 text-slate-400 line-through cursor-not-allowed'
                      : 'bg-amber-50/50 hover:bg-amber-100 border-amber-200 text-slate-800 hover:-translate-y-0.5'
                  }`}
                >
                  {opt}
                </button>
              );
            })}
          </div>
        )}

        {/* 答錯時顯示正確例句提示幫助記憶 */}
        {battle.lastEvent?.type === 'miss' && (
          <div className="px-3.5 py-2 rounded-2xl bg-rose-50 border-2 border-rose-200 text-rose-800 text-xs sm:text-sm font-bold">
            💢 受到反擊！再試一次，正確語序參考：<span className="underline">{question.speechText}</span>
          </div>
        )}

        {/* 例句積木重組模式（scramble） */}
        {question.tiles && (
          <div className="space-y-3 pt-1">
            <div className="flex items-center justify-between text-xs font-bold text-slate-500">
              <span>已選擇：{selectedTileIndices.length} / {expectedCount} 個單字</span>
              {question.tiles.length > expectedCount && (
                <span className="text-amber-700">⚠️ 內含 {question.tiles.length - expectedCount} 個干擾詞</span>
              )}
            </div>
            <div className="min-h-[52px] p-2.5 rounded-2xl border-2 border-dashed border-amber-300 bg-amber-50/40 flex flex-wrap gap-1.5 items-center">
              {selectedTileIndices.length === 0 ? (
                <span className="text-xs sm:text-sm text-slate-400">依序點擊下方單字積木拼出例句…</span>
              ) : (
                selectedTileIndices.map((tileIdx) => (
                  <button
                    key={`sel-${tileIdx}`}
                    type="button"
                    onClick={() => handleToggleTile(tileIdx)}
                    className="px-3 py-1 rounded-xl bg-amber-500 text-white font-bold text-sm shadow-sm cursor-pointer"
                  >
                    {question.tiles![tileIdx]}
                  </button>
                ))
              )}
            </div>

            <div className="flex flex-wrap gap-1.5">
              {question.tiles.map((word, idx) => {
                const used = selectedTileIndices.includes(idx);
                return (
                  <button
                    key={`tile-${idx}-${word}`}
                    type="button"
                    disabled={used}
                    onClick={() => handleToggleTile(idx)}
                    className={`px-3 py-1.5 rounded-xl border-2 font-bold text-sm cursor-pointer transition-all ${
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

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setUserTileIndices([])}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border-2 border-slate-200 text-slate-600 text-xs sm:text-sm font-bold hover:bg-slate-50 cursor-pointer"
              >
                <RotateCcw size={14} /> 重排
              </button>
              <button
                type="button"
                disabled={selectedTileIndices.length !== expectedCount}
                onClick={handleSubmitScramble}
                className="px-4 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 text-white font-bold text-xs sm:text-sm cursor-pointer disabled:cursor-not-allowed"
              >
                ⚔️ 發動攻擊
              </button>
            </div>
          </div>
        )}

        {/* 主動技能列 */}
        <div className="flex flex-wrap gap-2 justify-end pt-1 border-t border-slate-100">
          <button
            type="button"
            disabled={battle.hintsRemaining <= 0}
            onClick={onUseHint}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl border-2 border-violet-200 bg-violet-50 hover:bg-violet-100 disabled:opacity-40 text-violet-800 font-bold text-xs sm:text-sm cursor-pointer disabled:cursor-not-allowed"
          >
            <Sparkles size={15} /> 提示卷軸 ({battle.hintsRemaining})
          </button>
          <button
            type="button"
            disabled={battle.potionsRemaining <= 0 || battle.heroHp >= battle.heroMaxHp}
            onClick={onUseHeal}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl border-2 border-emerald-200 bg-emerald-50 hover:bg-emerald-100 disabled:opacity-40 text-emerald-800 font-bold text-xs sm:text-sm cursor-pointer disabled:cursor-not-allowed"
          >
            <Heart size={15} /> 治癒藥水 +40% ({battle.potionsRemaining})
          </button>
        </div>
      </div>
    </div>
  );
};
