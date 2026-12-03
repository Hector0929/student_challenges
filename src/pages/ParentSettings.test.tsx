import '@testing-library/jest-dom';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { supabase } from '../lib/supabase';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ParentSettings } from './ParentSettings';

const useUserMock = vi.fn();
const changeParentPinMock = vi.fn();
const useFamilySettingsMock = vi.fn();
const useUpdateFamilySettingsMock = vi.fn();
const useFamilyBankSettingsMock = vi.fn();
const useUpdateFamilyBankSettingsMock = vi.fn();
const useAdjustStarsMock = vi.fn();
const useStarBalanceMock = vi.fn();
const useQueryMock = vi.fn();

vi.mock('../contexts/UserContext', () => ({
    useUser: () => useUserMock(),
}));

vi.mock('../hooks/useFamilySettings', () => ({
    useFamilySettings: () => useFamilySettingsMock(),
    useUpdateFamilySettings: () => useUpdateFamilySettingsMock(),
    DEFAULT_FAMILY_SETTINGS: {
        parent_message_enabled: false,
        parent_message: '完成今天的任務，就離夢想更近一步喔！',
        exchange_rate_enabled: false,
        star_to_twd_rate: 1,
        fun_games_enabled: true,
        learning_area_enabled: true,
        disabled_games: [],
    },
}));

vi.mock('../hooks/useFamilyShopSettings', () => ({
    useFamilyBankSettings: () => useFamilyBankSettingsMock(),
    useUpdateFamilyBankSettings: () => useUpdateFamilyBankSettingsMock(),
    DEFAULT_FAMILY_BANK_SETTINGS: {
        demand_daily_rate: 0.002,
        time_deposit_daily_rate: 0.01,
        min_time_deposit_days: 7,
        early_withdraw_penalty_rate: 0.05,
    },
}));

vi.mock('../hooks/useQuests', () => ({
    useAdjustStars: () => useAdjustStarsMock(),
    useStarBalance: () => useStarBalanceMock(),
}));

vi.mock('@tanstack/react-query', () => ({
    useQuery: (...args: unknown[]) => useQueryMock(...args),
}));

vi.mock('../lib/supabase', () => ({
    supabase: {
        from: vi.fn(() => ({
            select: vi.fn(() => ({
                eq: vi.fn(() => ({
                    single: vi.fn().mockResolvedValue({ data: { name: '測試家庭' }, error: null }),
                })),
            })),
        })),
    },
}));

vi.mock('../components/ParentMonsterShopManager', () => ({
    ParentMonsterShopManager: () => <div>Monster Shop Manager</div>,
}));

const monsterShopMock = {
    items: [],
    isLoading: false,
    drafts: {},
    changedIds: new Set<string>(),
    changeCount: 0,
    enabledCount: 0,
    setDraft: vi.fn(),
    setAllEnabled: vi.fn(),
    reset: vi.fn(),
    save: vi.fn().mockResolvedValue(undefined),
};
vi.mock('../hooks/useMonsterShopDrafts', () => ({
    useMonsterShopDrafts: () => monsterShopMock,
}));

/** 設定頁的區塊預設是收起來的；要操作欄位前先全部展開 */
const renderOpen = () => {
    const utils = render(<ParentSettings />);
    fireEvent.click(screen.getByRole('button', { name: '全部展開' }));
    return utils;
};

