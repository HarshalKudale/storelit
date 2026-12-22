import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 120_000,
  // Every test makes a project of its own.
  fullyParallel: true,
  workers: 4,
  use: {
    baseURL: 'http://127.0.0.1:4199',
    viewport: { width: 1440, height: 900 },
    // Drawing in software, so that 3D is tested on machines without a graphics card too.
    launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] },
  },
  webServer: {
    command: 'node tests/e2e/serve.mjs',
    url: 'http://127.0.0.1:4199/api/ping',
    reuseExistingServer: false,
    timeout: 120_000,
  },
})
