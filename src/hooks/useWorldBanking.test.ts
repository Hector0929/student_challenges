import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TestWrapper } from '../test/TestWrapper';
import { useWorldBanking } from './useWorldBanking';

const rpcMock = vi.fn();

vi.mock('../lib/supabase', () => ({
    supabase: {
        rpc: (...args: unknown[]) => rpcMock(...args),
    },
}));

const state = (balance: number, deposits: Array<Record<string, unknown>> = [], extra: Record<string, unknown> = {}) => ({
    data: {
        now: '2026-03-15T00:00:00.000Z',
        balance,
        last_interest_at: '2026-03-11T00:00:00.000Z',
        time_deposits: deposits,
        ...extra,
    },
    error: null,
});

const deposit = {
    id: 'deposit-1',
    principal: 50,
    daily_rate: '0.0100',
    start_at: '2026-03-10T00:00:00.000Z',
    matures_at: '2026-03-17T00:00:00.000Z',
    term_days: 7,
    status: 'active',
};

describe('useWorldBanking（銀行在伺服器上計算）', () => {
    beforeEach(() => {
        rpcMock.mockReset();
    });

    it('打開時向伺服器取得餘額與定存', async () => {
        rpcMock.mockResolvedValue(state(88, [deposit]));
        const { result } = renderHook(() => useWorldBanking({ userId: 'user-1' }), { wrapper: TestWrapper });

        await waitFor(() => expect(result.current.isLoading).toBe(false));
        expect(rpcMock).toHaveBeenCalledWith('bank_get', { p_user_id: 'user-1' });
        expect(result.current.demandDepositAccount).toEqual({ balance: 88, lastInterestAt: '2026-03-11T00:00:00.000Z' });
        expect(result.current.timeDeposits).toEqual([
            { id: 'deposit-1', principal: 50, dailyRate: 0.01, startAt: '2026-03-10T00:00:00.000Z', maturesAt: '2026-03-17T00:00:00.000Z', termDays: 7, status: 'active' },
        ]);
    });

    it('存款交給伺服器，畫面換成伺服器回傳的新狀態', async () => {
        rpcMock.mockResolvedValueOnce(state(0));
        const { result } = renderHook(() => useWorldBanking({ userId: 'user-1' }), { wrapper: TestWrapper });
        await waitFor(() => expect(result.current.isLoading).toBe(false));

        rpcMock.mockResolvedValueOnce(state(30));
        let outcome: Awaited<ReturnType<typeof result.current.depositDemand>> | undefined;
        await act(async () => {
            outcome = await result.current.depositDemand(30);
        });
        expect(outcome).toEqual({ ok: true, interestEarned: undefined, payout: undefined });
        expect(rpcMock).toHaveBeenLastCalledWith('bank_deposit', { p_user_id: 'user-1', p_amount: 30 });
        await waitFor(() => expect(result.current.demandDepositAccount.balance).toBe(30));
    });

    it('伺服器拒絕時回傳中文錯誤；金額 0 不送出', async () => {
        rpcMock.mockResolvedValueOnce(state(0));
        const { result } = renderHook(() => useWorldBanking({ userId: 'user-1' }), { wrapper: TestWrapper });
        await waitFor(() => expect(result.current.isLoading).toBe(false));

        rpcMock.mockResolvedValueOnce({ data: null, error: { message: 'not enough stars: 5 < 30' } });
        let outcome: { ok: boolean; error?: string } | undefined;
        await act(async () => {
            outcome = await result.current.createTimeDeposit(30);
        });
        expect(outcome).toEqual({ ok: false, error: '星幣不足！需要 30 顆，目前只有 5 顆' });

        const calls = rpcMock.mock.calls.length;
        await act(async () => {
            outcome = await result.current.withdrawDemand(0);
        });
        expect(outcome).toEqual({ ok: false, error: '提領金額需大於 0' });
        expect(rpcMock.mock.calls.length).toBe(calls);
    });

    it('領取定存用的是定存單 id，並回傳領到多少', async () => {
        rpcMock.mockResolvedValueOnce(state(0, [deposit]));
        const { result } = renderHook(() => useWorldBanking({ userId: 'user-1' }), { wrapper: TestWrapper });
        await waitFor(() => expect(result.current.timeDeposits).toHaveLength(1));

        rpcMock.mockResolvedValueOnce(state(0, [], { payout: 53 }));
        let outcome: { ok: boolean; payout?: number } | undefined;
        await act(async () => {
            outcome = await result.current.claimTimeDeposit(0);
        });
        expect(rpcMock).toHaveBeenLastCalledWith('bank_claim_time_deposit', { p_user_id: 'user-1', p_deposit_id: 'deposit-1' });
        expect(outcome).toMatchObject({ ok: true, payout: 53 });
        await waitFor(() => expect(result.current.timeDeposits).toEqual([]));

        await act(async () => {
            outcome = await result.current.cancelTimeDeposit(5);
        });
        expect(outcome).toEqual({ ok: false, error: '找不到定存單' });
    });
});
