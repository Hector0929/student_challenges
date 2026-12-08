import React, { useContext, useState, useEffect } from 'react';
import type { Profile } from '../types/database';
import { supabase } from '../lib/supabase';
import type { Session } from '@supabase/supabase-js';
import { UserContext } from './UserContextDefinition';
import { setMonitoringRole } from '../lib/monitoring';
import { fetchParentPinStatus, lockParentMode, pinFailureMessage, setParentPin, verifyParentPin } from '../lib/pin';
import { fetchChildUnlockStatus, lockChildSession } from '../lib/childPin';
import { setVisiting as setVisitFlag } from '../lib/visitMode';

/** 這個分頁目前選的小孩；分頁關掉就消失，所以重新打開網站會回到使用者清單 */
const CHILD_TAB_KEY = 'questmon-child-tab';
/** 這個分頁是在「參觀」這個小孩（只能看不能動） */
const VISIT_TAB_KEY = 'questmon-child-visit';
/** 孩子畫面開著時，多久跟伺服器確認一次密碼解鎖還在（順便延長） */
const CHILD_HEARTBEAT_MS = 5 * 60 * 1000;
/** 這個分頁輸入過家長 PIN；分頁關掉就消失，重新打開要再輸入（伺服器那邊也要還在解鎖期限內） */
const PARENT_TAB_KEY = 'parent-auth';
/** 家長模式開著時，多久跟伺服器確認一次（順便延長解鎖） */
const PARENT_HEARTBEAT_MS = 5 * 60 * 1000;

