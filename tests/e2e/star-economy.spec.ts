/**
 * 星幣只能由伺服器發（supabase/secure_star_economy.sql）：
 * 孩子的裝置（沒解鎖家長模式）不能直接寫星幣或銀行；遊戲獎勵有每日上限；銀行在伺服器上計算。
 */
import { expect, test } from '@playwright/test';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { localSupabase } from '../e2e-db/localSupabase';
import { createFamily, setFamilySettings, setParentPin, type TestFamily } from './family';

const env = localSupabase();
const TEST_PIN = '4826';

/** 孩子手上的平板：同一個家庭帳號、另一次登入、沒有輸入 PIN */
async function kidDevice(f: TestFamily): Promise<SupabaseClient> {
    const c = createClient(env.url, env.anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const { error } = await c.auth.signInWithPassword({ email: f.email, password: f.password });
    if (error) throw error;
    return c;
}

const balanceOf = async (f: TestFamily, childId: string) => (await f.admin.rpc('get_child_star_balance', { child_id: childId })).data as number;
const DAY = 24 * 60 * 60 * 1000;

async function setup(stars: number) {
    const family = await createFamily([{ name: '小明', stars }]);
    await setParentPin(family, TEST_PIN);
    return { family, kid: family.children[0].id, tablet: await kidDevice(family) };
}

test('孩子的裝置不能直接寫星幣紀錄或銀行資料', async () => {
    const { family, kid, tablet } = await setup(10);

    for (const type of ['earn', 'spend', 'adjustment']) {
        expect((await tablet.from('star_transactions').insert({ user_id: kid, amount: 999, type, description: 'hack' })).error, type).not.toBeNull();
    }
    expect((await tablet.from('world_bank_accounts').upsert({ user_id: kid, balance: 99999 }, { onConflict: 'user_id' })).error).not.toBeNull();
    expect((await tablet.from('world_time_deposits').insert({ user_id: kid, principal: 9999, daily_rate: 1, start_at: new Date(0).toISOString(), matures_at: new Date(0).toISOString(), term_days: 1, status: 'active' })).error).not.toBeNull();
    // 內部用的函式也呼叫不到
    expect((await tablet.rpc('bank_settle', { p_user_id: kid })).error).not.toBeNull();
    expect((await tablet.rpc('lock_my_family_child', { p_user_id: kid })).error).not.toBeNull();
    expect(await balanceOf(family, kid)).toBe(10);

    // 輸入 PIN 解鎖後，家長的手動調整照常
    expect((await tablet.rpc('verify_parent_pin', { p_pin: TEST_PIN })).data).toEqual({ ok: true });
    expect((await tablet.from('star_transactions').insert({ user_id: kid, amount: 5, type: 'adjustment', description: '獎勵', created_by: family.parentId })).error).toBeNull();
    expect(await balanceOf(family, kid)).toBe(15);
});

test('遊戲獎勵：每次最多 100，每天預設上限 300，家長可以調整或取消上限', async () => {
    const { family, kid, tablet } = await setup(0);
    const earn = (amount: number, game = 'neon_slicer') => tablet.rpc('earn_stars', { p_user_id: kid, p_amount: amount, p_game_id: game, p_description: '測試' });

    expect((await earn(101)).error?.message).toContain('invalid amount');
    expect((await earn(0)).error?.message).toContain('invalid amount');
    expect((await earn(5, 'star-bank')).error?.message).toContain('invalid game id');
    expect((await tablet.rpc('earn_stars', { p_user_id: family.parentId, p_amount: 5, p_game_id: 'x' })).error?.message).toContain('not a child');

    expect((await earn(100)).data).toEqual({ awarded: 100, requested: 100, left_today: 200 });
    expect((await earn(100)).data).toEqual({ awarded: 100, requested: 100, left_today: 100 });
    expect((await earn(60, 'tower_lottery')).data).toEqual({ awarded: 60, requested: 60, left_today: 40 });
    expect((await earn(60)).data).toEqual({ awarded: 40, requested: 60, left_today: 0 });
    expect((await earn(10)).data).toEqual({ awarded: 0, requested: 10, left_today: 0 });
    expect(await balanceOf(family, kid)).toBe(300);

    // 昨天賺的不算今天的額度
    await family.admin.from('star_transactions').update({ created_at: new Date(Date.now() - 2 * DAY).toISOString() }).eq('user_id', kid);
    expect((await earn(10)).data).toMatchObject({ awarded: 10, left_today: 290 });

    await setFamilySettings(family, { daily_star_earn_cap: 15 });
    expect((await earn(10)).data).toEqual({ awarded: 5, requested: 10, left_today: 0 });
    await setFamilySettings(family, { daily_star_earn_cap: null });
    expect((await earn(100)).data).toEqual({ awarded: 100, requested: 100, left_today: null });
});

test('玩遊戲付費：星幣不夠不能付、5 秒內重複付會擋下', async () => {
    const { family, kid, tablet } = await setup(8);
    const spend = (amount: number, game = 'neon_slicer') => tablet.rpc('spend_stars', { p_user_id: kid, p_amount: amount, p_game_id: game, p_description: '玩遊戲' });

    expect((await spend(10)).error?.message).toContain('not enough stars: 8 < 10');
    expect((await spend(5)).data).toEqual({ spent: 5, balance: 3 });
    expect((await spend(1)).error?.message).toContain('duplicate spend');
    expect((await spend(1, 'memory_matrix')).data).toEqual({ spent: 1, balance: 2 });
    expect(await balanceOf(family, kid)).toBe(2);
});

test('別人家不能幫我家孩子賺星幣或動銀行', async () => {
    const { kid, family } = await setup(50);
    const other = await createFamily([{ name: '別人', stars: 0 }]);
    const attacker = await kidDevice(other);
    expect((await attacker.rpc('earn_stars', { p_user_id: kid, p_amount: 10, p_game_id: 'x' })).error).not.toBeNull();
    expect((await attacker.rpc('spend_stars', { p_user_id: kid, p_amount: 10, p_game_id: 'x' })).error).not.toBeNull();
    expect((await attacker.rpc('bank_get', { p_user_id: kid })).error).not.toBeNull();
    expect((await attacker.rpc('bank_deposit', { p_user_id: kid, p_amount: 10 })).error).not.toBeNull();
    expect(await balanceOf(family, kid)).toBe(50);
});

test('星幣銀行：存提款、利息只算滿整天、定存到期領取與提前解約', async () => {
    const { family, kid, tablet } = await setup(200);
    await family.admin.from('family_bank_settings').upsert({
        family_id: family.familyId, demand_daily_rate: 0.01, time_deposit_daily_rate: 0.02, min_time_deposit_days: 5, early_withdraw_penalty_rate: 0.1,
    }, { onConflict: 'family_id' });
    const rpc = async (fn: string, args: Record<string, unknown> = {}) => {
        const r = await tablet.rpc(fn, { p_user_id: kid, ...args });
        if (r.error) throw r.error;
        return r.data as { balance: number; time_deposits: { id: string; principal: number; status: string; term_days: number }[]; payout?: number; interest_earned?: number };
    };

    expect(await rpc('bank_get')).toMatchObject({ balance: 0, time_deposits: [], interest_earned: 0 });
    expect((await tablet.rpc('bank_deposit', { p_user_id: kid, p_amount: 500 })).error?.message).toContain('not enough stars: 200 < 500');
    expect(await rpc('bank_deposit', { p_amount: 100 })).toMatchObject({ balance: 100 });
    expect(await balanceOf(family, kid)).toBe(100);
    expect((await tablet.rpc('bank_withdraw', { p_user_id: kid, p_amount: 101 })).error?.message).toContain('not enough in bank: 100 < 101');

    // 過了 3 天又 12 小時：利息算 3 天（100 × 1% × 3 = 3），剩下的半天留到下次
    const lastInterest = new Date(Date.now() - 3.5 * DAY);
    await family.admin.from('world_bank_accounts').update({ last_interest_at: lastInterest.toISOString() }).eq('user_id', kid);
    expect(await rpc('bank_get')).toMatchObject({ balance: 103, interest_earned: 3 });
    const after = (await family.admin.from('world_bank_accounts').select('last_interest_at').eq('user_id', kid).single()).data!.last_interest_at as string;
    expect(Math.abs(new Date(after).getTime() - (lastInterest.getTime() + 3 * DAY))).toBeLessThan(1000);
    expect(await rpc('bank_get')).toMatchObject({ balance: 103, interest_earned: 0 });

    expect(await rpc('bank_withdraw', { p_amount: 3 })).toMatchObject({ balance: 100 });
    expect(await balanceOf(family, kid)).toBe(103);
    // 提款不算進遊戲獎勵的每日上限
    expect((await tablet.rpc('earn_stars', { p_user_id: kid, p_amount: 10, p_game_id: 'g' })).data).toMatchObject({ left_today: 290 });

    // 定存 50：5 天、日利率 2%
    const opened = await rpc('bank_open_time_deposit', { p_amount: 50 });
    expect(opened.time_deposits).toEqual([expect.objectContaining({ principal: 50, term_days: 5, status: 'active' })]);
    expect(await balanceOf(family, kid)).toBe(63);
    const depId = opened.time_deposits[0].id;
    expect((await tablet.rpc('bank_claim_time_deposit', { p_user_id: kid, p_deposit_id: depId })).error?.message).toContain('not matured');

    // 到期後領取：50 + 50 × 2% × 5 = 55；不能領兩次
    await family.admin.from('world_time_deposits').update({ matures_at: new Date(Date.now() - 1000).toISOString() }).eq('id', depId);
    expect((await rpc('bank_get')).time_deposits[0].status).toBe('matured');
    expect((await tablet.rpc('bank_cancel_time_deposit', { p_user_id: kid, p_deposit_id: depId })).error?.message).toContain('already matured');
    expect(await rpc('bank_claim_time_deposit', { p_deposit_id: depId })).toMatchObject({ payout: 55, time_deposits: [] });
    expect((await tablet.rpc('bank_claim_time_deposit', { p_user_id: kid, p_deposit_id: depId })).error?.message).toContain('not found');
    expect(await balanceOf(family, kid)).toBe(118);

    // 提前解約：40 扣 10% 違約金 = 36，沒有利息
    const second = (await rpc('bank_open_time_deposit', { p_amount: 40 })).time_deposits[0].id;
    expect(await rpc('bank_cancel_time_deposit', { p_deposit_id: second })).toMatchObject({ payout: 36, time_deposits: [] });
    expect(await balanceOf(family, kid)).toBe(114);
});
