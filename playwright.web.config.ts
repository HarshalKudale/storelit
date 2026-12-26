import { defineConfig, devices } from '@playwright/test'

/** The web version as it is published: the built files under /storelit/, from a server that does nothing but send them. */
export default defineConfig({
  testDir: 'tests/web',
  outputDir: 'test-results-web/output',
  timeout: 120_000,
  fullyParallel: true,
  workers: 4,
  use: { actionTimeout: 15_000, baseURL: 'http://127.0.0.1:4196/storelit/', viewport: { width: 1440, height: 900 } },
  projects: [
    {
      name: 'chromium',
      // Drawing in software, as in playwright.config.ts.
      use: { launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] } },
    },
    { name: 'firefox', use: { browserName: devices['Desktop Firefox'].defaultBrowserType } },
  ],
  webServer: {
    command: 'node tests/web/serve.mjs',
    url: 'http://127.0.0.1:4196/storelit/',
    reuseExistingServer: false,
    timeout: 120_000,
  },
})