vi.mock('../components/ClayDialog', () => ({
    ClayDialog: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

vi.mock('../components/SentenceSettingsDialog', () => ({
    SentenceSettingsDialog: () => null,
}));

describe('ParentSettings', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        localStorage.clear();
        monsterShopMock.changeCount = 0;
        monsterShopMock.save = vi.fn().mockResolvedValue(undefined);

        useUserMock.mockReturnValue({
            user: {
                id: 'parent-1',
                family_id: 'family-1',
                name: '家長',
            },
            setUser: vi.fn(),
            changeParentPin: changeParentPinMock,
        });

        useFamilySettingsMock.mockReturnValue({
            data: null,
        });
        useUpdateFamilySettingsMock.mockReturnValue({
            mutateAsync: vi.fn(),
        });
        useFamilyBankSettingsMock.mockReturnValue({
            data: {
                id: 'bank-1',
                family_id: 'family-1',
                demand_daily_rate: 0.003,
                time_deposit_daily_rate: 0.012,
                min_time_deposit_days: 10,
                early_withdraw_penalty_rate: 0.08,
                updated_at: '2025-01-01T00:00:00.000Z',
            },
        });
        useUpdateFamilyBankSettingsMock.mockReturnValue({
            mutateAsync: vi.fn(),
        });
        useAdjustStarsMock.mockReturnValue({
            mutateAsync: vi.fn(),
            isPending: false,
        });
        useStarBalanceMock.mockReturnValue({
            data: 0,
            isLoading: false,
        });
        useQueryMock.mockReturnValue({
            data: [],
        });
    });

    it('renders star bank settings without resource prices', async () => {
        renderOpen();

        expect(screen.getByText('星幣銀行')).toBeInTheDocument();
        expect(screen.queryByText('兌換店價格')).not.toBeInTheDocument();
        expect(screen.getByText('銀行利率與規則')).toBeInTheDocument();

        await waitFor(() => {
            expect(screen.getByLabelText('活存日利率')).toHaveValue('0.003');
            expect(screen.getByLabelText('定存日利率')).toHaveValue('0.012');
            expect(screen.getByLabelText('最短定存天數')).toHaveValue('10');
            expect(screen.getByLabelText('提前解約違約金比例')).toHaveValue('0.08');
        });
    });

    describe('裝扮小舖管理', () => {
        /** 讓「儲存設定」走得完：families / profiles 的 update 都回傳成功 */
        const allowSave = () => {
            const chain: Record<string, unknown> = {};
            for (const k of ['select', 'update', 'eq']) chain[k] = vi.fn(() => chain);
            chain.single = vi.fn().mockResolvedValue({ data: { id: 'parent-1', name: '家長', family_id: 'family-1' }, error: null });
            chain.then = (resolve: (v: unknown) => unknown) => resolve({ data: [{ id: 'family-1' }], error: null });
            vi.mocked(supabase.from).mockImplementation(() => chain as never);
        };
        /** 等暱稱和家庭名稱載入後直接送出表單（跳過瀏覽器的必填檢查） */
        const save = async () => {
            await waitFor(() => expect(screen.getAllByDisplayValue('家長')).toHaveLength(2));
            fireEvent.submit(screen.getByRole('button', { name: /儲存設定/ }).closest('form')!);
        };
        const switchNamed = (name: string) => screen.getByRole('switch', { name: new RegExp(name) });

        it('讀出家長存過的每週上限', async () => {
            useFamilySettingsMock.mockReturnValue({ data: { cosmetics_shop_enabled: true, cosmetics_weekly_limit: 250 } });
            renderOpen();
            await waitFor(() => expect(screen.getByLabelText('每週裝扮花費上限（星幣）')).toHaveValue(250));
            expect(switchNamed('開放裝扮小舖')).toHaveAttribute('aria-checked', 'true');
        });

        it('還沒跑 SQL、也沒改過：不送裝扮欄位，其他設定照樣存得了', async () => {
            allowSave();
            const mutateAsync = vi.fn();
            useUpdateFamilySettingsMock.mockReturnValue({ mutateAsync });
            renderOpen();
            await save();
            await waitFor(() => expect(mutateAsync).toHaveBeenCalled());
            expect(mutateAsync.mock.calls[0][0]).not.toHaveProperty('cosmetics_shop_enabled');
            expect(mutateAsync.mock.calls[0][0]).not.toHaveProperty('cosmetics_weekly_limit');
        });

        it('PIN 留空就不改；填了新的 PIN 交給伺服器，不會寫進 profiles', async () => {
            allowSave();
            const mutateAsync = vi.fn();
            useUpdateFamilySettingsMock.mockReturnValue({ mutateAsync });
            renderOpen();
            await save();
            await waitFor(() => expect(mutateAsync).toHaveBeenCalled());
            expect(changeParentPinMock).not.toHaveBeenCalled();

            await waitFor(() => expect(screen.getByRole('button', { name: /儲存設定/ })).not.toBeDisabled());
            fireEvent.change(screen.getByLabelText('更改 PIN 碼'), { target: { value: '4826' } });
            await save();
            await waitFor(() => expect(changeParentPinMock).toHaveBeenCalledWith('4826'));
            const updates = vi.mocked(supabase.from).mock.results.flatMap((r) => vi.mocked((r.value as { update: (v: unknown) => unknown }).update).mock.calls.map((c) => c[0]));
            for (const u of updates) expect(u).not.toHaveProperty('pin_code');
            await waitFor(() => expect(screen.getByLabelText('更改 PIN 碼')).toHaveValue(''));
        });

        it('打開每週上限會存數字，關掉商店會存 false', async () => {
            allowSave();
            const mutateAsync = vi.fn();
            useUpdateFamilySettingsMock.mockReturnValue({ mutateAsync });
            renderOpen();
            fireEvent.click(switchNamed('每週花費上限'));
            fireEvent.change(screen.getByLabelText('每週裝扮花費上限（星幣）'), { target: { value: '80' } });
            await save();
            await waitFor(() => expect(mutateAsync).toHaveBeenCalledTimes(1));
            expect(mutateAsync.mock.calls[0][0]).toMatchObject({ cosmetics_shop_enabled: true, cosmetics_weekly_limit: 80 });

            fireEvent.click(switchNamed('開放裝扮小舖'));
            await save();
            await waitFor(() => expect(mutateAsync).toHaveBeenCalledTimes(2));
            expect(mutateAsync.mock.calls[1][0]).toMatchObject({ cosmetics_shop_enabled: false });
        });

        it('每天遊戲時間上限：讀得出來、打開會存分鐘數、關掉存 null', async () => {
            useFamilySettingsMock.mockReturnValue({ data: { daily_game_minutes: 30 } });
            allowSave();
            const mutateAsync = vi.fn();
            useUpdateFamilySettingsMock.mockReturnValue({ mutateAsync });
            renderOpen();
            await waitFor(() => expect(screen.getByLabelText('每天遊戲時間上限（分鐘）')).toHaveValue(30));
            fireEvent.change(screen.getByLabelText('每天遊戲時間上限（分鐘）'), { target: { value: '20' } });
            await save();
            await waitFor(() => expect(mutateAsync).toHaveBeenCalledTimes(1));
            expect(mutateAsync.mock.calls[0][0]).toMatchObject({ daily_game_minutes: 20 });

            fireEvent.click(switchNamed('每天遊戲時間上限'));
            await save();
            await waitFor(() => expect(mutateAsync).toHaveBeenCalledTimes(2));
            expect(mutateAsync.mock.calls[1][0]).toMatchObject({ daily_game_minutes: null });
        });

        it('每天遊戲星幣上限：預設 300、改數字會存、關掉存 null（不限制）', async () => {
            useFamilySettingsMock.mockReturnValue({ data: { daily_star_earn_cap: 300 } });
            allowSave();
            const mutateAsync = vi.fn();
            useUpdateFamilySettingsMock.mockReturnValue({ mutateAsync });
            renderOpen();
            await waitFor(() => expect(screen.getByLabelText('每天從遊戲得到的星幣上限')).toHaveValue(300));
            fireEvent.change(screen.getByLabelText('每天從遊戲得到的星幣上限'), { target: { value: '150' } });
            await save();
            await waitFor(() => expect(mutateAsync).toHaveBeenCalledTimes(1));
            expect(mutateAsync.mock.calls[0][0]).toMatchObject({ daily_star_earn_cap: 150 });

            fireEvent.click(switchNamed('每天從遊戲得到的星幣上限'));
            expect(screen.queryByLabelText('每天從遊戲得到的星幣上限')).not.toBeInTheDocument();
            await save();
            await waitFor(() => expect(mutateAsync).toHaveBeenCalledTimes(2));
            expect(mutateAsync.mock.calls[1][0]).toMatchObject({ daily_star_earn_cap: null });
        });

        it('還沒跑星幣的 SQL、也沒改預設：不送 daily_star_earn_cap', async () => {
            allowSave();
            const mutateAsync = vi.fn();
            useUpdateFamilySettingsMock.mockReturnValue({ mutateAsync });
            renderOpen();
            expect(screen.getByLabelText('每天從遊戲得到的星幣上限')).toHaveValue(300);
            await save();
            await waitFor(() => expect(mutateAsync).toHaveBeenCalled());
            expect(mutateAsync.mock.calls[0][0]).not.toHaveProperty('daily_star_earn_cap');
        });

        it('還沒跑遊戲時間的 SQL、也沒打開：不送 daily_game_minutes', async () => {
            allowSave();
            const mutateAsync = vi.fn();
            useUpdateFamilySettingsMock.mockReturnValue({ mutateAsync });
            renderOpen();
            await save();
            await waitFor(() => expect(mutateAsync).toHaveBeenCalled());
            expect(mutateAsync.mock.calls[0][0]).not.toHaveProperty('daily_game_minutes');
        });
    });

    describe('收合區塊與統一儲存', () => {
        const allowSave = () => {
            const chain: Record<string, unknown> = {};
            for (const k of ['select', 'update', 'eq']) chain[k] = vi.fn(() => chain);
            chain.single = vi.fn().mockResolvedValue({ data: { id: 'parent-1', name: '家長', family_id: 'family-1' }, error: null });
            chain.then = (resolve: (v: unknown) => unknown) => resolve({ data: [{ id: 'family-1' }], error: null });
            vi.mocked(supabase.from).mockImplementation(() => chain as never);
        };
        const header = (name: string) => screen.getByRole('button', { name: new RegExp(name) });

        it('預設全部收起來，只看得到標題和摘要', () => {
            useFamilySettingsMock.mockReturnValue({ data: { fun_games_enabled: true, daily_game_minutes: 20 } });
            render(<ParentSettings />);
            expect(header('遊戲與學習')).toHaveAttribute('aria-expanded', 'false');
            expect(screen.queryByLabelText('活存日利率')).not.toBeInTheDocument();
            expect(screen.getByText(/每天 20 分鐘/)).toBeInTheDocument();
            expect(screen.getByText(/活存 0.3%\/天/)).toBeInTheDocument();
        });

        it('點標題可以打開，打開哪幾區會記住', () => {
            const { unmount } = render(<ParentSettings />);
            fireEvent.click(header('星幣銀行'));
            expect(screen.getByLabelText('活存日利率')).toBeInTheDocument();
            unmount();

            render(<ParentSettings />);
            expect(screen.getByLabelText('活存日利率')).toBeInTheDocument();
            expect(header('裝扮小舖')).toHaveAttribute('aria-expanded', 'false');
        });

        it('改了設定會顯示「未儲存」，按取消變更會回到原本的值', async () => {
            renderOpen();
            expect(screen.queryByText('有未儲存的變更')).not.toBeInTheDocument();
            await waitFor(() => expect(screen.getByLabelText('最短定存天數')).toHaveValue('10'));

            fireEvent.change(screen.getByLabelText('最短定存天數'), { target: { value: '14' } });
            expect(screen.getByText('有未儲存的變更')).toBeInTheDocument();
            expect(within(header('星幣銀行')).getByText('未儲存')).toBeInTheDocument();

            fireEvent.click(screen.getByRole('button', { name: '取消變更' }));
            expect(screen.getByLabelText('最短定存天數')).toHaveValue('10');
            expect(screen.queryByText('有未儲存的變更')).not.toBeInTheDocument();
            expect(monsterShopMock.reset).toHaveBeenCalled();
        });

        it('怪獸商店改過的東西跟著「儲存設定」一起存', async () => {
            allowSave();
            monsterShopMock.changeCount = 2;
            render(<ParentSettings />);
            expect(screen.getByText(/2 項未儲存/)).toBeInTheDocument();
            expect(screen.getByText('有未儲存的變更')).toBeInTheDocument();
            await waitFor(() => expect(screen.getByText(/PIN 已設定/)).toBeInTheDocument());
            fireEvent.click(screen.getByRole('button', { name: /儲存設定/ }));
            await waitFor(() => expect(monsterShopMock.save).toHaveBeenCalledTimes(1));
        });

        it('PIN 不對時會自動打開「帳號與家庭」並提示', async () => {
            render(<ParentSettings />);
            await waitFor(() => expect(screen.getByText(/PIN 已設定/)).toBeInTheDocument());
            fireEvent.click(header('帳號與家庭'));
            fireEvent.change(screen.getByLabelText('更改 PIN 碼'), { target: { value: '0000' } });
            fireEvent.click(header('帳號與家庭'));
            expect(screen.queryByLabelText('更改 PIN 碼')).not.toBeInTheDocument();

            fireEvent.click(screen.getByRole('button', { name: /儲存設定/ }));
            expect(await screen.findByText(/不能是 0000/)).toBeInTheDocument();
            expect(screen.getByLabelText('更改 PIN 碼')).toBeInTheDocument();
            expect(monsterShopMock.save).not.toHaveBeenCalled();
            expect(changeParentPinMock).not.toHaveBeenCalled();
        });

    });
});
