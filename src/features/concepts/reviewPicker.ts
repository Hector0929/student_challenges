// 每日任務廣場的「今日複習」：每天 5 題、跨科混合。
// 規格見 docs/specs/CONCEPT_BANK_SPEC.md 第 7 節：到期的概念優先，不足時補「學習中」，再不足補孩子年級的新概念。
// 這裡只放純函式，方便測試。

import { pickQuestions } from './pickQuestions';
import type { ConceptProgress, RoundResult } from './srs';
import { CONCEPT_GRADES, type Concept, type ConceptGrade, type ConceptSubject, type PlayableQuestion } from './types';

export const DAILY_REVIEW_SIZE = 5;
export const DAILY_REVIEW_STARS = 10;
/** 學習項目 id，也是發星幣時的 game_id（群島靠它判斷今天做過沒） */
export const DAILY_REVIEW_ID = 'concept_review';
/** 完成獎勵的描述開頭，用來和「練滿 3 分鐘」的獎勵分開 */
export const DAILY_REVIEW_REWARD_PREFIX = '今日複習完成';
/** 同一科最多幾題（候選不夠時才放寬） */
const MAX_PER_SUBJECT = 2;

const SUBJECTS: ConceptSubject[] = ['chinese', 'math', 'english', 'science', 'social'];

export type ReviewReason = 'due' | 'learning' | 'new';

export interface ReviewPick {
    concept: Concept;
    subject: ConceptSubject;
    reason: ReviewReason;
}

export interface ReviewItem extends PlayableQuestion {
    conceptId: string;
}

/** 概念 id 的格式是 <subject>.g<grade>.<slug> */
export function parseConceptId(id: string): { subject: ConceptSubject; grade: ConceptGrade } | null {
    const m = /^([a-z]+)\.g(\d)\./.exec(id);
    if (!m) return null;
    const subject = m[1] as ConceptSubject;
    const grade = Number(m[2]) as ConceptGrade;
    return SUBJECTS.includes(subject) && CONCEPT_GRADES.includes(grade) ? { subject, grade } : null;
}

/** 要下載哪些「科目＋年級」題庫：孩子年級的五科，加上有進度的概念所在的題庫 */
export function banksToLoad(progress: ConceptProgress[], grade: ConceptGrade): Array<{ subject: ConceptSubject; grade: ConceptGrade }> {
    const keys = new Map<string, { subject: ConceptSubject; grade: ConceptGrade }>();
    for (const subject of SUBJECTS) keys.set(`${subject}.${grade}`, { subject, grade });
    for (const p of progress) {
        const parsed = parseConceptId(p.concept_id);
        if (parsed) keys.set(`${parsed.subject}.${parsed.grade}`, parsed);
    }
    return [...keys.values()];
}

/** 讓科目輪流出現：國語、數學、英語…再回到國語 */
function interleaveBySubject<T extends { subject: ConceptSubject }>(list: T[]): T[] {
    const buckets = SUBJECTS.map((s) => list.filter((x) => x.subject === s));
    const out: T[] = [];
    for (let i = 0; out.length < list.length; i++) for (const b of buckets) if (b[i]) out.push(b[i]);
    return out;
}

/**
 * 選出今天要複習的概念（最多 size 個，不重複）。
 * @param concepts 已載入的概念（孩子年級的五科＋有進度的概念）
 * @param gradeConcepts 孩子年級的概念，依題庫順序；用來補新概念
 */
export function pickReviewConcepts(
    progress: ConceptProgress[],
    concepts: Map<string, Concept>,
    gradeConcepts: Concept[],
    today: string,
    size = DAILY_REVIEW_SIZE,
): ReviewPick[] {
    const withConcept = progress
        .map((p) => ({ p, concept: concepts.get(p.concept_id), parsed: parseConceptId(p.concept_id) }))
        .filter((x): x is { p: ConceptProgress; concept: Concept; parsed: { subject: ConceptSubject; grade: ConceptGrade } } => !!x.concept && !!x.parsed);

    const due = withConcept
        .filter((x) => x.p.due_on <= today)
        .sort((a, b) => a.p.due_on.localeCompare(b.p.due_on) || a.p.level - b.p.level)
        .map((x) => ({ concept: x.concept, subject: x.parsed.subject, reason: 'due' as const }));
    const learning = withConcept
        .filter((x) => x.p.due_on > today && x.p.level <= 1)
        .sort((a, b) => a.p.due_on.localeCompare(b.p.due_on))
        .map((x) => ({ concept: x.concept, subject: x.parsed.subject, reason: 'learning' as const }));
    const seen = new Set(progress.map((p) => p.concept_id));
    const fresh = interleaveBySubject(
        gradeConcepts
            .filter((c) => !seen.has(c.id))
            .map((c) => ({ concept: c, subject: parseConceptId(c.id)?.subject ?? 'chinese', reason: 'new' as const })),
    );

    const tiers = [interleaveBySubject(due), interleaveBySubject(learning), fresh];
    const picked: ReviewPick[] = [];
    const perSubject = new Map<ConceptSubject, number>();
    const take = (x: ReviewPick) => {
        picked.push(x);
        perSubject.set(x.subject, (perSubject.get(x.subject) ?? 0) + 1);
    };
    const has = (x: ReviewPick) => picked.some((p) => p.concept.id === x.concept.id);

    // 第一輪：同一科最多 2 題；第二輪：候選不夠就放寬
    for (const strict of [true, false]) {
        for (const tier of tiers) {
            for (const x of tier) {
                if (picked.length >= size) return picked;
                if (has(x)) continue;
                if (strict && (perSubject.get(x.subject) ?? 0) >= MAX_PER_SUBJECT) continue;
                take(x);
            }
        }
    }
    return picked;
}

/** 每個概念出一題；概念不到 size 個時，前面的概念多出幾題 */
export function buildReviewItems(picks: ReviewPick[], progress: Map<string, ConceptProgress>, size = DAILY_REVIEW_SIZE, rand: () => number = Math.random): ReviewItem[] {
    if (!picks.length) return [];
    const counts = picks.map((_, i) => Math.floor(size / picks.length) + (i < size % picks.length ? 1 : 0));
    return picks.flatMap((pick, i) =>
        pickQuestions(pick.concept, progress.get(pick.concept.id)?.recent_wrong ?? [], counts[i], rand).map((q) => ({ ...q, conceptId: pick.concept.id })),
    );
}

/** 把一整輪的作答結果拆回各個概念，分別更新熟悉度 */
export function splitByConcept(items: ReviewItem[], firstTry: boolean[]): Map<string, RoundResult> {
    const out = new Map<string, RoundResult>();
    items.forEach((it, i) => {
        const r = out.get(it.conceptId) ?? { correct: 0, total: 0, wrongKeys: [], rightKeys: [] };
        r.total++;
        const generated = it.key.startsWith('gen:');
        if (firstTry[i]) {
            r.correct++;
            if (!generated) r.rightKeys.push(it.key);
        } else if (!generated) {
            r.wrongKeys.push(it.key);
        }
        out.set(it.conceptId, r);
    });
    return out;
}
