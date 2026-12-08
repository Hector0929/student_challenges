/**
 * 管理後台（supabase/add_admin.sql、admin.html）。
 * 重點：只有 admins 裡的帳號、而且通過兩步驟驗證才能用；每個動作都留紀錄，紀錄不能改也不能刪。
 */
import { expect, test } from '@playwright/test';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { localSupabase } from '../e2e-db/localSupabase';
import { admin as serviceDb, createFamily, type TestFamily } from './family';
import { totpCode } from './totp';

const env = localSupabase();
const anonClient = () => createClient(env.url, env.anonKey, { auth: { persistSession: false, autoRefreshToken: false } });

async function signIn(f: TestFamily): Promise<SupabaseClient> {
    const c = anonClient();
    const { error } = await c.auth.signInWithPassword({ email: f.email, password: f.password });
    if (error) throw error;
    return c;
}

/** 設定驗證器 App 並通過兩步驟驗證：之後這個連線的 JWT 就是 aal2 */
async function passMfa(c: SupabaseClient) {
    const enrolled = await c.auth.mfa.enroll({ factorType: 'totp', friendlyName: `t-${Date.now()}` });
    if (enrolled.error) throw enrolled.error;
    const verified = await c.auth.mfa.challengeAndVerify({ factorId: enrolled.data.id, code: totpCode(enrolled.data.totp.secret) });
    if (verified.error) throw verified.error;
    expect((await c.auth.mfa.getAuthenticatorAssuranceLevel()).data?.currentLevel).toBe('aal2');
}

/** 管理員帳號（註冊觸發器也會幫它建一個空的家庭） */
async function createAdmin(): Promise<TestFamily> {
    const a = await createFamily([]);
    const { error } = await serviceDb().from('admins').insert({ id: a.parentId, note: 'e2e' });
    if (error) throw error;
    return a;
}

async function seed(f: TestFamily) {
    const kid = f.children[0].id;
    const quest = (await f.admin.from('quests').insert({ title: '刷牙', reward_points: 5, created_by: f.parentId, status: 'active' }).select('id').single()).data!;
    await f.admin.from('daily_logs').insert({ user_id: kid, quest_id: quest.id, status: 'verified', completed_at: new Date().toISOString() });
    await f.admin.from('custom_sentences').insert({ family_id: f.familyId, en: 'secret', zh: '秘密', created_by: f.parentId, is_active: true });
    await f.admin.from('tower_progress').upsert({ user_id: kid, dice_count: 7, current_floor: 9, highest_floor: 9, monsters_collected: [], total_climbs: 0 }, { onConflict: 'user_id' });
    return { kid, questId: quest.id };
}

const familyName = async (f: TestFamily) => (await serviceDb().from('families').select('name').eq('id', f.familyId).single()).data!.name as string;

const auditFor = async (familyId: string) =>
    (await serviceDb().from('admin_audit_log').select('action, actor, target_family, detail').eq('target_family', familyId).order('id')).data ?? [];

test('一般家長、未登入：所有後台函式和資料表都拒絕（就算家長也開了兩步驟驗證）', async () => {
    const parent = await createFamily([{ name: '小明', stars: 5 }]);
    const c = await signIn(parent);
    await passMfa(c);

    const calls = [
        () => c.rpc('admin_overview'),
        () => c.rpc('admin_find_family', { p_email: parent.email }),
        () => c.rpc('admin_export_family', { p_family: parent.familyId }),
        () => c.rpc('admin_delete_family', { p_family: parent.familyId, p_confirm: 'x' }),
        () => c.rpc('admin_audit_log_list', { p_limit: 10 }),
    ];
    for (const call of calls) expect((await call()).error?.message).toContain('admin only');

    for (const fn of ['admin_overview', 'admin_audit_log_list']) expect((await anonClient().rpc(fn)).error).not.toBeNull();

    // 內部函式和資料表網頁碰不到
    expect((await c.rpc('assert_admin')).error).not.toBeNull();
    expect((await c.rpc('admin_log', { p_action: 'x', p_family: parent.familyId })).error).not.toBeNull();
    expect((await c.from('admins').insert({ id: parent.parentId })).error).not.toBeNull();
    expect((await c.from('admins').select('*')).error).not.toBeNull();
    expect((await c.from('admin_audit_log').select('*')).error).not.toBeNull();
    expect((await serviceDb().from('admins').select('id').eq('id', parent.parentId)).data).toEqual([]);
    expect((await serviceDb().from('families').select('id').eq('id', parent.familyId)).data).toHaveLength(1);
});

