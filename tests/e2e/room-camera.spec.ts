/**
 * 房間的放大、縮小、拖動畫面；放大之後拖東西搬家還是正常（本機測試資料庫）。
 */
import { expect, test, type Page } from '@playwright/test';
import { createFamily } from './family';

test.use({ launchOptions: { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] } });

async function openRoom(page: Page) {
    const family = await createFamily([{ name: '小鏡', stars: 0 }]);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');
    await page.locator('#email').fill(family.email);
    await page.locator('#password').fill(family.password);
    await page.getByRole('button', { name: '登入', exact: true }).last().click();
    await page.getByTitle('小鏡 的首頁').click();
    await page.getByRole('button', { name: '我的房間' }).click();
    const scene = page.getByRole('img', { name: '我的房間' });
    await expect(scene).toBeVisible();
    return { family, kid: family.children[0], scene };
}

const viewBox = async (page: Page) =>
    (await page.getByRole('img', { name: '我的房間' }).getAttribute('data-viewbox'))!.split(' ').map(Number) as [number, number, number, number];

test('按鈕放大、拖空地移動畫面、滾輪縮小、看整個房間', async ({ page }) => {
    const { scene } = await openRoom(page);
    const full = await viewBox(page);
    expect(full).toEqual([-84, -20, 648, 448]);
    await expect(page.getByRole('button', { name: '縮小' })).toBeDisabled();

    await page.getByRole('button', { name: '放大' }).click();
    const zoomed = await viewBox(page);
    expect(zoomed[2]).toBeCloseTo(648 / 1.4, 1);

    // 在左上角的草地上（不是家具）往右拖：畫面往左邊移
    const box = (await scene.boundingBox())!;
    await page.mouse.move(box.x + 60, box.y + 60);
    await page.mouse.down();
    await page.mouse.move(box.x + 160, box.y + 90, { steps: 8 });
    await page.mouse.up();
    const panned = await viewBox(page);
    expect(panned[0]).toBeLessThan(zoomed[0]);
    expect(panned[2]).toBeCloseTo(zoomed[2], 1);

    // 滾輪往下＝縮小
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.wheel(0, 400);
    await expect.poll(async () => (await viewBox(page))[2]).toBeGreaterThan(panned[2]);

    await page.getByRole('button', { name: '放大' }).click();
    await page.getByRole('button', { name: '看整個房間' }).click();
    expect(await viewBox(page)).toEqual(full);
});

test('放大之後拖自己搬家，位置正確存起來', async ({ page }) => {
    const { family, kid } = await openRoom(page);
    await page.getByRole('button', { name: '放大' }).click();
    await page.getByRole('button', { name: '放大' }).click();

    const me = page.locator('[aria-label="我自己"]');
    const b = (await me.boundingBox())!;
    // 從腳底附近抓住，往右下拖一段
    const sx = b.x + b.width / 2;
    const sy = b.y + b.height * 0.85;
    await page.mouse.move(sx, sy);
    await page.mouse.down();
    await page.mouse.move(sx + 90, sy + 45, { steps: 10 });
    await page.mouse.up();

    await expect(page.getByText('已自動儲存')).toBeVisible({ timeout: 5000 });
    const saved = (await family.admin.from('profiles').select('room_config').eq('id', kid.id).single()).data?.room_config as { me: [number, number] };
    expect(saved.me).not.toEqual([3, 3]);
    // 往畫面右下拖＝x 變大（等角格子 x 往右下）
    expect(saved.me[0]).toBeGreaterThan(3);
});

test.describe('平板觸控', () => {
    test.use({ hasTouch: true });

    test('兩指張開放大、兩指一起移動拖畫面', async ({ page }) => {
        const { scene } = await openRoom(page);
        const box = (await scene.boundingBox())!;
        const cx = box.x + box.width / 2;
        const cy = box.y + box.height / 2;
        const cdp = await page.context().newCDPSession(page);
        const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', pts: [number, number][]) =>
            cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });

        // 兩指從相距 80 張開到 240（3 倍），中點不動
        await touch('touchStart', [[cx - 40, cy], [cx + 40, cy]]);
        for (let i = 1; i <= 8; i++) {
            const d = 40 + (80 * i) / 8;
            await touch('touchMove', [[cx - d, cy], [cx + d, cy]]);
        }
        await touch('touchEnd', []);
        const zoomed = await viewBox(page);
        expect(648 / zoomed[2]).toBeGreaterThan(2.5);

        // 兩指一起往左移：畫面往右邊看
        await touch('touchStart', [[cx - 60, cy], [cx + 60, cy]]);
        for (let i = 1; i <= 6; i++) await touch('touchMove', [[cx - 60 - i * 15, cy], [cx + 60 - i * 15, cy]]);
        await touch('touchEnd', []);
        const moved = await viewBox(page);
        expect(moved[0]).toBeGreaterThan(zoomed[0]);
        expect(moved[2]).toBeCloseTo(zoomed[2], 0);
    });
});
