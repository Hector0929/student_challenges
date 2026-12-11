/**
 * 從我的房間出門到院子，再返回房間（本機測試資料庫）。
 */
import { expect, test, type Page } from '@playwright/test';
import { createFamily } from './family';

test.use({ launchOptions: { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] } });

async function openRoom(page: Page, children = [{ name: '小院', stars: 0 }]) {
    const family = await createFamily(children);
    await page.setViewportSize({ width: 412, height: 880 });
    await page.goto('/');
    await page.locator('#email').fill(family.email);
    await page.locator('#password').fill(family.password);
    await page.getByRole('button', { name: '登入', exact: true }).last().click();
    await page.getByTitle('小院 的首頁').click();
    await page.getByRole('button', { name: '我的房間' }).click();
    await expect(page.locator('.room-scene canvas')).toBeVisible();
    return family;
}

test('手機上可從房間出門、走到房子門口回房，並保留房間', async ({ page }) => {
    await openRoom(page);
    const door = page.getByRole('button', { name: '出門到院子' });
    await expect(door).toBeVisible();
    await door.focus();
    await page.keyboard.press('Enter');

    const yard = page.getByRole('dialog', { name: '小院 的院子' });
    await expect(yard).toBeVisible();
    const canvas = page.locator('.yard-scene canvas');
    await expect(canvas).toBeVisible();
    const bounds = (await canvas.boundingBox())!;
    expect(bounds.x).toBeGreaterThanOrEqual(0);
    expect(bounds.y).toBeGreaterThanOrEqual(0);
    expect(bounds.x + bounds.width).toBeLessThanOrEqual(412);
    expect(bounds.y + bounds.height).toBeLessThanOrEqual(880);
    await test.info().attach('手機院子畫面', { body: await page.screenshot(), contentType: 'image/png' });

    const player = page.locator('[aria-label="院子裡的我"]');
    await expect.poll(async () => (await player.boundingBox())?.width ?? 0).toBeGreaterThan(0);
    const beforeZoom = (await player.boundingBox())!;
    await page.getByRole('button', { name: '放大院子' }).click();
    await expect.poll(async () => (await player.boundingBox())?.width ?? 0).toBeGreaterThan(beforeZoom.width);
    const beforePan = (await player.boundingBox())!;
    await page.mouse.move(bounds.x + bounds.width * 0.7, bounds.y + bounds.height * 0.7);
    await page.mouse.down();
    await page.mouse.move(bounds.x + bounds.width * 0.6, bounds.y + bounds.height * 0.7, { steps: 4 });
    await page.mouse.up();
    await expect.poll(async () => {
        const next = await player.boundingBox();
        return next ? Math.abs(next.x - beforePan.x) : 0;
    }).toBeGreaterThan(5);
    await page.getByRole('button', { name: '看整個院子' }).click();
    const initial = (await player.boundingBox())!;
    await canvas.click({ position: { x: bounds.width * 0.6, y: bounds.height * 0.53 } });
    await expect.poll(async () => {
        const next = await player.boundingBox();
        return next ? Math.hypot(next.x - initial.x, next.y - initial.y) : 0;
    }).toBeGreaterThan(5);

    await page.getByRole('button', { name: '走到房子門口' }).click();
    await expect(yard).toBeHidden();
    await expect(page.getByRole('img', { name: '我的房間' })).toBeVisible();
});

test('拜訪兄弟姊妹的房間也可以進出只讀院子', async ({ page }) => {
    await openRoom(page, [{ name: '小院', stars: 0 }, { name: '小樹', stars: 0 }]);
    await page.getByRole('button', { name: '拜訪' }).click();
    await page.getByRole('group', { name: '去誰的房間' }).getByRole('button', { name: /小樹/ }).click();
    const visit = page.getByRole('dialog', { name: '參觀 小樹 的房間' });
    await expect(visit).toBeVisible();
    await visit.getByRole('button', { name: '出門到院子' }).click();
    const yard = page.getByRole('dialog', { name: '小樹 的院子' });
    await expect(yard.locator('canvas')).toBeVisible();
    await expect(yard.getByRole('button', { name: '蓋小木屋' })).toHaveCount(0);
    await page.getByRole('button', { name: '回房間', exact: true }).click();
    await expect(yard).toBeHidden();
    await expect(page.getByRole('dialog', { name: '參觀 小樹 的房間' })).toBeVisible();
});

