import { createClient } from '@supabase/supabase-js';
import { blockedQuery, isRpcAllowedWhileVisiting, isVisiting, isWriteMethod } from './visitMode';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
    console.warn('Missing Supabase environment variables. Please check your .env file.');
}

export const supabase = createClient(supabaseUrl || '', supabaseAnonKey || '');

// 參觀別人的家時，先在網頁這邊攔下寫入（伺服器也會擋，見 lib/visitMode.ts）
const rawRpc = supabase.rpc.bind(supabase);
supabase.rpc = ((fn: string, ...rest: unknown[]) =>
    isVisiting() && !isRpcAllowedWhileVisiting(fn)
        ? blockedQuery()
        : (rawRpc as (fn: string, ...rest: unknown[]) => unknown)(fn, ...rest)) as typeof supabase.rpc;

const rawFrom = supabase.from.bind(supabase);
supabase.from = ((table: string) => {
    const query = rawFrom(table);
    if (!isVisiting()) return query;
    return new Proxy(query, {
        get(target, prop) {
            if (isWriteMethod(prop)) return () => blockedQuery();
            const value = Reflect.get(target, prop, target);
            return typeof value === 'function' ? value.bind(target) : value;
        },
    });
}) as typeof supabase.from;

export const getTodayDate = (): string => {
    // Create a date string in Taiwan timezone
    const taiwanDateStr = new Date().toLocaleString('en-US', {
        timeZone: 'Asia/Taipei',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour12: false
    });

    // Parse the date and format as YYYY-MM-DD
    const date = new Date(taiwanDateStr);
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');

    return `${year}-${month}-${day}`;
};

export const formatDate = (dateString: string): string => {
    const date = new Date(dateString);
    return date.toLocaleDateString('zh-TW', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
    });
};