test('管理員只用密碼登入（沒通過兩步驟驗證）：拒絕', async () => {
    const a = await createAdmin();
    const c = await signIn(a);
    expect((await c.rpc('admin_overview')).error?.message).toContain('mfa required');
    expect((await c.rpc('admin_find_family', { p_email: a.email })).error?.message).toContain('mfa required');
});

test('管理員：總覽、查詢、匯出、刪除，每一步都留紀錄；別人家不受影響', async () => {
    const a = await createAdmin();
    const c = await signIn(a);
    await passMfa(c);

    const target = await createFamily([{ name: '小美', stars: 30 }, { name: '小華', stars: 0 }]);
    const s = await seed(target);
    const other = await createFamily([{ name: '別人', stars: 99 }]);
    const o = await seed(other);

    // 總覽：只有數字
    const ov = (await c.rpc('admin_overview')).data as Record<string, number>;
    expect(ov.families_total).toBeGreaterThanOrEqual(3);
    expect(ov.new_families_7d).toBeGreaterThanOrEqual(3);
    expect(ov.active_families_7d).toBeGreaterThanOrEqual(2);
    expect(ov.db_size_bytes).toBeGreaterThan(0);
    expect(ov.db_limit_bytes).toBe(500 * 1024 * 1024);

    // 查詢：Email 不分大小寫；不含孩子暱稱
    const found = await c.rpc('admin_find_family', { p_email: `  ${target.email.toUpperCase()} ` });
    expect(found.error).toBeNull();
    expect(found.data).toEqual({
        family_id: target.familyId,
        family_name: await familyName(target),
        created_at: expect.any(String),
        child_count: 2,
        parent_count: 1,
        last_active_at: expect.any(String),
        star_total: 30 + 5,
    });
    expect(JSON.stringify(found.data)).not.toContain('小美');
    expect((await c.rpc('admin_find_family', { p_email: 'nobody@example.test' })).data).toBeNull();

    // 匯出：這個家的資料，不含 PIN，不含別人家
    const dump = (await c.rpc('admin_export_family', { p_family: target.familyId })).data as Record<string, Array<Record<string, unknown>>>;
    expect(dump.families).toEqual([expect.objectContaining({ id: target.familyId })]);
    expect(dump.profiles).toHaveLength(3);
    expect(dump.profiles.every((p) => !('pin_code' in p))).toBe(true);
    expect(dump.quests).toEqual([expect.objectContaining({ id: s.questId })]);
    expect(dump.custom_sentences).toEqual([expect.objectContaining({ en: 'secret' })]);
    expect(dump).not.toHaveProperty('admin_audit_log');
    expect(dump).not.toHaveProperty('admins');
    expect(JSON.stringify(dump)).not.toContain(other.familyId);

    // 刪除：名稱要對
    expect((await c.rpc('admin_delete_family', { p_family: target.familyId, p_confirm: '打錯了' })).error?.message).toContain('does not match');
    const name = await familyName(target);
    const del = await c.rpc('admin_delete_family', { p_family: target.familyId, p_confirm: ` ${name} ` });
    expect(del.error).toBeNull();
    expect(del.data).toEqual({ family_name: name, emails: [target.email] });

    const db = serviceDb();
    expect((await db.from('families').select('id').eq('id', target.familyId)).data).toEqual([]);
    expect((await db.from('profiles').select('id').eq('family_id', target.familyId)).data).toEqual([]);
    for (const [table, col, val] of [
        ['quests', 'id', s.questId],
        ['daily_logs', 'user_id', s.kid],
        ['star_transactions', 'user_id', s.kid],
        ['custom_sentences', 'family_id', target.familyId],
        ['tower_progress', 'user_id', s.kid],
    ] as const) {
        expect((await db.from(table).select('*').eq(col, val)).data, table).toEqual([]);
    }
    expect((await db.auth.admin.getUserById(target.parentId)).data.user).toBeNull();
    expect((await c.rpc('admin_export_family', { p_family: target.familyId })).error?.message).toContain('family not found');

    // 別人家完整保留
    expect((await db.from('quests').select('id').eq('id', o.questId)).data).toHaveLength(1);
    expect((await db.rpc('get_child_star_balance', { child_id: o.kid })).data).toBe(99 + 5);

    // 稽核紀錄：查詢、匯出、刪除（打錯名稱那次沒刪成，不留紀錄）
    const log = await auditFor(target.familyId);
    expect(log.map((r) => r.action)).toEqual(['find_family', 'export_family', 'delete_family']);
    expect(log.every((r) => r.actor === a.parentId)).toBe(true);
    expect(log[2].detail).toEqual({ child_count: 2, login_accounts: 1 });
    const listed = (await c.rpc('admin_audit_log_list', { p_limit: 1000 })).data as Array<{ target_family: string }>;
    expect(listed.filter((r) => r.target_family === target.familyId)).toHaveLength(3);
});

