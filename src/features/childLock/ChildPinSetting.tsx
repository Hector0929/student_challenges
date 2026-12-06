import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { Profile } from '../../types/database';
import { clearChildPin, isValidChildPin, setChildPin, type ChildLock, type ChildPinKind } from '../../lib/childPin';
import { ChildPinPad } from './ChildPinPad';

const KIND_LABEL: Record<ChildPinKind, string> = { digits: '數字密碼', picture: '圖案密碼' };

/** 管理孩子：每個孩子的密碼保護（預設關閉）。家長選數字或圖案，孩子忘記時在這裡重設 */
export const ChildPinSetting: React.FC<{ child: Profile; lock: ChildLock | undefined }> = ({ child, lock }) => {
    const queryClient = useQueryClient();
    const [editing, setEditing] = useState(false);
    const [kind, setKind] = useState<ChildPinKind>(lock?.kind ?? 'digits');
    const [pin, setPin] = useState('');
    const [error, setError] = useState('');

    const refresh = () => queryClient.invalidateQueries({ queryKey: ['child_locks'] });
    const save = useMutation({
        mutationFn: () => setChildPin(child.id, kind, pin),
        onSuccess: () => {
            refresh();
            setEditing(false);
        },
        onError: () => setError('儲存失敗。如果是第一次使用，請先在 Supabase SQL Editor 執行 supabase/add_child_pins.sql。'),
    });
    const clear = useMutation({
        mutationFn: () => clearChildPin(child.id),
        onSuccess: refresh,
        onError: () => alert('關閉失敗，請稍後再試'),
    });

    const open = () => {
        setKind(lock?.kind ?? 'digits');
        setPin('');
        setError('');
        setEditing(true);
    };

    return (
        <div className="mt-3 font-body text-sm text-ink">
            <div className="flex flex-wrap items-center gap-2">
                <span className="font-bold">密碼保護</span>
                <span className={lock ? 'text-primary-dark font-bold' : 'text-ink-muted'}>{lock ? `🔒 ${KIND_LABEL[lock.kind]}` : '關閉'}</span>
                <button type="button" onClick={open} className="px-2 py-0.5 rounded-full border-2 border-line bg-white font-heading text-xs cursor-pointer hover:bg-surface">
                    {lock ? '重設' : '開啟'}
                </button>
                {lock && (
                    <button
                        type="button"
                        onClick={() => confirm(`要關掉${child.name}的密碼保護嗎？關掉後其他孩子也能動${child.name}的星幣和任務。`) && clear.mutate()}
                        disabled={clear.isPending}
                        className="px-2 py-0.5 rounded-full border-2 border-red-200 bg-white font-heading text-xs text-danger-dark cursor-pointer hover:bg-red-50"
                    >
                        關閉
                    </button>
                )}
            </div>

            {editing && createPortal(
                <div
                    className="fixed inset-0 flex items-center justify-center p-4"
                    style={{ backgroundColor: 'rgba(0,0,0,0.5)', zIndex: 9999 }}
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby={`pin-setup-${child.id}`}
                >
                    <div className="clay-card w-full max-w-sm p-6 flex flex-col gap-4" style={{ borderRadius: '24px' }}>
                        <div className="text-center">
                            <h2 id={`pin-setup-${child.id}`} className="font-heading text-xl font-bold text-ink">
                                {child.name}的密碼
                            </h2>
                            <p className="text-xs text-ink-soft mt-1">
                                設定後，其他孩子只能參觀{child.name}的家，不能玩遊戲、花星幣或交任務。
                            </p>
                        </div>

                        <div className="clay-tab-switch w-full p-1" role="radiogroup" aria-label="密碼種類">
                            {(['digits', 'picture'] as const).map((k) => (
                                <button
                                    key={k}
                                    type="button"
                                    role="radio"
                                    aria-checked={kind === k}
                                    className={`flex-1 ${kind === k ? 'active' : ''}`}
                                    onClick={() => {
                                        setKind(k);
                                        setPin('');
                                    }}
                                >
                                    {k === 'digits' ? '🔢 4 位數字' : '🐶 3 個圖案'}
                                </button>
                            ))}
                        </div>
                        <p className="text-xs text-ink-soft text-center -mt-2">
                            {kind === 'picture' ? '適合還不太會記數字的孩子：依序點 3 個圖案。' : '依序輸入 4 個數字。'}
                        </p>

                        <ChildPinPad kind={kind} value={pin} onChange={(v) => { setPin(v); setError(''); }} reveal disabled={save.isPending} />

                        <p className="text-xs text-ink-soft text-center">請把密碼告訴{child.name}。忘記的話可以回來這裡重設。</p>
                        {error && <p className="text-center text-sm text-danger" role="alert">{error}</p>}

                        <div className="flex gap-3">
                            <button type="button" onClick={() => setEditing(false)} className="flex-1 clay-btn-secondary py-3 font-heading cursor-pointer" style={{ borderRadius: '12px' }}>
                                取消
                            </button>
                            <button
                                type="button"
                                onClick={() => save.mutate()}
                                disabled={!isValidChildPin(kind, pin) || save.isPending}
                                className="flex-1 clay-btn py-3 font-heading cursor-pointer disabled:opacity-50"
                                style={{ borderRadius: '12px' }}
                            >
                                {save.isPending ? '儲存中…' : '儲存密碼'}
                            </button>
                        </div>
                    </div>
                </div>,
                document.body,
            )}
        </div>
    );
};
