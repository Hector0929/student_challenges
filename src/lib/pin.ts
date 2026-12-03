import { supabase } from './supabase';

/**
 * 家長 PIN 只存在伺服器上（bcrypt 雜湊，見 supabase/secure_parent_pin.sql），網頁讀不到。
 * 輸對 PIN 後伺服器記住「這個登入裝置已解鎖家長模式」，家長才能做的事都由伺服器檢查。
 */
export interface ParentPinStatus {
    has_pin: boolean;
    unlocked: boolean;
    locked_until: string | null;
}

export type VerifyPinResult =
    | { ok: true }
    | { ok: false; attempts_left?: number; locked_until?: string };

/** 新 PIN 要是 4 位數字，不能是 0000 */
export const isValidNewPin = (pin: string) => /^\d{4}$/.test(pin.trim()) && pin.trim() !== '0000';

/** touch = true：已解鎖就再延長（家長模式開著時定期呼叫） */
export async function fetchParentPinStatus(touch = false): Promise<ParentPinStatus> {
    const { data, error } = await supabase.rpc('parent_pin_status', { p_touch: touch });
    if (error) throw error;
    return data as ParentPinStatus;
}

export async function verifyParentPin(pin: string): Promise<VerifyPinResult> {
    const { data, error } = await supabase.rpc('verify_parent_pin', { p_pin: pin.trim() });
    if (error) throw error;
    return data as VerifyPinResult;
}

export async function setParentPin(pin: string): Promise<void> {
    const { error } = await supabase.rpc('set_parent_pin', { p_new_pin: pin.trim() });
    if (error) throw error;
}

export async function lockParentMode(): Promise<void> {
    const { error } = await supabase.rpc('lock_parent_mode');
    if (error) throw error;
}

const timeOf = (iso: string) =>
    new Date(iso).toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Taipei' });

/** 輸錯 PIN 時給家長看的訊息 */
export function pinFailureMessage(result: Exclude<VerifyPinResult, { ok: true }>): string {
    if (result.locked_until) return `輸錯太多次，家長模式暫時鎖住，請在 ${timeOf(result.locked_until)} 後再試。`;
    if (typeof result.attempts_left === 'number') return `PIN 碼錯誤，還可以再試 ${result.attempts_left} 次。`;
    return 'PIN 碼錯誤，請再試一次';
}
