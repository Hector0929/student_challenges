// 家長的「學習報表」：每個孩子各科的概念熟悉度、卡住的概念、最近練了什麼、今日複習有沒有天天做。
// 只讀資料（同家庭的家長本來就讀得到 concept_progress），不需要額外的資料庫設定。

import React, { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { getTodayDate, supabase } from '../../lib/supabase';
import type { Profile } from '../../types/database';
import { startOfTaipeiDay } from '../englishHarbour/useWordProgress';
import { SUBJECT_INFO } from './loadConcepts';
import { buildMasteryReport, REPORT_DAYS, taipeiDate } from './reportData';
import { DAILY_REVIEW_ID, DAILY_REVIEW_REWARD_PREFIX } from './reviewPicker';
import { addDays, LEVEL_LABELS, MAX_LEVEL } from './srs';
import type { ConceptGrade } from './types';
import { useChildGrade } from './useChildGrade';
import { FALLBACK_GRADE, useConceptBanks } from './useConceptBanks';
import { useConceptProgress } from './useConceptProgress';

const GRADE_ZH: Record<ConceptGrade, string> = { 2: '二年級', 3: '三年級', 4: '四年級', 5: '五年級', 6: '六年級' };
/** 熟悉度 0～4 的顏色：還沒練、學習中、複習中、熟悉、精熟 */
const LEVEL_COLORS = ['#e2e8f0', '#fcd34d', '#93c5fd', '#6ee7b7', '#10b981'];

/** 家裡所有的孩子（和選角色、管理孩子用同一個查詢，資料共用） */
const useChildren = () =>
    useQuery({
        queryKey: ['children'],
        queryFn: async () => {
            const { data, error } = await supabase.from('profiles').select('*').eq('role', 'child').order('name');
            if (error) throw error;
            return data as Profile[];
        },
    });

/** 最近 REPORT_DAYS 天做完今日複習的日期 */
const useReviewDates = (userId: string, today: string) =>
    useQuery({
        queryKey: ['star_transactions', 'daily_review_days', userId, today],
        queryFn: async () => {
            const { data, error } = await supabase
                .from('star_transactions')
                .select('created_at')
                .eq('user_id', userId)
                .eq('game_id', DAILY_REVIEW_ID)
                .like('description', `${DAILY_REVIEW_REWARD_PREFIX}%`)
                .gte('created_at', startOfTaipeiDay(addDays(today, -(REPORT_DAYS - 1))))
                .limit(100);
            if (error) return [];
            return (data ?? []).map((r) => taipeiDate((r as { created_at: string }).created_at));
        },
        enabled: !!userId,
    });

export const MasteryReport: React.FC = () => {
    const children = useChildren();
    const [picked, setPicked] = useState<string | null>(null);
    const list = children.data ?? [];
    const child = list.find((c) => c.id === picked) ?? list[0];

    return (
        <div className="mx-auto flex max-w-4xl flex-col gap-4 px-1 pb-10">
            <header>
                <h2 className="font-heading text-2xl font-bold text-ink">學習報表</h2>
                <p className="font-body text-sm text-ink-soft">孩子在概念站和今日複習練習的結果。熟悉度會隨練習升降，該複習的概念會出現在孩子每天的今日複習裡。</p>
            </header>

            {children.isLoading ? (
                <p className="py-8 text-center font-bold text-slate-400">載入中…</p>
            ) : !child ? (
                <Card>還沒有孩子。先到「管理孩子」新增一位吧！</Card>
            ) : (
                <>
                    {list.length > 1 && (
                        <div className="flex flex-wrap gap-2" role="tablist" aria-label="孩子">
                            {list.map((c) => (
                                <button
                                    key={c.id}
                                    type="button"
                                    role="tab"
                                    aria-selected={c.id === child.id}
                                    onClick={() => setPicked(c.id)}
                                    className={`rounded-full border-2 px-4 py-1.5 text-sm font-bold ${c.id === child.id ? 'border-indigo-500 bg-indigo-500 text-white' : 'border-slate-200 bg-white text-slate-600'}`}
                                >
                                    {c.name}
                                </button>
                            ))}
                        </div>
                    )}
                    <ChildReport key={child.id} child={child} />
                </>
            )}
        </div>
    );
};

const ChildReport: React.FC<{ child: Profile }> = ({ child }) => {
    const today = getTodayDate();
    const progress = useConceptProgress(child.id);
    const childGrade = useChildGrade(child.id);
    const reviewDates = useReviewDates(child.id, today);
    const grade = childGrade.data ?? FALLBACK_GRADE;
    const ready = !progress.isLoading && !childGrade.isLoading;
    const banks = useConceptBanks(progress.rows, grade, ready);

    const report = useMemo(
        () =>
            banks.data
                ? buildMasteryReport({ progress: progress.rows, concepts: banks.data.byId, gradeConcepts: banks.data.gradeConcepts, today, reviewDates: reviewDates.data ?? [] })
                : null,
        [banks.data, progress.rows, today, reviewDates.data],
    );

    if (banks.isError) return <Card>題庫載入失敗，請重新整理再試一次。</Card>;
    if (!report) return <p className="py-8 text-center font-bold text-slate-400">整理報表中…</p>;

    const reviewDone = report.reviewDays.filter((d) => d.done).length;

    return (
        <div className="flex flex-col gap-4">
            {progress.missing && (
                <Card tone="warn">
                    熟悉度還沒有開始保存：請在 Supabase SQL Editor 執行 <code>supabase/add_concept_progress.sql</code>。
                </Card>
            )}
            {!childGrade.data && (
                <Card tone="warn">
                    {child.name}還沒設定年級，下面先用{GRADE_ZH[grade]}的題庫統計。到「管理孩子」設定年級後，今日複習也會出對應年級的新概念。
                </Card>
            )}

            <div className="grid grid-cols-3 gap-3">
                <Stat label="練過的概念" value={report.totals.practiced} />
                <Stat label="熟悉以上" value={report.totals.familiar} />
                <Stat label="今天該複習" value={report.totals.due} />
            </div>

            <Section title="今日複習" note={`最近 ${REPORT_DAYS} 天做了 ${reviewDone} 天`}>
                <ol className="grid max-w-sm grid-cols-7 gap-1.5" aria-label={`最近 ${REPORT_DAYS} 天的今日複習`}>
                    {report.reviewDays.map((d) => (
                        <li
                            key={d.date}
                            title={`${d.date}${d.done ? ' 做完了' : ' 沒做'}`}
                            aria-label={`${d.date}${d.done ? ' 做完了' : ' 沒做'}`}
                            className={`flex h-9 items-center justify-center rounded-lg text-xs font-bold ${d.done ? 'bg-emerald-400 text-white' : 'bg-slate-100 text-slate-400'} ${d.date === today ? 'ring-2 ring-indigo-400' : ''}`}
                        >
                            {Number(d.date.slice(8))}
                        </li>
                    ))}
                </ol>
            </Section>

            <Section title={`各科概況（${GRADE_ZH[grade]}）`} note={<Legend />}>
                <ul className="flex flex-col gap-3">
                    {report.subjects.map((s) => {
                        const info = SUBJECT_INFO[s.subject];
                        const practiced = s.total - s.byLevel[0];
                        return (
                            <li key={s.subject} className="flex flex-col gap-1">
                                <div className="flex items-center justify-between text-sm">
                                    <span className="font-black text-slate-700">
                                        {info.icon} {info.name}
                                    </span>
                                    <span className="font-bold text-slate-500">
                                        練過 {practiced} / {s.total} 個{s.due > 0 && <span className="ml-2 text-amber-600">該複習 {s.due}</span>}
                                    </span>
                                </div>
                                <div className="flex h-3 overflow-hidden rounded-full bg-slate-100" role="img" aria-label={levelSummary(s.byLevel)}>
                                    {[4, 3, 2, 1].map((lv) =>
                                        s.byLevel[lv] ? <span key={lv} style={{ width: `${(s.byLevel[lv] / Math.max(1, s.total)) * 100}%`, background: LEVEL_COLORS[lv] }} /> : null,
                                    )}
                                </div>
                            </li>
                        );
                    })}
                </ul>
            </Section>

            <Section title="需要多陪一下的概念" note="練了好幾題，答錯的比例還很高">
                {report.stuck.length === 0 ? (
                    <p className="text-sm text-slate-500">目前沒有卡住的概念 👍</p>
                ) : (
                    <ul className="flex flex-col gap-2">
                        {report.stuck.map((x) => (
                            <li key={x.concept.id} className="rounded-2xl border-2 border-rose-100 bg-rose-50/60 p-3">
                                <div className="flex items-center justify-between gap-2">
                                    <span className="font-black text-slate-800">
                                        {SUBJECT_INFO[x.subject].icon} {x.concept.title}
                                    </span>
                                    <span className="shrink-0 text-xs font-bold text-rose-600">
                                        答錯 {x.progress.wrong_count} / {x.progress.correct_count + x.progress.wrong_count} 題
                                    </span>
                                </div>
                                <p className="mt-0.5 text-sm text-slate-500">{x.concept.summary}</p>
                                {x.wrongQuestions.length > 0 && (
                                    <ul className="mt-1.5 list-disc pl-5 text-sm text-slate-600">
                                        {x.wrongQuestions.map((q) => (
                                            <li key={q} className="whitespace-pre-line">
                                                {q}
                                            </li>
                                        ))}
                                    </ul>
                                )}
                            </li>
                        ))}
                    </ul>
                )}
            </Section>

            <Section title="最近 7 天練過">
                {report.recent.length === 0 ? (
                    <p className="text-sm text-slate-500">這週還沒有練習紀錄。</p>
                ) : (
                    <ul className="divide-y divide-slate-100">
                        {report.recent.map((x) => (
                            <li key={x.concept.id} className="flex items-center gap-3 py-2">
                                <span aria-hidden>{SUBJECT_INFO[x.subject].icon}</span>
                                <span className="min-w-0 flex-1 truncate font-bold text-slate-700">{x.concept.title}</span>
                                <Stars level={x.progress.level} />
                                <span className="w-12 shrink-0 text-right text-xs text-slate-400">{taipeiDate(x.progress.last_seen_at!).slice(5).replace('-', '/')}</span>
                            </li>
                        ))}
                    </ul>
                )}
            </Section>
        </div>
    );
};

const levelSummary = (byLevel: number[]) =>
    byLevel
        .map((n, lv) => (n ? `${lv === 0 ? '還沒練' : LEVEL_LABELS[lv]} ${n} 個` : ''))
        .filter(Boolean)
        .join('、');

const Legend = () => (
    <span className="flex flex-wrap gap-x-3 gap-y-1">
        {[1, 2, 3, 4].map((lv) => (
            <span key={lv} className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: LEVEL_COLORS[lv] }} />
                {LEVEL_LABELS[lv]}
            </span>
        ))}
    </span>
);

