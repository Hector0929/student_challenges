import { describe, expect, it } from 'vitest';
import { questionKey } from '../pickQuestions';
import { banksToLoad, buildReviewItems, parseConceptId, pickReviewConcepts, splitByConcept, type ReviewItem } from '../reviewPicker';
import type { ConceptProgress } from '../srs';
import type { Concept, ConceptGrade, ConceptSubject } from '../types';

const TODAY = '2026-12-05';

const concept = (subject: ConceptSubject, grade: ConceptGrade, slug: string, n = 12): Concept => ({
    id: `${subject}.g${grade}.${slug}`,
    grade,
    unit: '單元',
    title: `${subject}-${slug}`,
    summary: '',
    questions: Array.from({ length: n }, (_, i) => ({ type: 'tf' as const, q: `${subject}-${slug}-題${i}`, a: true })),
});

const prog = (id: string, level: number, due_on: string, recent_wrong: string[] = []): ConceptProgress => ({
    concept_id: id,
    level,
    due_on,
    correct_count: 0,
    wrong_count: 0,
    recent_wrong,
    last_seen_at: null,
});

const bank = (...cs: Concept[]) => new Map(cs.map((c) => [c.id, c]));

describe('parseConceptId / banksToLoad', () => {
    it('從概念 id 讀出科目與年級，格式不對就回 null', () => {
        expect(parseConceptId('math.g3.fractions')).toEqual({ subject: 'math', grade: 3 });
        expect(parseConceptId('art.g3.x')).toBeNull();
        expect(parseConceptId('math.g9.x')).toBeNull();
        expect(parseConceptId('oops')).toBeNull();
    });

    it('載入孩子年級的五科，加上有進度的概念所在年級', () => {
        const keys = banksToLoad([prog('math.g2.add', 2, TODAY), prog('chinese.g3.x', 1, TODAY), prog('bad', 1, TODAY)], 3)
            .map((b) => `${b.subject}${b.grade}`)
            .sort();
        expect(keys).toEqual(['chinese3', 'english3', 'math2', 'math3', 'science3', 'social3']);
    });
});

describe('pickReviewConcepts', () => {
    const grade = [
        concept('chinese', 3, 'a'),
        concept('chinese', 3, 'b'),
        concept('chinese', 3, 'c'),
        concept('math', 3, 'a'),
        concept('english', 3, 'a'),
        concept('science', 3, 'a'),
        concept('social', 3, 'a'),
    ];

    it('全新的孩子：從自己年級的新概念出題，五科輪流', () => {
        const picks = pickReviewConcepts([], bank(...grade), grade, TODAY);
        expect(picks.map((p) => p.concept.id)).toEqual(['chinese.g3.a', 'math.g3.a', 'english.g3.a', 'science.g3.a', 'social.g3.a']);
        expect(picks.every((p) => p.reason === 'new')).toBe(true);
    });

    it('到期的概念優先（越早到期越前面），再來學習中，最後才是新概念', () => {
        const old = concept('math', 2, 'old');
        const progress = [
            prog('chinese.g3.a', 3, '2026-12-04'),
            prog('math.g2.old', 2, '2026-11-20'),
            prog('english.g3.a', 1, '2026-12-06'), // 學習中、還沒到期
            prog('science.g3.a', 4, '2026-12-25'), // 精熟、還沒到期：不出
        ];
        const picks = pickReviewConcepts(progress, bank(...grade, old), grade, TODAY);
        expect(picks.map((p) => [p.concept.id, p.reason])).toEqual([
            // 到期的兩個依科目輪流：國語在數學前面
            ['chinese.g3.a', 'due'],
            ['math.g2.old', 'due'],
            ['english.g3.a', 'learning'],
            ['chinese.g3.b', 'new'],
            ['math.g3.a', 'new'],
        ]);
    });

    it('同一科最多 2 題；別科不夠時才放寬', () => {
        const due = ['a', 'b', 'c'].map((s) => prog(`chinese.g3.${s}`, 2, TODAY));
        const picks = pickReviewConcepts(due, bank(...grade), grade, TODAY);
        expect(picks.filter((p) => p.subject === 'chinese')).toHaveLength(2);
        expect(picks).toHaveLength(5);

        const onlyChinese = grade.filter((c) => c.id.startsWith('chinese'));
        expect(pickReviewConcepts(due, bank(...onlyChinese), onlyChinese, TODAY)).toHaveLength(3);
    });

    it('題庫裡找不到的概念（題目被移除）不會出題', () => {
        const picks = pickReviewConcepts([prog('math.g3.gone', 1, TODAY)], bank(...grade), grade, TODAY);
        expect(picks.map((p) => p.concept.id)).not.toContain('math.g3.gone');
    });
});

describe('buildReviewItems / splitByConcept', () => {
    it('每個概念一題；概念不夠 5 個時前面的概念多出題，最近答錯的題目先出', () => {
        const a = concept('chinese', 3, 'a');
        const b = concept('math', 3, 'b');
        const wrongQ = a.questions![7];
        const picks = [
            { concept: a, subject: 'chinese' as const, reason: 'due' as const },
            { concept: b, subject: 'math' as const, reason: 'new' as const },
        ];
        const items = buildReviewItems(picks, new Map([[a.id, prog(a.id, 2, TODAY, [])]]), 5);
        expect(items).toHaveLength(5);
        expect(items.filter((i) => i.conceptId === a.id)).toHaveLength(3);
        expect(new Set(items.map((i) => i.question.q)).size).toBe(5);

        // 只出一題時，最近答錯的那題一定被選到
        const one = buildReviewItems([picks[0]], new Map([[a.id, prog(a.id, 2, TODAY, [])]]), 1);
        expect(one).toHaveLength(1);
        const withWrong = buildReviewItems([picks[0]], new Map([[a.id, prog(a.id, 2, TODAY, [questionKey(wrongQ)])]]), 1);
        expect(withWrong[0].question.q).toBe(wrongQ.q);
    });

    it('作答結果拆回各概念；生成題不記進錯題清單', () => {
        const items: ReviewItem[] = [
            { conceptId: 'x', key: 'k1', question: { type: 'tf', q: '1', a: true } },
            { conceptId: 'y', key: 'gen:k2', question: { type: 'tf', q: '2', a: true } },
            { conceptId: 'x', key: 'k3', question: { type: 'tf', q: '3', a: true } },
            { conceptId: 'y', key: 'gen:k4', question: { type: 'tf', q: '4', a: true } },
        ];
        const out = splitByConcept(items, [true, false, false, true]);
        expect(out.get('x')).toEqual({ correct: 1, total: 2, wrongKeys: ['k3'], rightKeys: ['k1'] });
        expect(out.get('y')).toEqual({ correct: 1, total: 2, wrongKeys: [], rightKeys: [] });
    });
});
