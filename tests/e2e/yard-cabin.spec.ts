/**
 * 在院子蓋小木屋：蓋屋 → 改大小 → 換屋頂 → 搬家 → 走進去 → 重新整理後還在（本機測試資料庫）。
 */
import { expect, test, type Locator, type Page } from '@playwright/test';
import { createFamily, type TestFamily } from './family';

test.use({ launchOptions: { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] } });

async function login(page: Page, family: TestFamily, kid: string) {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');
    await page.locator('#email').fill(family.email);
    await page.locator('#password').fill(family.password);
    await page.getByRole('button', { name: '登入', exact: true }).last().click();
    await page.getByTitle(`${kid} 的首頁`).click();
}

async function openYard(page: Page, kid: string) {
    await page.getByRole('button', { name: '我的房間' }).click();
    await page.getByRole('button', { name: '出門到院子' }).click();
    const yard = page.getByRole('dialog', { name: `${kid} 的院子` });
    await expect(yard.locator('canvas')).toBeVisible();
    return yard;
}

/**
 * 院子的世界座標 → 螢幕座標。
 * 和 YardWorld 一樣：正交鏡頭在 (38, 31, 38) 看原點，畫面寬 max(36, 27 × 長寬比) 格，地面在 y = -0.22。
 */
async function screenOf(canvas: Locator, x: number, z: number, y = -0.22) {
    const box = (await canvas.boundingBox())!;
    const len = Math.hypot(38, 31, 38);
    const f = [-38 / len, -31 / len, -38 / len];
    const r = [Math.SQRT1_2, 0, -Math.SQRT1_2];
    const u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
    const aspect = box.width / box.height;
    const viewW = Math.max(36, 27 * aspect);
    const viewH = viewW / aspect;
    const sx = x * r[0] + y * r[1] + z * r[2];
    const sy = x * u[0] + y * u[1] + z * u[2];
    return { x: box.x + box.width / 2 + (sx / viewW) * box.width, y: box.y + box.height / 2 - (sy / viewH) * box.height };
}

async function drag(page: Page, from: { x: number; y: number }, to: { x: number; y: number }) {
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(to.x, to.y, { steps: 12 });
    await page.mouse.up();
}

test('蓋小木屋、改大小、換屋頂、搬家，重新整理後還在；走得進去', async ({ page, browser }) => {
    test.setTimeout(120_000); // 步驟多，而且測試環境用 CPU 模擬 3D
    const family = await createFamily([{ name: '小屋', stars: 0 }, { name: '小弟', stars: 0 }]);
    await login(page, family, '小屋');
    let yard = await openYard(page, '小屋');
    const canvas = yard.locator('canvas');

    // 蓋屋：出現在預設位置
    await yard.getByRole('button', { name: '蓋小木屋' }).click();
    await expect(yard).toHaveAttribute('data-cabin', '0.5,2,3,3,log,shingle,front');
    await expect(yard.getByText('已自動儲存')).toBeVisible();

    // 改寬：鍵盤
    await yard.getByRole('button', { name: /小木屋的寬/ }).press('ArrowRight');
    await expect(yard).toHaveAttribute('data-cabin', '1,2,4,3,log,shingle,front');

    // 改深：拖 ↕ 圓鈕往前拉 1 格多
    const depth = yard.getByRole('button', { name: /小木屋的深/ });
    const handle = (await depth.boundingBox())!;
    const a = await screenOf(canvas, 0, 0);
    const b = await screenOf(canvas, 0, 1.2);
    const start = { x: handle.x + handle.width / 2, y: handle.y + handle.height / 2 };
    await drag(page, start, { x: start.x + b.x - a.x, y: start.y + b.y - a.y });
    await expect(yard).toHaveAttribute('data-cabin', '1,2.5,4,4,log,shingle,front');

    // 換屋頂、牆面
    await yard.getByRole('group', { name: '屋頂' }).getByRole('button', { name: '紅瓦' }).click();
    await yard.getByRole('group', { name: '牆面' }).getByRole('button', { name: '白漆' }).click();
    await expect(yard).toHaveAttribute('data-cabin', '1,2.5,4,4,white,redtile,front');

    // 搬家：拖屋子往後 2.5 格
    await drag(page, await screenOf(canvas, 1, 2.5), await screenOf(canvas, 1, 0));
    await expect(yard).toHaveAttribute('data-cabin', '1,0,4,4,white,redtile,front');

    // 拖進池塘：整棟變紅，放手回到原位
    await drag(page, await screenOf(canvas, 1, 0), await screenOf(canvas, -6, 1.5));
    await expect(yard.getByText('那裡蓋不了，小木屋回到原來的位置')).toBeVisible();
    await expect(yard).toHaveAttribute('data-cabin', '1,0,4,4,white,redtile,front');

    await yard.getByRole('button', { name: '蓋好了' }).click();
    await expect(yard.getByText('已自動儲存')).toBeVisible();
    await expect(yard.getByRole('button', { name: '改造小木屋' })).toBeVisible();

    // 走進小木屋：空房間，Esc 回院子
    await yard.getByRole('button', { name: '走進小木屋' }).click();
    const inside = page.getByRole('dialog', { name: '小屋 的小木屋' });
    await expect(inside).toBeVisible({ timeout: 20_000 });
    await expect(inside.getByRole('img', { name: /寬 4 格、深 4 格，白漆牆，還是空的/ })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(inside).toBeHidden();
    await expect(yard).toBeVisible();

    // 資料庫裡存的就是這個樣子
    const saved = (await family.admin.from('profiles').select('yard_config').eq('id', family.children[0].id).single()).data!;
    expect(saved.yard_config).toEqual({ v: 1, cabin: { x: 1, z: 0, w: 4, d: 4, wall: 'white', roof: 'redtile', door: 'front' } });

    // 重新整理後還在
    await page.reload();
    const pick = page.getByTitle('小屋 的首頁');
    if (await pick.isVisible().catch(() => false)) await pick.click();
    yard = await openYard(page, '小屋');
    await expect(yard).toHaveAttribute('data-cabin', '1,0,4,4,white,redtile,front');

    // 同家庭的另一個孩子：看到的是自己的（空）院子
    const other = await browser.newPage();
    await login(other, family, '小弟');
    const otherYard = await openYard(other, '小弟');
    await expect(otherYard).toHaveAttribute('data-cabin', '');
    await expect(otherYard.getByRole('button', { name: '蓋小木屋' })).toBeVisible();

    // 小弟去參觀小屋的房間：院子裡看得到小木屋，但不能改
    await other.getByRole('button', { name: '回房間', exact: true }).click();
    await other.getByRole('button', { name: '拜訪' }).click();
    await other.getByRole('group', { name: '去誰的房間' }).getByRole('button', { name: /小屋/ }).click();
    await other.getByRole('dialog', { name: '參觀 小屋 的房間' }).getByRole('button', { name: '出門到院子' }).click();
    const visitYard = other.getByRole('dialog', { name: '小屋 的院子' });
    await expect(visitYard.locator('canvas')).toBeVisible();
    await expect(visitYard).toHaveAttribute('data-cabin', '1,0,4,4,white,redtile,front');
    await expect(visitYard.getByRole('button', { name: /蓋小木屋|改造小木屋/ })).toHaveCount(0);
    await other.close();
});
