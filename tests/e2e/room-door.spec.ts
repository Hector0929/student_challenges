/**
 * 從我的房間出門到院子，再返回房間（本機測試資料庫）。
 */
import { expect, test } from '@playwright/test';
import { createFamily } from './family';

test('鍵盤可及的房門按鈕開啟院子，回房間後房間仍在', async ({ page }) => {
    const family = await createFamily([{ name: '小院', stars: 0 }]);
    await page.setViewportSize({ width: 412, height: 880 });
    await page.goto('/');
    await page.locator('#email').fill(family.email);
    await page.locator('#password').fill(family.password);
    await page.getByRole('button', { name: '登入', exact: true }).last().click();
    await page.getByTitle('小院 的首頁').click();
    await page.getByRole('button', { name: '我的房間' }).click();

    const door = page.getByRole('button', { name: '出門到院子' });
    await expect(door).toBeVisible();
    await door.focus();
    await page.keyboard.press('Enter');

    const yard = page.getByRole('dialog', { name: '小院 的院子' });
    await expect(yard).toBeVisible();
    const canvas = page.locator('.yard-scene canvas');
    if (await canvas.count()) {
        await expect(canvas).toBeVisible();
        const bounds = await canvas.boundingBox();
        expect(bounds).not.toBeNull();
        expect(bounds!.x).toBeGreaterThanOrEqual(0);
        expect(bounds!.y).toBeGreaterThanOrEqual(0);
        expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(412);
        expect(bounds!.y + bounds!.height).toBeLessThanOrEqual(880);
    } else {
        await expect(yard.getByText('這台裝置沒辦法顯示 3D 院子')).toBeVisible();
    }

    await page.getByRole('button', { name: '回房間', exact: true }).click();
    await expect(yard).toBeHidden();
    await expect(page.getByRole('img', { name: '我的房間' })).toBeVisible();
});
