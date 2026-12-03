import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';
import type { DemandDepositAccount, TimeDeposit, TimeDepositStatus } from '../lib/world/bank';
import { supabase } from '../lib/supabase';
import { starErrorMessage } from '../lib/stars';

/**
 * 星幣銀行：餘額、利息、定存都在伺服器上計算（supabase/secure_star_economy.sql 的 bank_* 函式），
 * 網頁只負責顯示和送出操作，不能直接改銀行資料。
 */
export interface WorldBankingSnapshot {
    bankNowMs: number;
    demandDepositAccount: DemandDepositAccount;
    timeDeposits: TimeDeposit[];
}

interface BankStateRow {
    now: string;
    balance: number;
    last_interest_at: string;
    time_deposits: Array<{
        id: string;
        principal: number;
        daily_rate: number;
        start_at: string;
        matures_at: string;
        term_days: number;
        status: TimeDepositStatus;
    }>;
    interest_earned?: number;
    payout?: number;
}

interface WorldBankingActionResult {
    ok: boolean;
    error?: string;
    interestEarned?: number;
    payout?: number;
}

const toSnapshot = (row: BankStateRow): WorldBankingSnapshot => ({
    bankNowMs: new Date(row.now).getTime(),
    demandDepositAccount: { balance: row.balance, lastInterestAt: row.last_interest_at },
    timeDeposits: row.time_deposits.map((d) => ({
        id: d.id,
        principal: d.principal,
        dailyRate: Number(d.daily_rate),
        startAt: d.start_at,
        maturesAt: d.matures_at,
        termDays: d.term_days,
        status: d.status,
    })),
});

const EMPTY: WorldBankingSnapshot = {
    bankNowMs: 0,
    demandDepositAccount: { balance: 0, lastInterestAt: new Date(0).toISOString() },
    timeDeposits: [],
};

async function callBank(fn: string, args: Record<string, unknown>): Promise<BankStateRow> {
    const { data, error } = await supabase.rpc(fn, args);
    if (error) throw error;
    return data as BankStateRow;
}

export const useWorldBanking = ({ userId }: { userId?: string }) => {
    const queryClient = useQueryClient();
    const queryKey = ['world-banking', userId];

    const bankQuery = useQuery({
        queryKey,
        enabled: !!userId,
        staleTime: 30_000,
        queryFn: async () => toSnapshot(await callBank('bank_get', { p_user_id: userId })),
    });

    const action = useMutation({
        mutationFn: ({ fn, args }: { fn: string; args: Record<string, unknown> }) => callBank(fn, { p_user_id: userId, ...args }),
        onSuccess: (row) => {
            queryClient.setQueryData(queryKey, toSnapshot(row));
            queryClient.invalidateQueries({ queryKey: ['star_balance', userId] });
            queryClient.invalidateQueries({ queryKey: ['star_transactions'] });
        },
    });

    const run = useCallback(async (fn: string, args: Record<string, unknown> = {}): Promise<WorldBankingActionResult> => {
        if (!userId) return { ok: false, error: '找不到使用者' };
        try {
            const row = await action.mutateAsync({ fn, args });
            return { ok: true, interestEarned: row.interest_earned, payout: row.payout };
        } catch (error) {
            return { ok: false, error: starErrorMessage(error) };
        }
    }, [action, userId]);

    const fail = (error: string): Promise<WorldBankingActionResult> => Promise.resolve({ ok: false, error });
    const snapshot = bankQuery.data ?? EMPTY;
    const depositIdAt = (index: number) => snapshot.timeDeposits[index]?.id;

    return {
        // 用這次畫面更新時的現在時間顯示定存是否到期（領取時伺服器會再確認一次）
        // eslint-disable-next-line react-hooks/purity
        bankNowMs: Date.now(),
        demandDepositAccount: snapshot.demandDepositAccount,
        timeDeposits: snapshot.timeDeposits,
        settleDemandInterest: () => run('bank_get'),
        depositDemand: (amount: number) => (amount > 0 ? run('bank_deposit', { p_amount: amount }) : fail('存入金額需大於 0')),
        withdrawDemand: (amount: number) => (amount > 0 ? run('bank_withdraw', { p_amount: amount }) : fail('提領金額需大於 0')),
        createTimeDeposit: (amount: number) => (amount > 0 ? run('bank_open_time_deposit', { p_amount: amount }) : fail('定存金額需大於 0')),
        claimTimeDeposit: (index: number) => {
            const id = depositIdAt(index);
            return id ? run('bank_claim_time_deposit', { p_deposit_id: id }) : fail('找不到定存單');
        },
        cancelTimeDeposit: (index: number) => {
            const id = depositIdAt(index);
            return id ? run('bank_cancel_time_deposit', { p_deposit_id: id }) : fail('找不到定存單');
        },
        isLoading: bankQuery.isLoading,
        isSaving: action.isPending,
        error: bankQuery.error ?? action.error,
    };
};
