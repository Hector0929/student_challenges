import React, { useState, useEffect, useRef } from 'react';
import { Save, Lock, Coins, ChevronsDownUp, ChevronsUpDown, Plus, Minus, X, MessageCircle, ArrowRightLeft, Gamepad2, BookOpen, Wrench, LogOut, Trash2, ShieldCheck } from 'lucide-react';
import { ToggleSwitch } from '../components/ToggleSwitch';
import { useUser } from '../contexts/UserContext';
import { supabase } from '../lib/supabase';
import { clearDeviceData } from '../lib/clearDeviceData';
import { isValidNewPin } from '../lib/pin';
import type { Profile } from '../types/database';
import { useAdjustStars, useStarBalance } from '../hooks/useQuests';
import { useFamilySettings, useUpdateFamilySettings, DEFAULT_FAMILY_SETTINGS } from '../hooks/useFamilySettings';
import {
    useFamilyBankSettings,
    useUpdateFamilyBankSettings,
    DEFAULT_FAMILY_BANK_SETTINGS,
} from '../hooks/useFamilyShopSettings';
import { useQuery } from '@tanstack/react-query';
import { ClayDialog } from '../components/ClayDialog';
import { FUN_GAMES, type FunGame } from '../lib/gameConfig';
import { SentenceSettingsDialog } from '../components/SentenceSettingsDialog';
import { ResetGameProgress } from '../components/ResetGameProgress';
import { ParentMonsterShopManager } from '../components/ParentMonsterShopManager';
import { SettingsSection } from '../components/SettingsSection';
import { LegalLinks } from '../components/LegalLinks';
import { AccountDataPanel } from '../components/AccountDataPanel';
import { useOpenSections } from '../hooks/useOpenSections';
import { useMonsterShopDrafts } from '../hooks/useMonsterShopDrafts';
import { setUnsavedGuard, UNSAVED_LEAVE_MESSAGE } from '../lib/unsavedChanges';
import type { LearningItem } from '../features/learning/types/learning';
import { LEARNING_ITEMS } from '../features/learning/config/learningItems';
import { getManageableLearningItems } from '../features/learning/utils/learningFilters';
import { ProfileAvatar } from '../features/avatar/ProfileAvatar';

/** 打開「每週花費上限」時預設的星幣數（大約兩件裝扮） */
const DEFAULT_COSMETICS_WEEKLY_LIMIT = 100;
/** 打開「每天遊戲時間上限」時預設的分鐘數 */
const DEFAULT_DAILY_GAME_MINUTES = 20;
/** 和伺服器 star_earn_left_today() 的預設值一致 */
const DEFAULT_DAILY_STAR_CAP = 300;

const SECTION_IDS = ['account', 'message', 'stars', 'bank', 'games', 'monsterShop', 'cosmetics', 'troubleshoot', 'privacy'] as const;

type FamilySettingsData = ReturnType<typeof useFamilySettings>['data'];
type BankSettingsData = ReturnType<typeof useFamilyBankSettings>['data'];

/** 資料庫裡的家長設定 → 表單上的值（同時拿來判斷有沒有改過） */
const familyFormFrom = (fs: FamilySettingsData) => {
    const minutes = fs?.daily_game_minutes;
    const limit = fs?.cosmetics_weekly_limit;
    const starCap = fs?.daily_star_earn_cap;
    return {
        parentMessageEnabled: fs?.parent_message_enabled ?? false,
        parentMessage: fs?.parent_message ?? DEFAULT_FAMILY_SETTINGS.parent_message,
        exchangeRateEnabled: fs?.exchange_rate_enabled ?? false,
        starToTwdRate: fs?.star_to_twd_rate ?? DEFAULT_FAMILY_SETTINGS.star_to_twd_rate,
        funGamesEnabled: fs?.fun_games_enabled ?? true,
        learningAreaEnabled: fs?.learning_area_enabled ?? true,
        disabledGames: fs?.disabled_games ?? [],
        cosmeticsShopEnabled: fs?.cosmetics_shop_enabled ?? true,
        gameLimitOn: typeof minutes === 'number' && minutes > 0,
        gameLimitMinutes: typeof minutes === 'number' && minutes > 0 ? minutes : DEFAULT_DAILY_GAME_MINUTES,
        // 沒有設定（undefined）就是伺服器的預設上限；null 是家長關掉上限
        starCapOn: starCap !== null,
        starCap: typeof starCap === 'number' ? starCap : DEFAULT_DAILY_STAR_CAP,
        cosmeticsLimitOn: typeof limit === 'number' && limit > 0,
        cosmeticsLimit: typeof limit === 'number' && limit > 0 ? limit : DEFAULT_COSMETICS_WEEKLY_LIMIT,
    };
};

const bankFormFrom = (bs: BankSettingsData) => ({
    demandDailyRate: bs?.demand_daily_rate ?? DEFAULT_FAMILY_BANK_SETTINGS.demand_daily_rate,
    timeDepositDailyRate: bs?.time_deposit_daily_rate ?? DEFAULT_FAMILY_BANK_SETTINGS.time_deposit_daily_rate,
    minTimeDepositDays: bs?.min_time_deposit_days ?? DEFAULT_FAMILY_BANK_SETTINGS.min_time_deposit_days,
    earlyWithdrawPenaltyRate: bs?.early_withdraw_penalty_rate ?? DEFAULT_FAMILY_BANK_SETTINGS.early_withdraw_penalty_rate,
});

/** 數字欄位：'20' 跟 20 算一樣；清空了算有改 */
const sameNumber = (value: number | string, saved: number) => String(value).trim() !== '' && Number(value) === saved;
const sameList = (a: string[], b: string[]) => [...a].sort().join('|') === [...b].sort().join('|');
const percent = (rate: number | string) => `${(Number(rate) * 100).toFixed(2).replace(/\.?0+$/, '')}%`;

// Component for individual game toggle
type ToggleableItem = Pick<FunGame, 'id' | 'name' | 'icon'> | Pick<LearningItem, 'id' | 'name' | 'icon'>;

const GameToggleRow = ({
    game,
    toggleKey,
    isEnabled,
    isDisabled,
    onToggle,
    onSettings
}: {
    game: ToggleableItem;
    toggleKey?: string;
    isEnabled: boolean;
    isDisabled: boolean;
    onToggle: (gameId: string, enabled: boolean) => void;
    onSettings?: () => void;
}) => (
    <div className={`flex items-center justify-between bg-white border-2 border-indigo-100 p-3 rounded-xl ${isDisabled ? 'opacity-50' : ''}`}>
        <div className="flex items-center gap-2">
            <span className="text-xl">{game.icon}</span>
            <span className="font-heading text-sm font-bold">{game.name}</span>
        </div>
        <div className="flex items-center gap-2">
            {/* Settings gear for sentence game */}
            {onSettings && (
                <button
                    type="button"
                    onClick={onSettings}
                    className="p-1 hover:bg-gray-100 rounded transition-colors"
                    title="設定自訂句子"
                >
                    ⚙️
                </button>
            )}
            <ToggleSwitch
                enabled={isEnabled}
                onChange={(enabled) => onToggle(toggleKey ?? game.id, enabled)}
                disabled={isDisabled}
            />
        </div>
    </div>
);

