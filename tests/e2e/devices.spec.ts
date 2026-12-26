import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, type Page, test } from '@playwright/test'
import { encodePng } from '../../packages/export/src/png'
import { cell, exportNow, path, saved, toArea, toDevice, uses } from './pages'

/** Every device has captures of its own, and borrows those of others. Mockups and films are the project's, whatever kits it has. */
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

test('mockups and films need no kit, and each device shows captures of its own first', async ({ page }) => {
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
  const device = (name: string) => page.getByRole('main').getByRole('link', { name, exact: true })
  await expect(device('iPhone Base Model')).toContainText('1 capture')
  await expect(device('Samsung Fold Style')).toContainText('no captures')
  await expect(device('Google Pixel Style')).toContainText('captures of iPhone Base Model')
  // One that is no longer offered is not there.
  await expect(device('Plain Phone')).toHaveCount(0)
  for (const name of ['iPhone Notch Model', 'iPhone Air Model', 'Samsung Base Style'])
    await expect(device(name)).toHaveCount(1)
  await device('iPhone Base Model').click()
  await page.getByRole('main').getByRole('link', { name: 'Solo', exact: true }).click()
  const offered = uses(page)
  await expect(offered).toHaveCount(2)
  await expect(offered.first()).toHaveAccessibleName('Use small.png')
  await expect(offered.first()).toHaveAttribute('aria-pressed', 'true')
  await expect(offered.last()).toHaveAttribute('title', /pro\.png.*from iPhone Pro Model/)

  expect(await exportNow(page)).toBe('Solo: 3 files written')
  const at = 'test-results-app/home/Own/exports'
  expect(readdirSync(at)).toEqual(['mockups'])
  expect(readdirSync(join(at, 'mockups'))).toEqual(['iphone'])
  expect(readdirSync(join(at, 'mockups/iphone')).sort()).toEqual(['solo-square.png', 'solo-tall.png', 'solo-wide.png'])

  // A tablet has presets of its own. One that has no captures says whose it shows, or what to bring.
  await toDevice(page, 'Mockups', 'Apple iPad Style')
  await expect(page.getByRole('link', { name: 'Solo', exact: true })).toHaveCount(0)
  await toDevice(page, 'Mockups', 'Samsung Tab Style')
  await expect(page.getByRole('main')).toContainText(
    'No captures of its own, so it shows those of Apple iPad Style. Ideal: 1752 × 2800',
  )
  await toDevice(page, 'Mockups', 'Dell XPS Style')
  await expect(page.getByRole('main')).toContainText('No captures yet. Add some, ideally 2880 × 1800')

  await toDevice(page, 'Cinematics', 'Apple iPad Style')
  await expect(page.getByRole('region', { name: 'With words' })).toHaveCount(0)
  await page.getByRole('link', { name: 'Hero', exact: true }).click()
  await expect(page.getByRole('region', { name: 'Screens' })).toContainText('pad.png')
  await cell(page, 'Tablet', 'Turn').click()
  await expect(offered).toHaveCount(1)
  await expect(path(page)).toHaveText(/Cinematics.*Apple iPad Style.*Hero/)
  await toArea(page, 'Store Kits')
  await expect(page.getByRole('link', { name: 'Open App Store kit' })).toBeVisible()
  // Looking changes nothing.
  await saved(page)
  const onDisk = JSON.parse(readFileSync('test-results-app/home/Own/project.json', 'utf8'))
  expect(Object.keys(onDisk.documents)).toEqual([])
})
