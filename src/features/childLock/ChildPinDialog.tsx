import React, { useState } from 'react';
import type { Profile } from '../../types/database';
import { ProfileAvatar } from '../avatar/ProfileAvatar';
import { childPinFailureMessage, PIN_LENGTH, verifyChildPin, type ChildPinKind } from '../../lib/childPin';
import { ChildPinPad } from './ChildPinPad';

interface ChildPinDialogProps {
    child: Profile;
    kind: ChildPinKind;
    /** 輸對密碼：這台裝置已經解鎖給這個孩子 */
    onUnlocked: () => void;
    onVisit: () => void;
    onCancel: () => void;
}

/** 點有密碼保護的孩子：輸入自己的密碼進去玩，或只是參觀 */
export const ChildPinDialog: React.FC<ChildPinDialogProps> = ({ child, kind, onUnlocked, onVisit, onCancel }) => {
    const [pin, setPin] = useState('');
    const [error, setError] = useState('');
    const [checking, setChecking] = useState(false);

    const submit = async (value: string) => {
        setChecking(true);
        try {
            const result = await verifyChildPin(child.id, value);
            if (result.ok) {
                onUnlocked();
                return;
            }
            setError(childPinFailureMessage(result));
        } catch {
            setError('連不上伺服器，請再試一次。');
        }
        setPin('');
        setChecking(false);
    };

    const handleChange = (value: string) => {
        setPin(value);
        setError('');
        if (value.length === PIN_LENGTH[kind]) void submit(value);
    };

    return (
        <div
            className="fixed inset-0 flex items-center justify-center p-4 animate-popup-in"
            style={{ backgroundColor: 'rgba(0,0,0,0.5)', zIndex: 9999 }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="child-pin-title"
        >
            <div className="clay-card w-full max-w-sm p-6 flex flex-col items-center gap-4" style={{ borderRadius: '24px' }}>
                <ProfileAvatar profile={child} className="w-16 h-16" emojiClassName="text-4xl" />
                <div className="text-center">
                    <h2 id="child-pin-title" className="font-heading text-xl font-bold text-ink">
                        {child.name}的家 🔒
                    </h2>
                    <p className="font-body text-sm text-ink-soft mt-1">
                        {kind === 'picture' ? '依序點你的 3 個圖案' : '輸入你的 4 位數密碼'}
                    </p>
                </div>

                <ChildPinPad kind={kind} value={pin} onChange={handleChange} disabled={checking} />

                <p className="min-h-[1.5rem] text-center font-heading text-sm text-danger" role="alert">
                    {error}
                </p>

                <div className="flex gap-3 w-full">
                    <button type="button" onClick={onCancel} className="flex-1 clay-btn-secondary py-3 font-heading cursor-pointer" style={{ borderRadius: '12px' }}>
                        取消
                    </button>
                    <button type="button" onClick={onVisit} className="flex-1 clay-btn py-3 font-heading cursor-pointer" style={{ borderRadius: '12px' }}>
                        只是參觀 👀
                    </button>
                </div>
            </div>
        </div>
    );
};
