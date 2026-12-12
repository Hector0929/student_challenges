/**
 * 端對端測試用的「本機」Supabase（Docker）：和正式資料庫完全分開，每次跑測試前清空重建。
 *
 * 第一次使用：npm run e2e:db:start（會下載 Supabase 的 Docker 映像檔）
 * 跑測試：    npm run test:e2e
 * 用完關掉：  npm run e2e:db:stop
 */
import { execFileSync, execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));

export const E2E_DB_DIR = HERE;
const ROOT = resolve(HERE, '../..');
const DB_CONTAINER = 'supabase_db_e2e-db';

/**
 * 依照加進專案的先後順序套用 supabase/ 裡的 SQL（和正式資料庫當初執行的順序一樣）。
 * 新增 SQL 檔時記得加在最後面，測試才會用到新的資料表或函式。
 */
export const SCHEMA_FILES = [
    'schema',
    'fix_approval_rls',
    'reset_daily_logs',
    'enable_realtime',
    'add_quest_status',
    'star_transactions',
    'add_family_structure',
    'secure_all_tables',
    'secure_daily_logs',
    'fix_rls_recursion',
    'setup_auth_triggers',
    'repair_zombie_users',
    'set_default_pin',
    'fix_star_system',
    'add_exchange_requests',
    'add_family_settings',
    'add_game_permissions',
    'add_tower_system',
    'add_dice_purchase',
    'add_custom_sentences',
    'add_tower_reset_rpc',
    'add_monster_shop',
    'add_shop_street_settings',
    'add_world_finance',
    'add_world_system',
    'migrate_star_transactions_v2',
    'fix_world_rls_for_family_parents',
    'add_crystal_building_key',
    'add_world_terrain_column',
    'add_word_progress',
    'add_concept_progress',
    'add_game_saves',
    'add_avatar_config',
    'add_room_config',
    'add_cosmetics_shop',
    'add_daily_game_limit',
    'secure_family_isolation',
    'secure_parent_pin',
    'add_account_self_service',
    'secure_star_economy',
    'add_child_pins',
    'secure_child_writes',
    'add_delete_child',
    'add_admin',
    'add_google_signup',
    'add_yard_config',
    'add_yard_items',
];

export interface LocalSupabase {
    url: string;
    anonKey: string;
    serviceRoleKey: string;
}

const LOCAL_HOSTS = new Set(['127.0.0.1', 'localhost', '[::1]']);

/** 讀本機 Supabase 的網址和金鑰；不是本機位址就直接停下來，絕不會連到正式資料庫 */
export function localSupabase(): LocalSupabase {
    let raw: string;
    try {
        raw = execSync(`npx --yes supabase@latest status --workdir "${E2E_DB_DIR}" -o json`, { cwd: ROOT, stdio: ['ignore', 'pipe', 'ignore'] }).toString();
    } catch {
        throw new Error('本機測試資料庫沒有在跑。請先執行：npm run e2e:db:start');
    }
    const s = JSON.parse(raw) as Record<string, string>;
    const url = s.API_URL;
    if (!url || !LOCAL_HOSTS.has(new URL(url).hostname)) throw new Error(`測試資料庫不是本機位址（${url}），停止測試。`);
    return { url, anonKey: s.ANON_KEY, serviceRoleKey: s.SERVICE_ROLE_KEY };
}

const psql = (sql: string) =>
    execFileSync('docker', ['exec', '-i', DB_CONTAINER, 'psql', '-U', 'postgres', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1', '-q'], {
        input: sql,
        stdio: ['pipe', 'ignore', 'pipe'],
    });

/** 清空本機測試資料庫，再用專案裡的 SQL 重建（大約幾秒） */
export function rebuildSchema() {
    // 只清我們自己的東西：public schema 和登入帳號
    psql(`
        DROP SCHEMA IF EXISTS public CASCADE;
        CREATE SCHEMA public;
        GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
        GRANT ALL ON SCHEMA public TO postgres;
        ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role;
        ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON FUNCTIONS TO anon, authenticated, service_role;
        ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO anon, authenticated, service_role;
        DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
        DELETE FROM auth.users;
    `);
    for (const f of SCHEMA_FILES) {
        try {
            psql(readFileSync(resolve(ROOT, 'supabase', `${f}.sql`), 'utf8'));
        } catch (e) {
            const msg = (e as { stderr?: Buffer }).stderr?.toString() ?? String(e);
            throw new Error(`套用 supabase/${f}.sql 失敗：\n${msg}`);
        }
    }
    // 讓 PostgREST 重新讀取資料表和函式
    psql(`NOTIFY pgrst, 'reload schema';`);
}
