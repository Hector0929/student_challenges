/**
 * 管理後台專用的 Supabase 連線。和家長網站的 src/lib/supabase.ts 分開：
 * 登入狀態存在不同的 key，同一個瀏覽器開兩邊也不會互相蓋掉。
 * 只用 anon 金鑰；權限全部在伺服器上檢查（supabase/add_admin.sql 的 assert_admin）。
 */
import { createClient } from '@supabase/supabase-js';

export const adminSupabase = createClient(
    import.meta.env.VITE_SUPABASE_URL || '',
    import.meta.env.VITE_SUPABASE_ANON_KEY || '',
    { auth: { storageKey: 'questmon-admin-auth' } },
);

export interface Overview {
    families_total: number;
    active_families_7d: number;
    new_families_7d: number;
    new_families_30d: number;
    children_total: number;
    auth_users_total: number;
    db_size_bytes: number;
    db_limit_bytes: number;
    generated_at: string;
}

export interface FamilySummary {
    family_id: string;
    family_name: string;
    created_at: string;
    child_count: number;
    parent_count: number;
    last_active_at: string | null;
    star_total: number;
}

export interface AuditEntry {
    id: number;
    at: string;
    actor: string;
    actor_email: string | null;
    action: string;
    target_family: string | null;
    detail: Record<string, unknown>;
}

export interface DeleteResult {
    family_name: string;
    emails: string[];
}

/** 伺服器錯誤訊息 → 給營運者看的中文 */
export function adminErrorMessage(error: { message?: string } | null | undefined): string {
    const msg = error?.message ?? '';
    if (msg.includes('mfa required')) return '這次登入還沒通過兩步驟驗證，請重新登入。';
    if (msg.includes('admin only')) return '這個帳號不是管理員。';
    if (msg.includes('does not match')) return '輸入的家庭名稱不一樣，沒有刪除。';
    if (msg.includes('family not found')) return '找不到這個家庭（可能已經刪除了）。';
    if (msg.includes('contains an admin account')) return '這個家庭裡有管理員帳號，後台不能刪除。';
    return msg || '發生錯誤，請再試一次。';
}

async function call<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
    const { data, error } = await adminSupabase.rpc(fn, args);
    if (error) throw new Error(adminErrorMessage(error));
    return data as T;
}

export const adminApi = {
    overview: () => call<Overview>('admin_overview'),
    findFamily: (email: string) => call<FamilySummary | null>('admin_find_family', { p_email: email }),
    exportFamily: (familyId: string) => call<Record<string, unknown>>('admin_export_family', { p_family: familyId }),
    deleteFamily: (familyId: string, confirm: string) =>
        call<DeleteResult>('admin_delete_family', { p_family: familyId, p_confirm: confirm }),
    auditLog: (limit = 200) => call<AuditEntry[]>('admin_audit_log_list', { p_limit: limit }),
};

/** 刪除後寄給家長的確認信（用營運者自己的信箱寄出） */
export function deletionMailto(result: DeleteResult, date = new Date()): string {
    const day = date.toLocaleDateString('sv-SE', { timeZone: 'Asia/Taipei' });
    const subject = 'QuestMon：您的帳號與資料已刪除';
    const body = [
        '您好：',
        '',
        `依照您的要求，我們已在 ${day} 刪除您的 QuestMon 家庭「${result.family_name}」。`,
        '刪除的內容包括家長和孩子的資料、星幣與任務紀錄、學習進度、遊戲存檔，以及這個家庭所有的登入帳號。',
        '這些資料已無法復原，之後也無法再用原本的帳號登入。',
        '',
        '如果這不是您提出的要求，請直接回覆這封信。',
        '',
        'QuestMon',
    ].join('\n');
    return `mailto:${result.emails.map(encodeURIComponent).join(',')}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
