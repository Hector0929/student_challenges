import { describe, expect, it } from 'vitest';
import { createDefaultBankSettings, getTimeDepositStatus, type TimeDeposit } from '../lib/world/bank';

const deposit: TimeDeposit = {
    principal: 50,
    dailyRate: 0.01,
    startAt: '2026-03-10T00:00:00.000Z',
    maturesAt: '2026-03-17T00:00:00.000Z',
    termDays: 7,
    status: 'active',
};

// 利息與定存的計算在伺服器上，見 tests/e2e/star-economy.spec.ts
describe('world bank display helpers', () => {
    it('到期前是存款中，到期後顯示已到期', () => {
        expect(getTimeDepositStatus(deposit, '2026-03-16T23:59:59.000Z')).toBe('active');
        expect(getTimeDepositStatus(deposit, '2026-03-17T00:00:00.000Z')).toBe('matured');
    });

    it('已領取或已解約的狀態不會被改掉', () => {
        expect(getTimeDepositStatus({ ...deposit, status: 'claimed' }, '2030-01-01T00:00:00.000Z')).toBe('claimed');
        expect(getTimeDepositStatus({ ...deposit, status: 'cancelled' }, '2026-03-11T00:00:00.000Z')).toBe('cancelled');
    });

    it('預設利率和伺服器的預設值一致', () => {
        expect(createDefaultBankSettings()).toEqual({ demandDailyRate: 0.002, timeDepositDailyRate: 0.01, minTimeDepositDays: 7, earlyWithdrawPenaltyRate: 0.05 });
    });
});
