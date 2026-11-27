/// <reference types="vitest" />
import { configDefaults, defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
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
  },
})
