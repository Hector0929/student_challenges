import { useEffect, useRef, type RefObject } from 'react';
import { supabase } from '../lib/supabase';

/**
 * iframe 小遊戲的雲端存檔轉接。
 *
 * public/games 裡的 HTML 遊戲沒有 Supabase 連線，所以透過 postMessage 請 QuestMon 代為讀寫
 * game_saves 資料表（見 supabase/add_game_saves.sql），讓同一個小孩在不同裝置上拿到同一份進度。
 *
 * 遊戲 → QuestMon：
 *   { type: 'QUESTMON_SAVE_LOAD', reqId, gameId }
 *   { type: 'QUESTMON_SAVE_WRITE', gameId, data }
 * QuestMon → 遊戲：
 *   { type: 'QUESTMON_SAVE_DATA', reqId, ok, data }   // ok=false 表示雲端存檔不可用（例如資料表還沒建立）
 */

const WRITE_DELAY_MS = 1500;

type Pending = { gameId: string; data: unknown };

export const saveGameData = async (userId: string, gameId: string, data: unknown) => {
    const { error } = await supabase
        .from('game_saves')
        .upsert({ user_id: userId, game_id: gameId, data, updated_at: new Date().toISOString() }, { onConflict: 'user_id,game_id' });
    if (error) console.error('[GameSave] Failed to save:', error.message);
    return !error;
};

export const loadGameData = async (userId: string, gameId: string) => {
    const { data, error } = await supabase
        .from('game_saves')
        .select('data')
        .eq('user_id', userId)
        .eq('game_id', gameId)
        .maybeSingle();
    if (error) {
        console.warn('[GameSave] Cloud save unavailable:', error.message);
        return { ok: false as const, data: null };
    }
    return { ok: true as const, data: (data?.data as unknown) ?? null };
};

export const useGameSaveBridge = (iframeRef: RefObject<HTMLIFrameElement | null>, userId: string, active: boolean) => {
    const pendingRef = useRef<Map<string, Pending>>(new Map());
    const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    useEffect(() => {
        if (!active || !userId) return;
        const pending = pendingRef.current;

        const flush = () => {
            if (timerRef.current) {
                clearTimeout(timerRef.current);
                timerRef.current = null;
            }
            const items = [...pending.values()];
            pending.clear();
            for (const item of items) void saveGameData(userId, item.gameId, item.data);
        };

        const onMessage = async (event: MessageEvent) => {
            const frame = iframeRef.current?.contentWindow;
            if (!frame || event.source !== frame) return;
            if (event.origin !== window.location.origin) return;
            const msg = event.data as { type?: string; reqId?: string; gameId?: string; data?: unknown } | null;
            if (!msg || typeof msg.gameId !== 'string' || !msg.gameId) return;

            if (msg.type === 'QUESTMON_SAVE_LOAD') {
                // 還沒寫出去的存檔優先，避免讀到舊資料
                const queued = pending.get(msg.gameId);
                const result = queued ? { ok: true, data: queued.data } : await loadGameData(userId, msg.gameId);
                frame.postMessage({ type: 'QUESTMON_SAVE_DATA', reqId: msg.reqId, ok: result.ok, data: result.data }, window.location.origin);
            } else if (msg.type === 'QUESTMON_SAVE_WRITE') {
                if (!msg.data || typeof msg.data !== 'object') return;
                pending.set(msg.gameId, { gameId: msg.gameId, data: msg.data });
                if (!timerRef.current) timerRef.current = setTimeout(flush, WRITE_DELAY_MS);
            }
        };

        const onHide = () => {
            if (document.visibilityState === 'hidden') flush();
        };

        window.addEventListener('message', onMessage);
        document.addEventListener('visibilitychange', onHide);
        window.addEventListener('pagehide', flush);
        return () => {
            window.removeEventListener('message', onMessage);
            document.removeEventListener('visibilitychange', onHide);
            window.removeEventListener('pagehide', flush);
            // 關閉遊戲視窗或換人時，把最後一筆存檔送出去
            flush();
        };
    }, [iframeRef, userId, active]);
};
