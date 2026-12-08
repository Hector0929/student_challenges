/**
 * 後台主畫面：總覽、家庭查詢（匯出／刪除）、稽核紀錄。
 * 查詢家庭、匯出、刪除都會在伺服器寫進 admin_audit_log。
 */
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { adminApi, deletionMailto, type AuditEntry, type DeleteResult, type FamilySummary, type Overview } from './adminClient';
import { buttonClass, dangerButtonClass, formatDateTime, formatMB, inputClass, secondaryButtonClass } from './ui';

type Tab = 'overview' | 'family' | 'audit';
const TABS: { id: Tab; label: string }[] = [
    { id: 'overview', label: '總覽' },
    { id: 'family', label: '家庭查詢' },
    { id: 'audit', label: '稽核紀錄' },
];

const ACTION_LABELS: Record<string, string> = {
    find_family: '查詢家庭',
    export_family: '匯出資料',
    delete_family: '刪除家庭',
};

function ErrorText({ text }: { text: string }) {
    return text ? <p role="alert" className="mt-3 text-sm text-red-600">{text}</p> : null;
}

function Stat({ label, value, hint }: { label: string; value: string | number; hint?: string }) {
    return (
        <div className="rounded-lg border border-gray-200 bg-white p-4">
            <div className="text-xs text-gray-500">{label}</div>
            <div className="mt-1 text-2xl font-semibold tabular-nums">{value}</div>
            {hint && <div className="mt-1 text-xs text-gray-500">{hint}</div>}
        </div>
    );
}

function OverviewTab() {
    const [data, setData] = useState<Overview | null>(null);
    const [error, setError] = useState('');

    const load = useCallback(() => {
        adminApi.overview().then(
            (d) => {
                setData(d);
                setError('');
            },
            (e: Error) => setError(e.message),
        );
    }, []);

    useEffect(load, [load]);

    if (error) return <ErrorText text={error} />;
    if (!data) return <p className="text-sm text-gray-500">載入中…</p>;

    const dbPct = Math.round((data.db_size_bytes / data.db_limit_bytes) * 100);
    return (
        <div>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
                <Stat label="家庭數" value={data.families_total} hint={`孩子 ${data.children_total} 位`} />
                <Stat label="本週活躍家庭" value={data.active_families_7d} hint="最近 7 天有登入、星幣、任務或存檔" />
                <Stat label="新註冊（7 天）" value={data.new_families_7d} hint={`30 天內 ${data.new_families_30d} 個`} />
                <Stat label="登入帳號" value={data.auth_users_total} />
                <Stat
                    label="資料庫用量"
                    value={`${dbPct}%`}
                    hint={`${formatMB(data.db_size_bytes)} / ${formatMB(data.db_limit_bytes)}（免費方案上限）`}
                />
            </div>
            <p className="mt-4 text-xs text-gray-500">
                更新時間 {formatDateTime(data.generated_at)}
                <button type="button" className="ml-3 underline" onClick={load}>重新整理</button>
            </p>
        </div>
    );
}

function DeletePanel({ family, onDeleted }: { family: FamilySummary; onDeleted: (r: DeleteResult) => void }) {
    const [confirm, setConfirm] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        setBusy(true);
        setError('');
        try {
            onDeleted(await adminApi.deleteFamily(family.family_id, confirm));
        } catch (err) {
            setError((err as Error).message);
        }
        setBusy(false);
    };

    return (
        <form onSubmit={submit} className="mt-4 rounded-md border border-red-200 bg-red-50 p-4">
            <p className="text-sm text-red-800">
                會永久刪除這個家庭的所有資料，以及所有成員的登入帳號，無法復原。請先確認這是家長本人提出的要求。
            </p>
            <label className="mt-3 block text-sm">
                請輸入家庭名稱「{family.family_name}」確認
                <input className={inputClass} value={confirm} onChange={(e) => setConfirm(e.target.value)} />
            </label>
            <button className={`${dangerButtonClass} mt-3`} disabled={busy || confirm.trim() !== family.family_name.trim()}>
                永久刪除
            </button>
            <ErrorText text={error} />
        </form>
    );
}

