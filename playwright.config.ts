import { defineConfig } from '@playwright/test'

// The machine on GitHub has two processors and no graphics card, so 3D takes many times as long there.
const slow = !!process.env.CI

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: slow ? 300_000 : 120_000,
  expect: { timeout: slow ? 45_000 : 5_000 },
  // Every test makes a project of its own.
  fullyParallel: true,
  workers: slow ? 1 : 4,
  use: {
    // Something that cannot be clicked fails soon, not when the whole test runs out of time.
    actionTimeout: slow ? 60_000 : 15_000,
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
