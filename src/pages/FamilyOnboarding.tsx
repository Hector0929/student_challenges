import React, { useState } from 'react';
import { LEGAL_VERSION, LegalLinks } from '../components/LegalLinks';
import { Home, LogIn, UserPlus, Lock, Mail, ArrowRight, User, KeyRound, CheckCircle2 } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { authErrorMessage } from '../lib/authErrors';
import { detectInAppBrowser, lineExternalBrowserUrl } from '../lib/inAppBrowser';

type Mode = 'login' | 'register' | 'forgot';

const HIGHLIGHTS = [
    { icon: '🎯', text: '家長出任務，孩子完成後回報，家長審核' },
    { icon: '📚', text: '國語、英語、數學、自然、社會五科題庫與小遊戲' },
    { icon: '⭐', text: '完成任務解鎖遊戲時間，星幣還能換零用錢' },
];

export const FamilyOnboarding: React.FC = () => {
    const [mode, setMode] = useState<Mode>('login');
    const [loading, setLoading] = useState(false);
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [familyName, setFamilyName] = useState('');
    const [parentName, setParentName] = useState('');
    const [error, setError] = useState('');
    // 畫面內的成功提示（取代原本的 alert）
    const [notice, setNotice] = useState('');
    // 註冊時要勾選同意服務條款與隱私權政策（以家長／法定代理人身分）
    const [agreed, setAgreed] = useState(false);

    // LINE、Facebook 等 App 內建的瀏覽器不能用 Google 登入
    const [inAppBrowser] = useState(() => detectInAppBrowser());

    const handleGoogle = async () => {
        setError('');
        setNotice('');
        if (inAppBrowser === 'line') {
            window.location.href = lineExternalBrowserUrl(window.location.href);
            return;
        }
        setLoading(true);
        // 成功的話整頁會跳到 Google，登入完再回到這個網站（UserContext 會接手）
        const { error: oauthError } = await supabase.auth.signInWithOAuth({
            provider: 'google',
            options: { redirectTo: window.location.origin },
        });
        if (oauthError) {
            console.error('Google sign-in error:', oauthError);
            setError(authErrorMessage(oauthError));
            setLoading(false);
        }
    };

    const switchMode = (next: Mode) => {
        setMode(next);
        setError('');
        setNotice('');
    };

    const handleLogin = async () => {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
    };

    const handleRegister = async () => {
        if (!agreed) throw new Error('請先閱讀並勾選同意服務條款與隱私權政策');
        const { data, error } = await supabase.auth.signUp({
            email,
            password,
            options: {
                data: {
                    // 伺服器端 trigger 依這兩個欄位建立家長 profile 與家庭
                    name: parentName.trim() || '家長',
                    family_name: familyName,
                    // 留下同意的版本與時間（對應 public/legal/ 的版本）
                    terms_version: LEGAL_VERSION,
                    terms_accepted_at: new Date().toISOString(),
                },
            },
        });
        if (error) throw error;
        if (data.user && !data.session) {
            // 需要 Email 驗證：留在卡片上提示，切回登入
            setMode('login');
            setNotice(`驗證信已寄到 ${email}，請到信箱點驗證連結，再回來登入。`);
        } else if (!data.user) {
            throw new Error('註冊失敗，請重試');
        }
        // 有 session 代表直接登入，UserContext 會接手
    };

    const handleForgot = async () => {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
            redirectTo: window.location.origin,
        });
        if (error) throw error;
        setNotice(`重設密碼的信已寄到 ${email}。點信裡的連結就能設定新密碼。`);
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);
        setError('');
        setNotice('');
        try {
            if (mode === 'login') await handleLogin();
            else if (mode === 'register') await handleRegister();
            else await handleForgot();
        } catch (err) {
            console.error('Auth error:', err);
            setError(authErrorMessage(err));
        } finally {
            setLoading(false);
        }
    };

    const subtitle = mode === 'login' ? '登入家庭帳號' : mode === 'register' ? '建立你的家庭冒險團' : '忘記密碼';
    const submitLabel = mode === 'login' ? '登入' : mode === 'register' ? '建立家庭' : '寄重設密碼信';

    return (
        <div
            className="min-h-screen p-4 sm:p-6 flex items-center justify-center"
            style={{ background: 'linear-gradient(180deg, #B8E0F6 0%, #E8F4FC 100%)' }}
        >
            {/* Floating Cloud Decoration */}
            <div className="fixed inset-0 pointer-events-none overflow-hidden" style={{ zIndex: 0 }}>
                <div className="absolute top-[10%] left-[5%] w-24 h-12 bg-white/60 rounded-full blur-sm"></div>
                <div className="absolute top-[8%] right-[10%] w-32 h-16 bg-white/60 rounded-full blur-sm"></div>
                <div className="absolute bottom-[20%] left-[15%] w-28 h-14 bg-white/40 rounded-full blur-sm"></div>
                <div className="absolute bottom-[25%] right-[20%] w-24 h-12 bg-white/40 rounded-full blur-sm"></div>
            </div>

            {/* 手機：單欄（一行標語 + 登入卡）；平板以上：左邊產品介紹、右邊登入卡 */}
            <div className="relative z-10 w-full max-w-md md:max-w-4xl grid md:grid-cols-[1.1fr_1fr] gap-6 md:gap-10 items-center">
                {/* 產品介紹 */}
                <section className="text-center md:text-left">
                    <div className="flex items-center justify-center md:justify-start gap-3 mb-3 md:mb-5">
                        <img
                            src="/mascot.webp"
                            alt="Daily QuestMon 吉祥物"
                            className="w-16 h-16 md:w-24 md:h-24 drop-shadow-lg"
                        />
                        <h1 className="font-heading text-2xl md:text-4xl font-bold text-ink">
                            Daily QuestMon
                        </h1>
                    </div>
                    <p className="font-body text-base md:text-xl leading-relaxed text-ink">
                        每天完成任務、學習闖關，換星幣的家庭冒險。
                    </p>
                    <ul className="hidden md:grid gap-3 mt-6">
                        {HIGHLIGHTS.map((h) => (
                            <li key={h.text} className="flex items-center gap-3 font-body text-ink">
                                <span className="w-10 h-10 shrink-0 rounded-2xl bg-white/70 flex items-center justify-center text-xl shadow-sm">{h.icon}</span>
                                <span>{h.text}</span>
                            </li>
                        ))}
                    </ul>
                </section>

                {/* 登入卡 */}
                <div className="clay-card animate-bounce-in p-6 sm:p-8 rounded-card">
                    <h2 className="font-heading text-xl font-bold mb-4 text-ink">{subtitle}</h2>

                    {mode !== 'forgot' && (
                        <div className="clay-tab-switch mb-6">
                            <button onClick={() => switchMode('login')} className={mode === 'login' ? 'active' : ''} type="button">
                                <LogIn size={16} /> 登入
                            </button>
                            <button onClick={() => switchMode('register')} className={mode === 'register' ? 'active' : ''} type="button">
                                <UserPlus size={16} /> 註冊
                            </button>
                        </div>
                    )}

                    {mode === 'forgot' && (
                        <p className="font-body text-sm mb-4 text-ink-soft">
                            輸入註冊時的 Email，我們會寄一封信，讓你設定新密碼。
                        </p>
                    )}

                    {mode !== 'forgot' && (
                        <div className="mb-5">
                            <button
                                type="button"
                                onClick={handleGoogle}
                                disabled={loading || inAppBrowser === 'other'}
                                className="w-full py-3 px-4 rounded-control border-2 border-line bg-white hover:bg-gray-50 transition-colors font-heading text-base text-ink flex items-center justify-center gap-3 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                                <GoogleMark />
                                <span>用 Google 繼續</span>
                            </button>
                            {inAppBrowser && (
                                <p className="mt-2 font-body text-xs text-ink-soft" data-testid="in-app-browser-hint">
                                    {inAppBrowser === 'line'
                                        ? 'LINE 裡不能用 Google 登入，按上面的按鈕會改用手機的瀏覽器打開這個網站。'
                                        : '這個 App 裡不能用 Google 登入。請點右上角「⋯」選「用瀏覽器開啟」，或用下面的 Email。'}
                                </p>
                            )}
                            <div className="flex items-center gap-3 mt-5 font-body text-xs text-ink-muted">
                                <span className="h-px flex-1 bg-line" />
                                或用 Email {mode === 'login' ? '登入' : '註冊'}
                                <span className="h-px flex-1 bg-line" />
                            </div>
                        </div>
                    )}

                    <form onSubmit={handleSubmit} className="space-y-4">
                        {mode === 'register' && (
                            <>
                                <Field id="familyName" label="家庭名稱" icon={<Home size={18} />}>
                                    <input id="familyName" type="text" value={familyName} onChange={(e) => setFamilyName(e.target.value)} className="clay-input" placeholder="例如：陳家大冒險" required />
                                </Field>
                                <Field id="parentName" label="孩子怎麼稱呼你" icon={<User size={18} />}>
                                    <input id="parentName" type="text" value={parentName} onChange={(e) => setParentName(e.target.value)} className="clay-input" placeholder="例如：媽媽、爸爸" />
                                </Field>
                            </>
                        )}

                        <Field id="email" label="Email" icon={<Mail size={18} />}>
                            <input id="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className="clay-input" placeholder="parent@example.com" required />
                        </Field>

                        {mode !== 'forgot' && (
                            <Field id="password" label={mode === 'login' ? '密碼' : '設定密碼（至少 6 個字元）'} icon={<Lock size={18} />}>
                                <input
                                    id="password"
                                    type="password"
                                    autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                                    value={password}
                                    onChange={(e) => setPassword(e.target.value)}
                                    className="clay-input"
                                    placeholder="••••••••"
                                    minLength={6}
                                    required
                                />
                            </Field>
                        )}

                        {error && (
                            <div role="alert" className="font-body text-sm p-3 rounded-xl" style={{ backgroundColor: '#FEF2F2', color: 'var(--color-danger)', border: '2px solid var(--color-danger)' }}>
                                {error}
                            </div>
                        )}
                        {notice && (
                            <div role="status" className="font-body text-sm p-3 rounded-xl flex gap-2 items-start" style={{ backgroundColor: '#F0FDF4', color: '#166534', border: '2px solid #86EFAC' }}>
                                <CheckCircle2 size={18} className="shrink-0 mt-0.5" />
                                <span>{notice}</span>
                            </div>
                        )}

                        {mode === 'register' && (
                            <label className="flex items-start gap-2 font-body text-sm text-ink cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={agreed}
                                    onChange={(e) => setAgreed(e.target.checked)}
                                    className="mt-1 w-4 h-4 accent-emerald-600 shrink-0"
                                />
                                <span>
                                    我是孩子的家長或法定代理人，已閱讀並同意
                                    <a href="/legal/terms.html" target="_blank" rel="noopener" className="text-sky-700 underline underline-offset-2 mx-0.5">服務條款</a>
                                    與
                                    <a href="/legal/privacy.html" target="_blank" rel="noopener" className="text-sky-700 underline underline-offset-2 mx-0.5">隱私權政策</a>
                                </span>
                            </label>
                        )}

                        <button type="submit" className="clay-btn w-full py-4 font-heading text-base cursor-pointer rounded-control" disabled={loading}>
                            <div className="flex items-center justify-center gap-2">
                                {loading ? <span>處理中...</span> : <><span>{submitLabel}</span>{mode === 'forgot' ? <KeyRound size={18} /> : <ArrowRight size={18} />}</>}
                            </div>
                        </button>
                    </form>

                    <div className="mt-4 text-center font-body text-sm">
                        {mode === 'login' && (
                            <button type="button" onClick={() => switchMode('forgot')} className="text-sky-700 hover:underline underline-offset-2 cursor-pointer">
                                忘記密碼？
                            </button>
                        )}
                        {mode === 'forgot' && (
                            <button type="button" onClick={() => switchMode('login')} className="text-sky-700 hover:underline underline-offset-2 cursor-pointer">
                                ← 回到登入
                            </button>
                        )}
                    </div>
                    <LegalLinks className="mt-4" />
                </div>
            </div>
        </div>
    );
};

/** Google 的 G 標誌（Google 登入按鈕規範要用這個圖形） */
function GoogleMark() {
    return (
        <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true">
            <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
            <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
            <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
            <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
        </svg>
    );
}

function Field({ id, label, icon, children }: { id: string; label: string; icon: React.ReactNode; children: React.ReactNode }) {
    return (
        <div>
            <label htmlFor={id} className="block font-heading text-sm mb-2 text-ink">
                {label}
            </label>
            <div className="relative">
                <span className="absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none text-ink-muted">
                    {icon}
                </span>
                {children}
            </div>
        </div>
    );
}
