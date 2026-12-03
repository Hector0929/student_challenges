/**
 * 星幣銀行的型別與顯示用的小工具。實際的利息、定存計算都在伺服器上
 * （supabase/secure_star_economy.sql 的 bank_* 函式），這裡不再重複計算。
 */
export interface BankRateSettings {
    demandDailyRate: number;
    timeDepositDailyRate: number;
    minTimeDepositDays: number;
    earlyWithdrawPenaltyRate: number;
}

export interface DemandDepositAccount {
    balance: number;
    lastInterestAt: string;
}

export type TimeDepositStatus = 'active' | 'matured' | 'claimed' | 'cancelled';

export interface TimeDeposit {
    id?: string;
    principal: number;
    dailyRate: number;
    startAt: string;
    maturesAt: string;
    termDays: number;
    status: TimeDepositStatus;
}

/** 和伺服器 bank_rates_for() 的預設值一致 */
export function createDefaultBankSettings(): BankRateSettings {
    return {
        demandDailyRate: 0.002,
        timeDepositDailyRate: 0.01,
        minTimeDepositDays: 7,
        earlyWithdrawPenaltyRate: 0.05,
    };
}

export function getTimeDepositStatus(deposit: TimeDeposit, now: string): TimeDepositStatus {
    if (deposit.status === 'claimed' || deposit.status === 'cancelled') {
        return deposit.status;
    }

    return new Date(now).getTime() >= new Date(deposit.maturesAt).getTime() ? 'matured' : 'active';
}
