import React, { useState, useEffect } from 'react';
import { Save, Lock, Home, Coins, Plus, Minus, X, MessageCircle, ArrowRightLeft, Gamepad2, BookOpen, Wrench, LogOut, Trash2 } from 'lucide-react';
import { ToggleSwitch } from '../components/ToggleSwitch';
import { useUser } from '../contexts/UserContext';
import { supabase } from '../lib/supabase';
import { clearDeviceData } from '../lib/clearDeviceData';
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
import type { LearningItem } from '../features/learning/types/learning';
import { LEARNING_ITEMS } from '../features/learning/config/learningItems';
import { getManageableLearningItems } from '../features/learning/utils/learningFilters';
import { ProfileAvatar } from '../features/avatar/ProfileAvatar';

/** 打開「每週花費上限」時預設的星幣數（大約兩件裝扮） */
const DEFAULT_COSMETICS_WEEKLY_LIMIT = 100;
/** 打開「每天遊戲時間上限」時預設的分鐘數 */
const DEFAULT_DAILY_GAME_MINUTES = 20;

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
    const { user, setUser, logout } = useUser();
    // 疑難排解：清除這台裝置的資料前，先在畫面上確認一次
    const [confirmClear, setConfirmClear] = useState(false);
    const [familyName, setFamilyName] = useState('');
    const [userName, setUserName] = useState('');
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

            if (family) setFamilyName(family.name);

            // Get current PIN and Name (from user profile)
            if (user.pin_code) setPin(user.pin_code);
            if (user.name) setUserName(user.name);
        };

        fetchData();
    }, [user]);

    // Sync family settings to local state
    useEffect(() => {
        if (familySettings) {
            setParentMessageEnabled(familySettings.parent_message_enabled);
            setParentMessage(familySettings.parent_message);
            setExchangeRateEnabled(familySettings.exchange_rate_enabled);
            setStarToTwdRate(familySettings.star_to_twd_rate);
            // Game permissions
            setFunGamesEnabled(familySettings.fun_games_enabled ?? true);
            setLearningAreaEnabled(familySettings.learning_area_enabled ?? true);
            setDisabledGames(familySettings.disabled_games ?? []);
            setCosmeticsShopEnabled(familySettings.cosmetics_shop_enabled ?? true);
            const minutes = familySettings.daily_game_minutes;
            setGameLimitOn(typeof minutes === 'number' && minutes > 0);
            if (typeof minutes === 'number' && minutes > 0) setGameLimitMinutes(minutes);
            const limit = familySettings.cosmetics_weekly_limit;
            setCosmeticsLimitOn(typeof limit === 'number' && limit > 0);
            if (typeof limit === 'number' && limit > 0) setCosmeticsLimit(limit);
        }
    }, [familySettings]);

    useEffect(() => {
        if (familyBankSettings) {
            setDemandDailyRate(familyBankSettings.demand_daily_rate);
            setTimeDepositDailyRate(familyBankSettings.time_deposit_daily_rate);
            setMinTimeDepositDays(familyBankSettings.min_time_deposit_days);
            setEarlyWithdrawPenaltyRate(familyBankSettings.early_withdraw_penalty_rate);
        }
    }, [familyBankSettings]);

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

    const handleUpdateProfile = async (e: React.FormEvent) => {
        e.preventDefault();
        const trimmedPin = pin.trim();
        if (!/^\d{4}$/.test(trimmedPin) || trimmedPin === '0000') {
            setMessage({ text: 'PIN 碼要是 4 位數字，而且不能是 0000。', type: 'error' });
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
            }

            // Update Profile (PIN and Name)
            const { data: updatedUser, error: profileError } = await supabase
                .from('profiles')
                .update({
                    pin_code: pin.trim(),
                    name: userName.trim()
                })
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
            ]);

            setMessage({ text: '設定已更新！', type: 'success' });
        } catch (error) {
            console.error('Update failed:', error);
            const raw = error instanceof Error ? error.message : typeof error === 'object' && error && 'message' in error ? String((error as { message: unknown }).message) : '';
            const msg = raw.includes('cosmetics_')
                ? '裝扮小舖的設定還不能存：請先在 Supabase SQL Editor 再執行一次 supabase/add_cosmetics_shop.sql。'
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
            </div>

            <div className="clay-card animate-bounce-in p-6 rounded-card">
                <form onSubmit={handleUpdateProfile} className="space-y-6">
                    {/* User Name Section */}
                    <div className="border-b-2 border-dashed border-gray-300 pb-6">
                        <h3 className="font-heading text-lg mb-4 flex items-center gap-2">
                            <div className="bg-blue-100 p-1 rounded">👤</div>
                            家長暱稱
                        </h3>
                        <div>
                            <label className="block text-sm text-gray-600 mb-2">
                                顯示在右上角的稱呼
                            </label>
                            <input
                                type="text"
                                value={userName}
                                onChange={(e) => setUserName(e.target.value)}
                                className="ui-field text-sm"
                                placeholder="例如：超級媽媽"
                                required
                            />
                        </div>
                    </div>

                    {/* Family Name Section */}
                    <div className="border-b-2 border-dashed border-gray-300 pb-6">
                        <h3 className="font-heading text-lg mb-4 flex items-center gap-2">
                            <Home size={20} />
                            家庭名稱
                        </h3>
                        <div>
                            <label className="block text-sm text-gray-600 mb-2">
                                為您的冒險公會取個響亮的名字
                            </label>
                            <input
                                type="text"
                                value={familyName}
                                onChange={(e) => setFamilyName(e.target.value)}
                                className="ui-field text-sm"
                                placeholder="例如：陳家大冒險"
                                required
                            />
                        </div>
                    </div>

                    {/* Parent Message & Exchange Rate Section */}
                    <div className="border-b-2 border-dashed border-gray-300 pb-6">
                        <h3 className="font-heading text-lg mb-4 flex items-center gap-2">
                            <div className="bg-purple-100 p-1 rounded text-purple-600">
                                <MessageCircle size={20} />
                            </div>
                            訊息與匯率設定
                        </h3>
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
                    </div>

                    {/* Star Management Section */}
                    <div className="border-b-2 border-dashed border-gray-300 pb-6">
                        <h3 className="font-heading text-lg mb-4 flex items-center gap-2">
                            <div className="bg-yellow-100 p-1 rounded text-yellow-600">
                                <Coins size={20} />
                            </div>
                            星幣管理
                        </h3>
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
                    </div>

                    <div className="border-b-2 border-dashed border-gray-300 pb-6">
                        <h3 className="font-heading text-lg mb-4 flex items-center gap-2">
                            <div className="bg-sky-100 p-1 rounded text-sky-600">🏦</div>
                            星幣銀行設定
                        </h3>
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
                    </div>

                    {/* Game & Learning Management Section */}
                    <div className="border-b-2 border-dashed border-gray-300 pb-6">
                        <h3 className="font-heading text-lg mb-4 flex items-center gap-2">
                            <div className="bg-green-100 p-1 rounded text-green-600">
                                <Gamepad2 size={20} />
                            </div>
                            遊戲與學習管理
                        </h3>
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
                    </div>

                    {/* Monster Shop Section */}
                    <div className="border-b-2 border-dashed border-gray-300 pb-6">
                        <h3 className="font-heading text-lg mb-4 flex items-center gap-2">
                            <div className="bg-purple-100 p-1 rounded text-purple-600">🛍️</div>
                            怪獸商店管理
                        </h3>
                        <p className="text-sm text-gray-600 mb-4">
                            開啟上架並設定價格後，孩子頁面才會看到該怪獸並可購買。
                        </p>

                        {user?.family_id ? (
                            <ParentMonsterShopManager familyId={user.family_id} />
                        ) : (
                            <div className="bg-yellow-50 border-2 border-yellow-200 rounded-xl p-3 text-sm text-yellow-700">
                                找不到家庭資訊（family_id），暫時無法設定商店。請重新登入家長帳號後再試。
                            </div>
                        )}
                    </div>

                    {/* Cosmetics Shop Section */}
                    <div className="border-b-2 border-dashed border-gray-300 pb-6">
                        <h3 className="font-heading text-lg mb-4 flex items-center gap-2">
                            <div className="bg-pink-100 p-1 rounded text-pink-600">🎀</div>
                            裝扮小舖管理
                        </h3>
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
                    </div>

                    {/* PIN Section */}
                    <div>
                        <h3 className="font-heading text-lg mb-4 flex items-center gap-2">
                            <Lock size={20} />
                            PIN 碼設定
                        </h3>
                        <div>
                            <label className="block text-sm text-gray-600 mb-2">
                                4位數 PIN 碼 (登入家長模式時使用)
                            </label>
                            <input
                                type="tel"
                                maxLength={4}
                                value={pin}
                                onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
                                className="ui-field text-sm tracking-widest text-lg font-heading"
                                placeholder="● ● ● ●"
                            />
                            <p className="text-xs text-gray-500 mt-1">
                                請設定孩子猜不到的 4 位數字，不能使用 0000。
                            </p>
                        </div>
                    </div>

                    {/* Feedback Message */}
                    {message.text && (
                        <div className={`p-3 rounded text-sm font-bold text-center ${message.type === 'success' ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'
                            }`}>
                            {message.type === 'success' ? '✅ ' : '❌ '}
                            {message.text}
                        </div>
                    )}

                    {/* Submit Button */}
                    <div className="flex justify-end pt-4">
                        <button type="submit" disabled={loading} className="clay-btn py-3 px-6 flex items-center gap-2 disabled:opacity-60">
                            <Save size={16} />
                            <span>{loading ? '儲存中...' : '儲存設定'}</span>
                        </button>
                    </div>
                </form>
            </div>

            {/* 疑難排解：原本放在孩子儀表板上的「清除快取」與家庭登出，搬到這裡 */}
            <div className="clay-card p-6 mt-6 rounded-card">
                <h3 className="font-heading text-lg mb-2 flex items-center gap-2">
                    <Wrench size={20} />
                    疑難排解
                </h3>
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
            </div>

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
