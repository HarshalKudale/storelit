/** The rows below a film: its scenes, and what every screen shows in each of them. */
import { readFileSync } from 'node:fs'
import { expect, type Page, test } from '@playwright/test'
import { cell, pick, screenOf, screensRow, toDevice, uses } from './pages'

async function start(page: Page, name: string, files: string[]) {
  await page.goto('/#/new')
  await page.getByLabel('Product name').fill(name)
  await page.getByLabel('Android app').check()
  await page.getByRole('button', { name: 'Create and add assets' }).click()
  await page.getByLabel('Drop everything here').setInputFiles(files)
  await expect(page.getByTestId('asset')).toHaveCount(files.length)
}
const phones = [1, 2, 3].map((n) => `fixtures/phone-${n}.png`)
const names = (page: Page) =>
  screensRow(page)
    .getByRole('button')
    .evaluateAll((all) => all.map((b) => b.getAttribute('aria-label')))
const saved = (page: Page) => expect(page.getByRole('status').filter({ hasText: /^Saved$/ })).toBeVisible()
const seconds = async (page: Page) => Number(await page.getByRole('slider', { name: 'Time' }).inputValue()) / 30

test('every scene has a capture of its own, which can be given to all of them and taken back', async ({ page }) => {
  await start(page, 'Rows', phones)
  await toDevice(page, 'Cinematics', 'Google Pixel Style', 'Hero')
  await expect.poll(() => names(page)).toEqual(['Turn', 'Close', 'Rest'].map((s) => `Phone in ${s}: phone-1.png`))

  // Choosing a screen shows a moment of its scene.
  await cell(page, 'Phone', 'Close').click()
  await expect.poll(() => seconds(page)).toBeGreaterThan(3.2)
  expect(await seconds(page)).toBeLessThan(5)
  await expect(page.getByRole('heading', { name: 'Phone in “Close”' })).toBeVisible()
  await expect(screenOf(page).getByRole('button', { name: 'Automatic' })).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: 'Use phone-2.png' }).click()
  const own = ['phone-1.png', 'phone-2.png, chosen for this scene', 'phone-1.png']
  const rows = (what: string[]) => ['Turn', 'Close', 'Rest'].map((s, i) => `Phone in ${s}: ${what[i]}`)
  await expect.poll(() => names(page)).toEqual(rows(own))
  await saved(page)
  await page.reload()
  await expect.poll(() => names(page)).toEqual(rows(own))

  // For all of them, in one step.
  await cell(page, 'Phone', 'Close').click()
  await page.getByRole('button', { name: 'Use in All Scenes' }).click()
  await expect.poll(() => names(page)).toEqual(rows(Array(3).fill('phone-2.png')))
  await expect(page.getByRole('button', { name: 'Use in All Scenes' })).toBeDisabled()
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect.poll(() => names(page)).toEqual(rows(own))
  await screenOf(page).getByRole('button', { name: 'Automatic' }).click()
  await expect.poll(() => names(page)).toEqual(rows(Array(3).fill('phone-1.png')))

  // One of those on offer can be dragged onto any scene.
  await page.getByRole('button', { name: 'Use phone-3.png' }).dragTo(cell(page, 'Phone', 'Rest'))
  await expect
    .poll(() => names(page))
    .toEqual(rows(['phone-1.png', 'phone-1.png', 'phone-3.png, chosen for this scene']))
  await expect(page.getByRole('heading', { name: 'Phone in “Rest”' })).toBeVisible()
  // On another film nothing is selected yet.
  await pick(page, 'Turntable')
  await expect(page.getByRole('heading', { name: /^Phone in/ })).toHaveCount(0)
  await expect.poll(() => names(page)).toEqual(['Phone in Edge: phone-1.png', 'Phone in Turn: phone-1.png'])
})

