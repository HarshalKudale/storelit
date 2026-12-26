import { readFileSync } from 'node:fs'
import { expect, type Page, test } from '@playwright/test'
import { encodePng } from '../../packages/export/src/png'
import { askExport, saved, toArea, toDevice } from './pages'

/** How a screenshot lies on a screen of another shape, and what is said where it is drawn larger than it is. */
const capture = (name: string, [width, height]: [number, number]) => {
  const rgba = new Uint8Array(width * height * 4).map((_, i) => [40, 90, 200, 255][i % 4]!)
  return { name, mimeType: 'image/png', buffer: Buffer.from(encodePng(rgba, width, height, false)) }
}
async function create(page: Page, name: string, file: ReturnType<typeof capture>) {
  await page.goto('/#/new')
  await page.getByLabel('Product name').fill(name)
  await page.getByLabel('Android app').check()
  await page.getByRole('button', { name: 'Create and add assets' }).click()
  await page.getByLabel('Drop everything here').setInputFiles([file])
  await expect(page.getByTestId('asset')).toHaveCount(1)
}
// The processor draws here, beside other tests.
const long = { timeout: 60_000 }
const toSolo = (page: Page) => toDevice(page, 'Mockups', 'Google Pixel Style', 'Solo')

test('a card says whether its screenshot fills other screens or is shown whole', async ({ page }) => {
  await create(page, 'Fits', capture('old.png', [1080, 1920]))
  const onDisk = () => JSON.parse(readFileSync('test-results-app/home/Fits/project.json', 'utf8')).assets[0].fit
  const fit = page.getByRole('combobox', { name: 'Fit of old.png' })
  await expect(fit).toHaveValue('')
  const all = page.locator('body')
  await toSolo(page)
  await expect(all).toContainText(/so \d+% of it stays empty/)

  await toArea(page, 'Assets')
  await fit.selectOption({ label: 'Always fill the screen' })
  await saved(page)
  expect(onDisk()).toBe('fill')
  await toSolo(page)
  await expect(all).not.toContainText('stays empty')

  await toArea(page, 'Assets')
  await expect(fit).toHaveValue('fill')
  await fit.selectOption('')
  await saved(page)
  expect(onDisk()).toBeUndefined()
})

test('a small screenshot is said to look soft, in mockups, films and before an export', async ({ page }) => {
  await create(page, 'Small', capture('tiny.png', [360, 800]))
  await toSolo(page)
  const all = page.locator('body')
  const soft = /“tiny\.png” is 360 × 800 px and drawn ([\d.]+) times as large here, so it looks soft/
  await expect(all).toContainText(soft)
  // A film is measured once it is drawn, which takes long without a graphics card.
  await toDevice(page, 'Cinematics', 'Google Pixel Style', 'Hero')
  await expect(all).toContainText(soft, long)
  const times = async (text: Promise<string | null>) => Number(soft.exec((await text)!)![1])
  const small = await times(all.textContent())

  const sheet = await askExport(page)
  const known = sheet.getByRole('region', { name: 'Before you export' })
  await expect(known).toContainText(soft, long)
  expect(await times(known.textContent())).toBe(small)
  await expect(sheet.getByText('Seeing what light')).toHaveCount(0, long)
  await sheet.getByRole('radio', { name: /^Custom/ }).check()
  await sheet.getByRole('combobox', { name: 'Size' }).selectOption('4k')
  await expect(async () => expect(await times(known.textContent())).toBeCloseTo(small * 2, 0)).toPass(long)
  await expect(known).toContainText('or export in a lower resolution')
})
