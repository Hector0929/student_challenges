/**
 * 每天的遊戲時間上限（家長設定 family_settings.daily_game_minutes）。
 * 獎勵遊戲和怪獸塔一起算，學習類的遊戲不算。玩了多久記在 game_time_daily（台灣日期），換裝置也是同一份。
 *
 * 用法：玩的時候每秒呼叫 track(1)；累積的秒數每 15 秒（還有離開時）送到資料庫。
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { getTodayDate, supabase } from '../lib/supabase';
import { useFamilySettings } from './useFamilySettings';

export interface GameTimeBudget {
    /** 家長有沒有設上限 */
    limited: boolean;
    limitMinutes: number | null;
    usedSeconds: number;
    /** 今天還能玩幾秒；沒有上限時是 Infinity */
    remainingSeconds: number;
    exhausted: boolean;
    /** 記下剛剛玩了幾秒 */
    track: (seconds: number) => void;
}

const FLUSH_MS = 15_000;

/** 「12 分鐘」「1 分 20 秒」「40 秒」 */
export function formatGameTime(seconds: number): string {
    const s = Math.max(0, Math.ceil(seconds));
    const m = Math.floor(s / 60);
    const r = s % 60;
    if (m === 0) return `${r} 秒`;
    return r === 0 ? `${m} 分鐘` : `${m} 分 ${r} 秒`;
}

/** 只用資料算出剩多少（方便測試） */
export function gameTimeLeft(limitMinutes: number | null | undefined, usedSeconds: number) {
    const limited = typeof limitMinutes === 'number' && limitMinutes > 0;
    const remainingSeconds = limited ? Math.max(0, limitMinutes * 60 - usedSeconds) : Infinity;
    return { limited, remainingSeconds, exhausted: limited && remainingSeconds <= 0 };
}

export function useDailyGameTime(userId: string | undefined): GameTimeBudget {
    const queryClient = useQueryClient();
    const { data: settings } = useFamilySettings();
    const limitMinutes = settings?.daily_game_minutes ?? null;
    const day = getTodayDate();
    const key = ['game_time_today', userId, day];

    const { data: serverSeconds = 0 } = useQuery({
        queryKey: key,
        enabled: !!userId,
        queryFn: async () => {
            const { data, error } = await supabase.from('game_time_daily').select('seconds').eq('user_id', userId!).eq('day', day).maybeSingle();
            // 還沒跑 SQL（沒有這張表）就當作 0，不擋孩子玩
            if (error) return 0;
            return Number(data?.seconds) || 0;
        },
    });

    // 還沒送出去的秒數
    const pendingRef = useRef(0);
    const [pending, setPending] = useState(0);
    const sendingRef = useRef(false);
    const latest = useRef({ userId, key });
    useEffect(() => {
        latest.current = { userId, key };
    });

    const flush = useCallback(async () => {
        const { userId: uid, key: k } = latest.current;
        const seconds = Math.min(120, Math.floor(pendingRef.current));
        if (!uid || seconds <= 0 || sendingRef.current) return;
        sendingRef.current = true;
        try {
            const { data, error } = await supabase.rpc('add_game_time', { p_profile_id: uid, p_seconds: seconds });
            if (error) throw error;
            pendingRef.current -= seconds;
            setPending(pendingRef.current);
            queryClient.setQueryData(k, Number(data) || 0);
        } catch {
            // 沒送成功（沒網路、還沒跑 SQL）：留著下次再送
        } finally {
            sendingRef.current = false;
        }
    }, [queryClient]);

    useEffect(() => {
        const t = setInterval(() => void flush(), FLUSH_MS);
        const onHide = () => void flush();
        window.addEventListener('pagehide', onHide);
        return () => {
            clearInterval(t);
            window.removeEventListener('pagehide', onHide);
            void flush();
        };
    }, [flush]);

    const track = useCallback((seconds: number) => {
        if (!(seconds > 0)) return;
        pendingRef.current += seconds;
        setPending(pendingRef.current);
    }, []);

    const usedSeconds = serverSeconds + pending;
    return { ...gameTimeLeft(limitMinutes, usedSeconds), limitMinutes, usedSeconds, track };
}

/**
 * active 的時候（而且畫面看得到）每秒記 1 秒。
 * 用在怪獸塔這種沒有自己計時器的地方。
 */
export function useTrackGameTime(budget: Pick<GameTimeBudget, 'track'>, active: boolean) {
    const { track } = budget;
    useEffect(() => {
        if (!active) return;
        let last = Date.now();
        const t = setInterval(() => {
            const now = Date.now();
            const elapsed = (now - last) / 1000;
            last = now;
            if (document.visibilityState === 'visible') track(Math.min(elapsed, 5));
        }, 1000);
        return () => clearInterval(t);
    }, [active, track]);
}
