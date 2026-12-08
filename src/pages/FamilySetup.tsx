/**
 * 用 Google 第一次登入：還沒有家庭，先取家庭名稱、同意條款，再進入網站。
 * 家庭由伺服器的 create_my_family 建立（supabase/add_google_signup.sql）。
 */
import React, { useState } from 'react';
import { ArrowRight, Home, User } from 'lucide-react';
import { LEGAL_VERSION, LegalLinks } from '../components/LegalLinks';
import { supabase } from '../lib/supabase';
import { authErrorMessage } from '../lib/authErrors';

interface Props {
    email: string;
    onCreated: (familyName: string) => void;
    onSignOut: () => void;
}

export const FamilySetup: React.FC<Props> = ({ email, onCreated, onSignOut }) => {
    const [familyName, setFamilyName] = useState('');
    const [parentName, setParentName] = useState('');
    const [agreed, setAgreed] = useState(false);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');
        if (!agreed) {
            setError('請先閱讀並勾選同意服務條款與隱私權政策');
            return;
        }
        const name = familyName.trim();
        if (!name) {
            setError('請輸入家庭名稱');
            return;
        }
        setLoading(true);
        try {
            // 和 Email 註冊一樣，留下同意的條款版本和時間
            const consent = await supabase.auth.updateUser({
                data: { terms_version: LEGAL_VERSION, terms_accepted_at: new Date().toISOString() },
            });
            if (consent.error) throw consent.error;
            const { error: rpcError } = await supabase.rpc('create_my_family', {
                p_family_name: name,
                p_parent_name: parentName.trim() || null,
            });
            if (rpcError) {
                if (rpcError.message.includes('family already exists')) {
                    // 另一個分頁已經建好了：直接進去
                    onCreated(name);
                    return;
                }
                if (rpcError.message.includes('family name must be')) throw new Error('家庭名稱最多 40 個字');
                if (rpcError.message.includes('parent name must be')) throw new Error('稱呼最多 20 個字');
                throw rpcError;
            }
            onCreated(name);
        } catch (err) {
            console.error('Create family error:', err);
            setError(authErrorMessage(err));
            setLoading(false);
        }
    };

    return (
        <div
            className="min-h-screen p-4 sm:p-6 flex items-center justify-center"
            style={{ background: 'linear-gradient(180deg, #B8E0F6 0%, #E8F4FC 100%)' }}
        >
            <div className="clay-card animate-bounce-in p-6 sm:p-8 rounded-card w-full max-w-md">
                <div className="flex items-center gap-3 mb-4">
                    <img src="/mascot.webp" alt="" className="w-12 h-12 drop-shadow" />
                    <h1 className="font-heading text-xl font-bold text-ink">建立你的家庭冒險團</h1>
                </div>
                <p className="font-body text-sm mb-5 text-ink-soft">
                    已用 <span className="font-bold text-ink">{email}</span> 登入。最後一步：幫你的家庭取個名字。
                </p>

                <form onSubmit={handleSubmit} className="space-y-4">
                    <div>
                        <label htmlFor="setupFamilyName" className="block font-heading text-sm mb-2 text-ink">家庭名稱</label>
                        <div className="relative">
                            <span className="absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none text-ink-muted"><Home size={18} /></span>
                            <input
                                id="setupFamilyName"
                                type="text"
                                value={familyName}
                                onChange={(e) => setFamilyName(e.target.value)}
                                className="clay-input"
                                placeholder="例如：陳家大冒險"
                                maxLength={40}
                                required
                            />
                        </div>
                    </div>
                    <div>
                        <label htmlFor="setupParentName" className="block font-heading text-sm mb-2 text-ink">孩子怎麼稱呼你</label>
                        <div className="relative">
                            <span className="absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none text-ink-muted"><User size={18} /></span>
                            <input
                                id="setupParentName"
                                type="text"
                                value={parentName}
                                onChange={(e) => setParentName(e.target.value)}
                                className="clay-input"
                                placeholder="例如：媽媽、爸爸"
                                maxLength={20}
                            />
                        </div>
                    </div>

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

                    {error && (
                        <div role="alert" className="font-body text-sm p-3 rounded-xl" style={{ backgroundColor: '#FEF2F2', color: 'var(--color-danger)', border: '2px solid var(--color-danger)' }}>
                            {error}
                        </div>
                    )}

                    <button type="submit" className="clay-btn w-full py-4 font-heading text-base cursor-pointer rounded-control" disabled={loading}>
                        <div className="flex items-center justify-center gap-2">
                            {loading ? <span>處理中...</span> : <><span>建立家庭</span><ArrowRight size={18} /></>}
                        </div>
                    </button>
                </form>

                <div className="mt-4 text-center font-body text-sm">
                    <button type="button" onClick={onSignOut} className="text-sky-700 hover:underline underline-offset-2 cursor-pointer">
                        不是這個帳號？登出
                    </button>
                </div>
                <LegalLinks className="mt-4" />
            </div>
        </div>
    );
};
