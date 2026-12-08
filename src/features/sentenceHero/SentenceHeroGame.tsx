import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Backpack, Lock, Star, Swords, Trophy, CheckCircle2 } from 'lucide-react';
import { useUser } from '../../contexts/UserContext';
import { useCustomSentences } from '../../hooks/useCustomSentences';
import { useStarBalance } from '../../hooks/useQuests';
import { unlockSpeech } from '../englishHarbour/speech';
import { playArcadeSfx } from './arcadeSfx';
import {
  applyHintSkill,
  applyPotionByKind,
  completeAdvanceWave,
  createBattleState,
  resolveEnemyTurn,
  startAdvanceWave,
  submitAnswer,
} from './battleEngine';
import { HeroPaperdoll } from './HeroPaperdoll';
import { getPartnerById } from './monsterRoster';
import { COMMON_SENTENCES } from './commonSentences';
import { NOTEBOOK_SENTENCES } from './notebookSentences';
import { generateStageQuestions } from './questionGenerator';
import { WEAPONS, expToNextLevel } from './rpgMath';
import { getHeroStats } from './saveStore';
import { SentenceHeroArmory } from './SentenceHeroArmory';
import { SentenceHeroBattleView } from './SentenceHeroBattleView';
import { useSentenceHeroSave } from './useSentenceHeroSave';
import { WORLD_MAP, findStageNode, isStageUnlocked, type StageNodeDef } from './worldMap';
import type { BattleState, SentenceItem, WeaponId } from './types';

type DeckSource = 'all' | 'common' | 'notebook' | 'custom';

interface BattleSummary {
  victory: boolean;
  gainedExp: number;
  correctCount: number;
  maxCombo: number;
  prevLevel: number;
  nextLevel: number;
  leveledUp: boolean;
  partnerLeveledUp: boolean;
  partnerNextLevel: number;
  newlyUnlocked: WeaponId[];
  droppedArmorName?: string;
  droppedAccessoryName?: string;
  droppedShard?: { weaponId: WeaponId; count: number };
  droppedPotionName?: string;
  enemyName: string;
  enemyImage: string;
  wavesCleared: number;
  totalWaves: number;
}

