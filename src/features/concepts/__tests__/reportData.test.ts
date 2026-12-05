import { describe, expect, it } from 'vitest';
import { questionKey } from '../pickQuestions';
import { buildMasteryReport } from '../reportData';
import type { ConceptProgress } from '../srs';
import type { Concept, ConceptGrade, ConceptSubject } from '../types';

const TODAY = '2026-12-05';

const concept = (subject: ConceptSubject, grade: ConceptGrade, slug: string): Concept => ({
    id: `${subject}.g${grade}.${slug}`,
    grade,
    unit: '單元',
    title: `${subject}-${slug}`,
    summary: '說明',
    questions: [0, 1, 2].map((i) => ({ type: 'tf' as const, q: `${slug} 題${i}`, a: true })),
});

const prog = (c: Concept, over: Partial<ConceptProgress> = {}): ConceptProgress => ({
    concept_id: c.id,
    level: 2,
    due_on: '2026-12-10',
    correct_count: 5,
    wrong_count: 0,
    recent_wrong: [],
    last_seen_at: '2026-12-04T02:00:00Z',
    ...over,
});

const ch = ['a', 'b', 'c'].map((s) => concept('chinese', 3, s));
const ma = ['a', 'b'].map((s) => concept('math', 3, s));
const oldMath = concept('math', 2, 'old');
const gradeConcepts = [...ch, ...ma];
const concepts = new Map([...gradeConcepts, oldMath].map((c) => [c.id, c]));

const build = (progress: ConceptProgress[], reviewDates: string[] = []) => buildMasteryReport({ progress, concepts, gradeConcepts, today: TODAY, reviewDates });

describe('buildMasteryReport', () => {
    it('沒有練習紀錄：各科都是「還沒練」，沒有題目的科目不列出', () => {
        const r = build([]);
        expect(r.subjects.map((s) => [s.subject, s.total, s.byLevel])).toEqual([
            ['chinese', 3, [3, 0, 0, 0, 0]],
            ['math', 2, [2, 0, 0, 0, 0]],
        ]);
        expect(r.totals).toEqual({ practiced: 0, familiar: 0, due: 0 });
        expect(r.stuck).toEqual([]);
        expect(r.recent).toEqual([]);
    });

    it('各科依熟悉度分組；該複習的數量也算其他年級', () => {
        const r = build([
            prog(ch[0], { level: 4 }),
            prog(ch[1], { level: 1, due_on: TODAY }),
            prog(ma[0], { level: 3 }),
            prog(oldMath, { level: 2, due_on: '2026-12-01' }),
            { ...prog(ch[2]), concept_id: 'chinese.g3.removed' }, // 題庫已經移除的概念：不算
        ]);
        expect(r.subjects.find((s) => s.subject === 'chinese')).toMatchObject({ byLevel: [1, 1, 0, 0, 1], due: 1 });
        expect(r.subjects.find((s) => s.subject === 'math')).toMatchObject({ byLevel: [1, 0, 0, 1, 0], due: 1 });
        expect(r.totals).toEqual({ practiced: 4, familiar: 2, due: 2 });
    });

    it('卡住的概念：還在學習中、練過 4 題以上、錯一半以上；附上最近答錯的題目', () => {
        const wrongKey = questionKey(ch[0].questions![1]);
        const r = build([
            prog(ch[0], { level: 1, correct_count: 1, wrong_count: 4, recent_wrong: [wrongKey, 'gone'] }),
            prog(ch[1], { level: 1, correct_count: 2, wrong_count: 2 }),
            prog(ch[2], { level: 1, correct_count: 0, wrong_count: 3 }), // 題數太少
            prog(ma[0], { level: 2, correct_count: 0, wrong_count: 9 }), // 已經升到複習中
        ]);
        expect(r.stuck.map((x) => [x.concept.id, x.wrongRate])).toEqual([
            ['chinese.g3.a', 0.8],
            ['chinese.g3.b', 0.5],
        ]);
        expect(r.stuck[0].wrongQuestions).toEqual(['a 題1']);
    });

    it('最近 7 天練過的概念依時間由新到舊；更早的不列', () => {
        const r = build([
            prog(ch[0], { last_seen_at: '2026-12-05T01:00:00Z' }),
            prog(ma[0], { last_seen_at: '2026-11-29T00:00:00Z' }), // 台北 11/29：剛好第 7 天
            prog(ch[1], { last_seen_at: '2026-11-28T10:00:00Z' }), // 台北 11/28：超過 7 天
            prog(ch[2], { last_seen_at: null }),
        ]);
        expect(r.recent.map((x) => x.concept.id)).toEqual(['chinese.g3.a', 'math.g3.a']);
    });

    it('今日複習：最近 14 天由舊到新，標出做完的日子', () => {
        const r = build([], ['2026-12-05', '2026-12-03', '2026-11-01']);
        expect(r.reviewDays).toHaveLength(14);
        expect(r.reviewDays[0].date).toBe('2026-11-22');
        expect(r.reviewDays[13]).toEqual({ date: TODAY, done: true });
        expect(r.reviewDays.filter((d) => d.done).map((d) => d.date)).toEqual(['2026-12-03', '2026-12-05']);
    });
});