export const UserProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const [session, setSession] = useState<Session | null>(null);
    const [user, setUserState] = useState<Profile | null>(null);
    const [familyName, setFamilyName] = useState<string | null>(null);
    const [familyStatus, setFamilyStatus] = useState<'unknown' | 'ready' | 'missing'>('unknown');
    const [loading, setLoading] = useState(true);
    /** 家長還沒設定 PIN（新家庭）：進家長模式後先強制設定 */
    const [parentNeedsPinSetup, setParentNeedsPinSetup] = useState(false);
    /** 正在參觀別的孩子的家：只能看不能動 */
    const [visiting, setVisitingState] = useState(false);
    const setVisiting = (value: boolean) => {
        setVisitFlag(value);
        setVisitingState(value);
    };

    // 1. Initialize Supabase Auth Listener
    useEffect(() => {
        // Get initial session
        supabase.auth.getSession().then(({ data: { session } }) => {
            setSession(session);
            setLoading(false);
        });

        // Listen for changes
        const {
            data: { subscription },
        } = supabase.auth.onAuthStateChange((_event, session) => {
            setSession(session);
            if (!session) {
                setUserState(null); // Clear profile if logged out
                setFamilyName(null);
                setFamilyStatus('unknown');
                localStorage.removeItem('questmon-current-profile-id');
            }
        });

        return () => subscription.unsubscribe();
    }, []);

    // 1.5 查登入的家長有沒有家庭：有就拿家庭名稱；沒有（Google 第一次登入）就要先設定家庭
    const sessionUserId = session?.user?.id;
    useEffect(() => {
        if (!sessionUserId || familyName) return;
        let cancelled = false;
        (async () => {
            try {
                const { data: profile, error } = await supabase
                    .from('profiles')
                    .select('family_id')
                    .eq('id', sessionUserId)
                    .maybeSingle();
                if (error) throw error;
                if (cancelled) return;
                if (!profile?.family_id) {
                    setFamilyStatus('missing');
                    return;
                }
                const { data: family } = await supabase
                    .from('families')
                    .select('name')
                    .eq('id', profile.family_id)
                    .maybeSingle();
                if (cancelled) return;
                if (family) setFamilyName(family.name);
                setFamilyStatus('ready');
            } catch (error) {
                // 查不到（例如網路問題）就照原本的流程走，不要卡在設定家庭的畫面
                console.error('Error fetching family name:', error);
                if (!cancelled) setFamilyStatus('ready');
            }
        })();
        return () => {
            cancelled = true;
        };
    }, [sessionUserId, familyName]);

    const markFamilyCreated = (name: string) => {
        setFamilyName(name);
        setFamilyStatus('ready');
    };

    // 2. Restore active profile from localStorage if session exists
    useEffect(() => {
        const restoreProfile = async () => {
            if (!session) return;

            const savedProfileId = localStorage.getItem('questmon-current-profile-id');
            if (savedProfileId) {
                try {
                    const { data, error } = await supabase
                        .from('profiles')
                        .select('*')
                        .eq('id', savedProfileId)
                        .maybeSingle();

                    if (data && !error) {
                        // 小孩：只在同一個分頁重新整理時接回；重新打開網站一律先看使用者清單
                        if (data.role === 'child' && sessionStorage.getItem(CHILD_TAB_KEY) !== data.id) {
                            localStorage.removeItem('questmon-current-profile-id');
                            setUserState(null);
                            return;
                        }

                        if (data.role === 'child') {
                            const visit = sessionStorage.getItem(VISIT_TAB_KEY) === data.id;
                            // 有密碼的孩子：這台裝置的解鎖已經失效（逾時、別人換過人）就回到使用者清單
                            if (!visit) {
                                const status = await fetchChildUnlockStatus(data.id).catch(() => null);
                                if (status && !status.unlocked) {
                                    localStorage.removeItem('questmon-current-profile-id');
                                    sessionStorage.removeItem(CHILD_TAB_KEY);
                                    setUserState(null);
                                    return;
                                }
                            }
                            setVisiting(visit);
                        }

                        // Security Check: If restoring a Parent profile, require active session auth
                        if (data.role === 'parent') {
                            const tabVerified = sessionStorage.getItem(PARENT_TAB_KEY) === 'verified';
                            const status = tabVerified ? await fetchParentPinStatus().catch(() => null) : null;
                            if (!status?.unlocked) {
                                sessionStorage.removeItem(PARENT_TAB_KEY);
                                // Session invalid (e.g. browser closed), force partial logout to Role Selection
                                localStorage.removeItem('questmon-current-profile-id');
                                setUserState(null);
                                return;
                            }
                            setParentNeedsPinSetup(!status.has_pin);
                        }

                        setUserState(data);
                    } else {
                        localStorage.removeItem('questmon-current-profile-id');
                    }
                } catch (e) {
                    console.error('Failed to restore profile', e);
                }
            }
        };

        if (session && !loading && !user) {
            restoreProfile();
        }
    }, [session, loading, user]);

    const setUser = (newUser: Profile | null) => {
        setUserState(newUser);
        if (newUser) {
            localStorage.setItem('questmon-current-profile-id', newUser.id);
        } else {
            localStorage.removeItem('questmon-current-profile-id');
        }
        if (newUser?.role === 'child') sessionStorage.setItem(CHILD_TAB_KEY, newUser.id);
        else sessionStorage.removeItem(CHILD_TAB_KEY);
        if (newUser?.role !== 'child') {
            sessionStorage.removeItem(VISIT_TAB_KEY);
            setVisitFlag(false);
            setVisitingState(false);
        }
    };

    const registerUser = async (userData: Omit<Profile, 'id' | 'created_at' | 'family_id'>) => {
        if (!session) {
            alert('請先登入家庭帳號');
            return;
        }

        try {
            // Fetch family_id from the current parent (who is creating this user)
            // Or simpler: We know the auth user created the family, or we fetch the user's profile to get family_id

            // 1. Get current Admin Profile to find family_id
            const { data: adminProfile } = await supabase
                .from('profiles')
                .select('family_id')
                .eq('id', session.user.id)
                .single();

            if (!adminProfile?.family_id) {
                throw new Error('Family ID not found for current user');
            }

            // 2. Insert new profile
            const { data, error } = await supabase
                .from('profiles')
                .insert({
                    ...userData,
                    family_id: adminProfile.family_id,
                    // If we support avatars, pass them through
                    // student_id is optional
                })
                .select()
                .single();

            if (error) throw error;

            // 3. Set as current user
            if (data) {
                setUser(data);
            }
        } catch (error) {
            console.error('Error registering user:', error);
            alert('註冊失敗，請重試');
        }
    };

    /**
     * 進孩子的畫面。
     * - visit：參觀，只能看不能動。
     * - pinVerified：剛輸對這個孩子的密碼（伺服器已經把這台裝置解鎖給他）。
     * 其他情況先把這台裝置原本解鎖的孩子鎖回去，換人之後不會沿用上一個孩子的解鎖。
     */
    const loginAsChild = async (childId: string, options: { visit?: boolean; pinVerified?: boolean } = {}) => {
        if (!options.pinVerified) await lockChildSession().catch(() => undefined);
        try {
            const { data, error } = await supabase
                .from('profiles')
                .select('*')
                .eq('id', childId)
                .eq('role', 'child')
                .maybeSingle();

            if (error) throw error;
            if (data) {
                const visit = options.visit === true;
                setVisiting(visit);
                if (visit) sessionStorage.setItem(VISIT_TAB_KEY, data.id);
                else sessionStorage.removeItem(VISIT_TAB_KEY);
                setUser(data);
            } else {
                throw new Error('找不到此孩子的資料');
            }
        } catch (error) {
            console.error('登入失敗:', error);
            alert('登入失敗，請重試');
        }
    };

    /**
     * 進家長模式。
     * - 有輸入 PIN：交給伺服器驗證（輸錯 5 次鎖 15 分鐘），對了這台裝置就解鎖。
     * - 沒輸入 PIN：只有「這個分頁剛輸入過、伺服器也還在解鎖期限內」或「還沒設定 PIN」才放行。
     * 失敗會丟出中文訊息，讓畫面顯示。
     */
    const loginAsParent = async (pin?: string) => {
        if (!session) return;

        if (pin !== undefined) {
            const result = await verifyParentPin(pin);
            if (!result.ok) throw new Error(pinFailureMessage(result));
        }
        const status = await fetchParentPinStatus();
        const tabVerified = pin !== undefined || sessionStorage.getItem(PARENT_TAB_KEY) === 'verified';
        if (!status.unlocked || (status.has_pin && !tabVerified)) {
            throw new Error(status.locked_until ? pinFailureMessage({ ok: false, locked_until: status.locked_until }) : '請輸入 PIN 碼');
        }

        const { data, error } = await supabase
            .from('profiles')
            .select('*')
            .eq('id', session.user.id)
            .maybeSingle();
        if (error) throw error;
        if (!data) throw new Error('找不到家長檔案，請重新註冊');

        sessionStorage.setItem(PARENT_TAB_KEY, 'verified');
        setParentNeedsPinSetup(!status.has_pin);
        setUser(data);
    };

    /** 設定或更改家長 PIN（伺服器會檢查目前已解鎖） */
    const changeParentPin = async (pin: string) => {
        await setParentPin(pin);
        sessionStorage.setItem(PARENT_TAB_KEY, 'verified');
        setParentNeedsPinSetup(false);
    };

    const logout = async () => {
        await lockParentMode().catch(() => undefined);
        await lockChildSession().catch(() => undefined);
        sessionStorage.removeItem(PARENT_TAB_KEY);
        await supabase.auth.signOut();
        setUserState(null);
        setSession(null);
        localStorage.removeItem('questmon-current-profile-id');
    };

    const exitProfile = () => {
        if (user?.role === 'child') lockChildSession().catch(() => undefined);
        setUser(null);
    };

    const lockParent = () => {
        sessionStorage.removeItem(PARENT_TAB_KEY);
        setUser(null);
        lockParentMode().catch((err) => console.error('鎖定家長模式失敗:', err));
    };

    // 錯誤報告只記「家長還是孩子在用」，方便判斷是哪一邊的畫面出錯
    const role = user?.role ?? null;
    useEffect(() => {
        setMonitoringRole(role === 'parent' || role === 'child' ? role : null);
    }, [role]);

    // 家長模式開著時定期跟伺服器確認：延長解鎖；已經失效（逾時、在別處被鎖）就回到選角色畫面
    const isParent = user?.role === 'parent';
    useEffect(() => {
        if (!isParent) return;
        let cancelled = false;
        const check = async () => {
            try {
                const status = await fetchParentPinStatus(true);
                if (!cancelled && !status.unlocked) {
                    sessionStorage.removeItem(PARENT_TAB_KEY);
                    setUser(null);
                }
            } catch {
                /* 網路暫時不通就下次再確認 */
            }
        };
        const timer = window.setInterval(check, PARENT_HEARTBEAT_MS);
        const onVisible = () => {
            if (document.visibilityState === 'visible') check();
        };
        document.addEventListener('visibilitychange', onVisible);
        return () => {
            cancelled = true;
            window.clearInterval(timer);
            document.removeEventListener('visibilitychange', onVisible);
        };
    }, [isParent]);

    // 孩子畫面開著時定期跟伺服器確認：延長密碼解鎖；已經失效就回到使用者清單
    const activeChildId = user?.role === 'child' && !visiting ? user.id : null;
    useEffect(() => {
        if (!activeChildId) return;
        let cancelled = false;
        const check = async () => {
            try {
                const status = await fetchChildUnlockStatus(activeChildId, true);
                if (!cancelled && !status.unlocked) setUser(null);
            } catch {
                /* 網路暫時不通、或伺服器還沒更新：下次再確認 */
            }
        };
        const timer = window.setInterval(check, CHILD_HEARTBEAT_MS);
        const onVisible = () => {
            if (document.visibilityState === 'visible') check();
        };
        document.addEventListener('visibilitychange', onVisible);
        return () => {
            cancelled = true;
            window.clearInterval(timer);
            document.removeEventListener('visibilitychange', onVisible);
        };
    }, [activeChildId]);

    return (
        <UserContext.Provider value={{
            session,
            user,
            familyName,
            familyStatus,
            markFamilyCreated,
            loading,
            setUser,
            registerUser,
            loginAsChild,
            visiting,
            loginAsParent,
            parentNeedsPinSetup,
            changeParentPin,
            logout,
            exitProfile,
            lockParent
        }}>
            {children}
        </UserContext.Provider>
    );
};

// eslint-disable-next-line react-refresh/only-export-components
export const useUser = () => {
    const context = useContext(UserContext);
    if (!context) {
        throw new Error('useUser must be used within UserProvider');
    }
    return context;
};
