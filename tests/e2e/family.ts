/**
 * 每個測試自己建一個全新的家庭（家長帳號＋孩子＋星幣），彼此不會互相影響。
 * 只會連到本機測試資料庫（localSupabase 會擋掉非本機位址）。
 */
import { randomBytes, randomUUID } from 'node:crypto';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { localSupabase } from '../e2e-db/localSupabase';

export interface TestFamily {
    email: string;
    password: string;
    familyId: string;
    parentId: string;
    children: { id: string; name: string }[];
    /** 管理員連線（跳過 RLS），只用來準備資料和檢查結果 */
    admin: SupabaseClient;
}

let adminClient: SupabaseClient | null = null;
export function admin(): SupabaseClient {
    if (!adminClient) {
        const env = localSupabase();
        adminClient = createClient(env.url, env.serviceRoleKey, { auth: { persistSession: false, autoRefreshToken: false } });
    }
    return adminClient;
}

const must = <T>(r: { data: T; error: unknown }): T => {
    if (r.error) throw r.error;
    return r.data;
};

export async function createFamily(children: { name: string; stars: number }[]): Promise<TestFamily> {
    const db = admin();
    const tag = randomBytes(4).toString('hex');
    const email = `e2e-${tag}@example.test`;
    const password = `e2e-${randomBytes(9).toString('base64url')}`;
    // 註冊觸發器（setup_auth_triggers.sql）會建好家長的 profile 和家庭
    const created = await db.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { family_name: `測試家庭 ${tag}`, name: '家長' } });
    if (created.error || !created.data.user) throw created.error ?? new Error('建立測試家長帳號失敗');
    const parent = must(await db.from('profiles').select('id, family_id').eq('id', created.data.user.id).single()) as { id: string; family_id: string };

    const kids = children.map((c) => ({ id: randomUUID(), name: c.name, role: 'child', family_id: parent.family_id }));
    must(await db.from('profiles').insert(kids));
    const grants = children.filter((c) => c.stars > 0).map((c, i) => ({ user_id: kids[i].id, amount: c.stars, type: 'earn', description: '測試用星幣' }));
    if (grants.length) must(await db.from('star_transactions').insert(grants));

    return { email, password, familyId: parent.family_id, parentId: parent.id, children: kids.map(({ id, name }) => ({ id, name })), admin: db };
}

/** 家長設定（裝扮小舖開關、每週上限）；沒有這一列就新增 */
export async function setFamilySettings(f: TestFamily, values: Record<string, unknown>) {
    must(await f.admin.from('family_settings').upsert({ family_id: f.familyId, ...values }, { onConflict: 'family_id' }));
}

/** 設定家長 PIN：和網頁一樣登入後呼叫 set_parent_pin（雜湊只存在伺服器上） */
export async function setParentPin(f: TestFamily, pin: string) {
    const env = localSupabase();
    const c = createClient(env.url, env.anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const signed = await c.auth.signInWithPassword({ email: f.email, password: f.password });
    if (signed.error) throw signed.error;
    must(await c.rpc('set_parent_pin', { p_new_pin: pin }));
    await c.auth.signOut({ scope: 'local' });
}
