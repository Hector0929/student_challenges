/**
 * 端對端測試（連本機 Docker 的測試資料庫，不碰正式資料）。
 * 用法見 tests/e2e-db/localSupabase.ts 開頭。
 */
import { defineConfig, devices } from '@playwright/test';
import { localSupabase } from './tests/e2e-db/localSupabase';

const db = localSupabase();
const WEBGL_SPECS = /(room-camera|room-door|yard-cabin)\.spec\.ts$/;
const PORT = 5185; // 和平常開發用的 5173 分開，才不會接到連正式資料庫的那個伺服器（也避開其他專案常用的 5174）

export default defineConfig({
    testDir: './tests/e2e',
    globalSetup: './tests/e2e/global-setup.ts',
    fullyParallel: true,
    forbidOnly: !!process.env.CI,
    retries: process.env.CI ? 1 : 0,
    reporter: [['list'], ['html', { open: 'never', outputFolder: 'playwright-report/e2e' }]],
    use: {
        baseURL: `http://localhost:${PORT}`,
        trace: 'retain-on-failure',
    },
    projects: [
        { name: 'chromium', use: { ...devices['Desktop Chrome'] }, testIgnore: WEBGL_SPECS },
        {
            // 3D 房間和院子：測試環境用 CPU 模擬 WebGL（swiftshader），同時跑會互相拖慢、量到的轉場時間也不準，
            // 所以等其他測試跑完，再一個一個跑。
            name: 'webgl',
            use: { ...devices['Desktop Chrome'] },
            testMatch: WEBGL_SPECS,
            dependencies: ['chromium'],
            fullyParallel: false,
            workers: 1,
            expect: { timeout: 15_000 },
        },
    ],
    webServer: {
        command: `npx vite --port ${PORT} --strictPort`,
        url: `http://localhost:${PORT}`,
        reuseExistingServer: false,
        // 環境變數優先於 .env，所以這個伺服器只會連本機測試資料庫
        env: { VITE_SUPABASE_URL: db.url, VITE_SUPABASE_ANON_KEY: db.anonKey },
    },
});
