import { readFile } from 'node:fs/promises'
import { expect, type Page, test } from '@playwright/test'
import { unzipSync } from 'fflate'
import { sha256 } from './util'

const files = ['logo.png', 'desktop-1.png', 'desktop-2.png', 'desktop-3.png', 'desktop-4.png', 'desktop-5.png'].map(
  (f) => `fixtures/${f}`,
)

async function makeProject(page: Page, platforms: string[]) {
  await page.goto('/')
  await page.getByLabel('Name').fill('Sample App')
  await page.getByLabel('One-line tagline').fill('Keeps your tabs in order')
  for (const p of platforms) await page.getByLabel(p).check()
  await page.getByRole('button', { name: 'Create project' }).click()
  await page.locator('input[type=file][multiple]').setInputFiles(files)
  await expect(page.getByTestId('asset')).toHaveCount(6)
  await page.getByRole('link', { name: 'Next: order the shots' }).click()
  await expect(page.getByTestId('shot')).toHaveCount(5)
  for (let i = 1; i <= 5; i++) await page.getByLabel(`Headline ${i}`).fill(`Find any tab in a second, number ${i}`)
}

async function exportZip(page: Page) {
  await page.getByRole('link', { name: '3. Kit and export' }).click()
  await page.getByRole('button', { name: 'Export', exact: true }).click()
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Download ZIP' }).click()
  return unzipSync(new Uint8Array(await readFile(await (await download).path())))
}

/** Width, height and colour type straight from the bytes. */
const header = (b: Uint8Array) => {
  const v = new DataView(b.buffer, b.byteOffset)
  return [v.getUint32(16), v.getUint32(20), b[25]]
}
const shots = (store: string, n = 5) =>
  Object.fromEntries(Array.from({ length: n }, (_, i) => [`${store}/screenshot-0${i + 1}.png`, [1280, 800, 2]]))

const expected = {
  Chrome: {
    ...shots('chrome-web-store'),
    'chrome-web-store/icon-128.png': [128, 128, 6],
    'chrome-web-store/promo-small-440x280.png': [440, 280, 2],
    'chrome-web-store/promo-marquee-1400x560.png': [1400, 560, 2],
  },
  Firefox: {
    ...shots('firefox-addons'),
    'firefox-addons/icon-32.png': [32, 32, 6],
    'firefox-addons/icon-64.png': [64, 64, 6],
  },
}

for (const [platform, images] of Object.entries(expected)) {
  test(`${platform}: empty project to ZIP`, async ({ page }) => {
    await makeProject(page, [platform])
    const zip = await exportZip(page)
    const png = Object.entries(zip).filter(([name]) => name.endsWith('.png'))
    expect(Object.fromEntries(png.map(([name, bytes]) => [name, header(bytes)]))).toEqual(images)
    expect('firefox-addons/listing.txt' in zip).toBe(platform === 'Firefox')
    await expect(page.getByRole('region', { name: 'Export result' }).locator('.text-bad')).toHaveCount(0)
  })
}

test('nothing is requested from another origin', async ({ page, context }) => {
  const outside: string[] = []
  context.on('request', (r) => {
    const url = new URL(r.url())
    if (/^https?:|^wss?:/.test(url.protocol) && url.origin !== 'http://127.0.0.1:4173') outside.push(r.url())
  })
  const violations: string[] = []
  page.on('console', (m) => /Content Security Policy/i.test(m.text()) && violations.push(m.text()))
  await makeProject(page, ['Chrome', 'Firefox'])
  await exportZip(page)
  expect(outside).toEqual([])
  expect(violations).toEqual([])
  await expect(
    page.evaluate(() =>
      fetch('https://example.com').then(
        () => 'allowed',
        () => 'blocked',
      ),
    ),
  ).resolves.toBe('blocked')
})

test('a project survives a reload and a backup restores into a clean profile', async ({ page, browser }) => {
  await makeProject(page, ['Chrome'])
  await expect(page.getByRole('status')).toHaveText('Saved')
  await page.reload()
  await expect(page.getByLabel('Headline 5')).toHaveValue('Find any tab in a second, number 5')
  await page.getByRole('link', { name: '3. Kit and export' }).click()

  const backup = async (p: Page) => {
    const download = p.waitForEvent('download')
    await p.getByRole('button', { name: 'Back up project' }).click()
    const path = await (await download).path()
    return { path, entries: unzipSync(new Uint8Array(await readFile(path))) }
  }
  const digest = (entries: Record<string, Uint8Array>) =>
    Object.fromEntries(Object.entries(entries).map(([k, v]) => [k, sha256(v)]))
  const first = await backup(page)
  expect(Object.keys(first.entries)).toHaveLength(7)

  const clean = await browser.newContext()
  const other = await clean.newPage()
  await other.goto('/')
  await expect(other.getByText('None yet')).toBeVisible()
  await other
    .locator('input[accept=".zip"]')
    .setInputFiles({ name: 'b.zip', mimeType: 'application/zip', buffer: await readFile(first.path) })
  await expect(other.getByTestId('asset')).toHaveCount(6)
  await other.getByRole('link', { name: '3. Kit and export' }).click()
  expect(digest((await backup(other)).entries)).toEqual(digest(first.entries))
  await clean.close()
})

test('a headline that cannot fit is an error and the file is left out', async ({ page }) => {
  await makeProject(page, ['Chrome'])
  await page.getByLabel('Headline 1').fill('An extraordinarily long headline '.repeat(8))
  const zip = await exportZip(page)
  expect(zip['chrome-web-store/screenshot-01.png']).toBeUndefined()
  await expect(page.getByRole('region', { name: 'Export result' })).toContainText('too long for this layout')
})
