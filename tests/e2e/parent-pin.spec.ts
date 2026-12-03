/**
 * 家長 PIN 加密存放、輸錯鎖定，以及家長模式在伺服器上解鎖（supabase/secure_parent_pin.sql）。
 * 孩子和家長共用同一個登入，所以這裡用「同一個帳號、另一次登入」模擬孩子手上的平板。
 */
import { expect, test, type Page } from '@playwright/test';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { localSupabase } from '../e2e-db/localSupabase';
import { createFamily, setParentPin, type TestFamily } from './family';

const env = localSupabase();
const anonClient = () => createClient(env.url, env.anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
const TEST_PIN = '4826';

/** 每呼叫一次就是一個新的登入（新裝置），一開始沒有解鎖 */
async function newDevice(f: TestFamily): Promise<SupabaseClient> {
    const c = anonClient();
    const { error } = await c.auth.signInWithPassword({ email: f.email, password: f.password });
    if (error) throw error;
    return c;
}

const status = async (c: SupabaseClient) => (await c.rpc('parent_pin_status')).data as { has_pin: boolean; unlocked: boolean; locked_until: string | null };
const balanceOf = async (f: TestFamily, childId: string) => (await f.admin.rpc('get_child_star_balance', { child_id: childId })).data as number;

test('PIN 不再明碼存放，誰都讀不到雜湊', async () => {
    const family = await createFamily([{ name: '小明', stars: 0 }]);
    await setParentPin(family, TEST_PIN);
    const device = await newDevice(family);

    const parent = (await device.from('profiles').select('pin_code').eq('id', family.parentId).single()).data;
    expect(parent?.pin_code ?? null).toBeNull();
    // 就算舊版網頁直接寫 pin_code，也會被清成空的
    await family.admin.from('profiles').update({ pin_code: '1111' }).eq('id', family.parentId);
    expect((await family.admin.from('profiles').select('pin_code').eq('id', family.parentId).single()).data?.pin_code).toBeNull();

    const secrets = await device.from('parent_pins').select('*');
    expect(secrets.data ?? []).toEqual([]);
    expect((await device.from('parent_unlocks').select('*')).data ?? []).toEqual([]);
    const stored = (await family.admin.from('parent_pins').select('pin_hash').eq('user_id', family.parentId).single()).data?.pin_hash as string;
    expect(stored).toMatch(/^\$2[abxy]\$/);
    expect(stored).not.toContain(TEST_PIN);
});

test('新家庭還沒設 PIN：可以直接設定；設好後其他裝置要輸入 PIN', async () => {
    const family = await createFamily([{ name: '小明', stars: 0 }]);
    const phone = await newDevice(family);
    expect(await status(phone)).toMatchObject({ has_pin: false, unlocked: true });

    expect((await phone.rpc('set_parent_pin', { p_new_pin: '0000' })).error?.message).toContain('invalid pin');
    expect((await phone.rpc('set_parent_pin', { p_new_pin: '12a4' })).error?.message).toContain('invalid pin');
    expect((await phone.rpc('set_parent_pin', { p_new_pin: TEST_PIN })).error).toBeNull();
    expect(await status(phone)).toMatchObject({ has_pin: true, unlocked: true });

    const tablet = await newDevice(family);
    expect(await status(tablet)).toMatchObject({ has_pin: true, unlocked: false });
    // 沒解鎖不能改 PIN
    expect((await tablet.rpc('set_parent_pin', { p_new_pin: '9999' })).error?.message).toContain('parent pin required');
});

test('輸錯 5 次鎖 15 分鐘，鎖住時輸對也不行', async () => {
    const family = await createFamily([{ name: '小明', stars: 0 }]);
    await setParentPin(family, TEST_PIN);
    const tablet = await newDevice(family);

    for (const left of [4, 3, 2, 1]) {
        expect((await tablet.rpc('verify_parent_pin', { p_pin: '1111' })).data).toEqual({ ok: false, attempts_left: left });
    }
    const fifth = (await tablet.rpc('verify_parent_pin', { p_pin: '1111' })).data as { ok: boolean; locked_until: string };
    expect(fifth.ok).toBe(false);
    const minutes = (new Date(fifth.locked_until).getTime() - Date.now()) / 60000;
    expect(minutes).toBeGreaterThan(14);
    expect(minutes).toBeLessThanOrEqual(15.1);

    // 鎖住期間換一台裝置、輸入正確的 PIN 也不行
    const other = await newDevice(family);
    expect((await other.rpc('verify_parent_pin', { p_pin: TEST_PIN })).data).toMatchObject({ ok: false, locked_until: expect.any(String) });
    expect(await status(other)).toMatchObject({ unlocked: false, locked_until: expect.any(String) });

    // 時間到了（這裡直接把鎖定時間改成過去）就能用正確的 PIN 解鎖
    await family.admin.from('parent_pins').update({ locked_until: new Date(Date.now() - 1000).toISOString() }).eq('user_id', family.parentId);
    expect((await other.rpc('verify_parent_pin', { p_pin: TEST_PIN })).data).toEqual({ ok: true });
    expect(await status(other)).toMatchObject({ unlocked: true, locked_until: null });
});

test('沒解鎖（孩子的裝置）：做不了家長的事，但孩子自己的事照常', async () => {
    const family = await createFamily([{ name: '小明', stars: 20 }]);
    const kid = family.children[0].id;
    await setParentPin(family, TEST_PIN);
    const quest = (await family.admin.from('quests').insert({ title: '刷牙', reward_points: 5, created_by: family.parentId, status: 'active' }).select('id').single()).data!;
    const log = (await family.admin.from('daily_logs').insert({ user_id: kid, quest_id: quest.id, status: 'completed', completed_at: new Date().toISOString() }).select('id').single()).data!;
    const ex = (await family.admin.from('exchange_requests').insert({ child_id: kid, family_id: family.familyId, star_amount: 10, twd_amount: 10, exchange_rate: 1, status: 'pending' }).select('id').single()).data!;
    const tablet = await newDevice(family);

    // 家長才能做的事：全部被擋
    expect((await tablet.from('daily_logs').update({ status: 'verified' }).eq('id', log.id).select('id')).data ?? []).toEqual([]);
    expect((await tablet.from('daily_logs').insert({ user_id: kid, quest_id: quest.id, status: 'verified', date: '2000-01-01' })).error).not.toBeNull();
    expect((await tablet.from('star_transactions').insert({ user_id: kid, amount: 500, type: 'adjustment', description: '偷加' })).error).not.toBeNull();
    expect((await tablet.from('quests').update({ reward_points: 999 }).eq('id', quest.id).select('id')).data ?? []).toEqual([]);
    expect((await tablet.from('quests').insert({ title: '假任務', reward_points: 999, created_by: kid, status: 'active' })).error).not.toBeNull();
    expect((await tablet.from('quests').delete().eq('id', quest.id).select('id')).data ?? []).toEqual([]);
    expect((await tablet.from('profiles').insert({ role: 'child', name: '老三', family_id: family.familyId })).error).not.toBeNull();
    expect((await tablet.from('profiles').update({ name: '改名' }).eq('id', kid).select('id')).data ?? []).toEqual([]);
    expect((await tablet.from('families').update({ name: '改名' }).eq('id', family.familyId).select('id')).data ?? []).toEqual([]);
    expect((await tablet.from('family_settings').upsert({ family_id: family.familyId, daily_game_minutes: 999 }, { onConflict: 'family_id' })).error).not.toBeNull();
    expect((await tablet.from('monster_shop_items').insert({ family_id: family.familyId, monster_id: 'slime', price: 0, is_enabled: true })).error).not.toBeNull();
    expect((await tablet.rpc('approve_exchange_request', { p_request_id: ex.id })).error?.message).toContain('parent pin required');
    expect((await tablet.rpc('reject_exchange_request', { p_request_id: ex.id, p_reason: 'x' })).error?.message).toContain('parent pin required');
    expect((await tablet.rpc('set_child_grade', { p_child_id: kid, p_grade: 3 })).error?.message).toContain('parent pin required');

    expect((await family.admin.from('daily_logs').select('status').eq('id', log.id).single()).data?.status).toBe('completed');
    expect((await family.admin.from('quests').select('reward_points').eq('id', quest.id).single()).data?.reward_points).toBe(5);
    expect((await family.admin.from('exchange_requests').select('status').eq('id', ex.id).single()).data?.status).toBe('pending');
    expect(await balanceOf(family, kid)).toBe(20);

    // 孩子自己的事：完成任務、取消完成、玩遊戲得星幣、許願
    expect((await tablet.from('daily_logs').update({ status: 'pending' }).eq('id', log.id).select('id')).data).toHaveLength(1);
    expect((await tablet.from('daily_logs').update({ status: 'completed' }).eq('id', log.id).select('id')).data).toHaveLength(1);
    expect((await tablet.from('star_transactions').insert({ user_id: kid, amount: 3, type: 'earn', description: '練習' })).error).toBeNull();
    const wish = await tablet.from('quests').insert({ title: '想去公園', reward_points: 10, created_by: kid, status: 'pending' }).select('id').single();
    expect(wish.error).toBeNull();
    expect((await tablet.from('quest_assignments').insert({ quest_id: wish.data!.id, child_id: kid })).error).toBeNull();
    expect((await tablet.from('quest_assignments').insert({ quest_id: quest.id, child_id: kid })).error).not.toBeNull();

    // 輸入 PIN 解鎖後就可以了；按「登出家長」又鎖回去
    expect((await tablet.rpc('verify_parent_pin', { p_pin: TEST_PIN })).data).toEqual({ ok: true });
    expect((await tablet.from('daily_logs').update({ status: 'verified' }).eq('id', log.id).select('id')).data).toHaveLength(1);
    expect((await tablet.rpc('approve_exchange_request', { p_request_id: ex.id })).error).toBeNull();
    expect(await balanceOf(family, kid)).toBe(5 + 23 - 10);
    expect((await tablet.rpc('lock_parent_mode')).error).toBeNull();
    expect((await tablet.from('quests').update({ reward_points: 7 }).eq('id', quest.id).select('id')).data ?? []).toEqual([]);
});

test('沒登入的人呼叫不了 PIN 相關函式', async () => {
    const anon = anonClient();
    for (const [fn, args] of [
        ['verify_parent_pin', { p_pin: '1234' }],
        ['set_parent_pin', { p_new_pin: '1234' }],
        ['parent_pin_status', {}],
        ['lock_parent_mode', {}],
        ['is_parent_unlocked', {}],
    ] as const) {
        expect((await anon.rpc(fn, args)).error, `anon 呼叫 ${fn}`).not.toBeNull();
    }
});

async function signInOnPage(page: Page, f: TestFamily) {
    await page.goto('/');
    await page.locator('#email').fill(f.email);
    await page.locator('#password').fill(f.password);
    await page.getByRole('button', { name: '登入', exact: true }).last().click();
    await page.getByRole('button', { name: /家長模式/ }).click();
}

test('畫面：新家庭先設定 PIN；登出家長後要輸入 PIN，輸錯會說還能試幾次', async ({ page }) => {
    const family = await createFamily([{ name: '小明', stars: 0 }]);
    await signInOnPage(page, family);

    // 還沒有 PIN：直接進家長模式，先跳出「設定新的家長 PIN」
    await expect(page.getByRole('heading', { name: '先設定新的家長 PIN' })).toBeVisible();
    await page.getByLabel('新的 PIN').fill(TEST_PIN);
    await page.getByLabel('再輸入一次').fill(TEST_PIN);
    await page.getByRole('button', { name: '儲存' }).click();
    await expect(page.getByRole('heading', { name: '先設定新的家長 PIN' })).toBeHidden();
    await expect(page.getByRole('heading', { name: '審核中心' })).toBeVisible();

    // 登出家長 → 再進來要 PIN
    await page.getByRole('button', { name: /登出家長/ }).click();
    await page.getByRole('button', { name: /家長模式/ }).click();
    const pinBox = page.getByPlaceholder('● ● ● ●');
    await pinBox.fill('1111');
    await pinBox.press('Enter');
    await expect(page.getByText('PIN 碼錯誤，還可以再試 4 次。')).toBeVisible();
    await pinBox.fill(TEST_PIN);
    await pinBox.press('Enter');
    await expect(page.getByRole('heading', { name: '審核中心' })).toBeVisible();

    // 重新整理：同一個分頁、伺服器還在解鎖期限內 → 留在家長模式
    await page.reload();
    await expect(page.getByRole('heading', { name: '審核中心' })).toBeVisible();

    // 在伺服器上被鎖住（例如逾時）→ 回到首頁時要重新輸入
    await family.admin.from('parent_unlocks').delete().eq('user_id', family.parentId);
    await page.reload();
    await expect(page.getByRole('button', { name: /家長模式/ })).toBeVisible();
});
