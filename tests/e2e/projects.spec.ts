import { mkdtempSync, readdirSync, readFileSync, renameSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { expect, type Page, test } from '@playwright/test'
import { toArea } from './pages'

/** Projects are folders that people rename, move and copy. */
async function create(page: Page, name: string, type = 'Android app') {
  await page.goto('/#/new')
  await page.getByLabel('Product name').fill(name)
  await page.getByLabel(type).check()
  await page.getByRole('button', { name: 'Create and add assets' }).click()
  await page.getByLabel('Drop everything here').setInputFiles(['fixtures/logo.png', 'fixtures/phone-1.png'])
  await expect(page.getByTestId('asset')).toHaveCount(2)
  await expect(page.getByRole('status')).toHaveText('Saved')
}
const row = (page: Page, text: string) => page.getByTestId('project').filter({ hasText: text })
const home = 'test-results-app/home'

test('a project is renamed and gets another kind, and that can be undone', async ({ page }) => {
  await create(page, 'Working title')
  await toArea(page, 'Overview')
  await page.getByRole('link', { name: 'Details' }).click()
  await page.getByLabel('Product name').fill('')
  await page.getByLabel('Product name').fill('Final name')
  await page.getByLabel('One-line description').fill('Now with words')
  await page.getByLabel('Chrome extension').check()
  await expect(page.getByRole('status')).toHaveText('Saved')
  await toArea(page, 'Store Kits')
  await expect(page.getByRole('link', { name: 'Open Chrome Web Store kit' })).toBeVisible()
  await page.goto('/#/')
  await expect(row(page, 'Final name')).toContainText('Now with words')
  // The folder keeps its name.
  expect(JSON.parse(readFileSync(join(home, 'Working title/project.json'), 'utf8')).name).toBe('Final name')
  await row(page, 'Final name').getByRole('link', { name: 'Final name' }).click()
  await page.getByRole('link', { name: 'Details' }).click()
  await page.getByLabel('Chrome extension').uncheck()
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(page.getByLabel('Chrome extension')).toBeChecked()
})

test('a moved project is found again, and a copy is a project of its own', async ({ page }) => {
  await create(page, 'Wanderer')
  await page.goto('/#/')
  await expect(row(page, 'Wanderer').locator('img')).toHaveCount(2)
  await page.getByRole('button', { name: 'Copy Wanderer' }).click()
  await expect(row(page, 'Wanderer')).toHaveCount(2)
  expect(readdirSync(join(home, 'Wanderer copy')).sort()).toEqual(['assets', 'project.json'])

  const to = join(mkdtempSync(resolve('test-results-app/moved-')), 'Wanderer')
  renameSync(join(home, 'Wanderer'), to)
  await page.reload()
  const lost = row(page, 'folder not found').filter({ hasText: 'Wanderer' })
  await lost.getByLabel('Where is it now?').fill(join(home, 'Wanderer copy'))
  await lost.getByRole('button', { name: 'Find' }).click()
  await expect(page.getByRole('alert')).toBeVisible()
  await lost.getByLabel('Where is it now?').fill(to)
  await lost.getByRole('button', { name: 'Find' }).click()
  await expect(lost).toHaveCount(0)
  await expect(page.getByRole('alert')).toHaveCount(0)
  await row(page, to).getByRole('link', { name: 'Wanderer' }).click()
  await toArea(page, 'Assets')
  await expect(page.getByTestId('asset')).toHaveCount(2)

  // Taken off the list and opened from its folder.
  await page.goto('/#/')
  await row(page, to).getByRole('button', { name: 'Remove from list' }).click()
  await expect(row(page, to)).toHaveCount(0)
  await page.getByRole('button', { name: 'Open a folder…' }).click()
  await page.getByLabel(/^Folder of a project/).fill(to)
  await page.getByRole('button', { name: 'Open', exact: true }).click()
  await expect(page.getByTestId('asset')).toHaveCount(2)
})

test('the kits page shows where each kit stands and exports them all', async ({ page }) => {
  await create(page, 'Overview')
  await page.getByRole('link', { name: 'Show my kits' }).click()
  const kits = page.locator('section').filter({ has: page.getByRole('link', { name: /^Open .* kit$/ }) })
  // The product's own store comes first.
  await expect(kits.first()).toHaveAttribute('aria-label', 'Play Store')
  const play = page.getByRole('region', { name: 'Play Store' })
  const hunt = page.getByRole('region', { name: 'Product Hunt' })
  await expect(play).toContainText('7 need a screenshot')
  await expect(play).toContainText('Not exported yet')
  await expect(hunt.locator('canvas').first()).toBeVisible()

  await page.getByRole('button', { name: 'Export all kits' }).click()
  const dialog = page.getByRole('dialog', { name: 'Export result' })
  await expect(dialog).toBeVisible({ timeout: 90_000 })
  const names = await dialog.locator('section').evaluateAll((all) => all.map((s) => s.getAttribute('aria-label')))
  expect(names.slice(0, 1)).toEqual(['Play Store'])
  expect(names).toEqual(expect.arrayContaining(['Product Hunt', 'Gumroad', 'Links and social']))
  await dialog.getByRole('button', { name: 'Close' }).click()
  await expect(hunt).toContainText(/Exported .*, \d+ files?/)
  expect(readdirSync(join(home, 'Overview/exports/product-hunt'))).toContain('thumbnail-240.png')
})

test('Apple’s guidelines are named wherever an Apple-style device is drawn', async ({ page }) => {
  await create(page, 'Orchard', 'iOS app')
  await page.getByRole('link', { name: 'Show my kits' }).click()
  const notes = page.getByRole('region', { name: 'Before you upload' }).getByRole('listitem')
  const store = notes.filter({ hasText: 'App Store: ' })
  const launch = notes.filter({ hasText: 'Gumroad, Links and social, Product Hunt: ' })
  await expect(store).toContainText('marketing guidelines')
  await expect(launch).toContainText('marketing guidelines')
  await page.getByRole('button', { name: 'Export all kits' }).click()
  const dialog = page.getByRole('dialog', { name: 'Export result' })
  await expect(dialog).toBeVisible({ timeout: 90_000 })
  for (const kit of ['App Store', 'Gumroad'])
    await expect(dialog.getByRole('region', { name: kit, exact: true })).toContainText('marketing guidelines')
  await dialog.getByRole('button', { name: 'Close' }).click()

  await page.getByRole('link', { name: 'Open App Store kit' }).click()
  await page.getByRole('checkbox', { name: 'Device frames' }).uncheck()
  await toArea(page, 'Store Kits')
  await expect(launch).toBeVisible()
  await expect(store).toHaveCount(0)
})
