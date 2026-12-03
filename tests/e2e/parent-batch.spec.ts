/**
 * 家長模式：批次審核任務、設定頁收合區塊與「改完一起存」（本機測試資料庫）。
 */
import { expect, test, type Page } from '@playwright/test';
import { createFamily, type TestFamily } from './family';

/** 測試用的家長 PIN，只存在這個測試家庭裡 */
const TEST_PIN = '4826';

async function enterParentMode(page: Page, family: TestFamily) {
    await family.admin.from('profiles').update({ pin_code: TEST_PIN }).eq('id', family.parentId);
    await page.goto('/');
    await page.locator('#email').fill(family.email);
    await page.locator('#password').fill(family.password);
    await page.getByRole('button', { name: '登入', exact: true }).last().click();
    await page.getByRole('button', { name: /家長模式/ }).click();
    await page.getByPlaceholder('● ● ● ●').fill(TEST_PIN);
    await page.getByPlaceholder('● ● ● ●').press('Enter');
    await expect(page.getByRole('heading', { name: '審核中心' })).toBeVisible();
}

async function addCompletedQuests(family: TestFamily, childId: string, quests: { title: string; points: number }[]) {
    const { data, error } = await family.admin
        .from('quests')
        .insert(quests.map((q) => ({ title: q.title, reward_points: q.points, created_by: family.parentId })))
        .select('id');
    if (error) throw error;
    const now = new Date().toISOString();
    const logs = (data ?? []).map((q: { id: string }) => ({ user_id: childId, quest_id: q.id, status: 'completed', completed_at: now }));
    const inserted = await family.admin.from('daily_logs').insert(logs);
    if (inserted.error) throw inserted.error;
}

const logStatuses = async (family: TestFamily, childId: string) =>
    ((await family.admin.from('daily_logs').select('status').eq('user_id', childId)).data ?? []).map((r: { status: string }) => r.status).sort();

test('批次審核：篩選孩子、全選通過，另一個孩子勾一個拒絕', async ({ page }) => {
    const family = await createFamily([{ name: '小明', stars: 0 }, { name: '小華', stars: 0 }]);
    const [ming, hua] = family.children;
    await addCompletedQuests(family, ming.id, [{ title: '刷牙', points: 2 }, { title: '整理書包', points: 3 }]);
    await addCompletedQuests(family, hua.id, [{ title: '練琴', points: 5 }, { title: '洗碗', points: 4 }]);
    await enterParentMode(page, family);

    await expect(page.getByText('已選 0 / 4')).toBeVisible();
    await page.getByRole('group', { name: '依孩子篩選' }).getByRole('button', { name: '小明 (2)' }).click();
    await page.getByRole('checkbox', { name: '全選' }).check();
    await page.getByRole('button', { name: '✓ 批次通過 (2)' }).click();

    await expect(page.getByText('刷牙')).toHaveCount(0);
    expect(await logStatuses(family, ming.id)).toEqual(['verified', 'verified']);
    expect((await family.admin.rpc('get_child_star_balance', { child_id: ming.id })).data).toBe(5);

    // 小明的都審完了，篩選自動回到全部
    await expect(page.getByText('已選 0 / 2')).toBeVisible();
    await page.getByRole('checkbox', { name: '選取 小華 的「洗碗」' }).check();
    page.once('dialog', (d) => void d.accept());
    await page.getByRole('button', { name: '✗ 批次拒絕 (1)' }).click();

    await expect(page.getByText('洗碗')).toHaveCount(0);
    await expect(page.getByText('練琴')).toBeVisible();
    expect(await logStatuses(family, hua.id)).toEqual(['completed', 'pending']);
});

test('設定頁：區塊預設收起來，怪獸商店改好幾隻後按一次儲存', async ({ page }) => {
    const family = await createFamily([{ name: '小美', stars: 0 }]);
    await enterParentMode(page, family);
    await page.getByRole('button', { name: '設定' }).click();

    const shopHeader = page.getByRole('button', { name: /怪獸商店/ });
    await expect(shopHeader).toHaveAttribute('aria-expanded', 'false');
    await expect(page.getByLabel('活存日利率')).toHaveCount(0);
    await expect(shopHeader).toContainText('已上架 0 /');

    await shopHeader.click();
    await page.getByRole('button', { name: '全部上架' }).click();
    const firstPrice = page.getByLabel(/ 售價$/).first();
    await firstPrice.fill('25');
    await firstPrice.blur();
    await expect(page.getByText('有未儲存的變更')).toBeVisible();
    await expect(shopHeader).toContainText('未儲存');

    // 還沒存就換分頁：會問，按取消留下來
    page.once('dialog', (d) => void d.dismiss());
    await page.getByRole('button', { name: '孩子進度' }).click();
    await expect(page.getByText('有未儲存的變更')).toBeVisible();

    await page.getByRole('button', { name: '儲存設定' }).click();
    await expect(page.getByText('設定已更新！')).toBeVisible();
    await expect(page.getByText('有未儲存的變更')).toHaveCount(0);

    const { data: rows } = await family.admin.from('monster_shop_items').select('price, is_enabled').eq('family_id', family.familyId);
    const total = await page.getByLabel(/ 售價$/).count();
    expect(rows).toHaveLength(total);
    expect(rows!.every((r: { is_enabled: boolean }) => r.is_enabled)).toBe(true);
    expect(rows!.filter((r: { price: number }) => r.price === 25)).toHaveLength(1);
});
