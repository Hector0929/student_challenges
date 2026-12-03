/**
 * 每天的遊戲時間上限：獎勵遊戲＋怪獸塔一起算（本機測試資料庫）。
 */
import { expect, test, type Page } from '@playwright/test';
import { createFamily, setFamilySettings, type TestFamily } from './family';

// 怪獸塔是 3D（WebGL）：無頭瀏覽器要開軟體繪圖才畫得出來
test.use({ launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] } });

async function openKidHome(page: Page, family: TestFamily, childName: string) {
    await page.goto('/');
    await page.locator('#email').fill(family.email);
    await page.locator('#password').fill(family.password);
    await page.getByRole('button', { name: '登入', exact: true }).last().click();
    await page.getByTitle(`${childName} 的首頁`).click();
    await expect(page.getByRole('button', { name: '怪獸塔' })).toBeVisible();
}

const today = () => new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
const usedSeconds = async (family: TestFamily, kidId: string) =>
    Number((await family.admin.from('game_time_daily').select('seconds').eq('user_id', kidId).eq('day', today()).maybeSingle()).data?.seconds ?? 0);

/** 用孩子家長的登入直接呼叫 add_game_time */
const rpcAddTime = (page: Page, profileId: string, seconds: number) =>
    page.evaluate(
        async ([id, s]) => {
            const mod = '/src/lib/supabase.ts';
            const { supabase } = (await import(/* @vite-ignore */ mod)) as typeof import('../../src/lib/supabase');
            const { data, error } = await supabase.rpc('add_game_time', { p_profile_id: id, p_seconds: s });
            return { data, message: error?.message ?? '' };
        },
        [profileId, seconds] as const,
    );

test('時間用完了：怪獸塔打不開，跳出「明天再玩」', async ({ page }) => {
    const family = await createFamily([{ name: '小時', stars: 50 }]);
    const kid = family.children[0];
    await setFamilySettings(family, { daily_game_minutes: 1 });
    await family.admin.from('game_time_daily').insert({ user_id: kid.id, day: today(), seconds: 60 });
    await openKidHome(page, family, '小時');

    await page.getByRole('button', { name: '怪獸塔' }).click();
    await expect(page.getByText('🌙 今天的遊戲時間用完了')).toBeVisible();
    await expect(page.getByRole('button', { name: '離開怪獸塔' })).toHaveCount(0);
});

test('爬塔時計時，時間到自動關掉，玩的秒數存進資料庫', async ({ page }) => {
    test.setTimeout(60_000);
    const family = await createFamily([{ name: '小塔', stars: 50 }]);
    const kid = family.children[0];
    await setFamilySettings(family, { daily_game_minutes: 1 });
    await family.admin.from('game_time_daily').insert({ user_id: kid.id, day: today(), seconds: 40 }); // 只剩 20 秒
    await openKidHome(page, family, '小塔');

    await page.getByRole('button', { name: '怪獸塔' }).click();
    await expect(page.getByRole('button', { name: '離開怪獸塔' })).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText('🌙 今天的遊戲時間用完了')).toBeVisible({ timeout: 25_000 });
    await expect(page.getByRole('button', { name: '離開怪獸塔' })).toBeHidden();
    // 最晚 15 秒會送一次
    await expect.poll(() => usedSeconds(family, kid.id), { timeout: 20_000 }).toBeGreaterThanOrEqual(60);
});

test('add_game_time：累加、一次最多算 2 分鐘、別的家庭不能加', async ({ page }) => {
    const family = await createFamily([{ name: '小加', stars: 0 }]);
    const other = await createFamily([{ name: '別人', stars: 0 }]);
    await openKidHome(page, family, '小加');
    const kid = family.children[0];

    expect((await rpcAddTime(page, kid.id, 30)).data).toBe(30);
    expect((await rpcAddTime(page, kid.id, 500)).data).toBe(150);
    expect((await rpcAddTime(page, kid.id, -20)).data).toBe(150);
    const denied = await rpcAddTime(page, other.children[0].id, 30);
    expect(denied.message).toContain('not allowed');
    expect(await usedSeconds(other, other.children[0].id)).toBe(0);
});
