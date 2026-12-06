import { supabase } from './supabase';
import type { VerifyPinResult } from './pin';

/**
 * 孩子的密碼保護（supabase/add_child_pins.sql）：家長幫孩子設定密碼後，
 * 只有輸對密碼的裝置能動這個孩子的星幣、任務；其他家人只能參觀。
 * 密碼只存在伺服器上（雜湊），網頁讀不到。
 */
export type ChildPinKind = 'digits' | 'picture';

export interface ChildLock {
    child_id: string;
    kind: ChildPinKind;
    locked_until: string | null;
}

export interface FamilyChildLocks {
    locks: ChildLock[];
    /** 這台裝置目前解鎖的孩子 */
    unlocked_child: string | null;
}

/** 圖案密碼的 9 個圖案；密碼存成依序點的編號（1～9），例如 '418' */
export const PICTURE_KEYS = ['🐶', '🐱', '🐰', '🦊', '🐼', '🐸', '🍎', '⭐', '🚗'] as const;
export const PICTURE_NAMES = ['小狗', '小貓', '兔子', '狐狸', '熊貓', '青蛙', '蘋果', '星星', '汽車'] as const;
export const PIN_LENGTH: Record<ChildPinKind, number> = { digits: 4, picture: 3 };

export const isValidChildPin = (kind: ChildPinKind, pin: string) =>
    kind === 'digits' ? /^\d{4}$/.test(pin) : /^[1-9]{3}$/.test(pin);

export async function fetchFamilyChildLocks(): Promise<FamilyChildLocks> {
    const { data, error } = await supabase.rpc('family_child_locks');
    if (error) throw error;
    return data as FamilyChildLocks;
}

export async function fetchChildUnlockStatus(childId: string, touch = false): Promise<{ protected: boolean; unlocked: boolean }> {
    const { data, error } = await supabase.rpc('child_unlock_status', { p_child_id: childId, p_touch: touch });
    if (error) throw error;
    return data as { protected: boolean; unlocked: boolean };
}

export async function verifyChildPin(childId: string, pin: string): Promise<VerifyPinResult> {
    const { data, error } = await supabase.rpc('verify_child_pin', { p_child_id: childId, p_pin: pin });
    if (error) throw error;
    return data as VerifyPinResult;
}

export async function lockChildSession(): Promise<void> {
    const { error } = await supabase.rpc('lock_child_session');
    if (error) throw error;
}

export async function setChildPin(childId: string, kind: ChildPinKind, pin: string): Promise<void> {
    const { error } = await supabase.rpc('set_child_pin', { p_child_id: childId, p_kind: kind, p_pin: pin });
    if (error) throw error;
}

export async function clearChildPin(childId: string): Promise<void> {
    const { error } = await supabase.rpc('clear_child_pin', { p_child_id: childId });
    if (error) throw error;
}

const timeOf = (iso: string) =>
    new Date(iso).toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Taipei' });

/** 孩子輸錯密碼時看到的話 */
export function childPinFailureMessage(result: Exclude<VerifyPinResult, { ok: true }>): string {
    if (result.locked_until) return `輸錯太多次了，${timeOf(result.locked_until)} 以後再試試看。`;
    if (typeof result.attempts_left === 'number') return `密碼不對喔，還可以再試 ${result.attempts_left} 次。`;
    return '密碼不對喔，再試一次。';
}