test('稽核紀錄不能修改、不能刪除（連 service role 也不行）；家長自己刪家庭不受影響', async () => {
    const a = await createAdmin();
    const c = await signIn(a);
    await passMfa(c);
    const parent = await createFamily([{ name: '小明', stars: 1 }]);
    await c.rpc('admin_find_family', { p_email: parent.email });

    const db = serviceDb();
    expect((await db.from('admin_audit_log').update({ action: 'nothing' }).eq('target_family', parent.familyId)).error?.message).toContain('append-only');
    expect((await db.from('admin_audit_log').delete().eq('target_family', parent.familyId)).error?.message).toContain('append-only');
    expect(await auditFor(parent.familyId)).toHaveLength(1);

    // 家長自己刪除家庭：稽核紀錄裡有這個家庭，也照樣能刪；紀錄留著
    const me = await signIn(parent);
    expect((await me.rpc('delete_my_family', { p_confirm: await familyName(parent) })).error).toBeNull();
    expect((await db.from('families').select('id').eq('id', parent.familyId)).data).toEqual([]);
    expect(await auditFor(parent.familyId)).toHaveLength(1);
});

test('後台不能刪除有管理員帳號的家庭', async () => {
    const a = await createAdmin();
    const c = await signIn(a);
    await passMfa(c);
    const res = await c.rpc('admin_delete_family', { p_family: a.familyId, p_confirm: await familyName(a) });
    expect(res.error?.message).toContain('contains an admin account');
    expect((await serviceDb().from('families').select('id').eq('id', a.familyId)).data).toHaveLength(1);
});

test('畫面：登入、第一次設定兩步驟驗證、查詢家庭、匯出、刪除、看稽核紀錄', async ({ page }) => {
    const a = await createAdmin();
    const target = await createFamily([{ name: '小美', stars: 12 }]);
    const name = await familyName(target);

    await page.goto('/admin.html');
    await page.getByLabel('Email').fill(a.email);
    await page.getByLabel('密碼').fill(a.password);
    await page.getByRole('button', { name: '登入' }).click();

    // 第一次登入：掃 QR code（這裡直接讀 secret 算驗證碼）
    await expect(page.getByText('第一次登入：設定兩步驟驗證')).toBeVisible();
    const secret = (await page.getByTestId('totp-secret').textContent())!.trim();
    await page.getByLabel('驗證碼').fill(totpCode(secret));
    await page.getByRole('button', { name: '確認' }).click();

    // 總覽
    await expect(page.getByText('本週活躍家庭')).toBeVisible();
    await expect(page.getByText('資料庫用量')).toBeVisible();

    // 查詢家庭：不顯示孩子暱稱
    await page.getByRole('tab', { name: '家庭查詢' }).click();
    await page.getByLabel('家長的 Email').fill(target.email);
    await page.getByRole('button', { name: '查詢' }).click();
    const card = page.getByTestId('family-result');
    await expect(card).toContainText(name);
    await expect(card).toContainText('孩子人數1');
    await expect(card).not.toContainText('小美');

    // 匯出
    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: '匯出資料（JSON）' }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(/^questmon-家庭資料-.+\.json$/);

    // 刪除：名稱不對時按鈕不能按
    await page.getByRole('button', { name: '刪除帳號…' }).click();
    const confirmBox = page.getByLabel(/請輸入家庭名稱/);
    await confirmBox.fill('打錯了');
    await expect(page.getByRole('button', { name: '永久刪除' })).toBeDisabled();
    await confirmBox.fill(name);
    await page.getByRole('button', { name: '永久刪除' }).click();
    const done = page.getByTestId('delete-done');
    await expect(done).toContainText(`已刪除家庭「${name}」`);
    await expect(done.getByRole('link')).toHaveAttribute('href', new RegExp(`^mailto:${encodeURIComponent(target.email)}\\?subject=`));
    expect((await serviceDb().from('families').select('id').eq('id', target.familyId)).data).toEqual([]);

    // 稽核紀錄
    await page.getByRole('tab', { name: '稽核紀錄' }).click();
    await expect(page.getByRole('cell', { name: '刪除家庭' }).first()).toBeVisible();
    await expect(page.getByRole('cell', { name: '匯出資料' }).first()).toBeVisible();

    // 重新整理後還在（登入狀態保存在後台自己的 key）
    await page.reload();
    await expect(page.getByText('本週活躍家庭')).toBeVisible();
});
