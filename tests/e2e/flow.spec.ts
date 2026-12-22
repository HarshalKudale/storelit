import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { expect, type Page, test } from '@playwright/test'

const phones = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => `fixtures/phone-${n}.png`)
const desktops = [1, 2, 3, 4, 5].map((n) => `fixtures/desktop-${n}.png`)

async function create(page: Page, name: string, types: string[]) {
  await page.goto('/#/new')
  await page.getByLabel('Product name').fill(name)
  await page.getByLabel('One-line description').fill('Maps that work anywhere')
  for (const t of types) await page.getByLabel(t).check()
  await page.getByRole('button', { name: 'Create and add assets' }).click()
}
const openKit = async (page: Page, name: string) => {
  await page.getByRole('link', { name: 'Show my kits' }).click()
  await page.getByRole('link', { name: `Open ${name} kit` }).click()
}
async function exportKit(page: Page) {
  await page.getByRole('button', { name: 'Export', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Export result' })
  await expect(dialog).toBeVisible({ timeout: 90_000 })
  const folder = (await dialog.locator('p').first().innerText()).trim()
  await expect(dialog.locator('.text-bad')).toHaveCount(0)
  await dialog.getByRole('button', { name: 'Close' }).click()
  return folder
}
/** Width, height and colour type straight from the bytes on disk. */
async function headers(folder: string) {
  const out: Record<string, number[]> = {}
  for (const name of (await readdir(folder)).filter((n) => n.endsWith('.png'))) {
    const b = await readFile(join(folder, name))
    out[name] = [b.readUInt32BE(16), b.readUInt32BE(20), b[25]!]
  }
  return out
}

test('product to Play Store files, kept after a reload', async ({ page }) => {
  const outside: string[] = []
  page.context().on('request', (r) => {
    if (/^(https?|wss?):/.test(r.url()) && !r.url().startsWith('http://127.0.0.1:4199/')) outside.push(r.url())
  })
  await create(page, 'Trail', ['Android app'])
  await page.getByLabel('Drop everything here').setInputFiles(['fixtures/logo.png', ...phones])
  await expect(page.getByTestId('asset')).toHaveCount(9)
  await expect(page.getByText('portrait screenshot', { exact: true })).toHaveCount(8)
  await openKit(page, 'Play Store')
  await expect(page.getByTestId('frame')).toHaveCount(10)

  await page.getByRole('button', { name: 'Phone screenshots 1' }).click()
  await page.getByRole('button', { name: /^Text headline/ }).click()
  await page.getByRole('textbox', { name: 'Words' }).fill('Maps that work offline')
  await expect(page.getByRole('status')).toHaveText('Saved')
  await page.reload()
  await page.getByRole('button', { name: 'Phone screenshots 1' }).click()
  await page.getByRole('button', { name: /^Text headline/ }).click()
  await expect(page.getByRole('textbox', { name: 'Words' })).toHaveValue('Maps that work offline')

  const folder = await exportKit(page)
  expect(await headers(folder)).toEqual({
    ...Object.fromEntries([1, 2, 3, 4, 5, 6, 7, 8].map((n) => [`phone-0${n}.png`, [1080, 1920, 2]])),
    'feature-graphic.png': [1024, 500, 2],
    'icon-512.png': [512, 512, 6],
  })
  expect(outside).toEqual([])
})

test('assets, undo and template changes keep the user’s choices', async ({ page }) => {
  await create(page, 'Trail Two', ['Android app'])
  await page.getByLabel('Drop everything here').setInputFiles(['fixtures/logo.png', ...phones.slice(0, 3)])
  await expect(page.getByTestId('asset')).toHaveCount(4)
  await openKit(page, 'Play Store')
  await expect(page.getByText(/needs a screenshot/)).toHaveCount(5)

  await page.getByRole('button', { name: 'assets', exact: true }).click()
  await page.getByRole('button', { name: 'Phone screenshots 4' }).click()
  await page.getByRole('button', { name: 'Use phone-1.png' }).click()
  await expect(page.getByText(/needs a screenshot/)).toHaveCount(4)
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(page.getByText(/needs a screenshot/)).toHaveCount(5)
  await page.getByRole('button', { name: 'Redo' }).click()
  await page.getByRole('button', { name: 'templates' }).click()
  await page.getByRole('button', { name: 'Night Run' }).click()
  await expect(page.getByText(/needs a screenshot/)).toHaveCount(4)
})

test('a product with Android and iOS keeps their screenshots apart', async ({ page }) => {
  await create(page, 'Both', ['Android app', 'iOS app'])
  await page.getByLabel('Drop Android files here').setInputFiles(['fixtures/logo.png', phones[0]!])
  await expect(page.getByTestId('asset')).toHaveCount(2)
  await openKit(page, 'App Store')
  await expect(page.getByRole('region', { name: 'iPhone, medium' }).getByText('0 to export')).toBeVisible()
})

test('a product in several stores keeps each kit to its own screenshots', async ({ page }) => {
  await create(page, 'Three', ['Android app', 'iOS app', 'Chrome extension'])
  await page.getByLabel('Drop Android files here').setInputFiles(['fixtures/logo.png', phones[0]!])
  await page.getByLabel('Drop iOS files here').setInputFiles([phones[1]!])
  await page.getByLabel('Drop other files here').setInputFiles([desktops[0]!])
  await expect(page.getByTestId('asset')).toHaveCount(4)
  await openKit(page, 'Chrome Web Store')
  await page.getByRole('button', { name: 'assets', exact: true }).click()
  await expect(page.getByRole('button', { name: /^Use .*\.png$/ })).toHaveCount(1)
  await expect(page.getByRole('button', { name: 'Undo' })).toBeDisabled()
  await expect(page.getByRole('region', { name: 'Screenshots' }).getByText('1 to export')).toBeVisible()
  await expect(page.getByText('· no headline').first()).toBeVisible()
})

for (const [type, kit, files] of [
  ['Chrome extension', 'Chrome Web Store', 8],
  ['Firefox add-on', 'Firefox Add-ons', 7],
] as const) {
  test(`${kit} exports`, async ({ page }) => {
    await create(page, `Ext ${kit}`, [type])
    await page.getByLabel('Drop everything here').setInputFiles(['fixtures/logo.png', ...desktops])
    await expect(page.getByTestId('asset')).toHaveCount(6)
    await openKit(page, kit)
    expect(Object.keys(await headers(await exportKit(page)))).toHaveLength(files)
  })
}

test('a kit and template added as data files only can be used', async ({ page }) => {
  await create(page, 'Dummy', ['Dummy product'])
  await openKit(page, 'Dummy Board')
  await page.getByRole('button', { name: 'Card 1' }).click()
  await page.getByRole('textbox', { name: 'Words' }).fill('Added with data only')
  const folder = await exportKit(page)
  expect(await headers(folder)).toEqual({ 'card.png': [600, 400, 2] })
})
