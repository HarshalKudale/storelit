import { existsSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { expect, type Page, test } from '@playwright/test'
import { askExport, exportNow, openExports, startExport, toArea, toDevice, toExports } from './pages'

/** Exports go on while one works elsewhere, one after another, and each as the project was when it was started. */

const home = 'test-results-app/home'
// The processor draws here, beside other tests.
const long = { timeout: 120_000 }

async function create(page: Page, name: string, files = ['logo.png', 'phone-1.png', 'phone-2.png']) {
  await page.goto('/#/new')
  await page.getByLabel('Product name').fill(name)
  await page.getByLabel('Android app').check()
  await page.getByRole('button', { name: 'Create and add assets' }).click()
  await page.getByLabel('Drop everything here').setInputFiles(files.map((f) => `fixtures/${f}`))
  await expect(page.getByTestId('asset')).toHaveCount(files.length)
}
const running = (page: Page) => page.getByRole('region', { name: 'Running' })
/** Only one canvas, in light that the processor can draw. */
async function asLittle(page: Page, kind: 'film' | 'mockup') {
  const sheet = await askExport(page)
  await expect(sheet.getByText('Seeing what light')).toHaveCount(0, long)
  await sheet.getByRole('radio', { name: /^Quick/ }).check()
  for (const size of ['Wide', kind === 'film' ? 'Tall' : 'Portrait'])
    await sheet.getByRole('checkbox', { name: size }).uncheck()
  return sheet
}

test('an export is what the project was when it began, whatever is done meanwhile', async ({ page }) => {
  await create(page, 'Before')
  await toDevice(page, 'Mockups', 'Google Pixel Style', 'Leaf shade')
  await exportNow(page, await asLittle(page, 'mockup'))
  const file = join(home, 'Before/exports/mockups/google-pixel/leaf-shade-square.png')
  const usual = readFileSync(file)
  // Whoever looks there has seen it.
  await openExports(page, 'Google Pixel Style Mockups')
  await expect(toExports(page)).toHaveText('Exports')
  await page.goBack()
  rmSync(file)

  await startExport(await askExport(page))
  await page.getByRole('combobox', { name: 'Light' }).selectOption('glow')
  await toArea(page, 'Assets')
  await page.getByRole('button', { name: 'Remove phone-1.png' }).click()
  await expect(page.getByTestId('asset')).toHaveCount(2)
  await create(page, 'After')
  // It is told in the other project as well, and says where it belongs.
  await expect(toExports(page)).toContainText('1 new', long)
  await toExports(page).click()
  const row = running(page).getByRole('listitem', { name: 'Leaf shade' })
  await expect(row).toContainText('in Before')
  await expect(row).toContainText('1 file written')
  expect(readFileSync(file).equals(usual)).toBe(true)
  await row.getByRole('button', { name: 'Dismiss Leaf shade' }).click()
  await expect(page.getByText('Nothing is exported yet')).toBeVisible()

  // What was changed there meanwhile is still changed.
  await page.goBack()
  await page.goto('/#/')
  await page.getByRole('link', { name: 'Before', exact: true }).click()
  await toArea(page, 'Assets')
  await expect(page.getByTestId('asset')).toHaveCount(2)
})

test('one after another: a closed sheet ends none, and one that is stopped only itself', async ({ page }) => {
  test.slow()
  await create(page, 'Queued')
  await toDevice(page, 'Cinematics', 'Google Pixel Style', 'Dummy film')
  await startExport(await asLittle(page, 'film'))
  await toDevice(page, 'Cinematics', 'Google Pixel Style', 'Turntable')
  const second = await askExport(page)
  await expect(second.getByRole('status', { name: 'Export time' })).toContainText('1 film', long)
  await second.getByRole('button', { name: 'Close' }).click()
  // Closed without exporting: the first goes on.
  await startExport(await askExport(page))
  await toDevice(page, 'Mockups', 'Google Pixel Style', 'Leaf shade')
  await startExport(await asLittle(page, 'mockup'))

  await toExports(page).click()
  const stop = page.getByRole('button', { name: 'Stop Turntable' })
  await expect(stop).toBeVisible()
  await stop.click()
  await expect(stop).toHaveCount(0, long)
  await expect(running(page)).toHaveCount(0, { timeout: 240_000 })
  const all = join(home, 'Queued/exports')
  expect(readdirSync(join(all, 'cinematics/google-pixel'))).toEqual(['dummy-film-square.mp4'])
  expect(readdirSync(join(all, 'mockups/google-pixel'))).toEqual(['leaf-shade-square.png'])
})

test('all presets of a device are exported at once, without those that are taken off the list', async ({ page }) => {
  await create(page, 'Whole')
  // A laptop has nothing to show, so each of its presets says what it lacks.
  await toDevice(page, 'Mockups', 'Dell XPS Style')
  const none = await askExport(page)
  await expect(none.getByRole('checkbox', { name: /^Laptop/ })).toBeDisabled()
  await expect(none.getByRole('checkbox', { name: /^Laptop/ })).toHaveAccessibleName(
    /Left out: needs a computer screenshot/,
  )
  await expect(none.getByRole('button', { name: 'Export', exact: true })).toBeDisabled()
  await none.getByRole('button', { name: 'Close' }).click()

  await toDevice(page, 'Mockups', 'Google Pixel Style')
  const sheet = await askExport(page)
  await expect(sheet.getByText('Seeing what light')).toHaveCount(0, long)
  await sheet.getByRole('checkbox', { name: /^All that are ready/ }).uncheck()
  await expect(sheet.getByRole('button', { name: 'Export', exact: true })).toBeDisabled()
  for (const name of [/^Solo/, /^Duo/]) await sheet.getByRole('checkbox', { name }).check()
  for (const size of ['Square', 'Portrait']) await sheet.getByRole('checkbox', { name: size }).uncheck()
  await expect(sheet.getByRole('status', { name: 'Export time' })).toContainText('2 pictures.')
  await startExport(sheet)
  await expect(toExports(page)).toContainText('2 new', long)

  const files = await openExports(page, 'Google Pixel Style Mockups')
  await expect(toExports(page)).toHaveText('Exports')
  await expect(files.getByRole('listitem')).toHaveText([/^New.*duo-wide\.png/, /^New.*solo-wide\.png/])
  await files.getByRole('button', { name: /solo-wide\.png/ }).click()
  const viewer = page.getByRole('dialog', { name: 'solo-wide.png' })
  await expect
    .poll(() => viewer.getByRole('img').evaluate((i: HTMLImageElement) => [i.naturalWidth, i.naturalHeight]))
    .toEqual([2400, 1350])
  await viewer.getByRole('button', { name: 'Close' }).click()

  // What was left out in the sheet stays so for this device's kind, and the picture can still be looked at.
  await files.getByRole('link', { name: 'Open in editor' }).click()
  await page.getByRole('main').getByRole('link', { name: 'Solo', exact: true }).click()
  await page.getByRole('button', { name: 'Portrait' }).click()
  await expect(page.getByRole('button', { name: 'Portrait 1' })).toBeVisible()
  expect(existsSync(join(home, 'Whole/exports/mockups/google-pixel/solo-tall.png'))).toBe(false)
})

test('a sheet that is left in the middle of a preview leaves nothing behind', async ({ page }) => {
  await create(page, 'Hasty')
  await toDevice(page, 'Cinematics', 'Google Pixel Style', 'Dummy film')
  const film = page.locator('[data-testid=film][data-frame]')
  await expect(film).toBeVisible(long)
  const sheet = await asLittle(page, 'film')
  await sheet.getByRole('button', { name: 'Preview this frame' }).click()
  await startExport(sheet)
  // The editor draws again at once, and the export is made beside it.
  const at = await film.getAttribute('data-frame')
  await page.getByRole('slider', { name: 'Time' }).press('Home')
  await expect(film).not.toHaveAttribute('data-frame', at!, long)
  await expect(toExports(page)).toContainText('1 new', long)
  // What was found out in the sheet is still right, or found out now.
  const again = await askExport(page)
  await expect(again.getByRole('status', { name: 'Export time' })).toContainText(/bout |ess than /, long)
})

test('files that show an Apple device say so for as long as they are there', async ({ page }) => {
  const words = /marketing guidelines/
  await create(page, 'Orchard', ['logo.png'])
  await toDevice(page, 'Mockups', 'iPhone Pro Model')
  await page.getByLabel('Add captures for iPhone Pro Model').setInputFiles('fixtures/phone-1.png')
  await expect(page.getByRole('main').getByText(words)).toBeVisible()
  const all = await askExport(page)
  await expect(all.getByText('Seeing what light')).toHaveCount(0, long)
  await all.getByRole('checkbox', { name: /^All that are ready/ }).uncheck()
  await expect(all.getByText(words)).toHaveCount(0)
  await all.getByRole('checkbox', { name: /^Solo/ }).check()
  await expect(all.getByRole('region', { name: 'Before you export' })).toContainText(words)
  await exportNow(page, all)
  await expect(await openExports(page, 'iPhone Pro Model Mockups')).toContainText(words)
  await page.reload()
  const files = page.getByRole('region', { name: 'iPhone Pro Model Mockups', exact: true })
  await expect(files.getByRole('listitem').filter({ hasText: 'solo-wide.png' })).toBeVisible()
  await expect(files.getByText(words)).toBeVisible()
})
