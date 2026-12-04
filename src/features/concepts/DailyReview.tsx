// 每日任務廣場的「今日複習」：每天 5 題跨科混合，到期的概念優先。完成第一輪得星幣（每天一次）。

import React, { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { getTodayDate, supabase } from '../../lib/supabase';
import { earnStars } from '../../lib/stars';
import { startOfTaipeiDay } from '../englishHarbour/useWordProgress';
import { ConceptQuiz } from './ConceptQuiz';
import {
    banksToLoad,
    buildReviewItems,
    DAILY_REVIEW_ID,
    DAILY_REVIEW_REWARD_PREFIX,
    DAILY_REVIEW_SIZE,
    DAILY_REVIEW_STARS,
    pickReviewConcepts,
    splitByConcept,
    type ReviewItem,
    type ReviewPick,
    type ReviewReason,
} from './reviewPicker';
import { CONCEPT_SUBJECTS, hasGradeContent, loadGradeConcepts, SUBJECT_INFO } from './loadConcepts';
import { LEVEL_LABELS } from './srs';
import { CONCEPT_GRADES, type Concept, type ConceptGrade } from './types';
import { useChildGrade } from './useChildGrade';
import { useConceptProgress } from './useConceptProgress';

const REASON: Record<ReviewReason, { text: string; className: string }> = {
    due: { text: '該複習', className: 'bg-amber-100 text-amber-700' },
    learning: { text: '學習中', className: 'bg-indigo-100 text-indigo-700' },
    new: { text: '新概念', className: 'bg-sky-100 text-sky-700' },
};

type View =
    | { kind: 'intro' }
    | { kind: 'quiz'; picks: ReviewPick[]; items: ReviewItem[]; round: number }
    | { kind: 'result'; correct: number; total: number; awarded: number | null; levelUps: string[] };

/** 今天領過完成獎勵了嗎 */
const useReviewClaimed = (userId: string, today: string) =>
    useQuery({
        // 'star_transactions' 開頭：發星幣後的 invalidate 會一起刷新
        queryKey: ['star_transactions', 'daily_review', userId, today],
        queryFn: async () => {
            const { data, error } = await supabase
                .from('star_transactions')
                .select('id')
                .eq('user_id', userId)
                .eq('game_id', DAILY_REVIEW_ID)
                .like('description', `${DAILY_REVIEW_REWARD_PREFIX}%`)
                .gte('created_at', startOfTaipeiDay(today))
                .limit(1);
            if (error) return false;
            return (data ?? []).length > 0;
        },
        enabled: !!userId,
    });

export const DailyReview: React.FC<{ userId: string }> = ({ userId }) => {
    const queryClient = useQueryClient();
    const today = getTodayDate();
    const progress = useConceptProgress(userId);
    const childGrade = useChildGrade(userId);
    const claimed = useReviewClaimed(userId, today);
    const [view, setView] = useState<View>({ kind: 'intro' });
    const [saving, setSaving] = useState(false);

    // 沒設定年級時，用最低一個有題目的年級
    const grade: ConceptGrade = childGrade.data ?? CONCEPT_GRADES.find((g) => CONCEPT_SUBJECTS.some((s) => hasGradeContent(s, g))) ?? 2;
    const ready = !progress.isLoading && !childGrade.isLoading;
    const banks = useMemo(() => banksToLoad(progress.rows, grade), [progress.rows, grade]);
    const bankKey = banks.map((b) => `${b.subject}.${b.grade}`).sort().join(',');

    const loaded = useQuery({
        queryKey: ['concept_bank', 'daily_review', bankKey],
        enabled: ready,
        staleTime: Infinity,
        queryFn: async () => {
            const lists = await Promise.all(banks.map(async (b) => ({ ...b, concepts: await loadGradeConcepts(b.subject, b.grade) })));
            const byId = new Map<string, Concept>();
            lists.forEach((l) => l.concepts.forEach((c) => byId.set(c.id, c)));
            const gradeConcepts = lists.filter((l) => l.grade === grade).flatMap((l) => l.concepts);
            return { byId, gradeConcepts };
        },
    });

    const picks = useMemo(
        () => (loaded.data ? pickReviewConcepts(progress.rows, loaded.data.byId, loaded.data.gradeConcepts, today) : []),
        [loaded.data, progress.rows, today],
    );

    const start = () => {
        const items = buildReviewItems(picks, progress.map);
        if (items.length) setView({ kind: 'quiz', picks, items, round: Date.now() });
    };

    const finish = async (items: ReviewItem[], firstTry: boolean[]) => {
        setSaving(true);
        const levelUps: string[] = [];
        for (const [conceptId, round] of splitByConcept(items, firstTry)) {
            const before = progress.map.get(conceptId);
            const after = await progress.recordRound(conceptId, round);
            if (before && after.level > before.level) levelUps.push(loaded.data?.byId.get(conceptId)?.title ?? conceptId);
        }
        const correct = firstTry.filter(Boolean).length;
        let awarded: number | null = null;
        if (!claimed.data) {
            try {
                const r = await earnStars(userId, DAILY_REVIEW_STARS, DAILY_REVIEW_ID, `${DAILY_REVIEW_REWARD_PREFIX}：答對 ${correct}/${items.length} 題`);
                awarded = r.awarded;
            } catch (error) {
                console.error('Failed to grant daily review reward:', error);
                awarded = 0;
            }
            queryClient.invalidateQueries({ queryKey: ['star_balance', userId] });
            queryClient.invalidateQueries({ queryKey: ['star_transactions'] });
        }
        setSaving(false);
        setView({ kind: 'result', correct, total: items.length, awarded, levelUps });
    };

    if (loaded.isError) return <Centered>題庫載入失敗，請關掉再開一次。</Centered>;
    if (!ready || loaded.isLoading) return <Centered>正在準備今天的題目…</Centered>;

    if (view.kind === 'quiz') {
        const titles = new Map(view.picks.map((p) => [p.concept.id, `${SUBJECT_INFO[p.subject].icon} ${p.concept.title}`]));
        return (
            <Frame>
                <button type="button" onClick={() => setView({ kind: 'intro' })} className="self-start text-sm font-bold text-slate-500">
                    ← 回到今日複習
                </button>
                {saving ? (
                    <p className="py-8 text-center font-bold text-slate-400">結算中…</p>
                ) : (
                    <ConceptQuiz
                        key={view.round}
                        items={view.items}
                        labels={view.items.map((it) => titles.get(it.conceptId) ?? '')}
                        onFinish={(_, firstTry) => finish(view.items, firstTry)}
                    />
                )}
            </Frame>
        );
    }

    if (view.kind === 'result') {
        const { correct, total, awarded, levelUps } = view;
        return (
            <Frame>
                <div className="flex flex-col items-center gap-3 py-6 text-center">
                    <div className="text-6xl">{correct === total ? '🏆' : correct >= total * 0.8 ? '🎉' : correct >= total / 2 ? '💪' : '📚'}</div>
                    <h2 className="text-2xl font-black text-slate-800">今日複習完成！</h2>
                    <p className="text-xl font-bold text-slate-700">
                        第一次就答對 {correct} / {total} 題
                    </p>
                    {awarded !== null && (
                        <p className="rounded-full bg-amber-100 px-4 py-1.5 text-lg font-black text-amber-700">
                            {awarded > 0 ? `+${awarded} 星幣` : '今天從遊戲得到的星幣已經到上限囉，明天再來！'}
                        </p>
                    )}
                    {levelUps.length > 0 && <p className="text-base font-bold text-indigo-600">熟悉度升級：{levelUps.join('、')}</p>}
                    {progress.missing && <MissingTableNote />}
                    <button type="button" onClick={() => setView({ kind: 'intro' })} className="mt-2 w-full max-w-sm rounded-2xl bg-indigo-500 py-3 font-bold text-white">
                        好
                    </button>
                </div>
            </Frame>
        );
    }

    const done = !!claimed.data;
    return (
        <Frame>
            <header className="flex items-center gap-3">
                <span className="text-4xl">🗓️</span>
                <div>
                    <h2 className="text-2xl font-black text-slate-800">今日複習</h2>
                    <p className="text-sm text-slate-500">
                        每天 {DAILY_REVIEW_SIZE} 題，五科混在一起。該複習的概念會先出現。
                        {done ? '今天的星幣已經領過了，想多練幾輪也可以！' : `做完就有 ${DAILY_REVIEW_STARS} 星幣。`}
                    </p>
                </div>
            </header>

            {progress.missing && <MissingTableNote />}

            {picks.length === 0 ? (
                <div className="rounded-3xl border-2 border-dashed border-slate-200 bg-white p-8 text-center">
                    <div className="mb-2 text-5xl">🛠️</div>
                    <p className="text-lg font-bold text-slate-700">題目正在準備中</p>
                </div>
            ) : (
                <>
                    <ul className="flex flex-col gap-2" aria-label="今天的概念">
                        {picks.map((p) => {
                            const info = SUBJECT_INFO[p.subject];
                            const level = progress.map.get(p.concept.id)?.level ?? 0;
                            return (
                                <li key={p.concept.id} className="flex items-center gap-3 rounded-2xl border-2 border-slate-200 bg-white p-3">
                                    <span className="text-2xl" aria-hidden>
                                        {info.icon}
                                    </span>
                                    <div className="min-w-0 flex-1">
                                        <p className="truncate font-black text-slate-800">{p.concept.title}</p>
                                        <p className="text-xs font-bold text-slate-400">
                                            {info.name}・{LEVEL_LABELS[level]}
                                        </p>
                                    </div>
                                    <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-black ${REASON[p.reason].className}`}>{REASON[p.reason].text}</span>
                                </li>
                            );
                        })}
                    </ul>
                    <button type="button" onClick={start} className="rounded-2xl bg-indigo-500 py-4 text-xl font-black text-white shadow-sm active:scale-[0.98]">
                        {done ? '再複習一輪' : '開始今日複習'}
                    </button>
                </>
            )}
        </Frame>
    );
};

const Frame: React.FC<{ children: React.ReactNode }> = ({ children }) => (
    <div className="h-full overflow-y-auto bg-slate-50">
        <div className="mx-auto flex max-w-3xl flex-col gap-4 p-4 sm:p-6">{children}</div>
    </div>
);

const Centered: React.FC<{ children: React.ReactNode }> = ({ children }) => (
    <div className="flex h-full items-center justify-center bg-slate-50 p-6 text-lg font-bold text-slate-500">{children}</div>
);

const MissingTableNote = () => (
    <p className="rounded-2xl border-2 border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
        進度目前還不會保存：請家長在 Supabase SQL Editor 執行 <code>supabase/add_concept_progress.sql</code>。
    </p>
);
