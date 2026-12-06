import { supabase } from './supabase';

/**
 * 孩子的星幣只能透過伺服器函式增減（supabase/secure_star_economy.sql）：
 * 伺服器檢查金額、每日上限和餘額，網頁不能直接寫星幣紀錄。
 */
export interface EarnStarsResult {
    /** 實際發出的星幣（到每日上限時會比 requested 少，可能是 0） */
    awarded: number;
    requested: number;
    /** 今天還能從遊戲得到多少；null 表示家長沒有設上限 */
    left_today: number | null;
}

/** 單次獎勵的上限（伺服器也會檢查） */
export const MAX_STARS_PER_EARN = 100;

export async function earnStars(userId: string, amount: number, gameId: string, description?: string): Promise<EarnStarsResult> {
    const capped = Math.min(MAX_STARS_PER_EARN, Math.floor(amount));
    if (!(capped > 0)) return { awarded: 0, requested: 0, left_today: null };
    const { data, error } = await supabase.rpc('earn_stars', {
        p_user_id: userId,
        p_amount: capped,
        p_game_id: gameId,
        p_description: description ?? null,
    });
    if (error) throw error;
    return data as EarnStarsResult;
}

export async function spendStars(userId: string, amount: number, gameId: string, description?: string): Promise<{ spent: number; balance: number }> {
    const { data, error } = await supabase.rpc('spend_stars', {
        p_user_id: userId,
        p_amount: amount,
        p_game_id: gameId,
        p_description: description ?? null,
    });
    if (error) throw new Error(starErrorMessage(error));
    return data as { spent: number; balance: number };
}

/** 把伺服器的錯誤轉成孩子看得懂的話 */
export function starErrorMessage(error: unknown): string {
    const msg = error instanceof Error ? error.message : typeof error === 'object' && error && 'message' in error ? String((error as { message: unknown }).message) : '';
    const notEnough = /not enough stars: (-?\d+) < (\d+)/.exec(msg);
    if (notEnough) return `星幣不足！需要 ${notEnough[2]} 顆，目前只有 ${notEnough[1]} 顆`;
    const notEnoughBank = /not enough in bank: (-?\d+) < (\d+)/.exec(msg);
    if (notEnoughBank) return `活存餘額不足，目前只有 ${notEnoughBank[1]} ⭐`;
    if (/duplicate spend/.test(msg)) return '您剛剛已經支付過這個遊戲了，請勿重複點擊！';
    if (/deposit not matured/.test(msg)) return '定存尚未到期，不能領取';
    if (/deposit already matured/.test(msg)) return '定存已經到期，請直接領取';
    if (/deposit not found/.test(msg)) return '找不到定存單';
    if (/invalid amount/.test(msg)) return '金額不正確';
    if (/child pin required/.test(msg)) return '要先輸入自己的密碼才能用星幣喔，請回到選人畫面重新進來';
    if (/參觀中/.test(msg)) return '參觀中，只能看不能動喔';
    return '星幣操作失敗，請稍後再試';
}
