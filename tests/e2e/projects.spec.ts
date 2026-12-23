import { mkdtempSync, readdirSync, readFileSync, renameSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { expect, type Page, test } from '@playwright/test'

/** Projects are folders that people rename, move and copy. */
async function create(page: Page, name: string) {
  await page.goto('/#/new')
  await page.getByLabel('Product name').fill(name)
  await page.getByLabel('Android app').check()
  await page.getByRole('button', { name: 'Create and add assets' }).click()
  await page.getByLabel('Drop everything here').setInputFiles(['fixtures/logo.png', 'fixtures/phone-1.png'])
  await expect(page.getByTestId('asset')).toHaveCount(2)
  await expect(page.getByRole('status')).toHaveText('Saved')
}
const row = (page: Page, text: string) => page.getByTestId('project').filter({ hasText: text })
const home = 'test-results-app/home'

test('a project is renamed and gets another kind, and that can be undone', async ({ page }) => {
  await create(page, 'Working title')
  await page.getByRole('link', { name: 'Project', exact: true }).click()
  await page.getByLabel('Product name').fill('')
  await page.getByLabel('Product name').fill('Final name')
  await page.getByLabel('One-line description').fill('Now with words')
  await page.getByLabel('Chrome extension').check()
  await expect(page.getByRole('status')).toHaveText('Saved')
  await page.getByRole('link', { name: 'Kits', exact: true }).click()
  await expect(page.getByRole('link', { name: 'Open Chrome Web Store kit' })).toBeVisible()
  await page.goto('/#/')
  await expect(row(page, 'Final name')).toContainText('Now with words')
  // The folder keeps its name.
  expect(JSON.parse(readFileSync(join(home, 'Working title/project.json'), 'utf8')).name).toBe('Final name')
  await row(page, 'Final name').getByRole('link', { name: 'Final name' }).click()
  await page.getByRole('link', { name: 'Project', exact: true }).click()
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
