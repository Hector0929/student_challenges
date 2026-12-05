/**
 * 家長的「學習報表」：讀得到同家庭孩子的熟悉度和今日複習紀錄，別人家的看不到。
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { createFamily, setParentPin, type TestFamily } from './family';
import { questionKey } from '../../src/features/concepts/pickQuestions';
import type { GradeBank } from '../../src/features/concepts/types';

const TEST_PIN = '4826';
const chineseG3 = JSON.parse(readFileSync(resolve(import.meta.dirname, '../../src/features/concepts/content/chinese/g3.json'), 'utf8')) as GradeBank;
const punctuation = chineseG3.concepts.find((c) => c.id === 'chinese.g3.punctuation')!;
const wrongQ = punctuation.questions![0];

async function enterParentMode(page: Page, f: TestFamily) {
    await setParentPin(f, TEST_PIN);
    await page.goto('/');
    await page.locator('#email').fill(f.email);
    await page.locator('#password').fill(f.password);
    await page.getByRole('button', { name: '登入', exact: true }).last().click();
    await page.getByRole('button', { name: /家長模式/ }).click();
    await page.getByPlaceholder('● ● ● ●').fill(TEST_PIN);
    await page.getByPlaceholder('● ● ● ●').press('Enter');
    await expect(page.getByRole('heading', { name: '審核中心' })).toBeVisible();
}

const daysAgo = (n: number) => new Date(Date.now() - n * 24 * 60 * 60 * 1000).toISOString();

test('學習報表：各科概況、卡住的概念、今日複習出席；可以切換孩子', async ({ page }) => {
    const f = await createFamily([
        { name: '小安', stars: 0 },
        { name: '小樂', stars: 0 },
    ]);
    const an = f.children[0];
    await f.admin.from('profiles').update({ grade: 3 }).eq('id', an.id);
    await f.admin.from('concept_progress').insert([
        { user_id: an.id, concept_id: 'chinese.g3.punctuation', level: 1, due_on: '2026-01-01', correct_count: 1, wrong_count: 5, recent_wrong: [questionKey(wrongQ)], last_seen_at: daysAgo(0) },
        { user_id: an.id, concept_id: 'chinese.g3.word-bank', level: 4, due_on: '2099-01-01', correct_count: 20, wrong_count: 1, recent_wrong: [], last_seen_at: daysAgo(1) },
        { user_id: an.id, concept_id: 'math.g3.add-4digit', level: 3, due_on: '2099-01-01', correct_count: 9, wrong_count: 1, recent_wrong: [], last_seen_at: daysAgo(20) },
    ]);
    await f.admin.from('star_transactions').insert([
        { user_id: an.id, amount: 10, type: 'earn', game_id: 'concept_review', description: '今日複習完成：答對 4/5 題', created_at: daysAgo(0) },
        { user_id: an.id, amount: 10, type: 'earn', game_id: 'concept_review', description: '今日複習完成：答對 5/5 題', created_at: daysAgo(2) },
        // 練滿 3 分鐘的獎勵不算「做完今日複習」
        { user_id: an.id, amount: 10, type: 'earn', game_id: 'concept_review', description: '學習完成獎勵: 今日複習 (3分鐘)', created_at: daysAgo(3) },
    ]);

    await enterParentMode(page, f);
    await page.getByRole('button', { name: '學習報表' }).click();
    await page.getByRole('tab', { name: '小安' }).click();

    await expect(page.getByText('練過的概念').locator('..')).toContainText('3');
    await expect(page.getByText('熟悉以上').locator('..')).toContainText('2');
    await expect(page.getByText('今天該複習').locator('..')).toContainText('1');
    await expect(page.getByText('最近 14 天做了 2 天')).toBeVisible();

    const subjects = page.getByRole('region', { name: '各科概況（三年級）' });
    await expect(subjects).toContainText(`練過 2 / ${chineseG3.concepts.length} 個`);
    await expect(subjects.getByRole('img', { name: '還沒練 ' + (chineseG3.concepts.length - 2) + ' 個、學習中 1 個、精熟 1 個' })).toBeVisible();

    const stuck = page.getByRole('region', { name: '需要多陪一下的概念' });
    await expect(stuck).toContainText('標點驛站');
    await expect(stuck).toContainText('答錯 5 / 6 題');
    await expect(stuck).toContainText(wrongQ.q);

    const recent = page.getByRole('region', { name: '最近 7 天練過' });
    await expect(recent).toContainText('標點驛站');
    await expect(recent).toContainText('字詞寶庫');
    await expect(recent).not.toContainText('四位數加法');

    // 另一個孩子：還沒設定年級、沒有紀錄
    await page.getByRole('tab', { name: '小樂' }).click();
    await expect(page.getByText(/小樂還沒設定年級/)).toBeVisible();
    await expect(page.getByText('目前沒有卡住的概念 👍')).toBeVisible();
    await expect(page.getByText('這週還沒有練習紀錄。')).toBeVisible();
    await expect(page.getByText('最近 14 天做了 0 天')).toBeVisible();
});

test('別人家的家長讀不到我家孩子的熟悉度', async () => {
    const mine = await createFamily([{ name: '小安', stars: 0 }]);
    await mine.admin.from('concept_progress').insert({ user_id: mine.children[0].id, concept_id: 'chinese.g3.punctuation', level: 2 });
    const other = await createFamily([{ name: '別人', stars: 0 }]);
    const { createClient } = await import('@supabase/supabase-js');
    const { localSupabase } = await import('../e2e-db/localSupabase');
    const env = localSupabase();
    const c = createClient(env.url, env.anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
    await c.auth.signInWithPassword({ email: other.email, password: other.password });
    const { data } = await c.from('concept_progress').select('concept_id').eq('user_id', mine.children[0].id);
    expect(data ?? []).toEqual([]);
});
