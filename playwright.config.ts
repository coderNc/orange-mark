import { defineConfig } from '@playwright/test'
const production = !!process.env.OM_PREVIEW
const baseURL = production ? 'http://127.0.0.1:1421' : 'http://127.0.0.1:1420'
export default defineConfig({
  testDir: 'tests',
  testMatch: '**/*.spec.ts',
  workers: 1,
  use: {
    baseURL,
    channel: 'msedge',
    viewport: { width: 1440, height: 900 },
  },
  webServer: {
    command: production
      ? 'node node_modules/vite/bin/vite.js preview --host 127.0.0.1 --strictPort --port 1421'
      : 'node node_modules/vite/bin/vite.js',
    url: baseURL,
    reuseExistingServer: !production && !process.env.CI,
    timeout: 90000,
  },
})
