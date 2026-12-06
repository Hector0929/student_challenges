/**
 * 管理孩子：刪除孩子（supabase/add_delete_child.sql）。
 */
import { expect, test, type Page } from '@playwright/test';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { localSupabase } from '../e2e-db/localSupabase';
import { createFamily, setParentPin, type TestFamily } from './family';

const env = localSupabase();
const anonClient = () => createClient(env.url, env.anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
const PARENT_PIN = '4826';

async function signIn(f: TestFamily): Promise<SupabaseClient> {
    const c = anonClient();
    const { error } = await c.auth.signInWithPassword({ email: f.email, password: f.password });
    if (error) throw error;
    return c;
}

const exists = async (f: TestFamily, id: string) => ((await f.admin.from('profiles').select('id').eq('id', id)).data ?? []).length === 1;

test('刪除孩子：要家長模式；只能刪自己家的孩子；孩子的紀錄一起刪掉，兄弟姊妹不受影響', async () => {
    const f = await createFamily([
        { name: '小安', stars: 30 },
        { name: '小樂', stars: 20 },
    ]);
    const [an, le] = f.children;
    const other = await createFamily([{ name: '別人', stars: 5 }]);
    await setParentPin(f, PARENT_PIN);
    const db = f.admin;

    // 小安的各種紀錄，還有「由小安建立／審核」但不屬於小安的資料
    const quest = (await db.from('quests').insert({ title: '刷牙', reward_points: 5, created_by: f.parentId, status: 'active' }).select('id').single()).data!;
    await db.from('daily_logs').insert({ user_id: an.id, quest_id: quest.id, status: 'verified', completed_at: new Date().toISOString() });
    await db.from('quest_assignments').insert([{ quest_id: quest.id, child_id: an.id }, { quest_id: quest.id, child_id: le.id }]);
    await db.from('tower_progress').upsert({ user_id: an.id, dice_count: 7, current_floor: 9, highest_floor: 9, monsters_collected: [], total_climbs: 0 }, { onConflict: 'user_id' });
    const gift = (await db.from('star_transactions').insert({ user_id: le.id, amount: 3, type: 'earn', description: '小安送的', created_by: an.id }).select('id').single()).data!;
    const sentence = (await db.from('custom_sentences').insert({ family_id: f.familyId, en: 'hi', zh: '嗨', created_by: an.id, is_active: true }).select('id').single()).data!;

    const tablet = await signIn(f);

    // 沒進家長模式：刪不掉；以前的直接刪除也刪不掉
    expect((await tablet.rpc('delete_family_child', { p_child_id: an.id })).error?.message).toContain('parent pin required');
    await tablet.from('profiles').delete().eq('id', an.id);
    expect(await exists(f, an.id)).toBe(true);
    expect((await anonClient().rpc('delete_family_child', { p_child_id: an.id })).error).not.toBeNull();
    expect(await exists(f, an.id)).toBe(true);

    expect((await tablet.rpc('verify_parent_pin', { p_pin: PARENT_PIN })).data).toEqual({ ok: true });

    // 別人家的孩子、家長自己：不行
    expect((await tablet.rpc('delete_family_child', { p_child_id: other.children[0].id })).error?.message).toContain('child not found');
    expect(await exists(other, other.children[0].id)).toBe(true);
    expect((await tablet.rpc('delete_family_child', { p_child_id: f.parentId })).error?.message).toContain('child not found');
    expect(await exists(f, f.parentId)).toBe(true);

    // 刪小安
    expect((await tablet.rpc('delete_family_child', { p_child_id: an.id })).error).toBeNull();
    expect(await exists(f, an.id)).toBe(false);
    for (const [table, col] of [
        ['daily_logs', 'user_id'],
        ['quest_assignments', 'child_id'],
        ['star_transactions', 'user_id'],
        ['tower_progress', 'user_id'],
    ] as const) {
        expect((await db.from(table).select('*').eq(col, an.id)).data, table).toEqual([]);
    }

    // 小樂、任務、小安建立的資料都還在（建立者改成空白）
    expect(await exists(f, le.id)).toBe(true);
    expect((await db.rpc('get_child_star_balance', { child_id: le.id })).data).toBe(23);
    expect((await db.from('quest_assignments').select('child_id').eq('quest_id', quest.id)).data).toEqual([{ child_id: le.id }]);
    expect((await db.from('star_transactions').select('created_by').eq('id', gift.id).single()).data).toEqual({ created_by: null });
    expect((await db.from('custom_sentences').select('created_by').eq('id', sentence.id).single()).data).toEqual({ created_by: null });
    expect(await exists(other, other.children[0].id)).toBe(true);
});

async function openChildManagement(page: Page, f: TestFamily) {
    await page.goto('/');
    await page.locator('#email').fill(f.email);
    await page.locator('#password').fill(f.password);
    await page.getByRole('button', { name: '登入', exact: true }).last().click();
    await page.getByRole('button', { name: /家長模式/ }).click();
    await page.getByPlaceholder('● ● ● ●').fill(PARENT_PIN);
    await page.getByPlaceholder('● ● ● ●').press('Enter');
    await page.getByRole('button', { name: '管理孩子' }).click();
}

test('畫面：管理孩子按刪除，資料庫裡也真的刪掉了', async ({ page }) => {
    const f = await createFamily([
        { name: '小安', stars: 30 },
        { name: '小樂', stars: 20 },
    ]);
    await setParentPin(f, PARENT_PIN);
    await openChildManagement(page, f);

    const anCard = page.locator('.clay-card').filter({ has: page.getByRole('heading', { name: '小安', exact: true }) });
    const messages: string[] = [];
    page.on('dialog', (d) => {
        messages.push(d.message());
        void d.accept();
    });
    await anCard.getByTitle('刪除').click();
    await expect(anCard).toHaveCount(0);
    expect(messages[0]).toContain('無法復原');
    expect(messages.at(-1)).toBe('刪除成功！');

    await expect(page.getByRole('heading', { name: '小樂', exact: true })).toBeVisible();
    expect(await exists(f, f.children[0].id)).toBe(false);
});
