/**
 * 家庭之間的資料隔離，以及在伺服器上一次完成的星幣交易（supabase/secure_family_isolation.sql）。
 * 不開瀏覽器，直接用和網頁一樣的連線方式（公開的 anon key＋家長登入）打本機測試資料庫。
 */
import { expect, test } from '@playwright/test';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { localSupabase } from '../e2e-db/localSupabase';
import { createFamily, type TestFamily } from './family';

const env = localSupabase();
const anonClient = () => createClient(env.url, env.anonKey, { auth: { persistSession: false, autoRefreshToken: false } });

async function signIn(f: TestFamily): Promise<SupabaseClient> {
    const c = anonClient();
    const { error } = await c.auth.signInWithPassword({ email: f.email, password: f.password });
    if (error) throw error;
    return c;
}

/** 在 B 家準備：一個完成待審的任務、一筆兌換申請、自訂句子、怪獸塔進度 */
async function seedFamily(f: TestFamily) {
    const kid = f.children[0].id;
    const quest = (await f.admin.from('quests').insert({ title: '刷牙', reward_points: 5, created_by: f.parentId }).select('id').single()).data!;
    const log = (await f.admin.from('daily_logs').insert({ user_id: kid, quest_id: quest.id, status: 'completed', completed_at: new Date().toISOString() }).select('id').single()).data!;
    const ex = (await f.admin.from('exchange_requests').insert({ child_id: kid, family_id: f.familyId, star_amount: 10, twd_amount: 10, exchange_rate: 1, status: 'pending' }).select('id').single()).data!;
    await f.admin.from('custom_sentences').insert({ family_id: f.familyId, en: 'secret', zh: '秘密', created_by: f.parentId, is_active: true });
    await f.admin.from('tower_progress').upsert({ user_id: kid, dice_count: 7, current_floor: 9, highest_floor: 9, monsters_collected: [], total_climbs: 0 }, { onConflict: 'user_id' });
    await f.admin.from('quest_assignments').insert({ quest_id: quest.id, child_id: kid });
    return { kid, questId: quest.id, logId: log.id, exchangeId: ex.id };
}

const balanceOf = async (f: TestFamily, childId: string) => (await f.admin.rpc('get_child_star_balance', { child_id: childId })).data as number;

test('沒登入的人：讀不到、改不到、呼叫不了任何函式', async () => {
    const victim = await createFamily([{ name: '小明', stars: 50 }]);
    const b = await seedFamily(victim);
    const anon = anonClient();

    for (const table of ['daily_logs', 'exchange_requests', 'quests', 'tower_events', 'profiles', 'star_transactions', 'quest_assignments', 'custom_sentences']) {
        const { data } = await anon.from(table).select('*').limit(5);
        expect(data ?? [], `anon 讀 ${table}`).toEqual([]);
    }
    const upd = await anon.from('daily_logs').update({ status: 'verified' }).eq('id', b.logId).select('id');
    expect(upd.data ?? []).toEqual([]);
    expect((await anon.from('exchange_requests').insert({ child_id: b.kid, family_id: victim.familyId, star_amount: 1, twd_amount: 1, exchange_rate: 1 })).error).not.toBeNull();

    for (const [fn, args] of [
        ['get_tower_progress', { p_user_id: b.kid }],
        ['reset_tower_progress', { p_user_id: b.kid }],
        ['award_dice', { p_user_id: b.kid, p_dice_amount: 99 }],
        ['update_tower_progress', { p_user_id: b.kid, p_dice_count: 999 }],
        ['get_custom_sentences', { p_family_id: victim.familyId }],
        ['buy_monster', { p_profile_id: b.kid, p_monster_id: 'slime' }],
        ['approve_exchange_request', { p_request_id: b.exchangeId }],
    ] as const) {
        const { error } = await anon.rpc(fn, args);
        expect(error, `anon 呼叫 ${fn}`).not.toBeNull();
    }

    const tower = (await victim.admin.from('tower_progress').select('dice_count, current_floor').eq('user_id', b.kid).single()).data;
    expect(tower).toEqual({ dice_count: 7, current_floor: 9 });
    expect((await victim.admin.from('daily_logs').select('status').eq('id', b.logId).single()).data?.status).toBe('completed');
});

