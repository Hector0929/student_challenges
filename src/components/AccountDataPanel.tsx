import React, { useState } from 'react';
import { Download, UserX } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { exportFileName } from '../lib/exportFileName';


const errorText = (err: unknown) => {
    const msg = err instanceof Error ? err.message : typeof err === 'object' && err && 'message' in err ? String((err as { message: unknown }).message) : '';
    if (/parent pin required/.test(msg)) return '家長模式已逾時，請重新輸入 PIN 後再試。';
    if (/does not match/.test(msg)) return '家庭名稱不一致，請再確認一次。';
    return '發生錯誤，請稍後再試。';
};

/**
 * 家長自助：下載我家的所有資料、刪除整個家庭帳號（隱私權政策承諾的權利）。
 * 實際的權限檢查在伺服器上（export_my_family_data / delete_my_family，需要已輸入 PIN）。
 */
export const AccountDataPanel: React.FC<{ familyName: string; onDeleted: () => void }> = ({ familyName, onDeleted }) => {
    const [exporting, setExporting] = useState(false);
    const [exportError, setExportError] = useState('');
    const [confirming, setConfirming] = useState(false);
    const [typed, setTyped] = useState('');
    const [deleting, setDeleting] = useState(false);
    const [deleteError, setDeleteError] = useState('');

    const handleExport = async () => {
        setExporting(true);
        setExportError('');
        try {
            const { data, error } = await supabase.rpc('export_my_family_data');
            if (error) throw error;
            const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = exportFileName();
            document.body.appendChild(a);
            a.click();
            a.remove();
            URL.revokeObjectURL(url);
        } catch (err) {
            console.error('下載家庭資料失敗:', err);
            setExportError(errorText(err));
        } finally {
            setExporting(false);
        }
    };

    const nameMatches = familyName.trim() !== '' && typed.trim() === familyName.trim();

    const handleDelete = async () => {
        if (!nameMatches) return;
        setDeleting(true);
        setDeleteError('');
        try {
            const { error } = await supabase.rpc('delete_my_family', { p_confirm: typed.trim() });
            if (error) throw error;
            onDeleted();
        } catch (err) {
            console.error('刪除家庭帳號失敗:', err);
            setDeleteError(errorText(err));
            setDeleting(false);
        }
    };

    return (
        <div className="grid gap-3 sm:grid-cols-2">
            <div className="p-4 rounded-2xl border-2 border-sky-200 bg-sky-50">
                <p className="font-bold text-sky-800 flex items-center gap-2"><Download size={16} />下載我家的資料</p>
                <p className="text-xs text-sky-700 mt-1 mb-3">
                    把家庭、孩子、任務紀錄、星幣、遊戲進度等所有資料下載成一個 JSON 檔，可以自己保存或檢查。
                </p>
                <button
                    type="button"
                    onClick={() => void handleExport()}
                    disabled={exporting}
                    className="w-full py-2 text-sm rounded-xl border-2 border-sky-300 bg-white text-sky-700 font-bold cursor-pointer disabled:opacity-60"
                >
                    {exporting ? '準備中…' : '下載資料'}
                </button>
                {exportError && <p role="alert" className="text-xs text-red-600 mt-2">{exportError}</p>}
            </div>

            <div className="p-4 rounded-2xl border-2 border-red-300 bg-red-50">
                <p className="font-bold text-red-700 flex items-center gap-2"><UserX size={16} />刪除整個家庭帳號</p>
                <p className="text-xs text-red-600 mt-1 mb-3">
                    會永久刪除家長帳號、所有孩子、任務紀錄、星幣和遊戲進度，<strong>無法復原</strong>。建議先下載資料。
                </p>
                {confirming ? (
                    <div className="space-y-2">
                        <label htmlFor="delete-family-confirm" className="block text-xs text-red-700">
                            請輸入家庭名稱「<strong>{familyName}</strong>」確認：
                        </label>
                        <input
                            id="delete-family-confirm"
                            value={typed}
                            onChange={(e) => setTyped(e.target.value)}
                            autoComplete="off"
                            className="ui-field text-sm"
                        />
                        <div className="flex gap-2">
                            <button
                                type="button"
                                onClick={() => { setConfirming(false); setTyped(''); setDeleteError(''); }}
                                className="flex-1 clay-btn-secondary py-2 text-sm cursor-pointer"
                            >
                                取消
                            </button>
                            <button
                                type="button"
                                onClick={() => void handleDelete()}
                                disabled={!nameMatches || deleting}
                                className="flex-1 py-2 text-sm rounded-xl bg-red-600 text-white font-bold cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                                {deleting ? '刪除中…' : '永久刪除'}
                            </button>
                        </div>
                    </div>
                ) : (
                    <button
                        type="button"
                        onClick={() => setConfirming(true)}
                        className="w-full py-2 text-sm rounded-xl border-2 border-red-300 bg-white text-red-700 font-bold cursor-pointer"
                    >
                        刪除帳號…
                    </button>
                )}
                {deleteError && <p role="alert" className="text-xs text-red-600 mt-2">{deleteError}</p>}
            </div>
        </div>
    );
};
