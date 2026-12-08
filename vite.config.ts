/// <reference types="vitest" />
import { configDefaults, defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import type { Plugin } from 'vite'
import { renameSync } from 'node:fs'
import { resolve } from 'node:path'

/**
 * 每次打包的版本號：Vercel 上用 commit，其他地方用打包時間。
 * 網頁會定時抓 /version.json 比對，不一樣就提示「有新版本」（src/hooks/useAppUpdate.ts）。
 */
const APP_VERSION = process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 12) || String(Date.now())

const emitVersionFile = (): Plugin => ({
  name: 'emit-version-file',
  apply: 'build',
  generateBundle() {
    this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ version: APP_VERSION }) })
  },
})

/**
 * 管理後台（admin.html）另外打包、另外部署：Vercel 上另一個專案設定環境變數 BUILD_TARGET=admin。
 * 平常的打包只有家長／孩子的網站，後台的程式不會被打包進去；
 * 後台的打包只有後台，admin.html 改名成 index.html，也不帶 public/ 裡的遊戲素材和 service worker。
 * 開發時兩個都能開：npm run dev 後到 /admin.html。
 */
const IS_ADMIN_BUILD = process.env.BUILD_TARGET === 'admin'

const adminHtmlAsIndex = (): Plugin => ({
  name: 'admin-html-as-index',
  apply: 'build',
  writeBundle(options) {
    const dir = options.dir ?? 'dist'
    renameSync(resolve(dir, 'admin.html'), resolve(dir, 'index.html'))
  },
})

/**
 * 打包時檢查 Supabase 網址和金鑰：沒有的話網頁會是空白頁，所以直接讓打包失敗、寫出原因。
 * 後台打包、以及在 Vercel 上打包時才檢查（GitHub Actions 只檢查能不能打包，沒有這些設定）。
 * 也在打包紀錄印出這次打包的是哪一個網站，方便在 Vercel 的 Build Logs 確認。
 */
const requireSupabaseEnv = (): Plugin => ({
  name: 'require-supabase-env',
  apply: 'build',
  configResolved(config) {
    console.log(`\n[build] 打包目標：${IS_ADMIN_BUILD ? '管理後台（admin.html）' : '家長／孩子網站（index.html）'}\n`)
    if (!IS_ADMIN_BUILD && !process.env.VERCEL) return
    const missing = ['VITE_SUPABASE_URL', 'VITE_SUPABASE_ANON_KEY'].filter((k) => !String(config.env[k] ?? '').trim())
    if (missing.length) {
      throw new Error(
        `缺少環境變數：${missing.join('、')}。` +
          '請到 Vercel 專案的 Settings → Environment Variables 加上（Production 要勾），再重新部署。',
      )
    }
  },
})

// https://vite.dev/config/
export default defineConfig({
  plugins: IS_ADMIN_BUILD
    ? [react(), requireSupabaseEnv(), adminHtmlAsIndex()]
    : [react(), requireSupabaseEnv(), emitVersionFile()],
  publicDir: IS_ADMIN_BUILD ? false : 'public',
  define: {
    'import.meta.env.VITE_APP_VERSION': JSON.stringify(APP_VERSION),
  },
  build: {
    rollupOptions: IS_ADMIN_BUILD
      ? { input: resolve(__dirname, 'admin.html') }
      : {
          input: resolve(__dirname, 'index.html'),
          output: {
            manualChunks: {
              'vendor-react': ['react', 'react-dom'],
              'vendor-supabase': ['@supabase/supabase-js'],
              'vendor-utils': ['@tanstack/react-query', 'lucide-react'],
              'vendor-three': ['three'],
            },
          },
        },
    chunkSizeWarningLimit: 1000, // Increase slightly as 500kb is very strict for modern apps
  },
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: './src/test/setup.ts',
    // tests/ 是 Playwright 的瀏覽器測試（npx playwright test），不給 vitest 跑
    exclude: [...configDefaults.exclude, 'tests/**'],
    // 單元測試不連任何資料庫：給假的網址和金鑰，GitHub 上沒有 .env 也能建立 supabase 用戶端
    env: {
      VITE_SUPABASE_URL: 'http://127.0.0.1:54321',
      VITE_SUPABASE_ANON_KEY: 'unit-test-anon-key',
    },
  },
})
