/**
 * 每日任務廣場的「今日複習」：到期的概念先出、做完記錄熟悉度、第一輪發 10 星幣（每天一次）。
 */
import { expect, test, type Page } from '@playwright/test';
import { createFamily, type TestFamily } from './family';

const DUE_CONCEPT = 'math.g3.add-4digit';

async function signInAsChild(page: Page, f: TestFamily, child: string) {
    await page.goto('/');
    await page.locator('#email').fill(f.email);
    await page.locator('#password').fill(f.password);
    await page.getByRole('button', { name: '登入', exact: true }).last().click();
    await page.getByRole('button', { name: new RegExp(child) }).first().click();
}

/** 不管題型，先隨便答；答錯兩次會公布答案，最後按「下一題」或「看結果」 */
async function answerOne(page: Page) {
    const box = page.locator('div.h-full.overflow-y-auto.bg-slate-50');
    const next = box.getByRole('button', { name: /^(下一題|看結果)$/ });
    for (let attempt = 0; attempt < 3 && !(await next.isVisible()); attempt++) {
        const tf = box.getByRole('button', { name: '對', exact: true });
        const input = box.getByLabel('答案');
        const confirm = box.getByRole('button', { name: '確定' });
        if (await tf.isVisible()) {
            const enabled = (await tf.isEnabled()) ? tf : box.getByRole('button', { name: '錯', exact: true });
            await enabled.click();
        } else if (await input.isVisible()) {
            await input.fill('不知道');
            await confirm.click();
        } else if (await confirm.isVisible()) {
            // 排序題：把詞依序點上去再送出
            const pool = box.locator('div.flex.flex-col.gap-3 > div.flex.flex-wrap.gap-2 > button:enabled');
            while ((await pool.count()) > 0) await pool.first().click();
            await confirm.click();
        } else {
            // 選擇題：點第一個還能按的選項
            await box.locator('div.grid.gap-3 > button:enabled').first().click();
        }
    }
    await next.click();
}

test('今日複習：到期的概念先出，做完記錄熟悉度、發一次星幣', async ({ page }) => {
    test.setTimeout(90_000);
    const f = await createFamily([{ name: '小美', stars: 0 }]);
    const kid = f.children[0].id;
    await f.admin.from('profiles').update({ grade: 3 }).eq('id', kid);
    await f.admin.from('concept_progress').insert({ user_id: kid, concept_id: DUE_CONCEPT, level: 2, due_on: '2026-01-01', recent_wrong: [] });

    await signInAsChild(page, f, '小美');
    const all = page.getByRole('region', { name: '全部學習' });
    await all.getByRole('tab', { name: /國語/ }).click();
    await all.getByRole('button', { name: /^今日複習 每天 5 題/ }).click();
    await page.getByRole('button', { name: '開始練習!' }).click();

    const list = page.getByRole('list', { name: '今天的概念' });
    await expect(list.getByRole('listitem')).toHaveCount(5);
    await expect(list.getByRole('listitem').first()).toContainText('該複習');
    await expect(page.getByText(/做完就有 10 星幣/)).toBeVisible();

    await page.getByRole('button', { name: '開始今日複習' }).click();
    for (let i = 0; i < 5; i++) await answerOne(page);

    await expect(page.getByRole('heading', { name: '今日複習完成！' })).toBeVisible();
    await expect(page.getByText('+10 星幣')).toBeVisible();

    const tx = (await f.admin.from('star_transactions').select('amount, game_id, description').eq('user_id', kid).eq('game_id', 'concept_review')).data!;
    expect(tx).toEqual([expect.objectContaining({ amount: 10, description: expect.stringMatching(/^今日複習完成：答對 \d\/5 題$/) })]);
    const rows = (await f.admin.from('concept_progress').select('concept_id, due_on, last_seen_at').eq('user_id', kid)).data!;
    expect(rows).toHaveLength(5);
    expect(rows.find((r) => r.concept_id === DUE_CONCEPT)!.last_seen_at).not.toBeNull();

    // 再做一輪：不會再發星幣
    await page.getByRole('button', { name: '好' }).click();
    await expect(page.getByText(/今天的星幣已經領過了/)).toBeVisible();
    await page.getByRole('button', { name: '再複習一輪' }).click();
    for (let i = 0; i < 5; i++) await answerOne(page);
    await expect(page.getByRole('heading', { name: '今日複習完成！' })).toBeVisible();
    await expect(page.getByText('+10 星幣')).toBeHidden();
    expect((await f.admin.from('star_transactions').select('id').eq('user_id', kid).eq('game_id', 'concept_review')).data).toHaveLength(1);
});