function FamilyTab() {
    const [email, setEmail] = useState('');
    const [result, setResult] = useState<FamilySummary | null | undefined>(undefined);
    const [deleted, setDeleted] = useState<DeleteResult | null>(null);
    const [showDelete, setShowDelete] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');

    const search = async (e: FormEvent) => {
        e.preventDefault();
        setBusy(true);
        setError('');
        setDeleted(null);
        setShowDelete(false);
        try {
            setResult(await adminApi.findFamily(email));
        } catch (err) {
            setError((err as Error).message);
            setResult(undefined);
        }
        setBusy(false);
    };

    const download = async (family: FamilySummary) => {
        setError('');
        try {
            const data = await adminApi.exportFamily(family.family_id);
            const day = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Taipei' });
            const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
            const a = document.createElement('a');
            a.href = url;
            a.download = `questmon-家庭資料-${family.family_id.slice(0, 8)}-${day}.json`;
            a.click();
            URL.revokeObjectURL(url);
        } catch (err) {
            setError((err as Error).message);
        }
    };

    return (
        <div className="max-w-xl">
            <form onSubmit={search} className="flex gap-2">
                <input
                    className={inputClass}
                    type="email"
                    placeholder="家長的 Email"
                    aria-label="家長的 Email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                />
                <button className={buttonClass} disabled={busy}>查詢</button>
            </form>
            <ErrorText text={error} />

            {deleted && (
                <div className="mt-4 rounded-md border border-green-200 bg-green-50 p-4 text-sm" data-testid="delete-done">
                    <p>已刪除家庭「{deleted.family_name}」。</p>
                    {deleted.emails.length > 0 ? (
                        <a className="mt-2 inline-block underline" href={deletionMailto(deleted)}>
                            寄確認信給 {deleted.emails.join('、')}
                        </a>
                    ) : (
                        <p className="mt-2 text-gray-600">這個家庭沒有 Email，請用原本聯絡的方式回覆家長。</p>
                    )}
                </div>
            )}

            {!deleted && result === null && <p className="mt-4 text-sm text-gray-600">找不到用這個 Email 註冊的家庭。</p>}

            {!deleted && result && (
                <div className="mt-4 rounded-lg border border-gray-200 bg-white p-4" data-testid="family-result">
                    <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
                        <dt className="text-gray-500">家庭名稱</dt>
                        <dd>{result.family_name}</dd>
                        <dt className="text-gray-500">建立日期</dt>
                        <dd>{formatDateTime(result.created_at)}</dd>
                        <dt className="text-gray-500">孩子人數</dt>
                        <dd>{result.child_count}</dd>
                        <dt className="text-gray-500">家長帳號</dt>
                        <dd>{result.parent_count}</dd>
                        <dt className="text-gray-500">最後使用</dt>
                        <dd>{formatDateTime(result.last_active_at)}</dd>
                        <dt className="text-gray-500">星幣總額</dt>
                        <dd className="tabular-nums">{result.star_total}</dd>
                        <dt className="text-gray-500">家庭代號</dt>
                        <dd className="font-mono text-xs">{result.family_id}</dd>
                    </dl>
                    <div className="mt-4 flex gap-2">
                        <button type="button" className={secondaryButtonClass} onClick={() => void download(result)}>匯出資料（JSON）</button>
                        <button type="button" className={secondaryButtonClass} onClick={() => setShowDelete((v) => !v)}>刪除帳號…</button>
                    </div>
                    {showDelete && <DeletePanel family={result} onDeleted={setDeleted} />}
                </div>
            )}
        </div>
    );
}

function AuditTab() {
    const [rows, setRows] = useState<AuditEntry[] | null>(null);
    const [error, setError] = useState('');

    useEffect(() => {
        adminApi.auditLog().then(setRows, (e: Error) => setError(e.message));
    }, []);

    if (error) return <ErrorText text={error} />;
    if (!rows) return <p className="text-sm text-gray-500">載入中…</p>;
    if (rows.length === 0) return <p className="text-sm text-gray-500">還沒有任何紀錄。</p>;

    return (
        <div className="overflow-x-auto rounded-lg border border-gray-200 bg-white">
            <table className="w-full text-left text-sm">
                <thead className="bg-gray-50 text-xs text-gray-500">
                    <tr>
                        <th className="px-3 py-2">時間</th>
                        <th className="px-3 py-2">管理員</th>
                        <th className="px-3 py-2">動作</th>
                        <th className="px-3 py-2">家庭代號</th>
                        <th className="px-3 py-2">細節</th>
                    </tr>
                </thead>
                <tbody>
                    {rows.map((r) => (
                        <tr key={r.id} className="border-t border-gray-100">
                            <td className="whitespace-nowrap px-3 py-2">{formatDateTime(r.at)}</td>
                            <td className="px-3 py-2">{r.actor_email ?? r.actor}</td>
                            <td className="px-3 py-2">{ACTION_LABELS[r.action] ?? r.action}</td>
                            <td className="px-3 py-2 font-mono text-xs">{r.target_family?.slice(0, 8) ?? '—'}</td>
                            <td className="px-3 py-2 font-mono text-xs text-gray-600">{JSON.stringify(r.detail)}</td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}

export default function AdminDashboard({ email, onSignOut }: { email: string; onSignOut: () => void }) {
    const [tab, setTab] = useState<Tab>('overview');

    return (
        <div className="mx-auto max-w-5xl p-4 md:p-8">
            <header className="mb-6 flex items-center justify-between">
                <h1 className="text-lg font-semibold">QuestMon 管理後台</h1>
                <div className="text-sm text-gray-500">
                    {email}
                    <button type="button" className="ml-3 underline" onClick={onSignOut}>登出</button>
                </div>
            </header>
            <nav className="mb-6 flex gap-1 border-b border-gray-200" role="tablist">
                {TABS.map((t) => (
                    <button
                        key={t.id}
                        type="button"
                        role="tab"
                        aria-selected={tab === t.id}
                        className={`-mb-px border-b-2 px-4 py-2 text-sm ${tab === t.id ? 'border-gray-900 font-medium' : 'border-transparent text-gray-500'}`}
                        onClick={() => setTab(t.id)}
                    >
                        {t.label}
                    </button>
                ))}
            </nav>
            {tab === 'overview' && <OverviewTab />}
            {tab === 'family' && <FamilyTab />}
            {tab === 'audit' && <AuditTab />}
        </div>
    );
}
