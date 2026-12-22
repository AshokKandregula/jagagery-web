/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import { configDefaults } from 'vitest/config'
import react from '@vitejs/plugin-react'

// The dev server proxies /api to the Django backend so the browser can call the
// API without CORS headaches during development.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': 'http://localhost:8000',
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test-setup.ts'],
    // Browser tests in e2e/ run under Playwright (`npm run e2e`), not Vitest.
    exclude: [...configDefaults.exclude, 'e2e/**'],
  },
})
