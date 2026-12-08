/**
 * Google 註冊（supabase/add_google_signup.sql、FamilySetup 畫面）。
 * 本機測試資料庫沒有接 Google，所以用「帶著 Google 登入資料的帳號」模擬第一次用 Google 登入的家長：
 * user_metadata 有 iss / provider_id，app_metadata.provider 是 google。
 */
import { randomBytes } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { localSupabase } from '../e2e-db/localSupabase';
import { admin as serviceDb, createFamily } from './family';

const env = localSupabase();
const anonClient = () => createClient(env.url, env.anonKey, { auth: { persistSession: false, autoRefreshToken: false } });

/** 第一次用 Google 登入的家長：Google 給的資料裡有真實姓名和姓氏 */
async function createGoogleUser() {
    const tag = randomBytes(4).toString('hex');
    const email = `g-${tag}@example.test`;
    const password = `e2e-${randomBytes(9).toString('base64url')}`;
    const created = await serviceDb().auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        app_metadata: { provider: 'google', providers: ['google'] },
        user_metadata: {
            iss: 'https://accounts.google.com',
            provider_id: `1${tag}`,
            sub: `1${tag}`,
            name: '王大明',
            full_name: '王大明',
            family_name: '王',
            email,
            email_verified: true,
        },
    });
    if (created.error || !created.data.user) throw created.error ?? new Error('建立測試帳號失敗');
    return { id: created.data.user.id, email, password };
}

async function signIn(email: string, password: string): Promise<SupabaseClient> {
    const c = anonClient();
    const { error } = await c.auth.signInWithPassword({ email, password });
    if (error) throw error;
    return c;
}

const profileOf = async (id: string) =>
    (await serviceDb().from('profiles').select('name, role, family_id, is_family_admin').eq('id', id).single()).data!;

test('Google 第一次登入：只建家長資料，不用 Google 的姓名和姓氏建家庭', async () => {
    const g = await createGoogleUser();
    expect(await profileOf(g.id)).toEqual({ name: '家長', role: 'parent', family_id: null, is_family_admin: false });
    expect((await serviceDb().from('families').select('id').eq('created_by', g.id)).data).toEqual([]);
});

test('Email 註冊表單照舊：用填的家庭名稱和稱呼建好家庭', async () => {
    const tag = randomBytes(4).toString('hex');
    const c = anonClient();
    const { data, error } = await c.auth.signUp({
        email: `e-${tag}@example.test`,
        password: 'secret123',
        options: { data: { name: '媽媽', family_name: `陳家 ${tag}` } },
    });
    expect(error).toBeNull();
    const p = await profileOf(data.user!.id);
    expect(p).toMatchObject({ name: '媽媽', role: 'parent', is_family_admin: true });
    expect((await serviceDb().from('families').select('name').eq('id', p.family_id).single()).data!.name).toBe(`陳家 ${tag}`);
});

test('create_my_family：建立自己的家庭；只能建一次；名稱要合理；沒登入不行', async () => {
    const g = await createGoogleUser();
    const c = await signIn(g.email, g.password);

    expect((await c.rpc('create_my_family', { p_family_name: '   ' })).error?.message).toContain('family name must be');
    expect((await c.rpc('create_my_family', { p_family_name: 'x'.repeat(41) })).error?.message).toContain('family name must be');
    expect((await c.rpc('create_my_family', { p_family_name: '王家', p_parent_name: 'x'.repeat(21) })).error?.message).toContain('parent name must be');

    const res = await c.rpc('create_my_family', { p_family_name: ' 王家冒險團 ', p_parent_name: ' 爸爸 ' });
    expect(res.error).toBeNull();
    const p = await profileOf(g.id);
    expect(p).toEqual({ name: '爸爸', role: 'parent', family_id: res.data, is_family_admin: true });
    expect((await serviceDb().from('families').select('name, created_by').eq('id', res.data).single()).data).toEqual({ name: '王家冒險團', created_by: g.id });

    // 第二次：已經有家庭
    expect((await c.rpc('create_my_family', { p_family_name: '第二個家' })).error?.message).toContain('family already exists');
    expect((await serviceDb().from('families').select('id').eq('created_by', g.id)).data).toHaveLength(1);

    // 已經有家庭的 Email 註冊家長也不能再建
    const family = await createFamily([]);
    const parent = await signIn(family.email, family.password);
    expect((await parent.rpc('create_my_family', { p_family_name: '偷建' })).error?.message).toContain('family already exists');

    expect((await anonClient().rpc('create_my_family', { p_family_name: '匿名' })).error).not.toBeNull();
});

test('畫面：Google 第一次登入 → 設定家庭（要同意條款）→ 進入選角色畫面；再登入不會再問', async ({ page }) => {
    const g = await createGoogleUser();

    await page.goto('/');
    await page.locator('#email').fill(g.email);
    await page.locator('#password').fill(g.password);
    await page.getByRole('button', { name: '登入', exact: true }).last().click();

    await expect(page.getByRole('heading', { name: '建立你的家庭冒險團' })).toBeVisible();
    await expect(page.getByText(g.email)).toBeVisible();
    await page.getByLabel('家庭名稱').fill('王家冒險團');
    await page.getByLabel('孩子怎麼稱呼你').fill('爸爸');
    await page.getByRole('button', { name: /建立家庭/ }).click();
    await expect(page.getByRole('alert')).toContainText('請先閱讀並勾選同意');

    await page.getByRole('checkbox', { name: /已閱讀並同意/ }).check();
    await page.getByRole('button', { name: /建立家庭/ }).click();
    await expect(page.getByRole('button', { name: /家長模式/ })).toBeVisible();

    const p = await profileOf(g.id);
    expect(p).toMatchObject({ name: '爸爸', is_family_admin: true });
    expect(p.family_id).not.toBeNull();
    const meta = (await serviceDb().auth.admin.getUserById(g.id)).data.user!.user_metadata;
    expect(meta).toMatchObject({ terms_version: expect.any(String), terms_accepted_at: expect.any(String) });

    // 重新整理：直接到選角色畫面，不會再要求設定家庭
    await page.reload();
    await expect(page.getByRole('button', { name: /家長模式/ })).toBeVisible();
    await expect(page.getByRole('heading', { name: '建立你的家庭冒險團' })).toHaveCount(0);
});

test('畫面：設定家庭時可以登出，回到登入畫面', async ({ page }) => {
    const g = await createGoogleUser();
    await page.goto('/');
    await page.locator('#email').fill(g.email);
    await page.locator('#password').fill(g.password);
    await page.getByRole('button', { name: '登入', exact: true }).last().click();
    await page.getByRole('button', { name: /不是這個帳號/ }).click();
    await expect(page.getByRole('button', { name: '用 Google 繼續' })).toBeVisible();
    expect((await profileOf(g.id)).family_id).toBeNull();
});

test('畫面：按「用 Google 繼續」會帶著回到網站的網址去 Google 登入', async ({ page }) => {
    let authorizeUrl = '';
    await page.route('**/auth/v1/authorize**', async (route) => {
        authorizeUrl = route.request().url();
        await route.fulfill({ status: 200, contentType: 'text/html', body: '<p>google</p>' });
    });
    await page.goto('/');
    await page.getByRole('button', { name: '用 Google 繼續' }).click();
    await expect(page.getByText('google', { exact: true })).toBeVisible();
    const url = new URL(authorizeUrl);
    expect(url.searchParams.get('provider')).toBe('google');
    expect(url.searchParams.get('redirect_to')).toMatch(/^http:\/\/localhost:\d+$/);
});