test('別人家的家長：讀不到、改不到我家的資料', async () => {
    const victim = await createFamily([{ name: '小明', stars: 50 }]);
    const b = await seedFamily(victim);
    const attackerFamily = await createFamily([{ name: '小華', stars: 0 }]);
    const a = await signIn(attackerFamily);

    for (const [table, col, val] of [
        ['daily_logs', 'id', b.logId],
        ['exchange_requests', 'id', b.exchangeId],
        ['quests', 'id', b.questId],
        ['profiles', 'id', b.kid],
        ['quest_assignments', 'child_id', b.kid],
        ['custom_sentences', 'family_id', victim.familyId],
    ] as const) {
        const { data } = await a.from(table).select('*').eq(col, val);
        expect(data ?? [], `別人家讀 ${table}`).toEqual([]);
    }

    // 改任務紀錄、幫別人家孩子加星幣、把孩子加進別人家、改別人家的任務
    expect((await a.from('daily_logs').update({ status: 'verified' }).eq('id', b.logId).select('id')).data ?? []).toEqual([]);
    expect((await a.from('daily_logs').insert({ user_id: b.kid, quest_id: b.questId, status: 'verified', date: '2000-01-01' })).error).not.toBeNull();
    expect((await a.from('star_transactions').insert({ user_id: b.kid, amount: 1000, type: 'earn', description: 'hack' })).error).not.toBeNull();
    expect((await a.from('profiles').insert({ role: 'child', name: '入侵者', family_id: victim.familyId })).error).not.toBeNull();
    expect((await a.from('quests').update({ reward_points: 9999 }).eq('id', b.questId).select('id')).data ?? []).toEqual([]);
    expect((await a.from('quest_assignments').delete().eq('child_id', b.kid).select('id')).data ?? []).toEqual([]);
    expect((await a.from('exchange_requests').update({ status: 'approved' }).eq('id', b.exchangeId).select('id')).data ?? []).toEqual([]);

    // 函式也一樣擋
    expect((await a.rpc('get_tower_progress', { p_user_id: b.kid })).error).not.toBeNull();
    expect((await a.rpc('reset_tower_progress', { p_user_id: b.kid })).error).not.toBeNull();
    expect((await a.rpc('get_custom_sentences', { p_family_id: victim.familyId })).error).not.toBeNull();
    expect((await a.rpc('approve_exchange_request', { p_request_id: b.exchangeId })).error).not.toBeNull();
    expect((await a.rpc('reject_exchange_request', { p_request_id: b.exchangeId })).error).not.toBeNull();
    expect((await a.rpc('buy_monster', { p_profile_id: b.kid, p_monster_id: 'slime' })).error).not.toBeNull();
    // 院子和小木屋：不能幫別人家蓋、不能花別人家孩子的星幣買屋頂
    expect((await a.rpc('set_yard_config', { p_profile_id: b.kid, p_config: { v: 2, items: [] } })).error).not.toBeNull();
    expect((await a.rpc('buy_cosmetics', { p_profile_id: b.kid, p_item_ids: ['cabinRoof:redtile'] })).error).not.toBeNull();
    expect((await a.rpc('buy_yard_items', { p_profile_id: b.kid, p_items: { pine: 1 } })).error).not.toBeNull();
    expect((await a.rpc('award_dice', { p_user_id: b.kid, p_dice_amount: 99 })).data).toMatchObject({ success: false });
    expect((await a.rpc('update_tower_progress', { p_user_id: b.kid, p_dice_count: 999 })).data).toMatchObject({ success: false });
    expect((await a.rpc('purchase_dice', { p_user_id: b.kid, p_dice_amount: 2 })).data).toMatchObject({ success: false });

    expect(await balanceOf(victim, b.kid)).toBe(50);
    expect((await victim.admin.from('tower_progress').select('dice_count, current_floor').eq('user_id', b.kid).single()).data).toEqual({ dice_count: 7, current_floor: 9 });
    expect((await victim.admin.from('exchange_requests').select('status').eq('id', b.exchangeId).single()).data?.status).toBe('pending');
    expect((await victim.admin.from('profiles').select('id').eq('family_id', victim.familyId).eq('name', '入侵者')).data).toEqual([]);
    expect((await victim.admin.from('profiles').select('yard_config, yard_inventory, owned_cosmetics').eq('id', b.kid).single()).data).toEqual({ yard_config: null, yard_inventory: {}, owned_cosmetics: [] });
});

