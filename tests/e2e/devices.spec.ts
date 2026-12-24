import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, type Page, test } from '@playwright/test'
import { encodePng } from '../../packages/export/src/png'

/** Every device has captures of its own. Mockups and films are the project's, whatever kits it has. */
const capture = (name: string, [width, height]: [number, number], blue: number) => {
  const rgba = new Uint8Array(width * height * 4).map((_, i) => [230, 90, blue, 255][i % 4]!)
  return { name, mimeType: 'image/png', buffer: Buffer.from(encodePng(rgba, width, height, false)) }
}
async function create(page: Page, name: string, type: string, files: ReturnType<typeof capture>[]) {
  await page.goto('/#/new')
  await page.getByLabel('Product name').fill(name)
  await page.getByLabel(type).check()
  await page.getByRole('button', { name: 'Create and add assets' }).click()
  await page.getByLabel('Drop everything here').setInputFiles(files)
  await expect(page.getByTestId('asset')).toHaveCount(files.length)
}

test('mockups and films need no kit, and each device shows only captures of its own', async ({ page }) => {
  await create(page, 'Own', 'iOS app', [
    capture('pro.png', [1320, 2868], 40),
    capture('small.png', [1206, 2622], 120),
    capture('pad.png', [2064, 2752], 200),
  ])
  await expect(page.getByLabel('Device of pro.png')).toHaveValue('iphone-pro')
  await expect(page.getByLabel('Device of small.png')).toHaveValue('iphone')
  await expect(page.getByLabel('Device of pad.png')).toHaveValue('ipad')

  // Straight from the assets, with no kit opened.
  await page.getByRole('link', { name: 'Make mockups' }).click()
  const list = page.locator('aside').first()
  const picker = list.getByRole('combobox', { name: 'Made for', exact: true })
  const uses = page.getByRole('region', { name: 'Assets' }).getByRole('button', { name: /^Use / })
  await expect(picker).toHaveValue('')
  const all = await list.getByRole('button', { pressed: false }).count()
  await picker.selectOption('iphone')
  await expect(list).toContainText('1 capture')
  await list.getByRole('button', { name: /^Solo/ }).click()
  await expect(uses).toHaveCount(1)
  await expect(uses).toHaveAccessibleName('Use small.png')
  expect(await list.getByRole('button', { pressed: false }).count()).toBeLessThan(all)

  await picker.selectOption('ipad')
  await expect(list.getByRole('button', { name: /^Solo/ })).toHaveCount(0)
  // One that has none says what to bring.
  await picker.selectOption('iphone-notch')
  await expect(list).toContainText('no captures yet. Add some of 1170 × 2532.')

  await picker.selectOption('iphone')
  await list.getByRole('button', { name: /^Solo/ }).click()
  await page.getByRole('button', { name: 'Export mockup' }).click()
  const dialog = page.getByRole('dialog', { name: 'Export result' })
  await expect(dialog).toContainText('3 files written', { timeout: 90_000 })
  await dialog.getByRole('button', { name: 'Close' }).click()
  const at = 'test-results-app/home/Own/exports'
  expect(readdirSync(at)).toEqual(['mockups'])
  expect(readdirSync(join(at, 'mockups'))).toEqual(['iphone'])
  expect(readdirSync(join(at, 'mockups/iphone')).sort()).toEqual(['solo-square.png', 'solo-tall.png', 'solo-wide.png'])

  // The device stays chosen among the films, which tablets have too.
  const rail = page.getByRole('navigation', { name: 'Sections' })
  await rail.getByRole('button', { name: 'cinematics', exact: true }).click()
  await expect(picker).toHaveValue('iphone')
  // The film on show is as it was, until it is clicked on this list.
  await list.getByRole('button', { name: /^Turntable/ }).click()
  await expect(page.getByRole('combobox', { name: 'Device phone' })).toHaveValue('iphone')
  await expect(uses).toHaveCount(1)
  await picker.selectOption('ipad')
  await expect(page.getByRole('combobox', { name: 'Device phone' })).toHaveValue('ipad')
  await expect(list.getByText('Promo films')).toHaveCount(0)
  await list.getByRole('button', { name: /^Hero/ }).click()
  await expect(page.getByRole('combobox', { name: 'Device phone' })).toHaveValue('ipad')
  await expect(page.getByRole('region', { name: 'Screens' })).toContainText('pad.png')
  await expect(uses).toHaveCount(1)
  await expect(page.getByRole('status').filter({ hasText: /^Saved$/ })).toBeVisible()
  const saved = JSON.parse(readFileSync('test-results-app/home/Own/project.json', 'utf8'))
  expect(Object.keys(saved.documents)).toEqual(['mockups'])
  await rail.getByRole('button', { name: 'kits', exact: true }).click()
  await expect(page.getByRole('link', { name: 'Open App Store kit' })).toBeVisible()
})
