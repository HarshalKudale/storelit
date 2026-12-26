import { expect, test } from '@playwright/test'
import { encodePng } from '../../packages/export/src/png'
import { saved } from '../e2e/pages'
import { add, create, phones } from './ways'

const ROOM = 4 * 1024 * 1024
// Chromium is told below, once there is a page to tell it about.
test.use({
  launchOptions: async ({ browserName, launchOptions }, use) =>
    use(
      browserName === 'firefox'
        ? { firefoxUserPrefs: { 'dom.quotaManager.temporaryStorage.fixedLimit': ROOM / 1024 } }
        : launchOptions,
    ),
})

/** Noise, which cannot be made smaller. */
function large() {
  const [width, height] = [1600, 1600]
  const pixels = new Uint8ClampedArray(width * height * 4)
  let n = 1
  for (let i = 0; i < pixels.length; i++) {
    n = (n * 48271) % 2147483647
    pixels[i] = i % 4 === 3 ? 255 : n & 255
  }
  return { name: 'large.png', mimeType: 'image/png', buffer: Buffer.from(encodePng(pixels, width, height, false)) }
}

test('says so when a file does not fit, and goes on with what does', async ({ page, context, browserName }) => {
  if (browserName === 'chromium') {
    await page.goto('./icon-192.png')
    const browser = await context.newCDPSession(page)
    await browser.send('Storage.overrideQuotaForOrigin', { origin: new URL(page.url()).origin, quotaSize: ROOM })
  }
  await create(page, 'Full')
  await add(page, [phones[0]!])
  const file = large()
  expect(file.buffer.length).toBeGreaterThan(ROOM)
  await page.getByLabel('Drop everything here').setInputFiles(file)
  await expect(page.getByRole('alert')).toContainText('large.png: There is no more room for Storelit in this browser')
  await expect(page.getByTestId('asset')).toHaveCount(1)
  await page.getByLabel('Drop everything here').setInputFiles([phones[1]!])
  await expect(page.getByTestId('asset')).toHaveCount(2)
  await saved(page)
  await page.reload()
  await expect(page.getByTestId('asset').getByRole('img')).toHaveCount(2)
})
