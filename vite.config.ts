/// <reference types="vitest" />
import { configDefaults, defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import type { Plugin } from 'vite'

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

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), emitVersionFile()],
  define: {
    'import.meta.env.VITE_APP_VERSION': JSON.stringify(APP_VERSION),
  },
  build: {
    rollupOptions: {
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
