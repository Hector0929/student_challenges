import React from 'react';
import { Delete } from 'lucide-react';
import { PICTURE_KEYS, PICTURE_NAMES, PIN_LENGTH, type ChildPinKind } from '../../lib/childPin';

interface ChildPinPadProps {
    kind: ChildPinKind;
    value: string;
    onChange: (next: string) => void;
    /** 家長設定時顯示輸入的內容；孩子輸入時只顯示圓點 */
    reveal?: boolean;
    disabled?: boolean;
}

const DIGIT_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

/** 孩子的密碼鍵盤：數字（4 位）或圖案（依序點 3 個）。用大按鈕，平板上好按 */
export const ChildPinPad: React.FC<ChildPinPadProps> = ({ kind, value, onChange, reveal = false, disabled = false }) => {
    const length = PIN_LENGTH[kind];
    const press = (key: string) => {
        if (disabled || value.length >= length) return;
        onChange(value + key);
    };
    const back = () => !disabled && onChange(value.slice(0, -1));
    const shown = (ch: string) => (kind === 'picture' ? PICTURE_KEYS[Number(ch) - 1] : ch);

    return (
        <div className="flex flex-col items-center gap-4">
            <div className="flex gap-3" aria-label={`已輸入 ${value.length} / ${length}`} role="status">
                {Array.from({ length }, (_, i) => (
                    <span
                        key={i}
                        className="w-12 h-12 rounded-control border-2 flex items-center justify-center text-2xl font-heading bg-white"
                        style={{ borderColor: i < value.length ? 'var(--color-primary)' : 'var(--border-soft)' }}
                    >
                        {i < value.length ? (reveal ? shown(value[i]) : '●') : ''}
                    </span>
                ))}
            </div>

            <div className="grid grid-cols-3 gap-2 w-full max-w-[16rem]">
                {DIGIT_KEYS.map((k, i) => (
                    <button
                        key={k}
                        type="button"
                        onClick={() => press(k)}
                        disabled={disabled}
                        className="h-14 rounded-control border-2 border-line bg-white font-heading text-2xl text-ink hover:bg-surface active:scale-95 transition-transform cursor-pointer disabled:opacity-50"
                        aria-label={kind === 'picture' ? PICTURE_NAMES[i] : k}
                    >
                        {kind === 'picture' ? PICTURE_KEYS[i] : k}
                    </button>
                ))}
                <span />
                {kind === 'digits' ? (
                    <button
                        type="button"
                        onClick={() => press('0')}
                        disabled={disabled}
                        className="h-14 rounded-control border-2 border-line bg-white font-heading text-2xl text-ink hover:bg-surface active:scale-95 transition-transform cursor-pointer disabled:opacity-50"
                        aria-label="0"
                    >
                        0
                    </button>
                ) : (
                    <span />
                )}
                <button
                    type="button"
                    onClick={back}
                    disabled={disabled || value.length === 0}
                    className="h-14 rounded-control border-2 border-line bg-surface flex items-center justify-center text-ink-soft hover:bg-white cursor-pointer disabled:opacity-40"
                    aria-label="刪除一個"
                >
                    <Delete size={22} />
                </button>
            </div>
        </div>
    );
};
