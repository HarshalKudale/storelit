import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    include: ['packages/**/*.test.ts', 'apps/**/*.test.ts'],
    // Many of them measure a film or a mockup from start to end. The machine on GitHub takes several times as long for that.
    testTimeout: 60_000,
  },
})
