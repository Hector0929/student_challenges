// 家長的「學習報表」：把孩子的概念熟悉度整理成各科概況、卡住的概念、最近練習和今日複習的出席。
// 純函式，方便測試；畫面在 MasteryReport.tsx。

import { addDays, type ConceptProgress } from './srs';
import { questionKey } from './pickQuestions';
import { parseConceptId } from './reviewPicker';
import type { Concept, ConceptSubject } from './types';

export const SUBJECT_ORDER: ConceptSubject[] = ['chinese', 'math', 'english', 'science', 'social'];
/** 卡住：練過至少這麼多題，而且答錯比例到一半以上，熟悉度還在「學習中」 */
const STUCK_MIN_ANSWERS = 4;
const STUCK_WRONG_RATE = 0.5;
export const REPORT_DAYS = 14;

export interface SubjectSummary {
    subject: ConceptSubject;
    /** 孩子年級在這科的概念數 */
    total: number;
    /** 各熟悉度的概念數（index = level；0 = 還沒練過） */
    byLevel: [number, number, number, number, number];
    /** 今天到期、該複習的概念數（含其他年級） */
    due: number;
}

export interface StuckConcept {
    concept: Concept;
    subject: ConceptSubject;
    progress: ConceptProgress;
    wrongRate: number;
    /** 最近答錯的題目原文（最多 2 題；生成題沒有記錄） */
    wrongQuestions: string[];
}

export interface RecentConcept {
    concept: Concept;
    subject: ConceptSubject;
    progress: ConceptProgress;
}

export interface MasteryReportData {
    subjects: SubjectSummary[];
    totals: { practiced: number; familiar: number; due: number };
    stuck: StuckConcept[];
    recent: RecentConcept[];
    /** 最近 REPORT_DAYS 天（舊→新）每天有沒有做完今日複習 */
    reviewDays: Array<{ date: string; done: boolean }>;
}

export interface MasteryReportInput {
    progress: ConceptProgress[];
    concepts: Map<string, Concept>;
    /** 孩子年級的概念（五科） */
    gradeConcepts: Concept[];
    today: string;
    /** 做完今日複習的台北日期 */
    reviewDates: string[];
}

export function buildMasteryReport({ progress, concepts, gradeConcepts, today, reviewDates }: MasteryReportInput): MasteryReportData {
    const byId = new Map(progress.map((p) => [p.concept_id, p]));
    const subjects: SubjectSummary[] = SUBJECT_ORDER.map((subject) => {
        const list = gradeConcepts.filter((c) => parseConceptId(c.id)?.subject === subject);
        const byLevel: SubjectSummary['byLevel'] = [0, 0, 0, 0, 0];
        for (const c of list) byLevel[byId.get(c.id)?.level ?? 0]++;
        const due = progress.filter((p) => parseConceptId(p.concept_id)?.subject === subject && p.due_on <= today && concepts.has(p.concept_id)).length;
        return { subject, total: list.length, byLevel, due };
    }).filter((s) => s.total > 0 || s.due > 0);

    const known = progress.filter((p) => concepts.has(p.concept_id));
    const withConcept = (p: ConceptProgress) => ({ concept: concepts.get(p.concept_id)!, subject: parseConceptId(p.concept_id)!.subject, progress: p });

    const stuck: StuckConcept[] = known
        .map((p) => {
            const answers = p.correct_count + p.wrong_count;
            return { p, answers, wrongRate: answers ? p.wrong_count / answers : 0 };
        })
        .filter((x) => x.p.level <= 1 && x.answers >= STUCK_MIN_ANSWERS && x.wrongRate >= STUCK_WRONG_RATE)
        .sort((a, b) => b.wrongRate - a.wrongRate || b.answers - a.answers)
        .slice(0, 5)
        .map(({ p, wrongRate }) => {
            const concept = concepts.get(p.concept_id)!;
            const texts = new Map((concept.questions ?? []).map((q) => [questionKey(q), q.q]));
            const wrongQuestions = p.recent_wrong.map((k) => texts.get(k)).filter((q): q is string => !!q).slice(0, 2);
            return { ...withConcept(p), wrongRate, wrongQuestions };
        });

    const weekAgo = addDays(today, -6);
    const recent: RecentConcept[] = known
        .filter((p) => p.last_seen_at && taipeiDate(p.last_seen_at) >= weekAgo)
        .sort((a, b) => (b.last_seen_at ?? '').localeCompare(a.last_seen_at ?? ''))
        .slice(0, 8)
        .map(withConcept);

    const doneSet = new Set(reviewDates);
    const reviewDays = Array.from({ length: REPORT_DAYS }, (_, i) => {
        const date = addDays(today, i - (REPORT_DAYS - 1));
        return { date, done: doneSet.has(date) };
    });

    return {
        subjects,
        totals: {
            practiced: known.length,
            familiar: known.filter((p) => p.level >= 3).length,
            due: known.filter((p) => p.due_on <= today).length,
        },
        stuck,
        recent,
        reviewDays,
    };
}

/** 時間字串 → 台北日期 YYYY-MM-DD */
export const taipeiDate = (iso: string) => new Date(iso).toLocaleDateString('en-CA', { timeZone: 'Asia/Taipei' });