const ChildStarRow = ({ child, onAdjust }: { child: Profile; onAdjust: (child: Profile) => void }) => {
    const { data: balance, isLoading } = useStarBalance(child.id);

    return (
        <div className="flex items-center justify-between bg-white border-2 border-indigo-100 p-3 rounded-2xl shadow-sm">
            <div className="flex items-center gap-3">
                <div className="clay-icon-circle bg-white text-2xl" style={{ width: '52px', height: '52px', borderRadius: '14px' }}><ProfileAvatar profile={child} className="w-11 h-11" /></div>
                <div>
                    <div className="font-heading font-bold text-base text-ink">{child.name}</div>
                    <div className="text-xs text-yellow-600 font-bold flex items-center gap-1">
                        <Coins size={12} />
                        {isLoading ? '...' : balance} 星幣
                    </div>
                </div>
            </div>
            <button
                type="button"
                onClick={() => onAdjust(child)}
                className="px-4 py-2 bg-amber-400 hover:brightness-105 text-white border-b-4 border-amber-600 rounded-xl font-heading font-bold text-sm transition-all active:scale-95"
            >
                調整
            </button>
        </div>
    );
};

export const ParentSettings: React.FC = () => {
    const { user, setUser, logout, changeParentPin } = useUser();
    // 疑難排解：清除這台裝置的資料前，先在畫面上確認一次
    const [confirmClear, setConfirmClear] = useState(false);
    const [familyName, setFamilyName] = useState('');
    /** 資料庫裡的家庭名稱，用來判斷有沒有改過 */
    const [savedFamilyName, setSavedFamilyName] = useState<string | null>(null);
    const sections = useOpenSections('parent-settings-open-sections-v1', SECTION_IDS);
    const monsterShop = useMonsterShopDrafts(user?.family_id ?? undefined);
    const [userName, setUserName] = useState(user?.name ?? '');
    /** 新的 PIN；留空表示不改（PIN 只以雜湊存在伺服器上，這裡讀不到舊的） */
    const [pin, setPin] = useState('');
    const [loading, setLoading] = useState(false);
    const [message, setMessage] = useState({ text: '', type: '' });

    // Star Adjustment State
    const [adjustChild, setAdjustChild] = useState<Profile | null>(null);
    const [adjustType, setAdjustType] = useState<'add' | 'remove'>('add');
    const [adjustAmount, setAdjustAmount] = useState<number | string>(10);
    const [adjustReason, setAdjustReason] = useState<string>('');
    const adjustStarsMutation = useAdjustStars();

    // Family Settings
    const { data: familySettings } = useFamilySettings();
    const updateFamilySettingsMutation = useUpdateFamilySettings();
    const { data: familyBankSettings } = useFamilyBankSettings();
    const updateFamilyBankSettingsMutation = useUpdateFamilyBankSettings();
    const [parentMessageEnabled, setParentMessageEnabled] = useState(false);
    const [parentMessage, setParentMessage] = useState(DEFAULT_FAMILY_SETTINGS.parent_message);
    const [exchangeRateEnabled, setExchangeRateEnabled] = useState(false);
    const [starToTwdRate, setStarToTwdRate] = useState<number | string>(DEFAULT_FAMILY_SETTINGS.star_to_twd_rate);
    const [demandDailyRate, setDemandDailyRate] = useState<number | string>(DEFAULT_FAMILY_BANK_SETTINGS.demand_daily_rate);
    const [timeDepositDailyRate, setTimeDepositDailyRate] = useState<number | string>(DEFAULT_FAMILY_BANK_SETTINGS.time_deposit_daily_rate);
    const [minTimeDepositDays, setMinTimeDepositDays] = useState<number | string>(DEFAULT_FAMILY_BANK_SETTINGS.min_time_deposit_days);
    const [earlyWithdrawPenaltyRate, setEarlyWithdrawPenaltyRate] = useState<number | string>(DEFAULT_FAMILY_BANK_SETTINGS.early_withdraw_penalty_rate);

    // Game Permission States
    const [funGamesEnabled, setFunGamesEnabled] = useState(true);
    const [learningAreaEnabled, setLearningAreaEnabled] = useState(true);
    const [disabledGames, setDisabledGames] = useState<string[]>([]);
    const [showSentenceSettings, setShowSentenceSettings] = useState(false);
    // 每天遊戲時間上限（獎勵遊戲＋怪獸塔）
    const [gameLimitOn, setGameLimitOn] = useState(false);
    const [gameLimitMinutes, setGameLimitMinutes] = useState<number | string>(DEFAULT_DAILY_GAME_MINUTES);
    const [starCapOn, setStarCapOn] = useState(true);
    const [starCap, setStarCap] = useState<number | string>(DEFAULT_DAILY_STAR_CAP);
    // 裝扮小舖
    const [cosmeticsShopEnabled, setCosmeticsShopEnabled] = useState(true);
    const [cosmeticsLimitOn, setCosmeticsLimitOn] = useState(false);
    const [cosmeticsLimit, setCosmeticsLimit] = useState<number | string>(DEFAULT_COSMETICS_WEEKLY_LIMIT);
    const manageableLearningItems = getManageableLearningItems(LEARNING_ITEMS);

    // Fetch children
    const { data: children } = useQuery({
        queryKey: ['children'],
        queryFn: async () => {
            const { data } = await supabase
                .from('profiles')
                .select('*')
                .eq('role', 'child')
                .order('name');
            return data as Profile[];
        },
    });

    // Fetch initial data
    useEffect(() => {
        const fetchData = async () => {
            if (!user?.family_id) return;

            // Get Family Name
            const { data: family } = await supabase
                .from('families')
                .select('name')
                .eq('id', user.family_id)
                .single();

            if (family) {
                setFamilyName(family.name);
                setSavedFamilyName(family.name);
            }

            if (user.name) setUserName(user.name);
        };

        fetchData();
    }, [user]);

    const applyFamilyForm = (f: ReturnType<typeof familyFormFrom>) => {
        setParentMessageEnabled(f.parentMessageEnabled);
        setParentMessage(f.parentMessage);
        setExchangeRateEnabled(f.exchangeRateEnabled);
        setStarToTwdRate(f.starToTwdRate);
        setFunGamesEnabled(f.funGamesEnabled);
        setLearningAreaEnabled(f.learningAreaEnabled);
        setDisabledGames(f.disabledGames);
        setCosmeticsShopEnabled(f.cosmeticsShopEnabled);
        setGameLimitOn(f.gameLimitOn);
        setGameLimitMinutes(f.gameLimitMinutes);
        setStarCapOn(f.starCapOn);
        setStarCap(f.starCap);
        setCosmeticsLimitOn(f.cosmeticsLimitOn);
        setCosmeticsLimit(f.cosmeticsLimit);
    };

    const applyBankForm = (b: ReturnType<typeof bankFormFrom>) => {
        setDemandDailyRate(b.demandDailyRate);
        setTimeDepositDailyRate(b.timeDepositDailyRate);
        setMinTimeDepositDays(b.minTimeDepositDays);
        setEarlyWithdrawPenaltyRate(b.earlyWithdrawPenaltyRate);
    };

    // 資料庫的設定載入或重抓後，同步到表單
    useEffect(() => {
        if (familySettings) applyFamilyForm(familyFormFrom(familySettings));
    }, [familySettings]);

    useEffect(() => {
        if (familyBankSettings) applyBankForm(bankFormFrom(familyBankSettings));
    }, [familyBankSettings]);

    // 哪幾區有改過還沒存
    const savedFamily = familyFormFrom(familySettings);
    const savedBank = bankFormFrom(familyBankSettings);
    const dirty = {
        account: userName !== (user?.name ?? '') || (savedFamilyName !== null && familyName !== savedFamilyName) || pin !== '',
        message:
            parentMessageEnabled !== savedFamily.parentMessageEnabled ||
            parentMessage !== savedFamily.parentMessage ||
            exchangeRateEnabled !== savedFamily.exchangeRateEnabled ||
            !sameNumber(starToTwdRate, savedFamily.starToTwdRate),
        bank:
            !sameNumber(demandDailyRate, savedBank.demandDailyRate) ||
            !sameNumber(timeDepositDailyRate, savedBank.timeDepositDailyRate) ||
            !sameNumber(minTimeDepositDays, savedBank.minTimeDepositDays) ||
            !sameNumber(earlyWithdrawPenaltyRate, savedBank.earlyWithdrawPenaltyRate),
        games:
            funGamesEnabled !== savedFamily.funGamesEnabled ||
            learningAreaEnabled !== savedFamily.learningAreaEnabled ||
            !sameList(disabledGames, savedFamily.disabledGames) ||
            gameLimitOn !== savedFamily.gameLimitOn ||
            (gameLimitOn && !sameNumber(gameLimitMinutes, savedFamily.gameLimitMinutes)) ||
            starCapOn !== savedFamily.starCapOn ||
            (starCapOn && !sameNumber(starCap, savedFamily.starCap)),
        monsterShop: monsterShop.changeCount > 0,
        cosmetics:
            cosmeticsShopEnabled !== savedFamily.cosmeticsShopEnabled ||
            cosmeticsLimitOn !== savedFamily.cosmeticsLimitOn ||
            (cosmeticsLimitOn && !sameNumber(cosmeticsLimit, savedFamily.cosmeticsLimit)),
    };
    const isDirty = Object.values(dirty).some(Boolean);

    // 有沒存的變更：切換家長分頁、關掉或重新整理頁面前先問
    const isDirtyRef = useRef(isDirty);
    useEffect(() => {
        isDirtyRef.current = isDirty;
    });
    useEffect(() => {
        setUnsavedGuard(() => isDirtyRef.current);
        return () => setUnsavedGuard(null);
    }, []);
    useEffect(() => {
        if (!isDirty) return;
        const warn = (e: BeforeUnloadEvent) => {
            e.preventDefault();
            e.returnValue = UNSAVED_LEAVE_MESSAGE;
        };
        window.addEventListener('beforeunload', warn);
        return () => window.removeEventListener('beforeunload', warn);
    }, [isDirty]);

    // 家庭帳號已在伺服器上刪除：清掉這台裝置的登入狀態，回到首頁
    const handleFamilyDeleted = async () => {
        window.alert('家庭帳號和所有資料已經刪除。謝謝你們使用每日怪獸挑戰！');
        await logout().catch(() => supabase.auth.signOut({ scope: 'local' }));
        window.location.replace('/');
    };

    const handleDiscard = () => {
        applyFamilyForm(savedFamily);
        applyBankForm(savedBank);
        setUserName(user?.name ?? '');
        setPin('');
        if (savedFamilyName !== null) setFamilyName(savedFamilyName);
        monsterShop.reset();
        setMessage({ text: '', type: '' });
    };

    // 收起來時顯示的摘要
    const accountSummary = `${userName || '未設定暱稱'} · ${familyName || '未命名家庭'} · PIN ${pin ? '待更改' : '已設定'}`;
    const messageSummary = `父母叮囑：${parentMessageEnabled ? '開' : '關'} · ${exchangeRateEnabled ? `1 星 = ${starToTwdRate} 元` : '匯率：關'}`;
    const starsSummary = children ? `${children.length} 個孩子` : '';
    const bankSummary = `活存 ${percent(demandDailyRate)}/天 · 定存 ${percent(timeDepositDailyRate)}/天 · 至少 ${minTimeDepositDays} 天`;
    const gamesSummary = `獎勵遊戲：${funGamesEnabled ? '開' : '關'} · ${gameLimitOn ? `每天 ${gameLimitMinutes} 分鐘` : '不限時間'} · ${starCapOn ? `星幣上限 ${starCap}` : '星幣不設上限'} · 學習書桌：${learningAreaEnabled ? '開' : '關'}`;
    const monsterSummary = !user?.family_id
        ? '找不到家庭資訊'
        : monsterShop.isLoading
          ? '載入中…'
          : `已上架 ${monsterShop.enabledCount} / ${monsterShop.items.length}${monsterShop.changeCount > 0 ? ` · ${monsterShop.changeCount} 項未儲存` : ''}`;
    const cosmeticsSummary = cosmeticsShopEnabled
        ? `開放 · ${cosmeticsLimitOn ? `每週上限 ${cosmeticsLimit} 星幣` : '不限花費'}`
        : '關閉（孩子不能買）';

    const handleDecimalInput = (
        value: string,
        setter: React.Dispatch<React.SetStateAction<number | string>>,
    ) => {
        if (value === '' || /^\d*\.?\d*$/.test(value)) {
            setter(value === '' ? '' : value);
        }
    };

    const normalizeDecimalInput = (
        value: number | string,
        fallback: number,
        options?: { min?: number; max?: number },
    ) => {
        const parsed = Number(value);
        if (!Number.isFinite(parsed)) return fallback;

        let nextValue = parsed;
        if (options?.min !== undefined) {
            nextValue = Math.max(options.min, nextValue);
        }
        if (options?.max !== undefined) {
            nextValue = Math.min(options.max, nextValue);
        }

        return nextValue;
    };

    const normalizeIntegerInput = (value: number | string, fallback: number, minimum = 1) => {
        const parsed = Math.floor(Number(value));
        if (!Number.isFinite(parsed)) return fallback;
        return Math.max(minimum, parsed);
    };

    /**
     * 裝扮小舖的設定。資料庫還沒有這兩個欄位（沒跑 SQL）時，家長也沒改過就不送，
     * 以免整份家長設定都存不了。
     */
    const cosmeticsSettingsPayload = () => {
        const weeklyLimit = cosmeticsLimitOn ? normalizeIntegerInput(cosmeticsLimit, DEFAULT_COSMETICS_WEEKLY_LIMIT) : null;
        const columnsExist = familySettings != null && 'cosmetics_shop_enabled' in familySettings;
        if (!columnsExist && cosmeticsShopEnabled && weeklyLimit === null) return {};
        return { cosmetics_shop_enabled: cosmeticsShopEnabled, cosmetics_weekly_limit: weeklyLimit };
    };

    /** 每天遊戲時間上限。資料庫還沒有這個欄位（沒跑 SQL）而且家長沒打開，就不送 */
    const gameLimitPayload = () => {
        const minutes = gameLimitOn ? Math.min(600, normalizeIntegerInput(gameLimitMinutes, DEFAULT_DAILY_GAME_MINUTES)) : null;
        const columnExists = familySettings != null && 'daily_game_minutes' in familySettings;
        if (!columnExists && minutes === null) return {};
        return { daily_game_minutes: minutes };
    };

    /** 每天從遊戲得到的星幣上限。資料庫還沒有這個欄位（沒跑 SQL）而且家長沒改過預設，就不送 */
    const starCapPayload = () => {
        const cap = starCapOn ? Math.min(5000, normalizeIntegerInput(starCap, DEFAULT_DAILY_STAR_CAP, 0)) : null;
        const columnExists = familySettings != null && 'daily_star_earn_cap' in familySettings;
        if (!columnExists && cap === DEFAULT_DAILY_STAR_CAP) return {};
        return { daily_star_earn_cap: cap };
    };

    const handleUpdateProfile = async (e: React.FormEvent) => {
        e.preventDefault();
        const trimmedPin = pin.trim();
        const problem = !userName.trim()
            ? '請填寫家長暱稱。'
            : !familyName.trim()
              ? '請填寫家庭名稱。'
              : trimmedPin !== '' && !isValidNewPin(trimmedPin)
                ? 'PIN 碼要是 4 位數字，而且不能是 0000。'
                : null;
        if (problem) {
            sections.openOne('account');
            setMessage({ text: problem, type: 'error' });
            return;
        }
        setLoading(true);
        setMessage({ text: '', type: '' });

        try {
            // Update Family Name
            if (user?.family_id) {
                const { data: updatedDetails, error: familyError } = await supabase
                    .from('families')
                    .update({ name: familyName.trim() })
                    .eq('id', user.family_id)
                    .select('id');

                if (familyError) throw familyError;

                if (!updatedDetails || updatedDetails.length === 0) {
                    console.warn("Family update returned 0 rows. Possible RLS issue.");
                    throw new Error('無法更新家庭名稱 (權限不足：您可能不是家庭建立者)');
                }
                setFamilyName(familyName.trim());
                setSavedFamilyName(familyName.trim());
            }

            // 新 PIN 交給伺服器存成雜湊
            if (trimmedPin) {
                await changeParentPin(trimmedPin);
                setPin('');
            }

            // Update Profile (Name)
            const { data: updatedUser, error: profileError } = await supabase
                .from('profiles')
                .update({ name: userName.trim() })
                .eq('id', user!.id)
                .select()
                .single();

            if (profileError) throw profileError;

            if (updatedUser) {
                setUser(updatedUser);
            }

            // Update Family Settings
            await Promise.all([
                updateFamilySettingsMutation.mutateAsync({
                    parent_message_enabled: parentMessageEnabled,
                    parent_message: parentMessage,
                    exchange_rate_enabled: exchangeRateEnabled,
                    star_to_twd_rate: normalizeDecimalInput(starToTwdRate, DEFAULT_FAMILY_SETTINGS.star_to_twd_rate, { min: 0.01 }),
                    fun_games_enabled: funGamesEnabled,
                    learning_area_enabled: learningAreaEnabled,
                    disabled_games: disabledGames,
                    ...cosmeticsSettingsPayload(),
                    ...gameLimitPayload(),
                    ...starCapPayload(),
                }),
                updateFamilyBankSettingsMutation.mutateAsync({
                    demand_daily_rate: normalizeDecimalInput(demandDailyRate, DEFAULT_FAMILY_BANK_SETTINGS.demand_daily_rate, { min: 0 }),
                    time_deposit_daily_rate: normalizeDecimalInput(timeDepositDailyRate, DEFAULT_FAMILY_BANK_SETTINGS.time_deposit_daily_rate, { min: 0 }),
                    min_time_deposit_days: normalizeIntegerInput(minTimeDepositDays, DEFAULT_FAMILY_BANK_SETTINGS.min_time_deposit_days),
                    early_withdraw_penalty_rate: normalizeDecimalInput(
                        earlyWithdrawPenaltyRate,
                        DEFAULT_FAMILY_BANK_SETTINGS.early_withdraw_penalty_rate,
                        { min: 0, max: 1 }
                    ),
                }),
                monsterShop.save(),
            ]);

            setMessage({ text: '設定已更新！', type: 'success' });
        } catch (error) {
            console.error('Update failed:', error);
            const raw = error instanceof Error ? error.message : typeof error === 'object' && error && 'message' in error ? String((error as { message: unknown }).message) : '';
            const msg = raw.includes('cosmetics_')
                ? '裝扮小舖的設定還不能存：請先在 Supabase SQL Editor 再執行一次 supabase/add_cosmetics_shop.sql。'
                : raw.includes('monster_shop')
                  ? `怪獸商店的設定沒存成功：${raw}`
                  : raw.includes('daily_star_earn_cap')
                  ? '每天遊戲星幣上限還不能存：請先在 Supabase SQL Editor 執行 supabase/secure_star_economy.sql。'
                  : raw.includes('daily_game_minutes')
                  ? '每天遊戲時間的設定還不能存：請先在 Supabase SQL Editor 執行 supabase/add_daily_game_limit.sql。'
                  : raw || '更新失敗';
            setMessage({ text: msg, type: 'error' });
        } finally {
            setLoading(false);
        }
    };

    const handleOpenAdjust = (child: Profile) => {
        setAdjustChild(child);
        setAdjustType('add');
        setAdjustAmount(10);
        setAdjustReason('');
    };

    const handleAdjustSubmit = async (e?: React.SyntheticEvent) => {
        if (e) e.preventDefault();
        if (!adjustChild || !user) return;

        try {
            const finalAmount = adjustType === 'add' ? (Number(adjustAmount) || 0) : -(Number(adjustAmount) || 0);
            const description = adjustReason || (adjustType === 'add' ? '家長獎勵' : '家長扣除');

            await adjustStarsMutation.mutateAsync({
                childId: adjustChild.id,
                amount: finalAmount,
                description: description,
                parentId: user.id
            });

            setAdjustChild(null);
        } catch (error) {
            console.error('Adjustment failed', error);
            alert('調整失敗，請稍後再試');
        }
    };

    return (
        <div className="max-w-6xl mx-auto">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
                <div className="flex items-center gap-4">
                    <div className="p-3 bg-white rounded-2xl clay-card">
                        <Lock className="text-primary-dark" size={28} />
                    </div>
                    <div>
                        <h2 className="font-heading text-3xl font-bold text-ink">家長設定</h2>
                        <p className="font-body text-sm text-ink-soft">帳號、星幣、遊戲與學習偏好設定</p>
                    </div>
                </div>
                <button
                    type="button"
                    onClick={sections.allOpen ? sections.closeAll : sections.openAll}
                    className="self-start md:self-auto clay-btn-secondary py-2 px-4 text-sm flex items-center gap-2 cursor-pointer"
                >
                    {sections.allOpen ? <ChevronsDownUp size={16} /> : <ChevronsUpDown size={16} />}
                    {sections.allOpen ? '全部收合' : '全部展開'}
                </button>
            </div>

            <div className="clay-card animate-bounce-in px-6 py-2 rounded-card">
                <form onSubmit={handleUpdateProfile} noValidate>
                    <SettingsSection
                        id="account"
                        icon={<div className="bg-blue-100 p-1 rounded">👤</div>}
                        title="帳號與家庭"
                        summary={accountSummary}
                        open={sections.isOpen('account')}
                        onToggle={() => sections.toggle('account')}
                        dirty={dirty.account}
                    >
                        <div className="space-y-5">
                            <div>
                                <label className="block font-heading text-sm text-ink mb-1" htmlFor="settings-user-name">家長暱稱</label>
                                <p className="text-xs text-gray-500 mb-2">顯示在右上角的稱呼</p>
                                <input
                                    id="settings-user-name"
                                    type="text"
                                    value={userName}
                                    onChange={(e) => setUserName(e.target.value)}
                                    className="ui-field text-sm"
                                    placeholder="例如：超級媽媽"
                                />
                            </div>
                            <div>
                                <label className="block font-heading text-sm text-ink mb-1" htmlFor="settings-family-name">家庭名稱</label>
                                <p className="text-xs text-gray-500 mb-2">為您的冒險公會取個響亮的名字</p>
                                <input
                                    id="settings-family-name"
                                    type="text"
                                    value={familyName}
                                    onChange={(e) => setFamilyName(e.target.value)}
                                    className="ui-field text-sm"
                                    placeholder="例如：陳家大冒險"
                                />
                            </div>
                            <div>
                                <label className="block font-heading text-sm text-ink mb-1" htmlFor="settings-pin">更改 PIN 碼</label>
                                <p className="text-xs text-gray-500 mb-2">不改就留空。新的 PIN 要是 4 位數字，請設定孩子猜不到的數字，不能使用 0000。</p>
                                <input
                                    id="settings-pin"
                                    type="password"
                                    inputMode="numeric"
                                    autoComplete="new-password"
                                    maxLength={4}
                                    value={pin}
                                    onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
                                    className="ui-field text-sm tracking-widest text-lg font-heading"
                                    placeholder="● ● ● ●"
                                />
                            </div>
                        </div>
                    </SettingsSection>

                    <SettingsSection
                        id="message"
                        icon={<div className="bg-purple-100 p-1 rounded text-purple-600"><MessageCircle size={20} /></div>}
                        title="訊息與匯率"
                        summary={messageSummary}
                        open={sections.isOpen('message')}
                        onToggle={() => sections.toggle('message')}
                        dirty={dirty.message}
                    >
                        <div className="space-y-6">
                            {/* Parent Message Toggle */}
                            <div className="bg-white border-2 border-line p-4 rounded-lg">
                                <ToggleSwitch
                                    enabled={parentMessageEnabled}
                                    onChange={setParentMessageEnabled}
                                    label="📢 父母叮囑"
                                    description="在孩子的首頁顯示一段鼓勵的話"
                                />
                                {parentMessageEnabled && (
                                    <div className="mt-4">
                                        <textarea
                                            value={parentMessage}
                                            onChange={(e) => setParentMessage(e.target.value)}
                                            className="ui-field text-sm resize-none"
                                            rows={2}
                                            placeholder="例如：今天也要加油嗎！"
                                            maxLength={100}
                                        />
                                        <p className="text-xs text-gray-500 mt-1 text-right">
                                            {parentMessage.length}/100
                                        </p>
                                    </div>
                                )}
                            </div>

                            {/* Exchange Rate Toggle */}
                            <div className="bg-white border-2 border-line p-4 rounded-lg">
                                <ToggleSwitch
                                    enabled={exchangeRateEnabled}
                                    onChange={setExchangeRateEnabled}
                                    label="💱 星幣匯率"
                                    description="讓孩子知道星幣可以換成多少零用錢"
                                />
                                {exchangeRateEnabled && (
                                    <div className="mt-4 flex items-center gap-3">
                                        <div className="flex items-center gap-2 bg-yellow-100 px-3 py-2 border-2 border-line">
                                            <span className="text-xl">⭐</span>
                                            <span className="font-heading">1 星</span>
                                        </div>
                                        <ArrowRightLeft size={20} className="text-gray-400" />
                                        <div className="flex items-center gap-2">
                                            <span className="text-xl">💰</span>
                                            <input
                                                type="text"
                                                inputMode="decimal"
                                                value={starToTwdRate}
                                                onChange={(e) => {
                                                    const v = e.target.value;
                                                    if (v === '' || /^\d*\.?\d*$/.test(v)) {
                                                        setStarToTwdRate(v === '' ? '' : v);
                                                    }
                                                }}
                                                onBlur={() => {
                                                    if (starToTwdRate === '' || Number(starToTwdRate) <= 0) {
                                                        setStarToTwdRate(DEFAULT_FAMILY_SETTINGS.star_to_twd_rate);
                                                    } else {
                                                        setStarToTwdRate(parseFloat(String(starToTwdRate)));
                                                    }
                                                }}
                                                className="ui-field !w-20 !px-2 text-sm font-heading text-center"
                                                min="0.01"
                                                step="0.01"
                                            />
                                            <span className="font-heading text-sm">TWD</span>
                                        </div>
                                    </div>
                                )}
                            </div>
                        </div>
                    </SettingsSection>

                    <SettingsSection
                        id="stars"
                        icon={<div className="bg-yellow-100 p-1 rounded text-yellow-600"><Coins size={20} /></div>}
                        title="星幣管理"
                        summary={starsSummary}
                        open={sections.isOpen('stars')}
                        onToggle={() => sections.toggle('stars')}
                        dirty={false}
                    >
                        <div className="space-y-3">
                            <p className="text-sm text-gray-600 mb-2">
                                您可以直接調整孩子的星幣數量 (獎勵或懲罰)。
                            </p>
                            {children?.map(child => (
                                <ChildStarRow
                                    key={child.id}
                                    child={child}
                                    onAdjust={handleOpenAdjust}
                                />
                            ))}
                        </div>
                    </SettingsSection>

                    <SettingsSection
                        id="bank"
                        icon={<div className="bg-sky-100 p-1 rounded text-sky-600">🏦</div>}
                        title="星幣銀行"
                        summary={bankSummary}
                        open={sections.isOpen('bank')}
                        onToggle={() => sections.toggle('bank')}
                        dirty={dirty.bank}
                    >
                        <p className="text-sm text-gray-600 mb-4">
                            設定孩子在「銀行」看到的利率與定存規則。
                        </p>

                        <div className="space-y-6">
                            <div className="bg-sky-50 border-2 border-sky-200 p-4 rounded-lg">
                                <div className="flex items-center gap-2 mb-3">
                                    <span className="text-lg">🏦</span>
                                    <span className="font-heading text-sm text-sky-800">銀行利率與規則</span>
                                </div>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                    <div className="bg-white border border-sky-100 rounded-xl p-3">
                                        <label className="block text-sm text-gray-600 mb-2">活存日利率</label>
                                        <input
                                            aria-label="活存日利率"
                                            type="text"
                                            inputMode="decimal"
                                            value={demandDailyRate}
                                            onChange={(e) => handleDecimalInput(e.target.value, setDemandDailyRate)}
                                            onBlur={() => setDemandDailyRate(normalizeDecimalInput(demandDailyRate, DEFAULT_FAMILY_BANK_SETTINGS.demand_daily_rate, { min: 0 }))}
                                            className="ui-field text-sm font-heading"
                                        />
                                        <p className="text-xs text-gray-500 mt-2">目前約 {(normalizeDecimalInput(demandDailyRate, DEFAULT_FAMILY_BANK_SETTINGS.demand_daily_rate, { min: 0 }) * 100).toFixed(2)}%</p>
                                    </div>
                                    <div className="bg-white border border-sky-100 rounded-xl p-3">
                                        <label className="block text-sm text-gray-600 mb-2">定存日利率</label>
                                        <input
                                            aria-label="定存日利率"
                                            type="text"
                                            inputMode="decimal"
                                            value={timeDepositDailyRate}
                                            onChange={(e) => handleDecimalInput(e.target.value, setTimeDepositDailyRate)}
                                            onBlur={() => setTimeDepositDailyRate(normalizeDecimalInput(timeDepositDailyRate, DEFAULT_FAMILY_BANK_SETTINGS.time_deposit_daily_rate, { min: 0 }))}
                                            className="ui-field text-sm font-heading"
                                        />
                                        <p className="text-xs text-gray-500 mt-2">目前約 {(normalizeDecimalInput(timeDepositDailyRate, DEFAULT_FAMILY_BANK_SETTINGS.time_deposit_daily_rate, { min: 0 }) * 100).toFixed(2)}%</p>
                                    </div>
                                    <div className="bg-white border border-sky-100 rounded-xl p-3">
                                        <label className="block text-sm text-gray-600 mb-2">最短定存天數</label>
                                        <input
                                            aria-label="最短定存天數"
                                            type="text"
                                            inputMode="numeric"
                                            value={minTimeDepositDays}
                                            onChange={(e) => setMinTimeDepositDays(e.target.value.replace(/[^0-9]/g, ''))}
                                            onBlur={() => setMinTimeDepositDays(normalizeIntegerInput(minTimeDepositDays, DEFAULT_FAMILY_BANK_SETTINGS.min_time_deposit_days))}
                                            className="ui-field text-sm font-heading"
                                        />
                                        <p className="text-xs text-gray-500 mt-2">孩子建立定存時至少要鎖定這麼多天</p>
                                    </div>
                                    <div className="bg-white border border-sky-100 rounded-xl p-3">
                                        <label className="block text-sm text-gray-600 mb-2">提前解約違約金比例</label>
                                        <input
                                            aria-label="提前解約違約金比例"
                                            type="text"
                                            inputMode="decimal"
                                            value={earlyWithdrawPenaltyRate}
                                            onChange={(e) => handleDecimalInput(e.target.value, setEarlyWithdrawPenaltyRate)}
                                            onBlur={() => setEarlyWithdrawPenaltyRate(normalizeDecimalInput(earlyWithdrawPenaltyRate, DEFAULT_FAMILY_BANK_SETTINGS.early_withdraw_penalty_rate, { min: 0, max: 1 }))}
                                            className="ui-field text-sm font-heading"
                                        />
                                        <p className="text-xs text-gray-500 mt-2">目前約 {(normalizeDecimalInput(earlyWithdrawPenaltyRate, DEFAULT_FAMILY_BANK_SETTINGS.early_withdraw_penalty_rate, { min: 0, max: 1 }) * 100).toFixed(2)}%</p>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </SettingsSection>

                    <SettingsSection
                        id="games"
                        icon={<div className="bg-green-100 p-1 rounded text-green-600"><Gamepad2 size={20} /></div>}
                        title="遊戲與學習"
                        summary={gamesSummary}
                        open={sections.isOpen('games')}
                        onToggle={() => sections.toggle('games')}
                        dirty={dirty.games}
                    >
                        <p className="text-sm text-gray-600 mb-4">
                            控制孩子可以玩的遊戲和使用的學習功能。
                        </p>

                        <div className="space-y-6">
                            {/* Fun Games Section */}
                            <div className="bg-orange-50 border-2 border-orange-200 p-4 rounded-lg">
                                <div className="flex items-center gap-2 mb-3">
                                    <Gamepad2 size={18} className="text-orange-600" />
                                    <span className="font-heading text-sm text-orange-800">獎勵遊戲</span>
                                </div>
                                <ToggleSwitch
                                    enabled={funGamesEnabled}
                                    onChange={setFunGamesEnabled}
                                    label="🎮 開啟獎勵遊戲區"
                                    description="關閉後，孩子將看不到獎勵時間區塊"
                                />
                                <div className="mt-4 bg-white border-2 border-orange-100 rounded-xl p-3 space-y-3">
                                    <ToggleSwitch
                                        enabled={gameLimitOn}
                                        onChange={setGameLimitOn}
                                        label="⏳ 每天遊戲時間上限"
                                        description="獎勵遊戲和怪獸塔加起來算，學習類的不算；每天（台灣時間）重新計算，每個孩子分開算"
                                    />
                                    {gameLimitOn && (
                                        <label className="flex items-center gap-2 text-sm text-gray-700">
                                            每天最多玩
                                            <input
                                                type="number"
                                                inputMode="numeric"
                                                min={1}
                                                max={600}
                                                step={1}
                                                value={gameLimitMinutes}
                                                onChange={(e) => setGameLimitMinutes(e.target.value)}
                                                onBlur={() => setGameLimitMinutes(Math.min(600, normalizeIntegerInput(gameLimitMinutes, DEFAULT_DAILY_GAME_MINUTES)))}
                                                aria-label="每天遊戲時間上限（分鐘）"
                                                className="w-24 px-3 py-2 border-2 border-gray-300 rounded-lg font-heading text-center focus:border-orange-400 focus:outline-none"
                                            />
                                            分鐘
                                        </label>
                                    )}
                                    <ToggleSwitch
                                        enabled={starCapOn}
                                        onChange={setStarCapOn}
                                        label="⭐ 每天從遊戲得到的星幣上限"
                                        description="獎勵遊戲、學習練習、怪獸塔的獎勵加起來算，完成任務和銀行不算；由伺服器檢查，孩子改不了"
                                    />
                                    {starCapOn && (
                                        <label className="flex items-center gap-2 text-sm text-gray-700">
                                            每天最多
                                            <input
                                                type="number"
                                                inputMode="numeric"
                                                min={0}
                                                max={5000}
                                                step={10}
                                                value={starCap}
                                                onChange={(e) => setStarCap(e.target.value)}
                                                onBlur={() => setStarCap(Math.min(5000, normalizeIntegerInput(starCap, DEFAULT_DAILY_STAR_CAP, 0)))}
                                                aria-label="每天從遊戲得到的星幣上限"
                                                className="w-24 px-3 py-2 border-2 border-gray-300 rounded-lg font-heading text-center focus:border-orange-400 focus:outline-none"
                                            />
                                            星幣
                                        </label>
                                    )}
                                </div>
                                {funGamesEnabled && (
                                    <div className="mt-4 grid grid-cols-2 gap-2">
                                        {FUN_GAMES.map(game => (
                                            <GameToggleRow
                                                key={game.id}
                                                game={game}
                                                isEnabled={!disabledGames.includes(game.id)}
                                                isDisabled={!funGamesEnabled}
                                                onToggle={(gameId, enabled) => {
                                                    if (enabled) {
                                                        setDisabledGames(prev => prev.filter(id => id !== gameId));
                                                    } else {
                                                        setDisabledGames(prev => [...prev, gameId]);
                                                    }
                                                }}
                                            />
                                        ))}
                                    </div>
                                )}
                            </div>

                            {/* Learning Area Section */}
                            <div className="bg-blue-50 border-2 border-blue-200 p-4 rounded-lg">
                                <div className="flex items-center gap-2 mb-3">
                                    <BookOpen size={18} className="text-blue-600" />
                                    <span className="font-heading text-sm text-blue-800">學習書桌</span>
                                </div>
                                <ToggleSwitch
                                    enabled={learningAreaEnabled}
                                    onChange={setLearningAreaEnabled}
                                    label="📚 開啟學習書桌"
                                    description="關閉後，孩子將看不到學習區塊"
                                />
                                {learningAreaEnabled && (
                                    <div className="mt-4 grid grid-cols-2 gap-2">
                                        {manageableLearningItems.map(item => {
                                            const disabledKey = item.legacyDisabledKey ?? item.id;

                                            return (
                                                <GameToggleRow
                                                    key={item.id}
                                                    game={item}
                                                    toggleKey={disabledKey}
                                                    isEnabled={!disabledGames.includes(disabledKey)}
                                                    isDisabled={!learningAreaEnabled}
                                                    onToggle={(gameId, enabled) => {
                                                        if (enabled) {
                                                            setDisabledGames(prev => prev.filter(id => id !== gameId));
                                                        } else {
                                                            setDisabledGames(prev => [...prev, gameId]);
                                                        }
                                                    }}
                                                    onSettings={item.id === 'sentence' ? () => setShowSentenceSettings(true) : undefined}
                                                />
                                            );
                                        })}
                                    </div>
                                )}
                            </div>
                        </div>
                    </SettingsSection>

                    <SettingsSection
                        id="monsterShop"
                        icon={<div className="bg-purple-100 p-1 rounded text-purple-600">🛍️</div>}
                        title="怪獸商店"
                        summary={monsterSummary}
                        open={sections.isOpen('monsterShop')}
                        onToggle={() => sections.toggle('monsterShop')}
                        dirty={dirty.monsterShop}
                    >
                        <p className="text-sm text-gray-600 mb-4">
                            開啟上架並設定價格後，孩子頁面才會看到該怪獸並可購買。
                        </p>

                        {user?.family_id ? (
                            <ParentMonsterShopManager shop={monsterShop} />
                        ) : (
                            <div className="bg-yellow-50 border-2 border-yellow-200 rounded-xl p-3 text-sm text-yellow-700">
                                找不到家庭資訊（family_id），暫時無法設定商店。請重新登入家長帳號後再試。
                            </div>
                        )}
                    </SettingsSection>

                    <SettingsSection
                        id="cosmetics"
                        icon={<div className="bg-pink-100 p-1 rounded text-pink-600">🎀</div>}
                        title="裝扮小舖"
                        summary={cosmeticsSummary}
                        open={sections.isOpen('cosmetics')}
                        onToggle={() => sections.toggle('cosmetics')}
                        dirty={dirty.cosmetics}
                    >
                        <p className="text-sm text-gray-600 mb-4">
                            孩子可以用星幣買頭像裝扮和房間家具。魔王寶物不受這裡影響，打倒魔王就拿得到。
                        </p>
                        <div className="bg-pink-50 border-2 border-pink-200 p-4 rounded-lg space-y-4">
                            <ToggleSwitch
                                enabled={cosmeticsShopEnabled}
                                onChange={setCosmeticsShopEnabled}
                                label="🛍️ 開放裝扮小舖"
                                description="關閉後孩子還是看得到商品，但不能買"
                            />
                            {cosmeticsShopEnabled && (
                                <>
                                    <ToggleSwitch
                                        enabled={cosmeticsLimitOn}
                                        onChange={setCosmeticsLimitOn}
                                        label="📅 每週花費上限"
                                        description="每週一（台灣時間）重新計算，每個孩子分開算"
                                    />
                                    {cosmeticsLimitOn && (
                                        <label className="flex items-center gap-2 text-sm text-gray-700">
                                            每週最多花
                                            <input
                                                type="number"
                                                inputMode="numeric"
                                                min={1}
                                                step={1}
                                                value={cosmeticsLimit}
                                                onChange={(e) => setCosmeticsLimit(e.target.value)}
                                                onBlur={() => setCosmeticsLimit(normalizeIntegerInput(cosmeticsLimit, DEFAULT_COSMETICS_WEEKLY_LIMIT))}
                                                aria-label="每週裝扮花費上限（星幣）"
                                                className="w-24 px-3 py-2 border-2 border-gray-300 rounded-lg font-heading text-center focus:border-pink-400 focus:outline-none"
                                            />
                                            星幣
                                        </label>
                                    )}
                                </>
                            )}
                        </div>
                    </SettingsSection>

                    {/* 儲存列：有還沒存的變更時固定在畫面下方 */}
                    <div
                        className={`flex flex-wrap items-center gap-3 py-4 ${
                            isDirty
                                ? 'sticky bottom-0 z-20 -mx-6 px-6 mt-2 bg-amber-50/95 backdrop-blur border-t-2 border-amber-300 rounded-b-card shadow-[0_-6px_16px_rgba(0,0,0,0.06)]'
                                : ''
                        }`}
                    >
                        {message.text ? (
                            <p
                                role="status"
                                className={`text-sm font-bold ${message.type === 'success' ? 'text-green-700' : 'text-red-700'}`}
                            >
                                {message.type === 'success' ? '✅ ' : '❌ '}
                                {message.text}
                            </p>
                        ) : isDirty ? (
                            <p className="text-sm font-heading font-bold text-amber-800">有未儲存的變更</p>
                        ) : null}
                        <div className="flex gap-2 ml-auto">
                            {isDirty && (
                                <button
                                    type="button"
                                    onClick={handleDiscard}
                                    disabled={loading}
                                    className="clay-btn-secondary py-3 px-4 text-sm cursor-pointer disabled:opacity-60"
                                >
                                    取消變更
                                </button>
                            )}
                            <button type="submit" disabled={loading} className="clay-btn py-3 px-6 flex items-center gap-2 disabled:opacity-60">
                                <Save size={16} />
                                <span>{loading ? '儲存中...' : '儲存設定'}</span>
                            </button>
                        </div>
                    </div>
                </form>
            </div>

            {/* 疑難排解：原本放在孩子儀表板上的「清除快取」與家庭登出，搬到這裡 */}
            <div className="clay-card px-6 py-2 mt-6 rounded-card">
                <SettingsSection
                    id="troubleshoot"
                    icon={<Wrench size={20} />}
                    title="疑難排解"
                    summary="清除這台裝置的資料、登出、重置遊戲進度"
                    open={sections.isOpen('troubleshoot')}
                    onToggle={() => sections.toggle('troubleshoot')}
                >
                <p className="text-sm text-gray-600 mb-4">
                    畫面怪怪的、資料沒更新時再使用。清除資料與登出只影響這台裝置；重置遊戲進度會同步到所有裝置。
                </p>
                <div className="grid gap-3 sm:grid-cols-2">
                    <div className="p-4 rounded-2xl border-2 border-orange-200 bg-orange-50">
                        <p className="font-bold text-orange-800 flex items-center gap-2"><Trash2 size={16} />清除這台裝置的資料</p>
                        <p className="text-xs text-orange-700 mt-1 mb-3">
                            會清掉快取、登入狀態，以及小遊戲只存在這台裝置上的進度（怪獸單字闖關已同步到雲端，不受影響），無法復原；清除後需要重新登入。
                        </p>
                        {confirmClear ? (
                            <div className="flex gap-2">
                                <button type="button" onClick={() => setConfirmClear(false)} className="flex-1 clay-btn-secondary py-2 text-sm cursor-pointer">取消</button>
                                <button type="button" onClick={() => void clearDeviceData()} className="flex-1 py-2 text-sm rounded-xl bg-orange-500 text-white font-bold cursor-pointer">確定清除</button>
                            </div>
                        ) : (
                            <button type="button" onClick={() => setConfirmClear(true)} className="w-full py-2 text-sm rounded-xl border-2 border-orange-300 bg-white text-orange-700 font-bold cursor-pointer">清除資料…</button>
                        )}
                    </div>
                    <div className="p-4 rounded-2xl border-2 border-red-200 bg-red-50">
                        <p className="font-bold text-red-700 flex items-center gap-2"><LogOut size={16} />登出家庭帳號</p>
                        <p className="text-xs text-red-600 mt-1 mb-3">登出後，下次要用家長的 Email 和密碼重新登入。</p>
                        <button type="button" onClick={() => void logout()} className="w-full py-2 text-sm rounded-xl border-2 border-red-300 bg-white text-red-700 font-bold cursor-pointer">登出家庭帳號</button>
                    </div>
                </div>
                <ResetGameProgress kids={children} />
                </SettingsSection>
                <SettingsSection
                    id="privacy"
                    icon={<ShieldCheck size={20} />}
                    title="資料與帳號"
                    summary="下載我家的資料、刪除整個家庭帳號"
                    open={sections.isOpen('privacy')}
                    onToggle={() => sections.toggle('privacy')}
                >
                    <AccountDataPanel familyName={savedFamilyName ?? familyName} onDeleted={handleFamilyDeleted} />
                </SettingsSection>
            </div>
            <LegalLinks className="mt-4" />

            {/* Adjustment Dialog */}
            <ClayDialog
                isOpen={!!adjustChild}
                onClose={() => setAdjustChild(null)}
                title="調整星幣"
                footer={
                    <div className="flex gap-3 justify-end">
                        <button onClick={() => setAdjustChild(null)} className="flex-1 py-3 px-4 rounded-2xl bg-gray-100 text-gray-600 border-2 border-gray-300 font-heading font-bold hover:bg-gray-200 transition-colors">
                            <div className="flex items-center justify-center gap-2">
                                <X size={16} />
                                <span>取消</span>
                            </div>
                        </button>
                        <button onClick={handleAdjustSubmit} disabled={adjustStarsMutation.isPending} className="flex-1 py-3 px-4 rounded-2xl bg-indigo-500 text-white border-b-4 border-indigo-700 font-heading font-bold hover:brightness-110 active:scale-95 transition-all disabled:opacity-60">
                            <div className="flex items-center justify-center gap-2">
                                <Save size={16} />
                                <span>{adjustStarsMutation.isPending ? '處理中...' : '確認調整'}</span>
                            </div>
                        </button>
                    </div>
                }
            >
                <form onSubmit={handleAdjustSubmit} className="space-y-4">
                    <div className="text-center mb-4">
                        <div className="text-4xl mb-2 flex justify-center"><ProfileAvatar profile={adjustChild} className="w-14 h-14" /></div>
                        <p className="font-heading">
                            正在調整 <span className="text-blue-600">{adjustChild?.name}</span> 的錢包
                        </p>
                    </div>

                    <div className="flex gap-2 justify-center">
                        <button
                            type="button"
                            onClick={() => setAdjustType('add')}
                            className={`flex-1 py-3 border-2 border-line rounded-lg font-heading transition-colors flex flex-col items-center gap-1 ${adjustType === 'add' ? 'bg-yellow-400' : 'bg-gray-100 hover:bg-gray-200'
                                }`}
                        >
                            <Plus size={24} />
                            增加
                        </button>
                        <button
                            type="button"
                            onClick={() => setAdjustType('remove')}
                            className={`flex-1 py-3 border-2 border-line rounded-lg font-heading transition-colors flex flex-col items-center gap-1 ${adjustType === 'remove' ? 'bg-red-400 text-white' : 'bg-gray-100 hover:bg-gray-200'
                                }`}
                        >
                            <Minus size={24} />
                            刪除
                        </button>
                    </div>

                    <div>
                        <label className="block font-heading text-xs mb-2">
                            數量
                        </label>
                        <input
                            type="text"
                            inputMode="numeric"
                            pattern="[0-9]*"
                            value={adjustAmount}
                            onChange={(e) => {
                                const v = e.target.value;
                                if (v === '' || /^\d+$/.test(v)) {
                                    setAdjustAmount(v === '' ? '' : parseInt(v, 10));
                                }
                            }}
                            onBlur={() => {
                                if (adjustAmount === '' || Number(adjustAmount) <= 0) {
                                    setAdjustAmount(1);
                                }
                            }}
                            className="ui-field text-center font-heading text-xl"
                            min="1"
                        />
                    </div>

                    <div>
                        <label className="block font-heading text-xs mb-2">
                            原因 (選填)
                        </label>
                        <input
                            type="text"
                            value={adjustReason}
                            onChange={(e) => setAdjustReason(e.target.value)}
                            className="ui-field text-sm"
                            placeholder={adjustType === 'add' ? "例如：幫忙做家事" : "例如：沒收玩具"}
                        />
                    </div>
                </form>
            </ClayDialog>

            {/* Sentence Settings Dialog */}
            {user?.family_id && (
                <SentenceSettingsDialog
                    isOpen={showSentenceSettings}
                    onClose={() => setShowSentenceSettings(false)}
                    familyId={user.family_id}
                    userId={user.id}
                />
            )}
        </div>
    );
};
