import React, { useMemo, useState } from 'react';
import { Swords, Trophy } from 'lucide-react';
import { useUser } from '../../contexts/UserContext';
import { useCustomSentences } from '../../hooks/useCustomSentences';
import { ProfileAvatar } from '../avatar/ProfileAvatar';
import { unlockSpeech } from '../englishHarbour/speech';
import { playArcadeSfx } from './arcadeSfx';
import { applyHealSkill, applyHintSkill, createBattleState, submitAnswer } from './battleEngine';
import { HERO_PARTNERS, getPartnerById, pickMonsterSquadForStage } from './monsterRoster';
import { NOTEBOOK_SENTENCES } from './notebookSentences';
import { generateStageQuestions } from './questionGenerator';
import { WEAPONS, expToNextLevel } from './rpgMath';
import { getHeroStats } from './saveStore';
import { SentenceHeroBattleView } from './SentenceHeroBattleView';
import { useSentenceHeroSave } from './useSentenceHeroSave';
import type { BattleState, SentenceItem, StageType, WeaponId } from './types';

type DeckSource = 'all' | 'notebook' | 'custom';

const STAGE_META: Array<{
  stage: StageType;
  title: string;
  subtitle: string;
  rewardExp: number;
  badge: string;
  tone: string;
}> = [
  {
    stage: 'stage1_monster',
    title: 'Stage 1・草叢小怪雙人組',
    subtitle: '一次對戰 2 隻怪獸・聽音排句無干擾詞',
    rewardExp: 35,
    badge: '2 隻聯手',
    tone: 'border-emerald-200 bg-emerald-50/70',
  },
  {
    stage: 'stage2_elite',
    title: 'Stage 2・圖鑑菁英雙煞',
    subtitle: '一次對戰 2 隻菁英怪・含 1 個干擾詞',
    rewardExp: 60,
    badge: '2 隻菁英',
    tone: 'border-sky-200 bg-sky-50/70',
  },
  {
    stage: 'stage3_boss',
    title: 'Stage 3・魔王軍團 3 連戰',
    subtitle: '週考大魔王 + 2 護衛菁英・護盾戰含 2 干擾詞',
    rewardExp: 100,
    badge: '3 隻魔王軍',
    tone: 'border-purple-200 bg-purple-50/70',
  },
];

interface BattleSummary {
  victory: boolean;
  gainedExp: number;
  correctCount: number;
  maxCombo: number;
  prevLevel: number;
  nextLevel: number;
  leveledUp: boolean;
  newlyUnlocked: WeaponId[];
  enemyName: string;
  enemyImage: string;
}

