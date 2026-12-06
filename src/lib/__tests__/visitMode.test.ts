import { afterEach, describe, expect, it, vi } from 'vitest';
import { blockedQuery, isRpcAllowedWhileVisiting, isWriteMethod, onVisitBlocked, setVisiting, VISIT_BLOCKED_MESSAGE } from '../visitMode';

afterEach(() => setVisiting(false));

describe('visitMode', () => {
    it('被擋下的查詢：後面接什麼都可以，await 拿到錯誤，並通知畫面', async () => {
        const seen = vi.fn();
        const off = onVisitBlocked(seen);
        const q = blockedQuery() as { select: () => { single: () => PromiseLike<{ data: unknown; error: { message: string } }> } };
        const r = await q.select().single();
        expect(r.data).toBeNull();
        expect(r.error.message).toBe(VISIT_BLOCKED_MESSAGE);
        expect(seen).toHaveBeenCalledTimes(1);
        off();
    });

    it('只讀的函式參觀時可以呼叫；會改東西的不行', () => {
        expect(isRpcAllowedWhileVisiting('bank_get')).toBe(true);
        expect(isRpcAllowedWhileVisiting('get_tower_progress')).toBe(true);
        expect(isRpcAllowedWhileVisiting('verify_child_pin')).toBe(true);
        for (const fn of ['earn_stars', 'spend_stars', 'buy_cosmetics', 'bank_deposit', 'add_game_time', 'set_room_config']) {
            expect(isRpcAllowedWhileVisiting(fn)).toBe(false);
        }
        expect(['insert', 'update', 'upsert', 'delete'].every(isWriteMethod)).toBe(true);
        expect(isWriteMethod('select')).toBe(false);
    });
});

describe('supabase 用戶端在參觀時攔下寫入', () => {
    it('參觀中：insert 和寫入的函式不會送出；select 照常', async () => {
        const { supabase } = await import('../supabase');
        const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('[]', { status: 200, headers: { 'content-type': 'application/json' } }));
        setVisiting(true);

        const ins = await supabase.from('daily_logs').insert({ user_id: 'x' }).select().single();
        expect(ins.error?.message).toBe(VISIT_BLOCKED_MESSAGE);
        const rpc = await supabase.rpc('earn_stars', { p_user_id: 'x', p_amount: 1, p_game_id: 'g' });
        expect(rpc.error?.message).toBe(VISIT_BLOCKED_MESSAGE);
        expect(fetchSpy).not.toHaveBeenCalled();

        await supabase.from('daily_logs').select('*').eq('user_id', 'x');
        expect(fetchSpy).toHaveBeenCalledTimes(1);

        setVisiting(false);
        await supabase.rpc('earn_stars', { p_user_id: 'x', p_amount: 1, p_game_id: 'g' });
        expect(fetchSpy).toHaveBeenCalledTimes(2);
        fetchSpy.mockRestore();
    });
});
