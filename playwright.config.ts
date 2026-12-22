import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 90_000,
  // One pinned Chromium (the version that ships with this Playwright), drawing in software.
  use: {
    baseURL: 'http://127.0.0.1:4173',
    launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] },
  },
  expect: { toHaveScreenshot: { threshold: 0.05, maxDiffPixelRatio: 0.001 } },
  snapshotPathTemplate: 'tests/e2e/snapshots/{arg}{ext}',
  webServer: {
    command: 'HARNESS=1 pnpm build && pnpm preview --host 127.0.0.1',
    url: 'http://127.0.0.1:4173',
    reuseExistingServer: false,
    timeout: 120_000,
  },
})
