import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { Concept, ConceptGrade, ConceptSubject } from '../types';

const TODAY = '2026-12-05';
const mocks = vi.hoisted(() => ({
    claimedRows: [] as unknown[],
    recordRound: vi.fn(),
    earnStars: vi.fn(),
}));

// star_transactions 查詢：select().eq().eq().like().gte().limit() 最後回傳資料
vi.mock('../../../lib/supabase', () => {
    const chain: Record<string, unknown> = {};
    for (const m of ['select', 'eq', 'like', 'gte']) chain[m] = () => chain;
    chain.limit = () => Promise.resolve({ data: mocks.claimedRows, error: null });
    return { supabase: { from: () => chain }, getTodayDate: () => TODAY };
});
vi.mock('../../../lib/stars', () => ({ earnStars: mocks.earnStars }));
vi.mock('../useChildGrade', () => ({ useChildGrade: () => ({ data: 3, isLoading: false }) }));
vi.mock('../useConceptProgress', () => ({
    useConceptProgress: () => ({ map: new Map(), rows: [], missing: false, isLoading: false, recordRound: mocks.recordRound }),
}));

const concept = (subject: ConceptSubject, grade: ConceptGrade): Concept => ({
    id: `${subject}.g${grade}.only`,
    grade,
    unit: '單元',
    title: `${subject}概念`,
    summary: '',
    questions: [{ type: 'tf', q: `${subject} 是對的嗎？`, a: true }],
});
vi.mock('../loadConcepts', async (orig) => ({
    ...(await orig<typeof import('../loadConcepts')>()),
    hasGradeContent: () => true,
    loadGradeConcepts: async (subject: ConceptSubject, grade: ConceptGrade) => [concept(subject, grade)],
}));

import { DailyReview } from '../DailyReview';

const renderReview = () =>
    render(
        <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
            <DailyReview userId="kid" />
        </QueryClientProvider>,
    );

/** 每題都按「對」，答對後按下一題／看結果 */
async function answerAll() {
    for (let i = 0; i < 5; i++) {
        fireEvent.click(await screen.findByRole('button', { name: '對' }));
        fireEvent.click(await screen.findByRole('button', { name: i === 4 ? '看結果' : '下一題' }));
    }
}

describe('DailyReview', () => {
    beforeEach(() => {
        mocks.claimedRows = [];
        mocks.recordRound.mockReset().mockImplementation(async (id: string) => ({ concept_id: id, level: 1, due_on: TODAY }));
        mocks.earnStars.mockReset().mockResolvedValue({ awarded: 10, requested: 10, left_today: 290 });
    });

    it('列出今天五科的概念，做完記錄熟悉度並發 10 星幣', async () => {
        renderReview();
        const list = await screen.findByRole('list', { name: '今天的概念' });
        expect(list.querySelectorAll('li')).toHaveLength(5);
        expect(screen.getByText(/做完就有 10 星幣/)).toBeInTheDocument();

        fireEvent.click(screen.getByRole('button', { name: '開始今日複習' }));
        await answerAll();

        expect(await screen.findByText('今日複習完成！')).toBeInTheDocument();
        expect(screen.getByText('第一次就答對 5 / 5 題')).toBeInTheDocument();
        expect(screen.getByText('+10 星幣')).toBeInTheDocument();
        expect(mocks.recordRound).toHaveBeenCalledTimes(5);
        expect(mocks.recordRound).toHaveBeenCalledWith('chinese.g3.only', { correct: 1, total: 1, wrongKeys: [], rightKeys: [expect.any(String)] });
        expect(mocks.earnStars).toHaveBeenCalledWith('kid', 10, 'concept_review', '今日複習完成：答對 5/5 題');
    });

    it('今天領過了：可以再練，但不會再發星幣', async () => {
        mocks.claimedRows = [{ id: 'tx' }];
        renderReview();
        fireEvent.click(await screen.findByRole('button', { name: '再複習一輪' }));
        await answerAll();
        expect(await screen.findByText('今日複習完成！')).toBeInTheDocument();
        expect(mocks.earnStars).not.toHaveBeenCalled();
        expect(screen.queryByText(/星幣/)).not.toBeInTheDocument();
    });

    it('到每日上限時告訴孩子明天再來', async () => {
        mocks.earnStars.mockResolvedValue({ awarded: 0, requested: 10, left_today: 0 });
        renderReview();
        fireEvent.click(await screen.findByRole('button', { name: '開始今日複習' }));
        await answerAll();
        await waitFor(() => expect(screen.getByText(/已經到上限囉/)).toBeInTheDocument());
    });
});