export const SentenceHeroGame: React.FC<{ userId: string }> = ({ userId }) => {
  const { user } = useUser();
  const { data: customSentences = [] } = useCustomSentences(user?.family_id);
  const { save, loading, equipWeapon, selectPartner, recordBattleResult } = useSentenceHeroSave(userId);

  const [battle, setBattle] = useState<BattleState | null>(null);
  const [deckSource, setDeckSource] = useState<DeckSource>('all');
  const [eventSeq, setEventSeq] = useState(0);
  const [muted, setMuted] = useState(false);
  const [summary, setSummary] = useState<BattleSummary | null>(null);

  const mergedAllSentences = useMemo(() => {
    const seen = new Set<string>();
    const list: SentenceItem[] = [];
    for (const s of [...customSentences, ...NOTEBOOK_SENTENCES]) {
      const key = s.en.trim().toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        list.push(s);
      }
    }
    return list;
  }, [customSentences]);

  const activeSentences = useMemo(() => {
    if (deckSource === 'notebook') return NOTEBOOK_SENTENCES;
    if (deckSource === 'custom' && customSentences.length > 0) return customSentences;
    return mergedAllSentences;
  }, [customSentences, deckSource, mergedAllSentences]);
  const heroStats = useMemo(() => getHeroStats(save), [save]);
  const partner = useMemo(() => getPartnerById(save.partnerId), [save.partnerId]);
  const needExp = expToNextLevel(save.level);
  const expPct = needExp > 0 ? Math.min(100, Math.round((save.exp / needExp) * 100)) : 100;

  const startStage = (stage: StageType) => {
    unlockSpeech();
    const questions = generateStageQuestions(stage, activeSentences);
    const squad = pickMonsterSquadForStage(stage);
    setSummary(null);
    setEventSeq(0);
    setBattle(createBattleState(stage, heroStats, questions, { enemyAppearances: squad }));
  };

  const triggerSfxForState = (next: BattleState) => {
    if (next.status === 'victory') {
      playArcadeSfx('ko', muted);
      return;
    }
    const ev = next.lastEvent?.type;
    if (ev === 'crit') playArcadeSfx('crit', muted);
    else if (ev === 'hit') playArcadeSfx('hit', muted);
    else if (ev === 'shield_hit' || ev === 'shield_broken') playArcadeSfx('shield', muted);
    else if (ev === 'miss') playArcadeSfx('miss', muted);
    else if (ev === 'heal') playArcadeSfx('heal', muted);
  };

  const handleBattleUpdate = (next: BattleState) => {
    setEventSeq((s) => s + 1);
    triggerSfxForState(next);

    if (next.status !== 'ongoing') {
      const stageMeta = STAGE_META.find((m) => m.stage === next.stage);
      const victory = next.status === 'victory';
      const gainedExp = victory ? (stageMeta?.rewardExp ?? 35) : Math.max(10, next.correctCount * 8);
      const result = recordBattleResult({
        victory,
        gainedExp,
        correctCount: next.correctCount,
      });
      setBattle(null);
      setSummary({
        victory,
        gainedExp,
        correctCount: next.correctCount,
        maxCombo: next.maxCombo,
        enemyName: next.enemies[0]?.name ?? next.enemy.name,
        enemyImage: next.enemies[0]?.image ?? '/images/monsters/cutout/boss_dragon.png',
        ...result,
      });
      return;
    }
    setBattle(next);
  };

  if (loading) {
    return (
      <div className="h-full flex items-center justify-center p-8 text-slate-500 font-bold">
        載入勇者存檔中…
      </div>
    );
  }

  if (battle) {
    return (
      <div className="h-full overflow-y-auto bg-gradient-to-b from-slate-100 to-sky-50">
        <SentenceHeroBattleView
          key={`${battle.currentQuestionIndex}-${battle.questions[battle.currentQuestionIndex]?.id ?? ''}`}
          battle={battle}
          eventSeq={eventSeq}
          heroName={user?.name || '英文勇者'}
          heroLevel={save.level}
          weaponId={save.weaponId}
          avatarProfile={user}
          partner={partner}
          muted={muted}
          onToggleMute={() => setMuted((m) => !m)}
          onSubmitAnswer={(ans) => handleBattleUpdate(submitAnswer(battle, ans))}
          onUseHint={() => {
            setEventSeq((s) => s + 1);
            setBattle(applyHintSkill(battle));
          }}
          onUseHeal={() => {
            const next = applyHealSkill(battle);
            setEventSeq((s) => s + 1);
            triggerSfxForState(next);
            setBattle(next);
          }}
          onExit={() => setBattle(null)}
        />
      </div>
    );
  }

  if (summary) {
    return (
      <div className="h-full overflow-y-auto bg-gradient-to-b from-sky-50 to-amber-50/40 flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-3xl border-2 border-amber-200 bg-white p-6 text-center shadow-md space-y-4">
          <img src={summary.enemyImage} alt={summary.enemyName} className="w-24 h-24 mx-auto object-contain" />
          <h2 className="font-heading text-2xl font-bold text-slate-900">
            {summary.victory ? `K.O.！擊敗 ${summary.enemyName}！` : '勇者暫時撤退'}
          </h2>
          <p className="text-sm text-slate-600">
            答對 {summary.correctCount} 題 ・ 最高連擊 {summary.maxCombo} ・ 獲得 {summary.gainedExp} EXP
          </p>
          {summary.leveledUp && (
            <div className="p-3 rounded-2xl bg-amber-50 border-2 border-amber-200 text-amber-900 font-bold text-sm">
              🎉 勇者升級了！Lv.{summary.prevLevel} → Lv.{summary.nextLevel}
            </div>
          )}
          {summary.newlyUnlocked.length > 0 && (
            <div className="p-3 rounded-2xl bg-purple-50 border-2 border-purple-200 text-purple-900 font-bold text-sm">
              🗡️ 解鎖新武器：{summary.newlyUnlocked.map((id) => WEAPONS[id].name).join('、')}
            </div>
          )}
          <button
            type="button"
            onClick={() => setSummary(null)}
            className="w-full py-3 rounded-2xl bg-amber-500 hover:bg-amber-600 text-white font-bold cursor-pointer"
          >
            回到勇者營地
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="h-full overflow-y-auto bg-gradient-to-b from-sky-50 to-amber-50/40 p-4 sm:p-6">
      <div className="max-w-4xl mx-auto space-y-5">
        {/* 勇者資訊、武器庫與夥伴選擇 */}
        <section className="rounded-3xl border-2 border-amber-200 bg-white p-5 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-14 h-14 rounded-2xl bg-amber-100 border-2 border-amber-300 overflow-hidden flex items-center justify-center">
                <ProfileAvatar profile={user} className="w-full h-full" />
              </div>
              <div>
                <h2 className="font-heading text-xl font-bold text-slate-900">
                  {user?.name || '英文例句勇者'} Lv.{save.level}
                </h2>
                <p className="text-xs text-slate-500">
                  Max HP {heroStats.maxHp} ・ ATK {heroStats.atk}（{WEAPONS[save.weaponId].name} ＋ {partner.name}）
                </p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-100 text-slate-700 text-xs font-bold">
              <Trophy size={14} /> 勝場 {save.totalWins}
            </span>
          </div>

          <div>
            <div className="flex justify-between text-xs font-bold text-slate-500 mb-1">
              <span>經驗值 EXP</span>
              <span>{needExp > 0 ? `${save.exp} / ${needExp}` : 'MAX Lv.99'}</span>
            </div>
            <div className="h-3 rounded-full bg-slate-100 border border-slate-200 overflow-hidden">
              <div className="h-full bg-amber-500 transition-all" style={{ width: `${expPct}%` }} />
            </div>
          </div>

          {/* 武器庫 */}
          <div className="space-y-1.5">
            <p className="text-xs font-bold text-slate-500">裝備武器</p>
            <div className="flex flex-wrap gap-2">
              {Object.values(WEAPONS).map((w) => {
                const unlocked = save.unlockedWeapons.includes(w.id);
                const equipped = save.weaponId === w.id;
                return (
                  <button
                    key={w.id}
                    type="button"
                    disabled={!unlocked}
                    onClick={() => equipWeapon(w.id)}
                    className={`px-3 py-1.5 rounded-xl border-2 text-xs font-bold transition-all cursor-pointer disabled:cursor-not-allowed ${
                      equipped
                        ? 'bg-amber-500 border-amber-600 text-white'
                        : unlocked
                          ? 'bg-white border-slate-200 text-slate-700 hover:bg-amber-50'
                          : 'bg-slate-100 border-slate-200 text-slate-400'
                    }`}
                  >
                    {w.name} (+{w.atkBonus}) {!unlocked && `・Lv.${w.unlockLevel}`}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 圖鑑夥伴選擇 */}
          <div className="space-y-1.5">
            <p className="text-xs font-bold text-slate-500">出戰怪獸夥伴</p>
            <div className="flex flex-wrap gap-2">
              {HERO_PARTNERS.map((p) => {
                const active = partner.id === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => selectPartner(p.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border-2 text-xs font-bold transition-all cursor-pointer ${
                      active
                        ? 'bg-sky-600 border-sky-700 text-white'
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-sky-50'
                    }`}
                  >
                    <img src={p.image} alt={p.name} className="w-5 h-5 object-contain" />
                    {p.name}
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* 題庫來源切換 */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 rounded-2xl bg-white border-2 border-slate-200 text-xs font-bold text-slate-600">
          <span>📚 目前出題題庫（共 {activeSentences.length} 句）</span>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setDeckSource('all')}
              className={`px-3 py-1 rounded-xl border cursor-pointer ${
                deckSource === 'all' ? 'bg-amber-500 border-amber-600 text-white' : 'bg-slate-50 border-slate-200 text-slate-600'
              }`}
            >
              全部例句 ({mergedAllSentences.length})
            </button>
            <button
              type="button"
              onClick={() => setDeckSource('notebook')}
              className={`px-3 py-1 rounded-xl border cursor-pointer ${
                deckSource === 'notebook' ? 'bg-amber-500 border-amber-600 text-white' : 'bg-slate-50 border-slate-200 text-slate-600'
              }`}
            >
              筆記本課文 ({NOTEBOOK_SENTENCES.length})
            </button>
            {customSentences.length > 0 && (
              <button
                type="button"
                onClick={() => setDeckSource('custom')}
                className={`px-3 py-1 rounded-xl border cursor-pointer ${
                  deckSource === 'custom' ? 'bg-amber-500 border-amber-600 text-white' : 'bg-slate-50 border-slate-200 text-slate-600'
                }`}
              >
                家長自訂 ({customSentences.length})
              </button>
            )}
          </div>
        </div>

        {/* 三段式關卡卡片 */}
        <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {STAGE_META.map((item) => (
            <div
              key={item.stage}
              className={`rounded-3xl border-2 p-5 flex flex-col justify-between gap-4 ${item.tone}`}
            >
              <div className="space-y-2">
                <span className="inline-block px-2.5 py-0.5 rounded-full bg-white/90 border border-slate-200 text-xs font-bold text-slate-700">
                  {item.badge}
                </span>
                <h3 className="font-heading text-lg font-bold text-slate-900">{item.title}</h3>
                <p className="text-sm text-slate-600">{item.subtitle}</p>
              </div>
              <button
                type="button"
                onClick={() => startStage(item.stage)}
                className="w-full py-2.5 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-sm inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Swords size={16} /> 開始挑戰 (+{item.rewardExp} EXP)
              </button>
            </div>
          ))}
        </section>
      </div>
    </div>
  );
};