export const SentenceHeroGame: React.FC<{ userId: string }> = ({ userId }) => {
  const { user } = useUser();
  const { data: customSentences = [] } = useCustomSentences(user?.family_id);
  const { data: starBalance = 0 } = useStarBalance(userId);
  const {
    save,
    loading,
    equipWeapon,
    equipArmor,
    equipAccessory,
    selectPartner,
    craftWeapon,
    buyConsumable,
    recordBattleResult,
  } = useSentenceHeroSave(userId);

  const [showArmory, setShowArmory] = useState(false);
  const [battle, setBattle] = useState<BattleState | null>(null);
  const [deckSource, setDeckSource] = useState<DeckSource>('all');
  const [eventSeq, setEventSeq] = useState(0);
  const [muted, setMuted] = useState(false);
  const [summary, setSummary] = useState<BattleSummary | null>(null);

  const mergedAllSentences = useMemo(() => {
    const seen = new Set<string>();
    const list: SentenceItem[] = [];
    for (const s of [...customSentences, ...NOTEBOOK_SENTENCES, ...COMMON_SENTENCES]) {
      const key = s.en.trim().toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        list.push(s);
      }
    }
    return list;
  }, [customSentences]);

  const activeSentences = useMemo(() => {
    if (deckSource === 'common') return COMMON_SENTENCES;
    if (deckSource === 'notebook') return NOTEBOOK_SENTENCES;
    if (deckSource === 'custom' && customSentences.length > 0) return customSentences;
    return mergedAllSentences;
  }, [customSentences, deckSource, mergedAllSentences]);

  const heroStats = useMemo(() => getHeroStats(save), [save]);
  const partner = useMemo(() => getPartnerById(save.partnerId), [save.partnerId]);
  const needExp = expToNextLevel(save.level);
  const expPct = needExp > 0 ? Math.min(100, Math.round((save.exp / needExp) * 100)) : 100;

  const startStageNode = (node: StageNodeDef) => {
    unlockSpeech();
    const questions = generateStageQuestions(node.stage, activeSentences);
    setSummary(null);
    setEventSeq(0);
    setBattle(
      createBattleState(node.stage, heroStats, questions, {
        worldId: node.worldId,
        stageNodeId: node.id,
        customWaves: node.waves,
        hints: save.potions.hint_scroll,
        smallPotions: save.potions.small_potion,
        largePotions: save.potions.large_potion,
      }),
    );
  };

  const triggerSfxForState = useCallback(
    (next: BattleState) => {
      if (next.status === 'victory') {
        playArcadeSfx('ko', muted);
        return;
      }
      const ev = next.lastEvent?.type;
      if (ev === 'ultimate') playArcadeSfx('ultimate', muted);
      else if (ev === 'crit') playArcadeSfx('crit', muted);
      else if (ev === 'hit' || ev === 'guard_counter') playArcadeSfx('hit', muted);
      else if (ev === 'shield_hit' || ev === 'shield_broken' || ev === 'dodged' || ev === 'enemy_stunned')
        playArcadeSfx('shield', muted);
      else if (ev === 'enemy_blocked') playArcadeSfx('block', muted);
      else if (ev === 'enemy_heavy') playArcadeSfx('enemy_heavy', muted);
      else if (ev === 'enemy_attack' || ev === 'enemy_fortify') playArcadeSfx('enemy_hit', muted);
      else if (ev === 'wave_cleared') playArcadeSfx('wave_clear', muted);
      else if (ev === 'wave_advanced') playArcadeSfx('advance', muted);
      else if (ev === 'miss') playArcadeSfx('miss', muted);
      else if (ev === 'heal') playArcadeSfx('heal', muted);
    },
    [muted],
  );

  const handleBattleUpdate = useCallback(
    (next: BattleState) => {
      setEventSeq((s) => s + 1);
      triggerSfxForState(next);

      if (next.status !== 'ongoing') {
        const node = next.stageNodeId ? findStageNode(next.stageNodeId) : undefined;
        const victory = next.status === 'victory';
        const gainedExp = victory ? (node?.rewardExp ?? 35) : Math.max(10, next.correctCount * 8);
        const partnerExp = victory ? (node?.partnerExp ?? 20) : Math.max(5, next.correctCount * 4);

        const result = recordBattleResult({
          victory,
          stageNodeId: next.stageNodeId,
          gainedExp,
          partnerExp,
          correctCount: next.correctCount,
          shardDrop: victory ? node?.shardDrop : undefined,
          firstClearArmor: victory ? node?.firstClearArmor : undefined,
          firstClearAccessory: victory ? node?.firstClearAccessory : undefined,
          potionDrop: victory ? node?.potionDrop : undefined,
          remainingConsumables: {
            small_potion: next.smallPotionsRemaining,
            large_potion: next.largePotionsRemaining,
            hint_scroll: next.hintsRemaining,
          },
        });

        setBattle(null);
        setSummary({
          victory,
          gainedExp,
          correctCount: next.correctCount,
          maxCombo: next.maxCombo,
          enemyName: node?.enemies[0]?.name ?? next.enemies[0]?.name ?? next.enemy.name,
          enemyImage: node?.enemies[0]?.image ?? next.enemies[0]?.image ?? '/images/monsters/cutout/boss_dragon.png',
          wavesCleared: victory ? next.waves.length : next.currentWaveIndex,
          totalWaves: next.waves.length,
          ...result,
        });
        return;
      }
      setBattle(next);
    },
    [recordBattleResult, triggerSfxForState],
  );

  // 怪獸回合自動演出：玩家出手後短暫停頓，再由怪獸依預告意圖發動攻擊
  useEffect(() => {
    if (!battle || battle.status !== 'ongoing' || battle.turnPhase !== 'enemy') return;
    const timer = window.setTimeout(() => {
      handleBattleUpdate(resolveEnemyTurn(battle));
    }, 680);
    return () => window.clearTimeout(timer);
  }, [battle, handleBattleUpdate]);

  // 向右推進轉場演出：角色奔跑與背景捲動 1.05 秒後，遭遇下一波怪獸
  useEffect(() => {
    if (!battle || battle.status !== 'ongoing' || battle.turnPhase !== 'advancing') return;
    const timer = window.setTimeout(() => {
      handleBattleUpdate(completeAdvanceWave(battle));
    }, 1050);
    return () => window.clearTimeout(timer);
  }, [battle, handleBattleUpdate]);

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
          armorId={save.armorId}
          accessoryId={save.accessoryId}
          avatarProfile={user}
          partner={partner}
          partnerLevel={heroStats.partnerLevel}
          muted={muted}
          onToggleMute={() => setMuted((m) => !m)}
          onSubmitAnswer={(ans, action) => handleBattleUpdate(submitAnswer(battle, ans, Math.random, action))}
          onUseHint={() => {
            setEventSeq((s) => s + 1);
            setBattle(applyHintSkill(battle));
          }}
          onUsePotion={(kind) => {
            const next = applyPotionByKind(battle, kind);
            setEventSeq((s) => s + 1);
            triggerSfxForState(next);
            setBattle(next);
          }}
          onAdvanceWave={() => {
            playArcadeSfx('advance', muted);
            setEventSeq((s) => s + 1);
            setBattle(startAdvanceWave(battle));
          }}
          onExit={() => setBattle(null)}
        />
      </div>
    );
  }

  if (showArmory) {
    return (
      <div className="h-full overflow-y-auto bg-gradient-to-b from-sky-50 to-amber-50/40">
        <SentenceHeroArmory
          save={save}
          starBalance={starBalance}
          avatarProfile={user}
          heroName={user?.name || '英文勇者'}
          onEquipWeapon={equipWeapon}
          onEquipArmor={equipArmor}
          onEquipAccessory={equipAccessory}
          onSelectPartner={selectPartner}
          onCraftWeapon={craftWeapon}
          onBuyConsumable={buyConsumable}
          onClose={() => setShowArmory(false)}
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
            突破 {summary.wavesCleared}/{summary.totalWaves} 波 ・ 答對 {summary.correctCount} 題 ・ 最高連擊 {summary.maxCombo} ・ 獲得 {summary.gainedExp} EXP
          </p>
          {summary.leveledUp && (
            <div className="p-3 rounded-2xl bg-amber-50 border-2 border-amber-200 text-amber-900 font-bold text-sm">
              🎉 勇者升級了！Lv.{summary.prevLevel} → Lv.{summary.nextLevel}
            </div>
          )}
          {summary.partnerLeveledUp && (
            <div className="p-3 rounded-2xl bg-sky-50 border-2 border-sky-200 text-sky-900 font-bold text-sm">
              🐾 {partner.name} 升級至 Lv.{summary.partnerNextLevel}！屬性加成提升！
            </div>
          )}
          {summary.newlyUnlocked.length > 0 && (
            <div className="p-3 rounded-2xl bg-purple-50 border-2 border-purple-200 text-purple-900 font-bold text-sm">
              🗡️ 解鎖武器：{summary.newlyUnlocked.map((id) => WEAPONS[id].name).join('、')}
            </div>
          )}
          {summary.droppedShard && (
            <div className="p-3 rounded-2xl bg-fuchsia-50 border-2 border-fuchsia-200 text-fuchsia-900 font-bold text-sm">
              💎 獲得神秘武器碎片 ×{summary.droppedShard.count}！（快去裝備室看看收集進度）
            </div>
          )}
          {(summary.droppedArmorName || summary.droppedAccessoryName || summary.droppedPotionName) && (
            <div className="p-3 rounded-2xl bg-emerald-50 border-2 border-emerald-200 text-emerald-900 font-bold text-sm">
              🎁 戰利品：
              {[summary.droppedArmorName, summary.droppedAccessoryName, summary.droppedPotionName]
                .filter(Boolean)
                .join('、')}
            </div>
          )}
          <button
            type="button"
            onClick={() => setSummary(null)}
            className="w-full py-3 rounded-2xl bg-amber-500 hover:bg-amber-600 text-white font-bold cursor-pointer"
          >
            回到冒險地圖
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="h-full overflow-y-auto bg-gradient-to-b from-sky-50 to-amber-50/40 p-4 sm:p-6">
      <div className="max-w-4xl mx-auto space-y-5">
        {/* 勇者狀態卡 + 裝備室入口 */}
        <section className="rounded-3xl border-2 border-amber-200 bg-white p-5 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <HeroPaperdoll
                avatarProfile={user}
                weaponId={save.weaponId}
                armorId={save.armorId}
                accessoryId={save.accessoryId}
                className="w-16 h-16 shrink-0"
              />
              <div>
                <h2 className="font-heading text-xl font-bold text-slate-900">
                  {user?.name || '英文例句勇者'} Lv.{save.level}
                </h2>
                <p className="text-xs text-slate-600">
                  HP {heroStats.maxHp} ・ ATK {heroStats.atk} ・ DEF {heroStats.def} ・ 閃避 {Math.round(heroStats.dodgeChance * 100)}%
                </p>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  {WEAPONS[save.weaponId].name} ・ 夥伴：{partner.name} Lv.{heroStats.partnerLevel}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-amber-100 text-amber-900 text-xs font-bold">
                <Star size={14} className="fill-amber-500 text-amber-500" /> {starBalance}
              </span>
              <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-slate-100 text-slate-700 text-xs font-bold">
                <Trophy size={14} /> {save.totalWins}
              </span>
              <button
                type="button"
                onClick={() => setShowArmory(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-2xl bg-amber-500 hover:bg-amber-600 text-white text-xs sm:text-sm font-bold shadow-sm cursor-pointer"
              >
                <Backpack size={16} /> 裝備室
              </button>
            </div>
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
              onClick={() => setDeckSource('common')}
              className={`px-3 py-1 rounded-xl border cursor-pointer ${
                deckSource === 'common' ? 'bg-amber-500 border-amber-600 text-white' : 'bg-slate-50 border-slate-200 text-slate-600'
              }`}
            >
              常用句型 ({COMMON_SENTENCES.length})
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

        {/* 四大主題世界地圖（打完小兵才解鎖魔王） */}
        <section className="space-y-4">
          {WORLD_MAP.map((world) => (
            <div key={world.id} className={`rounded-3xl border-2 bg-gradient-to-br p-4 sm:p-5 space-y-3 ${world.themeBg}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-heading text-lg font-bold text-slate-900">
                    {world.icon} {world.name}
                  </h3>
                  <p className="text-xs text-slate-600">{world.desc}</p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {world.stages.map((node) => {
                  const unlocked = isStageUnlocked(node, save.clearedStages);
                  const cleared = save.clearedStages.includes(node.id);
                  const isBoss = node.stage === 'stage3_boss';

                  return (
                    <div
                      key={node.id}
                      className={`rounded-2xl border-2 p-4 bg-white/95 flex flex-col justify-between gap-3 ${
                        !unlocked
                          ? 'opacity-60 border-slate-200'
                          : isBoss
                            ? 'border-purple-300 shadow-sm'
                            : 'border-slate-200'
                      }`}
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                              isBoss ? 'bg-purple-100 text-purple-800' : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {isBoss ? '👑 魔王關' : '⚔️ 小兵關'}
                          </span>
                          {cleared && (
                            <span className="inline-flex items-center gap-0.5 text-xs font-bold text-emerald-600">
                              <CheckCircle2 size={14} /> 已通關
                            </span>
                          )}
                        </div>
                        <h4 className="font-bold text-slate-900 text-sm sm:text-base">{node.title}</h4>
                        <p className="text-xs text-slate-500">{node.subtitle}</p>
                      </div>

                      <button
                        type="button"
                        disabled={!unlocked}
                        onClick={() => startStageNode(node)}
                        className={`w-full py-2 rounded-xl font-bold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:cursor-not-allowed ${
                          !unlocked
                            ? 'bg-slate-200 text-slate-500'
                            : isBoss
                              ? 'bg-purple-700 hover:bg-purple-800 text-white'
                              : 'bg-slate-900 hover:bg-slate-800 text-white'
                        }`}
                      >
                        {unlocked ? (
                          <>
                            <Swords size={14} /> 挑戰 (+{node.rewardExp} EXP)
                          </>
                        ) : (
                          <>
                            <Lock size={14} /> 需先擊敗前置小兵
                          </>
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </section>
      </div>
    </div>
  );
};
