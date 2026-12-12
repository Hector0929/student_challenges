/**
 * 自由院子：一開始是空地 → 免費蓋第一棟小木屋 → 改大小、換屋頂、搬家 → 走進去 → 重新整理後還在；
 * 用星幣買樹、池塘放進倉庫、收回倉庫，買屋頂、擴建院子；高地與階梯；瀑布與石燈籠（本機測試資料庫）。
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

/** 佈置時用鍵盤選院子裡的某個東西（每個東西都有一顆看不見的按鈕） */
async function pick(yard: Locator, name: string) {
    const marker = yard.getByRole('button', { name, exact: true }).first();
    await marker.focus();
    await marker.press('Enter');
}

test('空院子：免費蓋第一棟小木屋、改大小、換屋頂、搬家，重新整理後還在；走得進去', async ({ page, browser }) => {
    test.setTimeout(120_000); // 步驟多，而且測試環境用 CPU 模擬 3D
    const family = await createFamily([{ name: '小屋', stars: 0 }, { name: '小弟', stars: 0 }]);
    await login(page, family, '小屋');
    let yard = await openYard(page, '小屋');
    const canvas = yard.locator('canvas');
    await expect(yard).toHaveAttribute('data-items', '');
    await expect(yard.getByText('院子還是一片空地')).toBeVisible();

    // 佈置：第一棟小木屋免費，放在空地上並選好
    await yard.getByRole('button', { name: '佈置院子' }).click();
    const shop = yard.getByRole('group', { name: '院子小舖' });
    await expect(shop.getByRole('button', { name: '松樹（要 20 星幣）' })).toBeVisible();
    await shop.getByRole('button', { name: '小木屋（免費）' }).click();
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

    // 換屋頂、牆面（免費的）
    await yard.getByRole('group', { name: '屋頂' }).getByRole('button', { name: '茅草' }).click();
    await yard.getByRole('group', { name: '牆面' }).getByRole('button', { name: '木板' }).click();
    await expect(yard).toHaveAttribute('data-cabin', '1,2.5,4,4,plank,thatch,front');

    // 搬家：拖屋子往後 2.5 格
    await drag(page, await screenOf(canvas, 1, 2.5), await screenOf(canvas, 1, 0));
    await expect(yard).toHaveAttribute('data-cabin', '1,0,4,4,plank,thatch,front');

    // 拖到房子上：整棟變紅，放手回到原位
    await drag(page, await screenOf(canvas, 1, 0), await screenOf(canvas, 1, -6.5));
    await expect(yard.getByText('那裡放不下，回到原來的位置')).toBeVisible();
    await expect(yard).toHaveAttribute('data-cabin', '1,0,4,4,plank,thatch,front');

    // 沒有星幣：第二棟小木屋和樹都要錢，說還差多少
    await yard.getByRole('button', { name: '放好了' }).click();
    await expect(shop.getByRole('button', { name: '小木屋（要 300 星幣）' })).toBeVisible();
    await shop.getByRole('button', { name: '松樹（要 20 星幣）' }).click();
    const offer = yard.getByRole('group', { name: '買松樹' });
    await expect(offer).toContainText('還差 20 星幣');
    await expect(offer.getByRole('button', { name: '買下來' })).toBeDisabled();
    await offer.getByRole('button', { name: '先不要' }).click();

    await yard.getByRole('button', { name: '佈置好了' }).click();
    await expect(yard.getByText('已自動儲存')).toBeVisible();
    await expect(yard.getByRole('button', { name: '佈置院子' })).toBeVisible();

    // 走進小木屋：空房間，Esc 回院子
    await yard.getByRole('button', { name: '走進小木屋' }).click();
    const inside = page.getByRole('dialog', { name: '小屋 的小木屋' });
    await expect(inside).toBeVisible({ timeout: 20_000 });
    await expect(inside.getByRole('img', { name: /寬 4 格、深 4 格，木板牆，還是空的/ })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(inside).toBeHidden();
    await expect(yard).toBeVisible();

    // 資料庫裡存的就是這個樣子
    const saved = (await family.admin.from('profiles').select('yard_config').eq('id', family.children[0].id).single()).data!;
    expect(saved.yard_config).toEqual({ v: 2, items: [{ uid: 'i1', kind: 'cabin', x: 1, z: 0, w: 4, d: 4, wall: 'plank', roof: 'thatch', door: 'front' }] });

    // 重新整理後還在
    await page.reload();
    const choose = page.getByTitle('小屋 的首頁');
    if (await choose.isVisible().catch(() => false)) await choose.click();
    yard = await openYard(page, '小屋');
    await expect(yard).toHaveAttribute('data-cabin', '1,0,4,4,plank,thatch,front');

    // 同家庭的另一個孩子：看到的是自己的空院子
    // （先關掉第一個院子：測試機用軟體畫 3D，兩個院子同時在跑會慢到逾時）
    await page.close();
    const other = await browser.newPage();
    await login(other, family, '小弟');
    const otherYard = await openYard(other, '小弟');
    await expect(otherYard).toHaveAttribute('data-items', '');

    // 小弟去參觀小屋的院子：看得到小木屋，但不能改
    await other.getByRole('button', { name: '回房間', exact: true }).click();
    await other.getByRole('button', { name: '拜訪' }).click();
    await other.getByRole('group', { name: '去誰的房間' }).getByRole('button', { name: /小屋/ }).click();
    await other.getByRole('dialog', { name: '參觀 小屋 的房間' }).getByRole('button', { name: '出門到院子' }).click();
    const visitYard = other.getByRole('dialog', { name: '小屋 的院子' });
    await expect(visitYard.locator('canvas')).toBeVisible();
    await expect(visitYard).toHaveAttribute('data-cabin', '1,0,4,4,plank,thatch,front');
    await expect(visitYard.getByRole('button', { name: '佈置院子' })).toHaveCount(0);
    await expect(visitYard.getByRole('status')).toContainText('小屋 的院子有 1 棟小木屋，點小木屋可以進去參觀');
    await other.close();
});

test('用星幣買樹和池塘放進倉庫、收回倉庫，買屋頂、擴建院子：餘額和倉庫都對', async ({ page }) => {
    test.setTimeout(150_000);
    const family = await createFamily([{ name: '小金', stars: 800 }]);
    const kid = family.children[0];
    await login(page, family, '小金');
    const yard = await openYard(page, '小金');
    await expect(yard).toHaveAttribute('data-yard-size', '24');
    await yard.getByRole('button', { name: '佈置院子' }).click();
    const shop = yard.getByRole('group', { name: '院子小舖' });
    await shop.getByRole('button', { name: '小木屋（免費）' }).click();
    await expect(yard).toHaveAttribute('data-cabin', '0.5,2,3,3,log,shingle,front');
    await yard.getByRole('button', { name: '放好了' }).click();

    // 一次買 3 棵松樹：馬上拿一棵出來擺，倉庫剩 2
    await shop.getByRole('button', { name: '松樹（要 20 星幣）' }).click();
    const pines = yard.getByRole('group', { name: '買松樹' });
    await expect(pines).toContainText('你有 800 星幣');
    await pines.getByRole('button', { name: '3 棵' }).click();
    await expect(pines).toContainText('要用 60 星幣買 3 棵松樹嗎');
    await pines.getByRole('button', { name: '買下來' }).click();
    await expect(pines).toBeHidden();
    await expect(yard).toHaveAttribute('data-items', /pine@/);
    await yard.getByRole('button', { name: '放好了' }).click();
    await expect(shop.getByRole('button', { name: '松樹（倉庫 2）' })).toBeVisible();

    // 從倉庫再拿一棵：剩 1；選一棵收回倉庫：剩 2
    await shop.getByRole('button', { name: '松樹（倉庫 2）' }).click();
    await yard.getByRole('button', { name: '放好了' }).click();
    await expect(shop.getByRole('button', { name: '松樹（倉庫 1）' })).toBeVisible();
    await pick(yard, '松樹');
    await yard.getByRole('button', { name: '收回倉庫' }).click();
    await expect(shop.getByRole('button', { name: '松樹（倉庫 2）' })).toBeVisible();

    // 選小木屋買紅瓦屋頂：先試看看，買了才存
    await pick(yard, '小木屋');
    const roofs = yard.getByRole('group', { name: '屋頂' });
    await roofs.getByRole('button', { name: '紅瓦（要 50 星幣）' }).click();
    const redtile = yard.getByRole('group', { name: '買紅瓦屋頂' });
    await expect(redtile).toContainText('你有 740 星幣');
    await expect(yard).toHaveAttribute('data-cabin', '0.5,2,3,3,log,shingle,front');
    await redtile.getByRole('button', { name: '買下來' }).click();
    await expect(yard).toHaveAttribute('data-cabin', '0.5,2,3,3,log,redtile,front');
    await yard.getByRole('button', { name: '放好了' }).click();

    // 擴建院子 28×28
    await yard.getByRole('button', { name: /擴建成 28×28/ }).click();
    const grow = yard.getByRole('group', { name: '買院子擴建 28×28' });
    await expect(grow).toContainText('你有 690 星幣');
    await grow.getByRole('button', { name: '買下來' }).click();
    await expect(yard).toHaveAttribute('data-yard-size', '28');
    await expect(yard.locator('canvas')).toBeVisible();

    // 池塘 60：剩 30；櫻花樹要 40，說還差 10，不能買
    await shop.getByRole('button', { name: '池塘（要 60 星幣）' }).click();
    await yard.getByRole('group', { name: '買池塘' }).getByRole('button', { name: '買下來' }).click();
    await expect(yard).toHaveAttribute('data-items', /pond@/);
    await yard.getByRole('button', { name: '放好了' }).click();
    await shop.getByRole('button', { name: '櫻花樹（要 40 星幣）' }).click();
    const sakura = yard.getByRole('group', { name: '買櫻花樹' });
    await expect(sakura).toContainText('還差 10 星幣');
    await expect(sakura.getByRole('button', { name: '買下來' })).toBeDisabled();
    await sakura.getByRole('button', { name: '先不要' }).click();

    await yard.getByRole('button', { name: '佈置好了' }).click();
    await expect(yard.getByText('已自動儲存')).toBeVisible();

    // 資料庫：扣款、倉庫、收藏、院子都對
    expect((await family.admin.rpc('get_child_star_balance', { child_id: kid.id })).data).toBe(30);
    const profile = (await family.admin.from('profiles').select('owned_cosmetics, yard_inventory, yard_config').eq('id', kid.id).single()).data!;
    expect([...profile.owned_cosmetics].sort()).toEqual(['cabinRoof:redtile', 'yard:size28']);
    expect(profile.yard_inventory).toEqual({ pine: 3, pond: 1 });
    const kinds = (profile.yard_config as { items: { kind: string }[] }).items.map((i) => i.kind).sort();
    expect(kinds).toEqual(['cabin', 'pine', 'pond']);
    const spends = (await family.admin.from('star_transactions').select('amount, game_id').eq('user_id', kid.id).eq('type', 'spend').order('created_at')).data;
    expect(spends).toEqual([
        { amount: -60, game_id: 'cosmetics:yard-items:pine*3' },
        { amount: -50, game_id: 'cosmetics:cabinRoof:redtile' },
        { amount: -600, game_id: 'cosmetics:yard:size28' },
        { amount: -60, game_id: 'cosmetics:yard-items:pond*1' },
    ]);

    // 繞過畫面直接存：放的數量不能比買的多（第二棟小木屋沒買、松樹只有 3 棵）
    const errors = await page.evaluate(async (id) => {
        const mod = '/src/lib/supabase.ts';
        const { supabase } = (await import(/* @vite-ignore */ mod)) as typeof import('../../src/lib/supabase');
        const cabin = (uid: string, x: number) => ({ uid, kind: 'cabin', x, z: 2, w: 2, d: 2, wall: 'log', roof: 'shingle', door: 'front' });
        const pine = (uid: string, x: number) => ({ uid, kind: 'pine', x, z: 8.5, rot: 0 });
        const two = await supabase.rpc('set_yard_config', { p_profile_id: id, p_config: { v: 2, items: [cabin('a', -4), cabin('b', 4)] } });
        const four = await supabase.rpc('set_yard_config', { p_profile_id: id, p_config: { v: 2, items: [1, 2, 3, 4].map((n) => pine(`p${n}`, n * 2)) } });
        const three = await supabase.rpc('set_yard_config', { p_profile_id: id, p_config: { v: 2, items: [1, 2, 3].map((n) => pine(`p${n}`, n * 2)) } });
        return [two.error?.message ?? '', four.error?.message ?? '', three.error?.message ?? 'ok'];
    }, kid.id);
    expect(errors).toEqual([expect.stringContaining('not in inventory: cabin'), expect.stringContaining('not in inventory: pine'), 'ok']);
});

test('高地：買來放平地、疊成兩層，上面有東西不能收；小人走階梯上高台、走進小木屋', async ({ page }) => {
    test.setTimeout(150_000);
    const family = await createFamily([{ name: '小山', stars: 300 }]);
    const kid = family.children[0];
    await login(page, family, '小山');
    let yard = await openYard(page, '小山');
    await yard.getByRole('button', { name: '佈置院子' }).click();
    const shop = yard.getByRole('group', { name: '院子小舖' });
    // 還沒有高地：階梯是「買高地送」，按不了
    await expect(shop.getByRole('button', { name: '階梯（買高地送）' })).toBeDisabled();

    // 一次買 3 塊高地（240）：拿一塊出來放在平地上
    await shop.getByRole('button', { name: '高地（要 80 星幣）' }).click();
    const offer = yard.getByRole('group', { name: '買高地' });
    await offer.getByRole('button', { name: '3 塊' }).click();
    await offer.getByRole('button', { name: '買下來' }).click();
    await expect(yard).toHaveAttribute('data-items', 'hill@0,2');
    await yard.getByRole('button', { name: '放好了' }).click();
    await expect(shop.getByRole('button', { name: '階梯（倉庫 3）' })).toBeEnabled();

    // 第二塊也先放平地（旁邊），再用方向鍵往左推：跳上第一塊，變成兩層
    await shop.getByRole('button', { name: '高地（倉庫 2）' }).click();
    await expect(yard).toHaveAttribute('data-items', 'hill@0,2 hill@2,2');
    await yard.getByRole('button', { name: /^高地（選好了/ }).press('ArrowLeft');
    await expect(yard).toHaveAttribute('data-items', 'hill@0,2 hill@0,2');
    await expect(yard.getByRole('status').filter({ hasText: '第 2 層' })).toBeVisible();
    await yard.getByRole('button', { name: '放好了' }).click();

    // 下面那塊上面有東西：不能收
    await pick(yard, '高地');
    await expect(yard.getByRole('button', { name: '收回倉庫' })).toBeDisabled();
    await yard.getByRole('button', { name: '放好了' }).click();
    await yard.getByRole('button', { name: '佈置好了' }).click();
    await expect(yard.getByText('已自動儲存')).toBeVisible();

    const saved = (await family.admin.from('profiles').select('yard_config, yard_inventory').eq('id', kid.id).single()).data!;
    expect(saved.yard_inventory).toEqual({ hill: 3 });
    expect((saved.yard_config as { items: { kind: string; level: number }[] }).items.map((i) => i.level)).toEqual([1, 2]);
    expect((await family.admin.rpc('get_child_star_balance', { child_id: kid.id })).data).toBe(60);

    // 高台：兩塊高地拼成 2×4，小木屋蓋在後半，門口在前半；前面放階梯
    await family.admin
        .from('profiles')
        .update({
            yard_config: {
                v: 2,
                items: [
                    { uid: 'a', kind: 'hill', x: 1, z: 2, level: 1 },
                    { uid: 'b', kind: 'hill', x: 1, z: 4, level: 1 },
                    { uid: 'c', kind: 'cabin', x: 1, z: 2, w: 2, d: 2, wall: 'log', roof: 'shingle', door: 'front' },
                    { uid: 's', kind: 'stairs', x: 1.5, z: 5.5, rot: 2 },
                ],
            },
        })
        .eq('id', kid.id);
    await page.reload();
    const choose = page.getByTitle('小山 的首頁');
    if (await choose.isVisible().catch(() => false)) await choose.click();
    yard = await openYard(page, '小山');
    await expect(yard).toHaveAttribute('data-items', 'hill@1,2 hill@1,4 stairs@1.5,5.5 cabin@1,2');
    await yard.getByRole('button', { name: '走進小木屋' }).click();
    await expect(page.getByRole('dialog', { name: '小山 的小木屋' })).toBeVisible({ timeout: 30_000 });
    await page.keyboard.press('Escape');

    // 把階梯移開：會擋住小木屋的路，不能放
    await yard.getByRole('button', { name: '佈置院子' }).click();
    await pick(yard, '階梯');
    await yard.getByRole('button', { name: /^階梯（選好了/ }).press('ArrowRight');
    await expect(yard.getByRole('status').filter({ hasText: '階梯要靠在高一層的地旁邊' })).toBeVisible();
    await expect(yard).toHaveAttribute('data-items', /stairs@1\.5,5\.5/);
});

test('瀑布：買高地和瀑布，瀑布自動靠在懸崖上、移到平地不行；有瀑布靠著的高地不能收；石燈籠；重新整理還在', async ({ page }) => {
    test.setTimeout(150_000);
    const family = await createFamily([{ name: '小溪', stars: 400 }]);
    const kid = family.children[0];
    await login(page, family, '小溪');
    let yard = await openYard(page, '小溪');
    await yard.getByRole('button', { name: '佈置院子' }).click();
    const shop = yard.getByRole('group', { name: '院子小舖' });
    const buy = async (name: string, price: number) => {
        await shop.getByRole('button', { name: `${name}（要 ${price} 星幣）` }).click();
        await yard.getByRole('group', { name: `買${name}` }).getByRole('button', { name: '買下來' }).click();
    };

    // 高地 80：放在平地上
    await buy('高地', 80);
    await expect(yard).toHaveAttribute('data-items', 'hill@0,2');
    await yard.getByRole('button', { name: '放好了' }).click();

    // 瀑布 120：自動放在高地旁邊，靠著懸崖往下流
    await buy('瀑布', 120);
    await expect(yard).toHaveAttribute('data-items', 'hill@0,2 waterfall@-0.5,3.5');
    await expect(yard.getByRole('status').filter({ hasText: '從 1 層高的懸崖流下來' })).toBeVisible();

    // 往左移到平地：旁邊沒有懸崖，不能放，留在原地
    await yard.getByRole('button', { name: /^瀑布（選好了/ }).press('ArrowLeft');
    await expect(yard.getByRole('status').filter({ hasText: '瀑布要靠在懸崖旁邊' })).toBeVisible();
    await expect(yard).toHaveAttribute('data-items', 'hill@0,2 waterfall@-0.5,3.5');
    await yard.getByRole('button', { name: '放好了' }).click();

    // 高地旁邊有瀑布靠著：不能收
    await pick(yard, '高地');
    await expect(yard.getByRole('button', { name: '收回倉庫' })).toBeDisabled();
    await expect(yard.getByText('旁邊有階梯或瀑布靠著，先收它們')).toBeVisible();
    await yard.getByRole('button', { name: '放好了' }).click();

    // 石燈籠 25
    await buy('石燈籠', 25);
    await expect(yard).toHaveAttribute('data-items', /^hill@0,2 waterfall@-0\.5,3\.5 lantern@/);
    await yard.getByRole('button', { name: '放好了' }).click();
    await yard.getByRole('button', { name: '佈置好了' }).click();
    await expect(yard.getByText('已自動儲存')).toBeVisible();

    const saved = (await family.admin.from('profiles').select('yard_config, yard_inventory').eq('id', kid.id).single()).data!;
    expect(saved.yard_inventory).toEqual({ hill: 1, waterfall: 1, lantern: 1 });
    expect((saved.yard_config as { items: { kind: string; rot?: number }[] }).items.find((i) => i.kind === 'waterfall')).toMatchObject({ rot: 2 });
    expect((await family.admin.rpc('get_child_star_balance', { child_id: kid.id })).data).toBe(175);
    const items = await yard.getAttribute('data-items');

    // 重新整理：瀑布和燈籠都還在原位
    await page.reload();
    const choose = page.getByTitle('小溪 的首頁');
    if (await choose.isVisible().catch(() => false)) await choose.click();
    yard = await openYard(page, '小溪');
    await expect(yard).toHaveAttribute('data-items', items!);

    // 繞過畫面多放一道瀑布：伺服器擋下（倉庫只有一道）
    const extra = { ...(saved.yard_config as object), items: [...(saved.yard_config as { items: object[] }).items, { uid: 'w2', kind: 'waterfall', x: 0.5, z: 3.5, rot: 2 }] };
    const message = await page.evaluate(
        async ({ id, config }) => {
            const mod = '/src/lib/supabase.ts';
            const { supabase } = (await import(/* @vite-ignore */ mod)) as typeof import('../../src/lib/supabase');
            const { error } = await supabase.rpc('set_yard_config', { p_profile_id: id, p_config: config });
            return error?.message ?? '';
        },
        { id: kid.id, config: extra },
    );
    expect(message).toContain('not in inventory: waterfall');
});

test('擋住東西的高地變半透明：佈置時看得到、點得到高地後面的樹', async ({ page }) => {
    test.setTimeout(120_000);
    const family = await createFamily([{ name: '小丘', stars: 0 }]);
    const kid = family.children[0];
    // 三層高的高地疊在 (3, 3)，後面 (0.5, 0.5) 有一棵松樹
    await family.admin
        .from('profiles')
        .update({
            yard_config: {
                v: 2,
                items: [
                    { uid: 'a', kind: 'hill', x: 3, z: 3, level: 1 },
                    { uid: 'b', kind: 'hill', x: 3, z: 3, level: 2 },
                    { uid: 'c', kind: 'hill', x: 3, z: 3, level: 3 },
                    { uid: 't', kind: 'pine', x: 0.5, z: 0.5, rot: 0 },
                ],
            },
        })
        .eq('id', kid.id);
    await login(page, family, '小丘');
    const yard = await openYard(page, '小丘');
    const canvas = yard.locator('canvas');
    await expect(yard).toHaveAttribute('data-items', 'hill@3,3 hill@3,3 hill@3,3 pine@0.5,0.5');
    // 平常只看小人：小人在房子門口，沒有被擋住
    await expect(canvas).toHaveAttribute('data-faded', '');

    // 佈置時：擋住松樹的上面兩層變半透明，點松樹的位置選得到松樹
    await yard.getByRole('button', { name: '佈置院子' }).click();
    await expect(canvas).toHaveAttribute('data-faded', 'b c');
    const tree = await screenOf(canvas, 0.5, 0.5, 0.3);
    await page.mouse.click(tree.x, tree.y);
    await expect(yard.getByRole('status').filter({ hasText: '松樹' })).toBeVisible();

    // 佈置好了：又只看小人
    await yard.getByRole('button', { name: '放好了' }).click();
    await yard.getByRole('button', { name: '佈置好了' }).click();
    await expect(canvas).toHaveAttribute('data-faded', '');
});
