/**
 * 房間擴建：在房間抽屜一路從 7×7 擴建到 9×9；商店裡 9×9 要先有 8×8 才能買（本機測試資料庫）。
 */
import { expect, test, type Page } from '@playwright/test';
import { createFamily, type TestFamily } from './family';

async function loginAsChild(page: Page, family: TestFamily, childName: string) {
    await page.goto('/');
    await page.locator('#email').fill(family.email);
    await page.locator('#password').fill(family.password);
    await page.getByRole('button', { name: '登入', exact: true }).last().click();
    await page.getByTitle(`${childName} 的首頁`).click();
}

test('在房間裡擴建：7×7 → 8×8 → 9×9，扣 1500 星幣', async ({ page }) => {
    const family = await createFamily([{ name: '小芳', stars: 1600 }]);
    const kid = family.children[0];
    await loginAsChild(page, family, '小芳');
    await page.getByRole('button', { name: '我的房間' }).click();
    await page.getByRole('tab', { name: '牆壁地板' }).click();

    const sizeBox = page.getByRole('region', { name: '房間大小' });
    await expect(sizeBox).toContainText('現在是 7×7');
    await sizeBox.getByRole('button', { name: /500/ }).click();
    await sizeBox.getByRole('button', { name: '擴建！' }).click();
    await expect(page.getByRole('status').filter({ hasText: '房間擴建成 8×8 了！' })).toBeVisible();
    await expect(sizeBox).toContainText('現在是 8×8');

    await sizeBox.getByRole('button', { name: /1,000/ }).click();
    await sizeBox.getByRole('button', { name: '擴建！' }).click();
    await expect(sizeBox).toContainText('現在是 9×9');
    await expect(sizeBox).toContainText('已經是最大的房間了！');

    const owned = (await family.admin.from('profiles').select('owned_cosmetics').eq('id', kid.id).single()).data?.owned_cosmetics;
    expect(owned).toEqual(['room:size8', 'room:size9']);
    expect((await family.admin.rpc('get_child_star_balance', { child_id: kid.id })).data).toBe(100);
});

test('商店裡 9×9 要先擴建 8×8', async ({ page }) => {
    const family = await createFamily([{ name: '小強', stars: 2000 }]);
    await loginAsChild(page, family, '小強');
    await page.getByRole('button', { name: '商店街' }).click();
    await page.getByRole('tab', { name: /裝扮小舖/ }).click();

    const section = page.getByRole('region', { name: '房間擴建' });
    const nine = section.getByRole('button', { name: '用 1000 星幣買房間擴建 9×9' });
    await expect(nine).toBeDisabled();
    await expect(nine).toContainText('先擴建 8×8');

    await section.getByRole('button', { name: '用 500 星幣買房間擴建 8×8' }).click();
    await expect(page.getByRole('status').filter({ hasText: '買到房間擴建 8×8了' })).toBeVisible();
    await expect(nine).toBeEnabled();
});
