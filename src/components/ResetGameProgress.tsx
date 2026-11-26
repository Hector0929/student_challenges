import React, { useState } from 'react';
import { RotateCcw } from 'lucide-react';
import type { Profile } from '../types/database';
import { saveGameData } from '../hooks/useGameSaveBridge';

/**
 * 重置某個小孩的怪獸單字闖關進度。
 *
 * 不能直接刪掉 game_saves 那一列：遊戲開啟時若雲端沒有存檔，會把裝置上的快取重新上傳，
 * 舊進度就又回來了。改成寫入一份 savedAt = 現在 的空白存檔，各裝置打開時會判定雲端比較新，
 * 用空進度蓋掉自己的快取（見 public/games/word_quest.html 的 syncCloud）。
 */
const GAME_ID = 'word_quest';

export const ResetGameProgress: React.FC<{ kids: Profile[] | undefined }> = ({ kids }) => {
    const [childId, setChildId] = useState('');
    const [confirming, setConfirming] = useState(false);
    const [busy, setBusy] = useState(false);
    const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);

    const child = kids?.find(c => c.id === childId);

    const handleReset = async () => {
        if (!child) return;
        setBusy(true);
        const ok = await saveGameData(child.id, GAME_ID, { v: 3, savedAt: Date.now() });
        setBusy(false);
        setConfirming(false);
        setResult(ok
            ? { ok: true, text: `已重置 ${child.name} 的單字闖關進度，所有裝置下次打開都會從頭開始。` }
            : { ok: false, text: '重置失敗，請確認網路連線，或 game_saves 資料表是否已建立。' });
    };

    return (
        <div className="p-4 rounded-2xl border-2 border-purple-200 bg-purple-50 mt-3">
            <p className="font-bold text-purple-800 flex items-center gap-2"><RotateCcw size={16} />重置怪獸單字闖關進度</p>
            <p className="text-xs text-purple-700 mt-1 mb-3">
                把選定孩子的等級、怪獸、圖鑑、關卡與錯題紀錄全部清空，所有裝置都會同步，無法復原。
                請先確認孩子沒有正開著這個遊戲，否則遊戲畫面上的舊進度可能會再存回來。
            </p>
            <div className="flex flex-col sm:flex-row gap-2">
                <select
                    value={childId}
                    onChange={(e) => { setChildId(e.target.value); setConfirming(false); setResult(null); }}
                    className="ui-field text-sm flex-1"
                    disabled={busy}
                >
                    <option value="">選擇孩子…</option>
                    {kids?.map(c => (
                        <option key={c.id} value={c.id}>{c.avatar_url} {c.name}</option>
                    ))}
                </select>
                {confirming ? (
                    <div className="flex gap-2 sm:w-64">
                        <button type="button" onClick={() => setConfirming(false)} disabled={busy} className="flex-1 clay-btn-secondary py-2 text-sm cursor-pointer">取消</button>
                        <button type="button" onClick={() => void handleReset()} disabled={busy} className="flex-1 py-2 text-sm rounded-xl bg-purple-600 text-white font-bold cursor-pointer disabled:opacity-60">
                            {busy ? '重置中…' : `確定重置${child ? ` ${child.name}` : ''}`}
                        </button>
                    </div>
                ) : (
                    <button
                        type="button"
                        onClick={() => { setConfirming(true); setResult(null); }}
                        disabled={!child}
                        className="sm:w-64 py-2 text-sm rounded-xl border-2 border-purple-300 bg-white text-purple-700 font-bold cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                        重置進度…
                    </button>
                )}
            </div>
            {result && (
                <p className={`text-xs mt-2 font-bold ${result.ok ? 'text-green-700' : 'text-red-700'}`}>
                    {result.ok ? '✅ ' : '❌ '}{result.text}
                </p>
            )}
        </div>
    );
};