const Stars: React.FC<{ level: number }> = ({ level }) => (
    <span className="shrink-0 text-sm" aria-label={`熟悉度 ${LEVEL_LABELS[level]}`}>
        {Array.from({ length: MAX_LEVEL }, (_, i) => (
            <span key={i} className={i < level ? 'text-amber-400' : 'text-slate-200'}>
                ★
            </span>
        ))}
    </span>
);

const Stat: React.FC<{ label: string; value: number }> = ({ label, value }) => (
    <div className="clay-card rounded-card p-3 text-center">
        <p className="font-heading text-3xl font-bold text-ink">{value}</p>
        <p className="font-body text-xs text-ink-soft">{label}</p>
    </div>
);

const Section: React.FC<{ title: string; note?: React.ReactNode; children: React.ReactNode }> = ({ title, note, children }) => (
    <section className="clay-card rounded-card p-4" aria-label={title}>
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="font-heading text-lg font-bold text-ink">{title}</h3>
            {note && <span className="font-body text-xs text-ink-soft">{note}</span>}
        </div>
        {children}
    </section>
);

const Card: React.FC<{ tone?: 'warn'; children: React.ReactNode }> = ({ tone, children }) => (
    <div className={`rounded-2xl border-2 p-3 text-sm ${tone === 'warn' ? 'border-amber-200 bg-amber-50 text-amber-800' : 'border-slate-200 bg-white text-slate-600'}`}>{children}</div>
);
