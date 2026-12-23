import { readFile } from 'node:fs/promises'
import { expect, type Page, test } from '@playwright/test'

/** The files of a project can be put right without starting over. */
async function start(page: Page, name: string, types: string[], files: string[]) {
  await page.goto('/#/new')
  await page.getByLabel('Product name').fill(name)
  for (const t of types) await page.getByLabel(t).check()
  await page.getByRole('button', { name: 'Create and add assets' }).click()
  await page.locator('input[type=file]').first().setInputFiles(files)
  await expect(page.getByTestId('asset')).toHaveCount(files.length)
}
const names = (page: Page) => page.getByTestId('asset').locator('p.font-semibold').allTextContents()
const saved = (page: Page) => expect(page.getByRole('status')).toHaveText('Saved')

test('files are put in order, taken out and brought back', async ({ page }) => {
  await start(
    page,
    'Order',
    ['Android app'],
    ['phone-1', 'phone-2', 'phone-3'].map((n) => `fixtures/${n}.png`),
  )
  await page.getByRole('button', { name: 'Move phone-3.png earlier' }).click()
  expect(await names(page)).toEqual(['phone-1.png', 'phone-3.png', 'phone-2.png'])
  const cards = page.getByTestId('asset')
  await cards.nth(0).dragTo(cards.nth(2))
  expect(await names(page)).toEqual(['phone-3.png', 'phone-2.png', 'phone-1.png'])
  await page.getByRole('button', { name: 'Remove phone-2.png' }).click()
  await expect(cards).toHaveCount(2)
  await page.keyboard.press('Control+z')
  await expect(cards).toHaveCount(3)
  await page.getByRole('button', { name: 'Undo' }).click()
  expect(await names(page)).toEqual(['phone-1.png', 'phone-3.png', 'phone-2.png'])
  await saved(page)
  await page.reload()
  await expect(cards).toHaveCount(3)
  expect(await names(page)).toEqual(['phone-1.png', 'phone-3.png', 'phone-2.png'])

  // The order is the order of the pictures.
  await page.getByRole('link', { name: 'Show my kits' }).click()
  await page.getByRole('link', { name: 'Open Play Store kit' }).click()
  await page.getByRole('button', { name: 'Phone screenshots 2', exact: true }).click()
  await page
    .getByRole('button', { name: /^Screenshot/ })
    .first()
    .click()
  await expect(page.getByRole('toolbar', { name: 'Layer options' })).toContainText('phone-3.png')
})

test('a wrong guess is put right, and a file is replaced by another', async ({ page }) => {
  await start(page, 'Right', ['Android app', 'iOS app'], ['fixtures/logo.png', 'fixtures/phone-1.png'])
  const use = page.getByLabel('Use of phone-1.png')
  await expect(use).toHaveValue('android')
  await use.selectOption('logo')
  await expect(page.getByLabel('Use of logo.png')).toHaveValue('spare')
  await page.getByLabel('Use of logo.png').selectOption('logo')
  await expect(use).toHaveValue('spare')
  await use.selectOption('ios')
  await expect(use).toHaveValue('ios')
  await expect(page.getByText('✓ App Store')).toBeVisible()

  await page.getByLabel('Replace phone-1.png').setInputFiles('fixtures/phone-5.png')
  await expect(page.getByLabel('Use of phone-5.png')).toHaveValue('ios')
  await expect(page.getByTestId('asset')).toHaveCount(2)
  await page.getByLabel('Replace phone-5.png').setInputFiles('fixtures/recordings/phone.mp4')
  await expect(page.getByRole('alert')).toContainText('not a video')

  // Some systems do not say what a file is.
  await page
    .getByLabel('Drop iOS files here')
    .setInputFiles({ name: 'plain.png', mimeType: '', buffer: await readFile('fixtures/phone-2.png') })
  await expect(page.getByLabel('Use of plain.png')).toHaveValue('ios')
  await saved(page)
})
