/**
 * 參觀模式：看別的孩子的家，只能看不能動。
 *
 * 真正的保護在伺服器上（supabase/add_child_pins.sql）；這裡是讓畫面友善一點：
 * 參觀時網頁送出的寫入會先被攔下來，跳出「參觀中不能動」的提示，而不是送到伺服器再失敗。
 */

let visiting = false;
const listeners = new Set<() => void>();

export const isVisiting = () => visiting;

export function setVisiting(value: boolean) {
    visiting = value;
}

/** 參觀時被擋下的動作：通知畫面顯示提示 */
export function notifyVisitBlocked() {
    listeners.forEach((fn) => fn());
}

export function onVisitBlocked(fn: () => void): () => void {
    listeners.add(fn);
    return () => {
        listeners.delete(fn);
    };
}

/** 參觀時還是可以呼叫的伺服器函式（只讀資料，或和參觀本身有關） */
const READ_ONLY_RPCS = new Set([
    'bank_get',
    'family_child_locks',
    'child_unlock_status',
    'verify_child_pin',
    'lock_child_session',
    'parent_pin_status',
    'verify_parent_pin',
    'lock_parent_mode',
    'get_custom_sentences',
    'get_child_star_balance',
    'get_child_total_points',
    'get_tower_progress',
]);

export const isRpcAllowedWhileVisiting = (fn: string) => READ_ONLY_RPCS.has(fn) || fn.startsWith('get_');

const WRITE_METHODS = new Set(['insert', 'update', 'upsert', 'delete']);
export const isWriteMethod = (name: PropertyKey) => typeof name === 'string' && WRITE_METHODS.has(name);

export const VISIT_BLOCKED_MESSAGE = '參觀中，只能看不能動喔';

/**
 * 代替被擋下的查詢：後面接什麼（.select()、.single()、.eq()…）都可以，
 * 最後 await 拿到 { data: null, error }，和伺服器拒絕時的形狀一樣。
 */
export function blockedQuery(): unknown {
    notifyVisitBlocked();
    const result = { data: null, error: { message: VISIT_BLOCKED_MESSAGE, code: 'VISIT', details: '', hint: '' }, count: null, status: 403, statusText: 'visiting' };
    const settled = Promise.resolve(result);
    const handler: ProxyHandler<() => unknown> = {
        get(_t, prop) {
            if (prop === 'then') return settled.then.bind(settled);
            if (prop === 'catch') return settled.catch.bind(settled);
            if (prop === 'finally') return settled.finally.bind(settled);
            return () => proxy;
        },
        apply: () => proxy,
    };
    const proxy: unknown = new Proxy(() => undefined, handler);
    return proxy;
}