test('自己家照常可以用：審核任務、看紀錄、怪獸塔、自訂句子', async () => {
    const family = await createFamily([{ name: '小美', stars: 0 }]);
    const s = await seedFamily(family);
    const me = await signIn(family);

    expect((await me.from('daily_logs').select('id').eq('id', s.logId)).data).toHaveLength(1);
    expect((await me.from('daily_logs').update({ status: 'verified' }).eq('id', s.logId).select('id')).data).toHaveLength(1);
    expect(await balanceOf(family, s.kid)).toBe(5);
    expect((await me.rpc('get_tower_progress', { p_user_id: s.kid })).data).toMatchObject({ dice_count: 7 });
    expect((await me.rpc('get_custom_sentences', { p_family_id: family.familyId })).data).toEqual([expect.objectContaining({ en: 'secret' })]);
    expect((await me.from('profiles').insert({ role: 'child', name: '老三', family_id: family.familyId })).error).toBeNull();
    expect((await me.from('star_transactions').insert({ user_id: s.kid, amount: 3, type: 'earn', description: '練習' })).error).toBeNull();
    expect((await me.from('quests').update({ reward_points: 6 }).eq('id', s.questId).select('id')).data).toHaveLength(1);
});

test('買怪獸：沒上架不能買、星幣不夠不能買、買到會扣星幣並放進收藏', async () => {
    const family = await createFamily([{ name: '小美', stars: 30 }]);
    const kid = family.children[0].id;
    const me = await signIn(family);

    expect((await me.rpc('buy_monster', { p_profile_id: kid, p_monster_id: 'slime' })).error?.message).toContain('not for sale');

    await family.admin.from('monster_shop_items').insert({ family_id: family.familyId, monster_id: 'slime', price: 20, is_enabled: true });
    await family.admin.from('monster_shop_items').insert({ family_id: family.familyId, monster_id: 'bat', price: 50, is_enabled: true });
    expect((await me.rpc('buy_monster', { p_profile_id: kid, p_monster_id: 'bat' })).error?.message).toContain('not enough stars');

    const ok = await me.rpc('buy_monster', { p_profile_id: kid, p_monster_id: 'slime' });
    expect(ok.error).toBeNull();
    expect(ok.data).toMatchObject({ price: 20, balance: 10 });
    expect(await balanceOf(family, kid)).toBe(10);
    expect((await family.admin.from('tower_progress').select('monsters_collected').eq('user_id', kid).single()).data?.monsters_collected).toEqual(['slime']);

    // 連點兩下：第二次星幣不夠，不會扣成負的
    expect((await me.rpc('buy_monster', { p_profile_id: kid, p_monster_id: 'slime' })).error?.message).toContain('not enough stars');
    expect(await balanceOf(family, kid)).toBe(10);
});

test('兌換零用錢：核准會扣星幣、不能核准兩次、星幣不夠不能核准、拒絕會記原因', async () => {
    const family = await createFamily([{ name: '小美', stars: 25 }]);
    const kid = family.children[0].id;
    const me = await signIn(family);
    const ask = async (stars: number) =>
        (await me.from('exchange_requests').insert({ child_id: kid, family_id: family.familyId, star_amount: stars, twd_amount: stars, exchange_rate: 1, status: 'pending' }).select('id').single()).data!.id as string;

    const first = await ask(20);
    expect((await me.rpc('approve_exchange_request', { p_request_id: first })).error).toBeNull();
    expect(await balanceOf(family, kid)).toBe(5);
    expect((await me.rpc('approve_exchange_request', { p_request_id: first })).error?.message).toContain('already reviewed');
    expect(await balanceOf(family, kid)).toBe(5);

    const tooMuch = await ask(10);
    expect((await me.rpc('approve_exchange_request', { p_request_id: tooMuch })).error?.message).toContain('not enough stars: 5 < 10');
    expect((await family.admin.from('exchange_requests').select('status').eq('id', tooMuch).single()).data?.status).toBe('pending');

    expect((await me.rpc('reject_exchange_request', { p_request_id: tooMuch, p_reason: '下次再換' })).error).toBeNull();
    expect((await family.admin.from('exchange_requests').select('status, reject_reason').eq('id', tooMuch).single()).data).toEqual({ status: 'rejected', reject_reason: '下次再換' });
    expect(await balanceOf(family, kid)).toBe(5);
});
