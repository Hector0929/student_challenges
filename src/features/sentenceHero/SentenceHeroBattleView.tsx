import React, { useMemo, useState } from 'react';
import { Volume2, Shield, Sparkles, Heart, RotateCcw, ArrowLeft } from 'lucide-react';
import { speak } from '../englishHarbour/speech';
import type { BattleState } from './types';

interface SentenceHeroBattleViewProps {
  battle: BattleState;
  onSubmitAnswer: (answer: string | string[]) => void;
  onUseHint: () => void;
  onUseHeal: () => void;
  onExit: () => void;
}

const KIND_BADGE: Record<string, string> = {
  vocab_choice: '生字 4 選 1（1.0×）',
  cloze: '克漏字填空（1.2×）',
  scramble: '例句積木重組（1.5×）',
  listen_zh: '聽英選中（1.0×）',
};

export const SentenceHeroBattleView: React.FC<SentenceHeroBattleViewProps> = ({
  battle,
  onSubmitAnswer,
  onUseHint,
  onUseHeal,
  onExit,
}) => {
  const question = battle.questions[battle.currentQuestionIndex];
  const [userTileIndices, setUserTileIndices] = useState<number[]>([]);

  // 提示卷軸揭示的前 N 個單字位置（直接於 render 推導，避免 effect 内同步 setState）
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

  const heroHpPct = Math.round((battle.heroHp / battle.heroMaxHp) * 100);
  const enemyHpPct = Math.round((battle.enemy.hp / battle.enemy.maxHp) * 100);

  const handleToggleTile = (tileIdx: number) => {
    if (revealedTileIndices.includes(tileIdx)) return;
    if (userTileIndices.includes(tileIdx)) {
      setUserTileIndices((prev) => prev.filter((i) => i !== tileIdx));
    } else {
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
    <div className="max-w-3xl mx-auto p-4 sm:p-6 space-y-4">
      {/* 頂部導覽與連擊 */}
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onExit}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border-2 border-slate-200 bg-white text-sm font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
        >
          <ArrowLeft size={16} /> 撤退回營地
        </button>
        <div className="flex items-center gap-2">
          {battle.combo > 0 && (
            <span className="px-3 py-1 rounded-full bg-amber-100 border-2 border-amber-300 text-amber-800 text-xs font-bold">
              🔥 {battle.combo} 連擊
            </span>
          )}
          <span className="px-3 py-1 rounded-full bg-sky-100 border-2 border-sky-200 text-sky-800 text-xs font-bold">
            {KIND_BADGE[question.kind] ?? question.kind}
          </span>
        </div>
      </div>

      {/* 勇者 vs 敵人狀態列 */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="rounded-2xl border-2 border-emerald-200 bg-emerald-50/80 p-3.5">
          <div className="flex items-center justify-between text-sm font-bold text-emerald-900 mb-1.5">
            <span>🗡️ 英文勇者 (ATK {battle.heroAtk})</span>
            <span>{battle.heroHp} / {battle.heroMaxHp}</span>
          </div>
          <div className="h-3 rounded-full bg-white border border-emerald-200 overflow-hidden">
            <div
              className="h-full bg-emerald-500 transition-all duration-300"
              style={{ width: `${heroHpPct}%` }}
            />
          </div>
        </div>

        <div className="rounded-2xl border-2 border-rose-200 bg-rose-50/80 p-3.5">
          <div className="flex items-center justify-between text-sm font-bold text-rose-900 mb-1.5">
            <span className="flex items-center gap-1.5">
              👾 {battle.enemy.name}
              {battle.enemy.maxShield > 0 && (
                <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800 text-xs border border-indigo-200">
                  <Shield size={12} /> {battle.enemy.shield}/{battle.enemy.maxShield}
                </span>
              )}
            </span>
            <span>{battle.enemy.hp} / {battle.enemy.maxHp}</span>
          </div>
          <div className="h-3 rounded-full bg-white border border-rose-200 overflow-hidden">
            <div
              className="h-full bg-rose-500 transition-all duration-300"
              style={{ width: `${enemyHpPct}%` }}
            />
          </div>
        </div>
      </div>

      {/* 最近一次戰鬥回饋 */}
      {battle.lastEvent && (
        <div
          role="status"
          className={`rounded-xl px-4 py-2 text-sm font-bold border-2 ${
            battle.lastEvent.type === 'miss'
              ? 'bg-red-50 border-red-200 text-red-700'
              : battle.lastEvent.type === 'heal' || battle.lastEvent.type === 'hint'
                ? 'bg-sky-50 border-sky-200 text-sky-800'
                : 'bg-amber-50 border-amber-200 text-amber-800'
          }`}
        >
          {battle.lastEvent.type === 'crit' && `⚡ 爆擊命中！對敵人造成 ${battle.lastEvent.damageDealt} 點傷害！`}
          {battle.lastEvent.type === 'hit' && `⚔️ 攻擊命中！造成 ${battle.lastEvent.damageDealt} 點傷害！`}
          {battle.lastEvent.type === 'shield_hit' && `🛡️ 擊中護盾！還需連續答對才能破防！`}
          {battle.lastEvent.type === 'shield_broken' && `💥 護盾粉碎！接下來可以直接傷害週魔王！`}
          {battle.lastEvent.type === 'miss' && `💢 答錯了！受到 ${battle.lastEvent.damageTaken} 點反擊傷害，連擊歸零！`}
          {battle.lastEvent.type === 'hint' && `📜 已使用提示卷軸！`}
          {battle.lastEvent.type === 'heal' && `🧪 飲用治癒藥水，恢復了 ${battle.lastEvent.healedHp} 點 HP！`}
        </div>
      )}

      {/* 題目主卡片 */}
      <div className="rounded-3xl border-2 border-slate-200 bg-white p-5 sm:p-6 shadow-sm space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <p className="text-xs font-bold text-slate-400">中文提示</p>
            <p className="text-base font-bold text-slate-700">
              {question.kind === 'listen_zh' ? '點擊右側喇叭聽英文例句' : question.zhHint}
            </p>
            <p className="text-lg sm:text-xl font-bold text-slate-900 pt-1">{question.prompt}</p>
          </div>
          <button
            type="button"
            onClick={() => speak(question.speechText)}
            className="shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-sky-50 hover:bg-sky-100 border-2 border-sky-200 text-sky-700 font-bold text-sm cursor-pointer"
            aria-label="播放英文發音"
          >
            <Volume2 size={18} /> 唸一遍
          </button>
        </div>

        {/* 選擇題模式（vocab_choice / cloze / listen_zh） */}
        {question.options && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
            {question.options.map((opt) => {
              const eliminated = battle.eliminatedOptions.includes(opt);
              return (
                <button
                  key={opt}
                  type="button"
                  disabled={eliminated}
                  onClick={() => onSubmitAnswer(opt)}
                  className={`p-3.5 rounded-2xl border-2 text-left font-bold transition-all cursor-pointer ${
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

        {/* 例句積木重組模式（scramble） */}
        {question.tiles && (
          <div className="space-y-4 pt-2">
            <div className="min-h-[60px] p-3 rounded-2xl border-2 border-dashed border-amber-300 bg-amber-50/40 flex flex-wrap gap-2 items-center">
              {selectedTileIndices.length === 0 ? (
                <span className="text-sm text-slate-400">依序點擊下方單字積木拼出例句…</span>
              ) : (
                selectedTileIndices.map((tileIdx) => (
                  <button
                    key={`sel-${tileIdx}`}
                    type="button"
                    onClick={() => handleToggleTile(tileIdx)}
                    className="px-3 py-1.5 rounded-xl bg-amber-500 text-white font-bold text-sm shadow-sm cursor-pointer"
                  >
                    {question.tiles![tileIdx]}
                  </button>
                ))
              )}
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

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setUserTileIndices([])}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border-2 border-slate-200 text-slate-600 text-sm font-bold hover:bg-slate-50 cursor-pointer"
              >
                <RotateCcw size={15} /> 重排
              </button>
              <button
                type="button"
                disabled={selectedTileIndices.length !== question.tiles.length}
                onClick={handleSubmitScramble}
                className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 text-white font-bold text-sm cursor-pointer disabled:cursor-not-allowed"
              >
                ⚔️ 發動攻擊
              </button>
            </div>
          </div>
        )}
      </div>

      {/* 主動技能列 */}
      <div className="flex flex-wrap gap-3 justify-end">
        <button
          type="button"
          disabled={battle.hintsRemaining <= 0}
          onClick={onUseHint}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border-2 border-violet-200 bg-violet-50 hover:bg-violet-100 disabled:opacity-40 text-violet-800 font-bold text-sm cursor-pointer disabled:cursor-not-allowed"
        >
          <Sparkles size={16} /> 提示卷軸 ({battle.hintsRemaining})
        </button>
        <button
          type="button"
          disabled={battle.potionsRemaining <= 0 || battle.heroHp >= battle.heroMaxHp}
          onClick={onUseHeal}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border-2 border-emerald-200 bg-emerald-50 hover:bg-emerald-100 disabled:opacity-40 text-emerald-800 font-bold text-sm cursor-pointer disabled:cursor-not-allowed"
        >
          <Heart size={16} /> 治癒藥水 +40% ({battle.potionsRemaining})
        </button>
      </div>
    </div>
  );
};