test('拖自己到房門前可以出門', async ({ page }) => {
    await openRoom(page);
    const scene = page.getByRole('img', { name: '我的房間' });
    const me = page.locator('[aria-label="我自己"]');
    await expect.poll(async () => (await me.boundingBox())?.width ?? 0).toBeGreaterThan(1);
    const sceneBox = (await scene.boundingBox())!;
    const meBox = (await me.boundingBox())!;
    const targetX = sceneBox.x + ((48 + 84) / 648) * sceneBox.width;
    const targetY = sceneBox.y + ((262 + 20) / 448) * sceneBox.height;
    await page.mouse.move(meBox.x + meBox.width / 2, meBox.y + meBox.height * 0.9);
    await page.mouse.down();
    await page.mouse.move(targetX, targetY, { steps: 10 });
    await page.mouse.up();
    await expect(page.getByRole('dialog', { name: '小院 的院子' }).locator('canvas')).toBeVisible();
});

test.describe('院子觸控', () => {
    test.use({ hasTouch: true });

    test('兩指張開放大院子，一指拖動畫面', async ({ page }) => {
        await openRoom(page);
        await page.getByRole('button', { name: '出門到院子' }).click();
        const canvas = page.locator('.yard-scene canvas');
        await expect(canvas).toBeVisible();
        const player = page.locator('[aria-label="院子裡的我"]');
        await expect.poll(async () => (await player.boundingBox())?.width ?? 0).toBeGreaterThan(1);
        const before = (await player.boundingBox())!;
        const bounds = (await canvas.boundingBox())!;
        const cx = bounds.x + bounds.width / 2;
        const cy = bounds.y + bounds.height / 2;
        const cdp = await page.context().newCDPSession(page);
        const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', points: [number, number][]) =>
            cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) });
        await touch('touchStart', [[cx - 30, cy], [cx + 30, cy]]);
        await touch('touchMove', [[cx - 65, cy], [cx + 65, cy]]);
        await touch('touchEnd', []);
        await expect.poll(async () => (await player.boundingBox())?.width ?? 0).toBeGreaterThan(before.width * 1.5);
        const zoomed = (await player.boundingBox())!;
        await touch('touchStart', [[cx + 50, cy + 100]]);
        await touch('touchMove', [[cx, cy + 100]]);
        await touch('touchEnd', []);
        await expect.poll(async () => {
            const next = await player.boundingBox();
            return next ? Math.abs(next.x - zoomed.x) : 0;
        }).toBeGreaterThan(5);
        await cdp.detach();
    });
});

test('無 WebGL 時可看到退路並返回房間', async ({ page }) => {
    await page.addInitScript(() => {
        const original = HTMLCanvasElement.prototype.getContext;
        Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
            value: function (this: HTMLCanvasElement, type: string, ...args: unknown[]) {
                if (type === 'webgl' || type === 'webgl2') return null;
                return Reflect.apply(original, this, [type, ...args]);
            },
        });
    });
    const family = await createFamily([{ name: '小院', stars: 0 }]);
    await page.goto('/');
    await page.locator('#email').fill(family.email);
    await page.locator('#password').fill(family.password);
    await page.getByRole('button', { name: '登入', exact: true }).last().click();
    await page.getByTitle('小院 的首頁').click();
    await page.getByRole('button', { name: '我的房間' }).click();
    await page.getByRole('button', { name: '出門到院子' }).click();
    await expect(page.getByText('這台裝置沒辦法顯示 3D 院子')).toBeVisible();
    await page.getByRole('button', { name: '回房間', exact: true }).click();
    await expect(page.getByText('這台裝置沒辦法顯示 3D 房間')).toBeVisible();
});

test('連續十次進出會卸載舊畫布，轉場不超過一秒', async ({ page }) => {
    test.setTimeout(120_000);
    await openRoom(page);
    for (let i = 0; i < 10; i++) {
        const entered = await page.getByRole('button', { name: '出門到院子' }).evaluate((button, selector) => new Promise<number>((resolve, reject) => {
            const started = performance.now();
            (button as HTMLButtonElement).click();
            const check = () => {
                if (document.querySelector(selector)) resolve(performance.now() - started);
                else if (performance.now() - started > 5000) reject(new Error('院子畫面逾時'));
                else requestAnimationFrame(check);
            };
            requestAnimationFrame(check);
        }), '.yard-scene canvas');
        expect(entered, `第 ${i + 1} 次進入`).toBeLessThan(1000);
        await expect(page.locator('.room-scene canvas')).toHaveCount(0);
        const returned = await page.getByRole('button', { name: '回房間', exact: true }).evaluate((button, selector) => new Promise<number>((resolve, reject) => {
            const started = performance.now();
            (button as HTMLButtonElement).click();
            const check = () => {
                if (document.querySelector(selector)) resolve(performance.now() - started);
                else if (performance.now() - started > 5000) reject(new Error('房間畫面逾時'));
                else requestAnimationFrame(check);
            };
            requestAnimationFrame(check);
        }), '.room-scene canvas');
        expect(returned, `第 ${i + 1} 次返回`).toBeLessThan(1000);
        await expect(page.locator('.yard-scene canvas')).toHaveCount(0);
    }
});
