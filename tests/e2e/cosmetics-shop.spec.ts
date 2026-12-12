/**
 * 裝扮小舖：從登入、選孩子、進商店街到買東西，整條路走一遍（本機測試資料庫）。
 */
import { expect, test, type Page } from '@playwright/test';
import { createFamily, setFamilySettings, type TestFamily } from './family';

/** 用家長帳號登入，選孩子，打開商店街的「裝扮小舖」 */
async function openCosmeticsShop(page: Page, family: TestFamily, childName: string) {
    await page.goto('/');
    await page.locator('#email').fill(family.email);
    await page.locator('#password').fill(family.password);
    await page.getByRole('button', { name: '登入', exact: true }).last().click();
    await page.getByTitle(`${childName} 的首頁`).click();
    await page.getByRole('button', { name: '商店街' }).click();
    await page.getByRole('tab', { name: /裝扮小舖/ }).click();
    await expect(page.getByRole('region', { name: '頭像裝扮' })).toBeVisible();
}

const ownedOf = async (family: TestFamily, childId: string) =>
    ((await family.admin.from('profiles').select('owned_cosmetics').eq('id', childId).single()).data?.owned_cosmetics ?? []) as string[];

const spendsOf = async (family: TestFamily, childId: string) =>
    (await family.admin.from('star_transactions').select('amount, game_id').eq('user_id', childId).eq('type', 'spend')).data ?? [];

test('用星幣買墨鏡：扣 30 星幣、變成已擁有、資料庫也記下來', async ({ page }) => {
    const family = await createFamily([{ name: '小美', stars: 100 }]);
    const kid = family.children[0];
    await openCosmeticsShop(page, family, '小美');

    await page.getByRole('button', { name: '用 30 星幣買墨鏡' }).click();

    await expect(page.getByRole('status').filter({ hasText: '買到墨鏡了' })).toBeVisible();
    const shades = page.getByRole('region', { name: '頭像裝扮' }).locator('div', { has: page.getByRole('heading', { name: '墨鏡' }) }).last();
    await expect(shades.getByText('已擁有')).toBeVisible();
    await expect(page.getByText('70', { exact: true }).first()).toBeVisible();

    expect(await ownedOf(family, kid.id)).toEqual(['faceAcc:shades']);
    expect(await spendsOf(family, kid.id)).toEqual([{ amount: -30, game_id: 'cosmetics:faceAcc:shades' }]);
    expect((await family.admin.rpc('get_child_star_balance', { child_id: kid.id })).data).toBe(70);
});

test('星幣不夠的東西不能買', async ({ page }) => {
    const family = await createFamily([{ name: '小明', stars: 35 }]);
    await openCosmeticsShop(page, family, '小明');

    await expect(page.getByRole('button', { name: '用 30 星幣買墨鏡' })).toBeEnabled();
    const crown = page.getByRole('button', { name: '用 60 星幣買皇冠' });
    await expect(crown).toBeDisabled();
    await expect(crown).toContainText('還差 25');
});

test('家長設了每週上限：超過的買不了，伺服器也會擋', async ({ page }) => {
    const family = await createFamily([{ name: '小華', stars: 500 }]);
    const kid = family.children[0];
    await setFamilySettings(family, { cosmetics_weekly_limit: 50 });
    await openCosmeticsShop(page, family, '小華');

    await expect(page.getByRole('note')).toContainText('這週買裝扮還能花 50 星幣');
    await page.getByRole('button', { name: '用 30 星幣買墨鏡' }).click();
    await expect(page.getByRole('status').filter({ hasText: '買到墨鏡了' })).toBeVisible();
    await expect(page.getByRole('note')).toContainText('這週買裝扮還能花 20 星幣');

    const horns = page.getByRole('button', { name: '用 40 星幣買小惡魔角' });
    await expect(horns).toBeDisabled();
    await expect(horns).toContainText('本週額度不夠');

    // 繞過畫面直接呼叫也會被擋（用孩子家長的登入）
    const result = await page.evaluate(async (id) => {
        // 在瀏覽器裡跑：直接拿 App 自己的 Supabase 連線（Vite 開發伺服器提供的模組）
        const mod = '/src/lib/supabase.ts';
        const { supabase } = (await import(/* @vite-ignore */ mod)) as typeof import('../../src/lib/supabase');
        const { data, error } = await supabase.rpc('buy_cosmetics', { p_profile_id: id, p_item_ids: ['hat:horn'] });
        return { data, message: error?.message ?? '' };
    }, kid.id);
    expect(result.data).toBeNull();
    expect(result.message).toContain('weekly limit');
    expect(await ownedOf(family, kid.id)).toEqual(['faceAcc:shades']);
});

test('家長關掉裝扮小舖：只能看不能買，魔王寶物照常顯示', async ({ page }) => {
    const family = await createFamily([{ name: '小安', stars: 500 }]);
    await setFamilySettings(family, { cosmetics_shop_enabled: false });
    await openCosmeticsShop(page, family, '小安');

    await expect(page.getByRole('note')).toContainText('爸媽把裝扮小舖關起來了');
    for (const b of await page.getByRole('button', { name: /^用 \d+ 星幣買/ }).all()) {
        await expect(b).toBeDisabled();
        await expect(b).toContainText('暫停販售');
    }
    await expect(page.getByRole('region', { name: '魔王寶物' })).toContainText('打倒翡翠巨岩獸');
});

test('小木屋與院子：在商店買石頭牆，院子擴建要照順序', async ({ page }) => {
    const family = await createFamily([{ name: '小木', stars: 2000 }]);
    const kid = family.children[0];
    await openCosmeticsShop(page, family, '小木');

    const section = page.getByRole('region', { name: '小木屋與院子' });
    await expect(section.getByRole('button', { name: '用 1200 星幣買院子擴建 32×32' })).toContainText('先擴建 28×28');
    await section.getByRole('button', { name: '用 90 星幣買石頭牆面' }).click();
    await expect(page.getByRole('status').filter({ hasText: '買到石頭牆面了！去院子按「改造小木屋」換上吧！' })).toBeVisible();
    await expect(section.getByText('已擁有')).toHaveCount(1);

    // 繞過畫面直接買 32×32：伺服器要求先有 28×28
    const result = await page.evaluate(async (id) => {
        const mod = '/src/lib/supabase.ts';
        const { supabase } = (await import(/* @vite-ignore */ mod)) as typeof import('../../src/lib/supabase');
        const { error } = await supabase.rpc('buy_cosmetics', { p_profile_id: id, p_item_ids: ['yard:size32'] });
        return error?.message ?? '';
    }, kid.id);
    expect(result).toContain('yard size28 first');
    expect(await ownedOf(family, kid.id)).toEqual(['cabinWall:stone']);
    expect(await spendsOf(family, kid.id)).toEqual([{ amount: -90, game_id: 'cosmetics:cabinWall:stone' }]);
});
