import { readdir } from 'node:fs/promises'
import { expect, type Locator, type Page, test } from '@playwright/test'

/** One template makes the pack with devices and the pack without. */
const phones = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => `fixtures/phone-${n}.png`)
/** Not the copy that another test keeps for a while. */
const DAYLIGHT = /^Daylight 3D(?! copy)/
async function openPlay(page: Page, name: string, template: RegExp) {
  await page.goto('/#/new')
  await page.getByLabel('Product name').fill(name)
  await page.getByLabel('Android app').check()
  await page.getByRole('button', { name: 'Create and add assets' }).click()
  await page.getByLabel('Drop everything here').setInputFiles(['fixtures/logo.png', ...phones])
  await expect(page.getByTestId('asset')).toHaveCount(9)
  await page.getByRole('link', { name: 'Show my kits' }).click()
  await page.getByRole('link', { name: 'Open Play Store kit' }).click()
  await page.getByRole('button', { name: template }).first().click()
}
/** The slide's own drawing, without the marks that the editor lays over it. */
async function drawn(page: Page, slide: Locator) {
  // The view settles first, which may ask for a sharper picture.
  await page.waitForTimeout(400)
  await expect(page.getByTestId('canvas')).toHaveAttribute('aria-busy', 'false', { timeout: 30_000 })
  return slide.locator('canvas').evaluate((from: HTMLCanvasElement) => {
    const to = new OffscreenCanvas(from.width, from.height)
    const ctx = to.getContext('2d')!
    ctx.drawImage(from, 0, 0)
    const { data } = ctx.getImageData(0, 0, to.width, to.height)
    let sum = 0
    for (const v of data) sum = (sum * 31 + v) >>> 0
    return sum
  })
}
async function exported(page: Page) {
  await page.getByRole('button', { name: 'Export', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Export result' })
  await expect(dialog).toBeVisible({ timeout: 90_000 })
  await expect(dialog.locator('.text-bad')).toHaveCount(0)
  const folder = (await dialog.locator('p').first().innerText()).trim()
  await dialog.getByRole('button', { name: 'Close' }).click()
  return (await readdir(folder)).filter((f) => f.endsWith('.png')).sort()
}

test('device frames switch off for a whole kit, and mockups keep theirs', async ({ page }) => {
  await openPlay(page, 'Frames', DAYLIGHT)
  const slide = page.getByRole('button', { name: 'Phone screenshots 1' })
  const layer = page.getByRole('button', { name: /^Screenshot/ }).first()
  const frames = page.getByRole('checkbox', { name: 'Device frames' })
  const device = page.getByRole('combobox', { name: 'Device', exact: true })
  const angle = page.getByRole('combobox', { name: 'Angle' })
  const note = page.getByText('Google Play recommends screenshots without devices')
  await slide.click()
  await layer.click()
  await expect(frames).toBeChecked()
  await expect(note).toBeVisible()
  await expect(device).toBeVisible()
  const turned = await angle.inputValue()
  const on = await drawn(page, slide)
  const files = await exported(page)

  await frames.uncheck()
  await expect(note).toHaveCount(0)
  await expect(device).toHaveCount(0)
  // Still at the angle it has on its device.
  await expect(angle).toHaveValue(turned)
  const off = await drawn(page, slide)
  expect(off).not.toBe(on)
  await expect(page.getByRole('status')).toHaveText('Saved')
  await page.reload()
  await slide.click()
  await expect(frames).not.toBeChecked()
  expect(await exported(page)).toEqual(files)

  // It holds for the kit, whatever the template.
  await page.getByRole('button', { name: /^Isometric 3D/ }).click()
  await expect(frames).not.toBeChecked()

  await page.getByRole('button', { name: 'mockups', exact: true }).click()
  await expect(page.getByTestId('frame').first()).toBeVisible()
  await expect(frames).toHaveCount(0)
  await page.getByRole('button', { name: 'kits', exact: true }).click()
  await page.getByRole('link', { name: 'Open Play Store kit' }).click()
  await page.getByRole('button', { name: DAYLIGHT }).click()
  await frames.check()
  await slide.click()
  expect(await drawn(page, slide)).toBe(on)
})

test('a screenshot without a shadow is still there', async ({ page }) => {
  await openPlay(page, 'Shade', /^Field Notes/)
  const slide = page.getByRole('button', { name: 'Phone screenshots 1' })
  await slide.click()
  await page.getByRole('slider', { name: 'Shadow' }).fill('0')
  const there = await drawn(page, slide)
  await page
    .getByRole('button', { name: /^Screenshot/ })
    .first()
    .press('Delete')
  expect(await drawn(page, slide)).not.toBe(there)
})
