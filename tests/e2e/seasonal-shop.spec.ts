/**
 * 季節限定商品：只在檔期內買得到（畫面和伺服器都會擋），買過的過了檔期照樣能用。
 * 伺服器看的是真的日期，所以「現在是哪一檔」由測試當下的月份決定。
 */
import { expect, test, type Page } from '@playwright/test';
import { COSMETICS, currentSeason, isOnSale, seasonById, seasonMonthsLabel } from '../../src/features/cosmetics/cosmetics';
import { createFamily, type TestFamily } from './family';

async function openShop(page: Page, family: TestFamily, childName: string) {
    await page.goto('/');
    await page.locator('#email').fill(family.email);
    await page.locator('#password').fill(family.password);
    await page.getByRole('button', { name: '登入', exact: true }).last().click();
    await page.getByTitle(`${childName} 的首頁`).click();
    await page.getByRole('button', { name: '商店街' }).click();
    await page.getByRole('tab', { name: /裝扮小舖/ }).click();
    await expect(page.getByRole('region', { name: '季節限定' })).toBeVisible();
}

const ownedOf = async (family: TestFamily, childId: string) =>
    ((await family.admin.from('profiles').select('owned_cosmetics').eq('id', childId).single()).data?.owned_cosmetics ?? []) as string[];

/** 在瀏覽器裡用孩子家長的登入直接呼叫 buy_cosmetics（繞過畫面） */
const rpcBuy = (page: Page, profileId: string, ids: string[]) =>
    page.evaluate(
        async ([id, items]) => {
            const mod = '/src/lib/supabase.ts';
            const { supabase } = (await import(/* @vite-ignore */ mod)) as typeof import('../../src/lib/supabase');
            const { data, error } = await supabase.rpc('buy_cosmetics', { p_profile_id: id, p_item_ids: items });
            return { data, message: error?.message ?? '' };
        },
        [profileId, ids] as const,
    );

test('不在檔期的季節商品：畫面顯示幾月開賣，伺服器也不賣', async ({ page }) => {
    const family = await createFamily([{ name: '小季', stars: 500 }]);
    const kid = family.children[0];
    await openShop(page, family, '小季');

    const off = COSMETICS.find((c) => c.season && !isOnSale(c))!;
    const season = seasonById(off.season!);
    const card = page.getByRole('region', { name: '季節限定' }).locator('div', { has: page.getByRole('heading', { name: off.name, exact: true }) }).last();
    await expect(card).toContainText(`${seasonMonthsLabel(season)}開賣`);
    await expect(card.getByRole('button')).toHaveCount(0);

    const result = await rpcBuy(page, kid.id, [off.id]);
    expect(result.data).toBeNull();
    expect(result.message).toContain('out of season');
    expect(await ownedOf(family, kid.id)).toEqual([]);
});

test('檔期內的季節商品可以買', async ({ page }) => {
    const season = currentSeason();
    test.skip(!season, '現在這個月份沒有季節檔期');
    const item = COSMETICS.find((c) => c.season === season!.id && c.slot === 'furniture')!;
    const family = await createFamily([{ name: '小節', stars: 500 }]);
    const kid = family.children[0];
    await openShop(page, family, '小節');

    await expect(page.getByRole('region', { name: '季節限定' })).toContainText(`${season!.name}限定`);
    await page.getByRole('button', { name: `用 ${item.price} 星幣買${item.name}` }).click();
    await expect(page.getByRole('status').filter({ hasText: `買到${item.name}了` })).toBeVisible();
    expect(await ownedOf(family, kid.id)).toEqual([item.id]);
});
