/**
 * 孩子的密碼保護（supabase/add_child_pins.sql）：
 * 有密碼的孩子，只有輸對密碼的裝置（或家長模式）能動他的星幣、任務、兌換；其他人只能參觀。
 */
import { expect, test, type Page } from '@playwright/test';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { localSupabase } from '../e2e-db/localSupabase';
import { createFamily, setParentPin, type TestFamily } from './family';

const env = localSupabase();
const PARENT_PIN = '4826';
const KID_PIN = '1357';

/** 家裡的一台裝置：同一個家庭帳號，另一次登入 */
async function device(f: TestFamily): Promise<SupabaseClient> {
    const c = createClient(env.url, env.anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const { error } = await c.auth.signInWithPassword({ email: f.email, password: f.password });
    if (error) throw error;
    return c;
}

/** 家長在自己的裝置上幫孩子設定密碼 */
async function protect(f: TestFamily, childId: string, kind: 'digits' | 'picture', pin: string) {
    const parent = await device(f);
    expect((await parent.rpc('verify_parent_pin', { p_pin: PARENT_PIN })).data).toEqual({ ok: true });
    const { error } = await parent.rpc('set_child_pin', { p_child_id: childId, p_kind: kind, p_pin: pin });
    expect(error).toBeNull();
    return parent;
}

const balanceOf = async (f: TestFamily, childId: string) => (await f.admin.rpc('get_child_star_balance', { child_id: childId })).data as number;

test('伺服器：有密碼的孩子要解鎖才能動星幣、任務和兌換；沒設密碼的孩子照舊', async () => {
    const f = await createFamily([
        { name: '小安', stars: 50 },
        { name: '小樂', stars: 50 },
    ]);
    const [an, le] = f.children;
    await setParentPin(f, PARENT_PIN);
    const parent = await protect(f, an.id, 'digits', KID_PIN);
    const quest = (await f.admin.from('quests').insert({ title: '整理書包', created_by: f.parentId }).select('id').single()).data!;

    // 小樂的平板：沒解鎖小安
    const tablet = await device(f);
    expect((await tablet.rpc('earn_stars', { p_user_id: an.id, p_amount: 5, p_game_id: 'g' })).error?.message).toContain('child pin required');
    expect((await tablet.rpc('spend_stars', { p_user_id: an.id, p_amount: 5, p_game_id: 'g' })).error?.message).toContain('child pin required');
    expect((await tablet.rpc('bank_deposit', { p_user_id: an.id, p_amount: 5 })).error?.message).toContain('child pin required');
    expect((await tablet.rpc('purchase_dice', { p_user_id: an.id, p_dice_amount: 2 })).data).toMatchObject({ success: false });
    expect((await tablet.from('daily_logs').insert({ user_id: an.id, quest_id: quest.id, status: 'completed' })).error).not.toBeNull();
    expect(
        (await tablet.from('exchange_requests').insert({ child_id: an.id, family_id: f.familyId, star_amount: 10, twd_amount: 10, exchange_rate: 1, status: 'pending' })).error,
    ).not.toBeNull();
    expect(await balanceOf(f, an.id)).toBe(50);
    // 參觀：看得到
    expect((await tablet.rpc('bank_get', { p_user_id: an.id })).error).toBeNull();
    expect((await tablet.from('daily_logs').select('id').eq('user_id', an.id)).error).toBeNull();
    // 小樂自己沒設密碼：照舊
    expect((await tablet.rpc('earn_stars', { p_user_id: le.id, p_amount: 5, p_game_id: 'g' })).error).toBeNull();
    expect((await tablet.from('daily_logs').insert({ user_id: le.id, quest_id: quest.id, status: 'completed' })).error).toBeNull();

    // 密碼和保護狀態都讀不到雜湊
    expect((await tablet.from('child_pins').select('*')).data ?? []).toEqual([]);
    expect((await tablet.rpc('family_child_locks')).data).toEqual({
        locks: [{ child_id: an.id, kind: 'digits', locked_until: null }],
        unlocked_child: null,
    });
    // 孩子不能自己改密碼（要家長模式）
    expect((await tablet.rpc('set_child_pin', { p_child_id: an.id, p_kind: 'digits', p_pin: '0000' })).error?.message).toContain('parent pin required');
    expect((await tablet.rpc('clear_child_pin', { p_child_id: an.id })).error?.message).toContain('parent pin required');

    // 輸錯：剩幾次；輸對：這台裝置解鎖小安
    expect((await tablet.rpc('verify_child_pin', { p_child_id: an.id, p_pin: '0000' })).data).toEqual({ ok: false, attempts_left: 4 });
    expect((await tablet.rpc('verify_child_pin', { p_child_id: an.id, p_pin: KID_PIN })).data).toEqual({ ok: true });
    expect((await tablet.rpc('child_unlock_status', { p_child_id: an.id })).data).toEqual({ protected: true, unlocked: true });
    expect((await tablet.rpc('earn_stars', { p_user_id: an.id, p_amount: 5, p_game_id: 'g' })).error).toBeNull();
    expect((await tablet.from('daily_logs').insert({ user_id: an.id, quest_id: quest.id, status: 'completed' })).error).toBeNull();
    expect(await balanceOf(f, an.id)).toBe(55);

    // 換人（鎖回去）之後又不行了
    expect((await tablet.rpc('lock_child_session')).error).toBeNull();
    expect((await tablet.rpc('earn_stars', { p_user_id: an.id, p_amount: 5, p_game_id: 'g' })).error?.message).toContain('child pin required');

    // 另一台裝置解鎖小安，不會讓這台也解鎖
    const other = await device(f);
    expect((await other.rpc('verify_child_pin', { p_child_id: an.id, p_pin: KID_PIN })).data).toEqual({ ok: true });
    expect((await tablet.rpc('earn_stars', { p_user_id: an.id, p_amount: 5, p_game_id: 'g' })).error?.message).toContain('child pin required');

    // 家長模式照常可以調整
    expect((await parent.from('star_transactions').insert({ user_id: an.id, amount: 3, type: 'adjustment', description: '獎勵', created_by: f.parentId })).error).toBeNull();
    expect(await balanceOf(f, an.id)).toBe(58);

    // 家長關掉保護：恢復原狀
    expect((await parent.rpc('clear_child_pin', { p_child_id: an.id })).error).toBeNull();
    expect((await tablet.rpc('earn_stars', { p_user_id: an.id, p_amount: 5, p_game_id: 'g' })).error).toBeNull();
});

test('伺服器（第二步）：學習進度、存檔、怪獸塔、遊戲時間、捏臉、房間、許願也要解鎖', async () => {
    const f = await createFamily([
        { name: '小安', stars: 0 },
        { name: '小樂', stars: 0 },
    ]);
    const [an, le] = f.children;
    await setParentPin(f, PARENT_PIN);
    const parent = await protect(f, an.id, 'digits', KID_PIN);
    const wish = (await f.admin.from('quests').insert({ title: '想去公園', status: 'pending', created_by: f.parentId }).select('id').single()).data!;

    const writes = (c: SupabaseClient, kid: string) => ({
        concept: () => c.from('concept_progress').upsert({ user_id: kid, concept_id: 'math.g3.add-4digit', level: 4 }, { onConflict: 'user_id,concept_id' }),
        word: () => c.from('word_progress').upsert({ user_id: kid, word: 'apple', level: 4 }, { onConflict: 'user_id,word' }),
        save: () => c.from('game_saves').upsert({ user_id: kid, game_id: 'word_quest', data: { hacked: true } }, { onConflict: 'user_id,game_id' }),
        avatar: () => c.rpc('set_avatar_config', { p_profile_id: kid, p_config: { hair: 'twin' } }),
        room: () => c.rpc('set_room_config', { p_profile_id: kid, p_config: { v: 1, items: [] } }),
        yard: () => c.rpc('set_yard_config', { p_profile_id: kid, p_config: { v: 1, cabin: null } }),
        time: () => c.rpc('add_game_time', { p_profile_id: kid, p_seconds: 60 }),
        wish: () => c.from('quest_assignments').insert({ quest_id: wish.id, child_id: kid }),
    });

    const tablet = await device(f);
    // 參觀：打開怪獸塔會建立預設進度，這沒關係；但不能往上爬
    expect((await tablet.rpc('get_tower_progress', { p_user_id: an.id })).error).toBeNull();
    expect((await tablet.rpc('update_tower_progress', { p_user_id: an.id, p_current_floor: 50, p_dice_count: 99 })).data).toMatchObject({ success: false });
    expect((await tablet.rpc('reset_tower_progress', { p_user_id: an.id })).error?.message).toContain('child pin required');
    for (const [name, run] of Object.entries(writes(tablet, an.id))) {
        expect((await run()).error, name).not.toBeNull();
    }
    const tower = (await f.admin.from('tower_progress').select('current_floor, dice_count').eq('user_id', an.id).single()).data!;
    expect(tower).toEqual({ current_floor: 1, dice_count: 3 });
    expect((await f.admin.from('concept_progress').select('user_id').eq('user_id', an.id)).data).toEqual([]);
    expect((await f.admin.from('word_progress').select('user_id').eq('user_id', an.id)).data).toEqual([]);
    expect((await f.admin.from('game_saves').select('user_id').eq('user_id', an.id)).data).toEqual([]);
    expect((await f.admin.from('game_time_daily').select('user_id').eq('user_id', an.id)).data).toEqual([]);
    expect((await f.admin.from('quest_assignments').select('child_id').eq('child_id', an.id)).data).toEqual([]);
    const look = (await f.admin.from('profiles').select('avatar_config, room_config, yard_config').eq('id', an.id).single()).data!;
    expect(look).toEqual({ avatar_config: null, room_config: null, yard_config: null });

    // 小樂沒有密碼：照舊
    for (const [name, run] of Object.entries(writes(tablet, le.id))) {
        expect((await run()).error, name).toBeNull();
    }

    // 解鎖小安之後都可以
    expect((await tablet.rpc('verify_child_pin', { p_child_id: an.id, p_pin: KID_PIN })).data).toEqual({ ok: true });
    for (const [name, run] of Object.entries(writes(tablet, an.id))) {
        expect((await run()).error, name).toBeNull();
    }
    expect((await tablet.rpc('update_tower_progress', { p_user_id: an.id, p_current_floor: 2 })).data).toMatchObject({ success: true });

    // 家長模式幫忙捏臉、佈置照常
    expect((await tablet.rpc('lock_child_session')).error).toBeNull();
    expect((await parent.rpc('set_avatar_config', { p_profile_id: an.id, p_config: { hair: 'short' } })).error).toBeNull();
    expect((await parent.rpc('set_room_config', { p_profile_id: an.id, p_config: { v: 1, items: [] } })).error).toBeNull();
    expect((await parent.rpc('set_yard_config', { p_profile_id: an.id, p_config: { v: 1, cabin: null } })).error).toBeNull();

});

test('伺服器：輸錯 5 次鎖 5 分鐘；圖案密碼', async () => {
    const f = await createFamily([{ name: '小安', stars: 0 }]);
    const an = f.children[0];
    await setParentPin(f, PARENT_PIN);
    const parent = await protect(f, an.id, 'picture', '418');
    expect((await parent.rpc('set_child_pin', { p_child_id: an.id, p_kind: 'picture', p_pin: '410' })).error?.message).toContain('invalid pin');
    expect((await parent.rpc('set_child_pin', { p_child_id: an.id, p_kind: 'digits', p_pin: '12' })).error?.message).toContain('invalid pin');

    const tablet = await device(f);
    for (let i = 4; i >= 1; i--) {
        expect((await tablet.rpc('verify_child_pin', { p_child_id: an.id, p_pin: '111' })).data).toEqual({ ok: false, attempts_left: i });
    }
    const locked = (await tablet.rpc('verify_child_pin', { p_child_id: an.id, p_pin: '111' })).data as { ok: boolean; locked_until: string };
    expect(locked.ok).toBe(false);
    expect(new Date(locked.locked_until).getTime()).toBeGreaterThan(Date.now() + 4 * 60 * 1000);
    // 鎖住的時候連對的密碼也不行
    expect((await tablet.rpc('verify_child_pin', { p_child_id: an.id, p_pin: '418' })).data).toMatchObject({ ok: false });
    // 家長重設密碼會解除鎖定
    expect((await parent.rpc('set_child_pin', { p_child_id: an.id, p_kind: 'picture', p_pin: '418' })).error).toBeNull();
    expect((await tablet.rpc('verify_child_pin', { p_child_id: an.id, p_pin: '418' })).data).toEqual({ ok: true });
});

test('別人家的裝置不能看、也不能解鎖我家孩子', async () => {
    const mine = await createFamily([{ name: '小安', stars: 0 }]);
    await setParentPin(mine, PARENT_PIN);
    await protect(mine, mine.children[0].id, 'digits', KID_PIN);
    const other = await createFamily([{ name: '別人', stars: 0 }]);
    const stranger = await device(other);
    expect((await stranger.rpc('verify_child_pin', { p_child_id: mine.children[0].id, p_pin: KID_PIN })).error).not.toBeNull();
    expect((await stranger.rpc('child_unlock_status', { p_child_id: mine.children[0].id })).error).not.toBeNull();
    expect((await stranger.rpc('family_child_locks')).data).toEqual({ locks: [], unlocked_child: null });
});

async function signIn(page: Page, f: TestFamily) {
    await page.goto('/');
    await page.locator('#email').fill(f.email);
    await page.locator('#password').fill(f.password);
    await page.getByRole('button', { name: '登入', exact: true }).last().click();
}

async function pressPin(page: Page, pin: string) {
    const dialog = page.getByRole('dialog');
    for (const d of pin) await dialog.getByRole('button', { name: d, exact: true }).click();
}

test('畫面：家長設定密碼；其他孩子只能參觀；輸對密碼才進得去', async ({ page }) => {
    const f = await createFamily([
        { name: '小安', stars: 30 },
        { name: '小樂', stars: 30 },
    ]);
    const an = f.children[0];
    await setParentPin(f, PARENT_PIN);

    // 家長在「管理孩子」幫小安設定數字密碼
    await signIn(page, f);
    await page.getByRole('button', { name: /家長模式/ }).click();
    await page.getByPlaceholder('● ● ● ●').fill(PARENT_PIN);
    await page.getByPlaceholder('● ● ● ●').press('Enter');
    await page.getByRole('button', { name: '管理孩子' }).click();
    const anCard = page.locator('.clay-card').filter({ has: page.getByRole('heading', { name: '小安', exact: true }) });
    await anCard.getByRole('button', { name: '開啟' }).click();
    await pressPin(page, KID_PIN);
    await page.getByRole('dialog').getByRole('button', { name: '儲存密碼' }).click();
    await expect(anCard).toContainText('🔒 數字密碼');
    await page.getByRole('button', { name: '保持登入' }).click();

    // 回到選人畫面：小安有鎖頭；點下去要密碼，可以只參觀
    await page.getByTestId(`child-dashboard-${an.id}`).click();
    await expect(page.getByRole('heading', { name: '小安的家 🔒' })).toBeVisible();
    await page.getByRole('button', { name: '只是參觀 👀' }).click();
    await expect(page.getByText(/你正在參觀 小安 的家/)).toBeVisible();
    await page.getByRole('button', { name: /怪獸塔/ }).click();
    await expect(page.getByRole('alert').filter({ hasText: '參觀中，只能看不能動喔' })).toBeVisible();
    // 房間只能看
    await page.getByRole('button', { name: '我的房間' }).click();
    await expect(page.getByRole('dialog', { name: '參觀 小安 的房間' })).toBeVisible();
    await page.getByRole('button', { name: '離開房間' }).click();

    // 換回選人畫面，輸錯再輸對
    await page.getByRole('button', { name: '回去選自己' }).click();
    await page.getByTestId(`child-dashboard-${an.id}`).click();
    await pressPin(page, '0000');
    await expect(page.getByRole('dialog').getByRole('alert')).toContainText('還可以再試 4 次');
    await pressPin(page, KID_PIN);
    await expect(page.getByText('(小小冒險家)')).toBeVisible();
    await expect(page.getByText(/你正在參觀/)).toBeHidden();

    // 重新整理還是小安本人（伺服器那邊還解鎖著）
    await page.reload();
    await expect(page.getByText('(小小冒險家)')).toBeVisible();

    // 小樂沒有密碼：直接進去，而且這台裝置不再解鎖小安
    await page.getByRole('button', { name: '切換角色' }).click();
    await page.getByTestId(`child-dashboard-${f.children[1].id}`).click();
    await expect(page.getByText('(小小冒險家)')).toBeVisible();
    await expect(page.getByRole('dialog')).toBeHidden();
});
