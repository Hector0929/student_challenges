/**
 * 家長自助下載資料、刪除整個家庭帳號（supabase/add_account_self_service.sql）。
 */
import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { localSupabase } from '../e2e-db/localSupabase';
import { createFamily, setParentPin, type TestFamily } from './family';

const env = localSupabase();
const anonClient = () => createClient(env.url, env.anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
const TEST_PIN = '4826';

async function signIn(f: TestFamily): Promise<SupabaseClient> {
    const c = anonClient();
    const { error } = await c.auth.signInWithPassword({ email: f.email, password: f.password });
    if (error) throw error;
    return c;
}

/** 準備一個有各種資料的家庭 */
async function seed(f: TestFamily) {
    const kid = f.children[0].id;
    const quest = (await f.admin.from('quests').insert({ title: '刷牙', reward_points: 5, created_by: f.parentId, status: 'active' }).select('id').single()).data!;
    await f.admin.from('daily_logs').insert({ user_id: kid, quest_id: quest.id, status: 'verified', completed_at: new Date().toISOString() });
    await f.admin.from('quest_assignments').insert({ quest_id: quest.id, child_id: kid });
    await f.admin.from('exchange_requests').insert({ child_id: kid, family_id: f.familyId, star_amount: 10, twd_amount: 10, exchange_rate: 1, status: 'pending' });
    await f.admin.from('custom_sentences').insert({ family_id: f.familyId, en: 'secret', zh: '秘密', created_by: f.parentId, is_active: true });
    await f.admin.from('family_settings').upsert({ family_id: f.familyId, daily_game_minutes: 30 }, { onConflict: 'family_id' });
    await f.admin.from('tower_progress').upsert({ user_id: kid, dice_count: 7, current_floor: 9, highest_floor: 9, monsters_collected: [], total_climbs: 0 }, { onConflict: 'user_id' });
    return { kid, questId: quest.id };
}

const familyName = async (f: TestFamily) => (await f.admin.from('families').select('name').eq('id', f.familyId).single()).data!.name as string;

test('下載資料：包含自己家的全部資料，不含 PIN，也不含別人家', async () => {
    const family = await createFamily([{ name: '小明', stars: 30 }]);
    const s = await seed(family);
    const other = await createFamily([{ name: '別人', stars: 99 }]);
    await seed(other);
    const me = await signIn(family);

    const { data, error } = await me.rpc('export_my_family_data');
    expect(error).toBeNull();
    const dump = data as Record<string, Array<Record<string, unknown>>>;
    expect(dump.families).toEqual([expect.objectContaining({ id: family.familyId })]);
    expect(dump.profiles.map((p) => p.id).sort()).toEqual([family.parentId, s.kid].sort());
    expect(dump.profiles.every((p) => !('pin_code' in p))).toBe(true);
    expect(dump.daily_logs).toHaveLength(1);
    expect(dump.quests).toEqual([expect.objectContaining({ id: s.questId })]);
    expect(dump.star_transactions).toEqual([expect.objectContaining({ user_id: s.kid, amount: 30 })]);
    expect(dump.custom_sentences).toEqual([expect.objectContaining({ en: 'secret' })]);
    expect(dump.tower_progress).toEqual([expect.objectContaining({ user_id: s.kid })]);
    expect(dump).not.toHaveProperty('parent_pins');
    expect(dump).not.toHaveProperty('parent_unlocks');
    expect(JSON.stringify(dump)).not.toContain(other.familyId);
});

test('沒解鎖家長模式、沒登入：不能下載也不能刪除', async () => {
    const family = await createFamily([{ name: '小明', stars: 0 }]);
    await setParentPin(family, TEST_PIN);
    const tablet = await signIn(family);
    const name = await familyName(family);

    expect((await tablet.rpc('export_my_family_data')).error?.message).toContain('parent pin required');
    expect((await tablet.rpc('delete_my_family', { p_confirm: name })).error?.message).toContain('parent pin required');
    expect((await anonClient().rpc('export_my_family_data')).error).not.toBeNull();
    expect((await anonClient().rpc('delete_my_family', { p_confirm: name })).error).not.toBeNull();
    expect((await tablet.rpc('family_row_filter', { p_table: 'profiles' })).error).not.toBeNull();
    expect(await familyName(family)).toBe(name);
});

test('刪除家庭：要輸入家庭名稱；刪掉全部資料和登入帳號，別人家不受影響', async () => {
    const family = await createFamily([{ name: '小明', stars: 30 }]);
    const s = await seed(family);
    const other = await createFamily([{ name: '別人', stars: 99 }]);
    const o = await seed(other);
    const me = await signIn(family);
    const name = await familyName(family);

    expect((await me.rpc('delete_my_family', { p_confirm: '打錯了' })).error?.message).toContain('does not match');
    expect(await familyName(family)).toBe(name);

    expect((await me.rpc('delete_my_family', { p_confirm: ` ${name} ` })).error).toBeNull();

    const db = family.admin;
    expect((await db.from('families').select('id').eq('id', family.familyId)).data).toEqual([]);
    expect((await db.from('profiles').select('id').in('id', [family.parentId, s.kid])).data).toEqual([]);
    for (const [table, col, val] of [
        ['quests', 'id', s.questId],
        ['daily_logs', 'user_id', s.kid],
        ['quest_assignments', 'child_id', s.kid],
        ['star_transactions', 'user_id', s.kid],
        ['exchange_requests', 'family_id', family.familyId],
        ['custom_sentences', 'family_id', family.familyId],
        ['family_settings', 'family_id', family.familyId],
        ['tower_progress', 'user_id', s.kid],
        ['parent_pins', 'user_id', family.parentId],
    ] as const) {
        expect((await db.from(table).select('*').eq(col, val)).data, table).toEqual([]);
    }
    expect((await db.auth.admin.getUserById(family.parentId)).data.user).toBeNull();
    expect((await anonClient().auth.signInWithPassword({ email: family.email, password: family.password })).error).not.toBeNull();

    // 別人家完整保留
    expect((await db.from('quests').select('id').eq('id', o.questId)).data).toHaveLength(1);
    expect((await db.from('profiles').select('id').eq('family_id', other.familyId)).data).toHaveLength(2);
    expect((await db.rpc('get_child_star_balance', { child_id: o.kid })).data).toBe(99 + 5);
});

test('畫面：設定頁下載資料，再輸入家庭名稱刪除帳號，回到登入畫面', async ({ page }) => {
    const family = await createFamily([{ name: '小明', stars: 12 }]);
    await setParentPin(family, TEST_PIN);
    const name = await familyName(family);

    await page.goto('/');
    await page.locator('#email').fill(family.email);
    await page.locator('#password').fill(family.password);
    await page.getByRole('button', { name: '登入', exact: true }).last().click();
    await page.getByRole('button', { name: /家長模式/ }).click();
    await page.getByPlaceholder('● ● ● ●').fill(TEST_PIN);
    await page.getByPlaceholder('● ● ● ●').press('Enter');
    await page.getByRole('button', { name: /設定/ }).last().click();
    await page.getByRole('button', { name: /資料與帳號/ }).click();

    const downloading = page.waitForEvent('download');
    await page.getByRole('button', { name: '下載資料' }).click();
    const file = await downloading;
    expect(file.suggestedFilename()).toMatch(/^questmon-家庭資料-\d{4}-\d{2}-\d{2}\.json$/);
    const dump = JSON.parse(readFileSync((await file.path())!, 'utf8'));
    expect(dump.profiles).toHaveLength(2);

    await page.getByRole('button', { name: '刪除帳號…' }).click();
    await page.getByLabel(/請輸入家庭名稱/).fill(name);
    page.once('dialog', (d) => void d.accept());
    await page.getByRole('button', { name: '永久刪除' }).click();
    await expect(page.locator('#email')).toBeVisible();
    expect((await family.admin.from('families').select('id').eq('id', family.familyId)).data).toEqual([]);
});
