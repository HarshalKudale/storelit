import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 120_000,
  workers: 1,
  use: { baseURL: 'http://127.0.0.1:4199', viewport: { width: 1440, height: 900 } },
  webServer: {
    command: 'node tests/e2e/serve.mjs',
    url: 'http://127.0.0.1:4199/api/ping',
    reuseExistingServer: false,
    timeout: 120_000,
  },
})
