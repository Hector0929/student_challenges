/**
 * 家長設定頁有還沒儲存的變更時，切換家長分頁前先問一次。
 * 設定頁掛上 guard，App 的分頁按鈕呼叫 confirmLeaveUnsaved()。
 */
let hasUnsaved: (() => boolean) | null = null;

export const UNSAVED_LEAVE_MESSAGE = '設定還沒儲存，確定要離開嗎？改過的內容會不見。';

export function setUnsavedGuard(check: (() => boolean) | null): void {
    hasUnsaved = check;
}

/** 沒有未儲存的變更、或家長確定要離開時回傳 true */
export function confirmLeaveUnsaved(): boolean {
    if (!hasUnsaved?.()) return true;
    return window.confirm(UNSAVED_LEAVE_MESSAGE);
}
