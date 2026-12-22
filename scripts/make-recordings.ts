// Writes fixtures/recordings/: the sample products in use, so that films can be made and tested with files we own.
// Run: node scripts/make-recordings.ts
import { mkdirSync, writeFileSync } from 'node:fs'
import { chromium } from '@playwright/test'
import { createServer } from 'vite'
import type { Play } from './recordings/page.ts'
import { readSample } from './samples/read.ts'

const screens = (id: string, kind: string, order: number[]) => {
  const files = readSample(id).files.filter((f) => f.asset.name.startsWith(kind))
  return order.map((n) => `/${files[n - 1]!.path}`)
}
const plays: Record<string, Play> = {
  phone: {
    files: screens('loam', 'phone', [1, 3, 5, 6, 2, 4]),
    width: 720,
    height: 1600,
    how: 'push',
    presses: [
      [0.5, 0.5],
      [0.5, 0.86],
      [0.3, 0.8],
      [0.4, 0.94],
      [0.62, 0.94],
      [0.5, 0.5],
    ],
  },
  tablet: {
    files: screens('halfpace', 'tablet', [1, 2, 3, 4, 5, 6]),
    width: 1032,
    height: 1376,
    how: 'push',
    presses: [
      [0.8, 0.45],
      [0.06, 0.4],
      [0.06, 0.45],
      [0.06, 0.5],
      [0.06, 0.55],
      [0.5, 0.5],
    ],
  },
  desktop: {
    files: screens('penmark', 'desktop', [1, 4, 2, 3, 5, 6]),
    width: 1280,
    height: 800,
    how: 'swap',
    presses: [
      [0.86, 0.3],
      [0.1, 0.2],
      [0.1, 0.26],
      [0.1, 0.5],
      [0.3, 0.5],
      [0.6, 0.6],
    ],
  },
}
const port = 4196
const vite = await createServer({
  configFile: false,
  root: '.',
  logLevel: 'error',
  server: { host: '127.0.0.1', port, strictPort: true, hmr: false, watch: null },
  optimizeDeps: { entries: ['scripts/recordings/index.html'] },
})
await vite.listen()
const browser = await chromium.launch()
mkdirSync('fixtures/recordings', { recursive: true })
await Promise.all(
  Object.entries(plays).map(async ([name, input]) => {
    const page = await browser.newPage()
    page.on('pageerror', (e) => console.error(e))
    await page.goto(`http://127.0.0.1:${port}/scripts/recordings/index.html`)
    await page.waitForFunction(() => 'play' in window, undefined, { timeout: 15000 })
    const data = await page.evaluate((i) => (window as unknown as { play(i: Play): Promise<string> }).play(i), input)
    writeFileSync(`fixtures/recordings/${name}.mp4`, Buffer.from(data, 'base64'))
  }),
)
await browser.close()
await vite.close()
