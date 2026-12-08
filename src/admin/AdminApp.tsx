/**
 * 管理後台入口：登入 → 兩步驟驗證（第一次會先設定驗證器 App）→ 後台。
 * 畫面只負責流程，真正的權限在伺服器檢查：沒通過兩步驟驗證或不是管理員，所有 admin_ 函式都會拒絕。
 */
import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { adminSupabase } from './adminClient';
import AdminDashboard from './AdminDashboard';
import { buttonClass, inputClass } from './ui';

type Stage =
    | { kind: 'loading' }
    | { kind: 'signedOut' }
    | { kind: 'enroll' }
    | { kind: 'verify'; factorId: string }
    | { kind: 'ready'; email: string };

/** 依目前的登入狀態決定要顯示哪一步 */
async function resolveStage(session: Session | null): Promise<Stage> {
    if (!session) return { kind: 'signedOut' };
    const aal = await adminSupabase.auth.mfa.getAuthenticatorAssuranceLevel();
    if (aal.data?.currentLevel === 'aal2') return { kind: 'ready', email: session.user.email ?? '' };
    const factors = await adminSupabase.auth.mfa.listFactors();
    const verified = factors.data?.totp.find((f) => f.status === 'verified');
    return verified ? { kind: 'verify', factorId: verified.id } : { kind: 'enroll' };
}

function Card({ title, children }: { title: string; children: ReactNode }) {
    return (
        <div className="flex min-h-screen items-center justify-center p-4">
            <div className="w-full max-w-sm rounded-lg border border-gray-200 bg-white p-6 shadow-sm">
                <h1 className="mb-1 text-lg font-semibold">QuestMon 管理後台</h1>
                <h2 className="mb-4 text-sm text-gray-500">{title}</h2>
                {children}
            </div>
        </div>
    );
}

function ErrorText({ text }: { text: string }) {
    return text ? <p role="alert" className="mt-3 text-sm text-red-600">{text}</p> : null;
}

function SignInForm() {
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        setBusy(true);
        setError('');
        const { error: err } = await adminSupabase.auth.signInWithPassword({ email, password });
        if (err) setError('Email 或密碼不正確。');
        setBusy(false);
    };

    return (
        <Card title="登入">
            <form onSubmit={submit} className="space-y-3">
                <label className="block text-sm">
                    Email
                    <input className={inputClass} type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required />
                </label>
                <label className="block text-sm">
                    密碼
                    <input className={inputClass} type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
                </label>
                <button className={`${buttonClass} w-full`} disabled={busy}>登入</button>
            </form>
            <ErrorText text={error} />
        </Card>
    );
}

function CodeForm({ onSubmit, label }: { onSubmit: (code: string) => Promise<string | null>; label: string }) {
    const [code, setCode] = useState('');
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        setBusy(true);
        setError((await onSubmit(code.trim())) ?? '');
        setBusy(false);
    };

    return (
        <form onSubmit={submit} className="space-y-3">
            <label className="block text-sm">
                {label}
                <input
                    className={`${inputClass} tracking-widest`}
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    pattern="[0-9]{6}"
                    maxLength={6}
                    value={code}
                    onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
                    required
                />
            </label>
            <button className={`${buttonClass} w-full`} disabled={busy || code.length !== 6}>確認</button>
            <ErrorText text={error} />
        </form>
    );
}

const verifyCode = async (factorId: string, code: string) => {
    const { error } = await adminSupabase.auth.mfa.challengeAndVerify({ factorId, code });
    return error ? '驗證碼不正確或已過期，請等下一組數字再試。' : null;
};

function EnrollStep() {
    const [factor, setFactor] = useState<{ id: string; qr: string; secret: string } | null>(null);
    const [error, setError] = useState('');

    useEffect(() => {
        let cancelled = false;
        (async () => {
            // 之前沒完成的設定先清掉，才能重新產生 QR code
            const existing = await adminSupabase.auth.mfa.listFactors();
            for (const f of existing.data?.all ?? []) {
                if (f.status === 'unverified') await adminSupabase.auth.mfa.unenroll({ factorId: f.id });
            }
            const { data, error: err } = await adminSupabase.auth.mfa.enroll({ factorType: 'totp', friendlyName: `admin-${Date.now()}` });
            if (cancelled) return;
            if (err || !data) setError(err?.message ?? '無法開始設定兩步驟驗證。');
            else setFactor({ id: data.id, qr: data.totp.qr_code, secret: data.totp.secret });
        })();
        return () => {
            cancelled = true;
        };
    }, []);

    return (
        <Card title="第一次登入：設定兩步驟驗證">
            <p className="mb-3 text-sm text-gray-600">用驗證器 App（Google Authenticator、1Password 等）掃描 QR code，再輸入 App 顯示的 6 位數字。</p>
            {factor && (
                <>
                    <img src={factor.qr} alt="兩步驟驗證 QR code" className="mx-auto mb-2 h-44 w-44" />
                    <p className="mb-4 break-all text-center font-mono text-xs text-gray-500" data-testid="totp-secret">{factor.secret}</p>
                    <CodeForm label="驗證碼" onSubmit={(code) => verifyCode(factor.id, code)} />
                </>
            )}
            <ErrorText text={error} />
            <SignOutLink />
        </Card>
    );
}

function SignOutLink() {
    return (
        <button type="button" className="mt-4 text-xs text-gray-500 underline" onClick={() => void adminSupabase.auth.signOut()}>
            登出
        </button>
    );
}

export default function AdminApp() {
    const [stage, setStage] = useState<Stage>({ kind: 'loading' });

    const refresh = useCallback(async (session: Session | null) => setStage(await resolveStage(session)), []);

    useEffect(() => {
        const { data } = adminSupabase.auth.onAuthStateChange((_event, session) => {
            // 不能在這個回呼裡直接 await 其他 auth 呼叫（會卡住），排到下一輪再做
            setTimeout(() => void refresh(session), 0);
        });
        return () => data.subscription.unsubscribe();
    }, [refresh]);

    switch (stage.kind) {
        case 'loading':
            return <p className="p-6 text-sm text-gray-500">載入中…</p>;
        case 'signedOut':
            return <SignInForm />;
        case 'enroll':
            return <EnrollStep />;
        case 'verify':
            return (
                <Card title="兩步驟驗證">
                    <CodeForm label="驗證器 App 上的 6 位數字" onSubmit={(code) => verifyCode(stage.factorId, code)} />
                    <SignOutLink />
                </Card>
            );
        case 'ready':
            return <AdminDashboard email={stage.email} onSignOut={() => void adminSupabase.auth.signOut()} />;
    }
}