test('a scene that a story leaves out is an empty place that a capture brings in', async ({ page }) => {
  await start(page, 'Left', phones)
  await toDevice(page, 'Cinematics', 'Google Pixel Style', 'Story')
  await expect
    .poll(() => names(page))
    .toEqual([
      'Phone in One: phone-1.png',
      'Phone in Two: phone-2.png',
      'Phone in Three: phone-3.png',
      'Phone in End: phone-3.png',
      'Phone in Four: left out',
      'Phone in Five: left out',
    ])
  await cell(page, 'Phone', 'Five').focus()
  await page.keyboard.press('Enter')
  await expect(page.getByText('The film leaves this scene out')).toBeVisible()
  await uses(page).first().focus()
  await page.keyboard.press('Enter')
  await expect
    .poll(() => names(page))
    .toEqual([
      'Phone in One: phone-1.png',
      'Phone in Two: phone-2.png',
      'Phone in Three: phone-3.png',
      'Phone in Five: phone-1.png, chosen for this scene',
      'Phone in End: phone-1.png',
      'Phone in Four: left out',
    ])
  // The scene is on show now, and Escape goes back to the film and to where one was.
  const scenes = page.getByRole('region', { name: 'Scenes' })
  const [at, time] = [scenes.getByRole('button', { name: 'Five' }), () => seconds(page)]
  const shown = await time()
  await at.click()
  await expect.poll(time).toBeLessThan(shown)
  await uses(page).first().focus()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('region', { name: 'Words', exact: true })).toBeVisible()
  await expect(cell(page, 'Phone', 'Five')).toBeFocused()

  await cell(page, 'Phone', 'Two').click()
  await page.getByRole('button', { name: 'Leave This Scene Out' }).click()
  await expect(cell(page, 'Phone', 'Two')).toHaveAccessibleName('Phone in Two: left out')
  await saved(page)
  const { slots } = JSON.parse(readFileSync('test-results-app/home/Left/project.json', 'utf8')).cinematics
  // Kept by the name of the scene, for this device alone.
  expect(
    Object.keys(slots)
      .map((key) => key.split('@')[0])
      .sort(),
  ).toEqual(['five.phone', 'two.phone'])
})

test('a phone that opens in a scene has both of its screens there', async ({ page }) => {
  await start(
    page,
    'Opens there',
    ['cover-1-today', 'cover-2-plants', 'inner-1-today', 'inner-2-plants'].map((n) => `fixtures/folding/loam/${n}.png`),
  )
  await toDevice(page, 'Cinematics', 'Samsung Fold Style', 'Unfold')
  await expect
    .poll(() => names(page))
    .toEqual([
      'Phone, outer screen, in Unfold: cover-1-today.png',
      'Phone, inner screen, in Unfold: inner-1-today.png',
      'Phone, inner screen, in Near: inner-1-today.png',
      'Phone, inner screen, in Rest: inner-2-plants.png',
    ])
  await cell(page, 'Phone, outer screen,', 'Unfold').click()
  await screenOf(page, 'Outer screen').getByRole('button', { name: 'Use cover-2-plants.png' }).click()
  await screenOf(page, 'Inner screen').getByRole('button', { name: 'Use inner-2-plants.png' }).click()
  await expect
    .poll(() => names(page))
    .toEqual([
      'Phone, outer screen, in Unfold: cover-2-plants.png, chosen for this scene',
      'Phone, inner screen, in Unfold: inner-2-plants.png, chosen for this scene',
      'Phone, inner screen, in Near: inner-1-today.png',
      'Phone, inner screen, in Rest: inner-2-plants.png',
    ])
})

test.describe('on a telephone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })
  test('every screen of every scene can be reached and is large enough to touch', async ({ page }) => {
    await start(page, 'Touched', phones)
    await toDevice(page, 'Cinematics', 'Google Pixel Style', 'Trio')
    const all = screensRow(page).getByRole('button')
    await expect(all).toHaveCount(9)
    for (const one of await all.all()) {
      await one.scrollIntoViewIfNeeded()
      const { width, height } = (await one.boundingBox())!
      expect(Math.min(width, height)).toBeGreaterThan(30)
      await one.tap()
      await expect(one).toHaveAttribute('aria-pressed', 'true')
      await expect(uses(page).first()).toBeVisible()
    }
  })
})
