import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, type Page, test } from '@playwright/test'
import { DEVICES } from '../../packages/schema/src/devices'
import { number, onPicture, path, pick, picks, sections, toArea, toDevice, uses } from './pages'

/** A device is chosen once, on the way to a preset. */
const SAMPLES = 'fixtures/samples/loam'
async function create(page: Page, name: string, files = ['phone-1-today.png', 'phone-2-plants.png']) {
  await page.goto('/#/new')
  await page.getByLabel('Product name').fill(name)
  await page.getByLabel('Android app').check()
  await page.getByRole('button', { name: 'Create and add assets' }).click()
  await page.getByLabel('Drop everything here').setInputFiles(files.map((f) => `${SAMPLES}/${f}`))
  await expect(page.getByTestId('asset')).toHaveCount(files.length)
}
const saved = (page: Page) => expect(page.getByRole('status').filter({ hasText: /^Saved$/ })).toBeVisible()
const project = (name: string) => JSON.parse(readFileSync(join('test-results-app/home', name, 'project.json'), 'utf8'))

test('any preset is four clicks from the list of projects, and what was open last is two', async ({ page }) => {
  await create(page, 'Near')
  await page.goto('/#/')
  let clicks = 0
  const click = (name: string) => {
    clicks++
    // The Overview leads to an area from its shelf as well.
    return page.getByRole('link', { name, exact: true }).first().click()
  }
  await click('Near')
  await click('Mockups')
  await click('Google Pixel Style')
  await click('Flat lay')
  await expect(page.getByTestId('frame')).toHaveCount(3)
  expect(clicks).toBe(4)
  await expect(path(page)).toHaveText(/^Mockups.*Google Pixel Style.*Flat lay$/)
  await expect(page).toHaveURL(/\/mockups\/google-pixel\/flat-lay$/)

  // The way back is in the path. The browser's own works as well.
  await path(page).getByRole('link', { name: 'Google Pixel Style' }).click()
  await expect(page.getByRole('region', { name: 'Flat colour' })).toBeVisible()
  await page.goBack()
  await expect(page.getByTestId('frame')).toHaveCount(3)
  await page.goto('/#/')
  await page.getByRole('link', { name: 'Near', exact: true }).click()
  const last = page.getByRole('region', { name: 'Mockups' })
  await expect(last.getByRole('link', { name: 'Flat lay' })).toContainText('Google Pixel Style')
  await expect(page.getByRole('region', { name: 'Cinematics' })).toContainText('To begin with')
  await last.getByRole('link', { name: 'Flat lay' }).click()
  await expect(page.getByTestId('frame')).toHaveCount(3)
})

test('nothing in a mockup or film changes its device', async ({ page }) => {
  await create(page, 'Settled')
  const names = Object.values(DEVICES).map((d) => d.name)
  for (const [area, device, preset] of [
    ['Mockups', 'Google Pixel Style', 'Duo'],
    ['Mockups', 'Google Pixel Style', 'Leaf shade'],
    ['Mockups', 'Samsung Fold Style', 'Together'],
    ['Mockups', 'Device Sets', 'Every screen'],
    ['Cinematics', 'Google Pixel Style', 'Story'],
    ['Cinematics', 'Samsung Fold Style', 'Podium'],
  ] as const) {
    await toDevice(page, area, device, preset)
    await expect(page.getByRole('complementary', { name: 'Settings' })).toBeVisible()
    if (await page.getByTestId('frame').count()) {
      await page.getByRole('button', { name: 'Wide 1' }).click()
      await page
        .getByRole('button', { name: /^Screenshot/ })
        .first()
        .click()
      await expect(page.getByRole('toolbar', { name: 'Layer options' })).toContainText('Change…')
    }
    const offered = await page.locator('option').allTextContents()
    expect(
      offered.filter((text) => names.some((name) => text.includes(name))),
      preset,
    ).toEqual([])
  }
})

test('what is changed on one device stays there, and one step back is one of that preset', async ({ page }) => {
  await create(page, 'Apart two', ['phone-1-today.png'])
  const ground = page.getByLabel('ground', { exact: true })
  await toDevice(page, 'Mockups', 'Google Pixel Style', 'Solo')
  const came = await ground.inputValue()
  await ground.fill('#114477')
  await expect(path(page)).toContainText('changed')
  await toDevice(page, 'Mockups', 'Samsung Ultra Style', 'Solo')
  await expect(ground).toHaveValue(came)
  await expect(path(page)).not.toContainText('changed')
  // What was done elsewhere is out of sight, so it is not undone from here.
  await expect(page.getByRole('button', { name: 'Undo' })).toBeDisabled()
  await ground.fill('#227711')
  await ground.fill('#aa3311')
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(ground).toHaveValue(came)
  await page.getByRole('button', { name: 'Redo' }).click()
  await expect(ground).toHaveValue('#aa3311')
  await saved(page)
  await toDevice(page, 'Mockups', 'Google Pixel Style', 'Solo')
  await expect(ground).toHaveValue('#114477')
  await page.getByRole('button', { name: 'More for this preset' }).click()
  await page.getByRole('button', { name: 'Discard changes' }).click()
  await expect(ground).toHaveValue(came)
  await toDevice(page, 'Mockups', 'Samsung Ultra Style', 'Solo')
  await expect(ground).toHaveValue('#aa3311')
  await saved(page)
  expect(Object.keys(project('Apart two').documents.mockups.theme).filter((k) => k.includes('/'))).toEqual([
    'android-square/solo',
  ])
})

test('presets with several kinds of device are together, and each says what is in it', async ({ page }) => {
  await create(page, 'Several')
  await toArea(page, 'Mockups')
  const sets = page.getByRole('link', { name: 'Device Sets', exact: true })
  await expect(sets).toContainText('with a laptop, tablet or phone side by side')
  await sets.click()
  await expect(page.getByRole('link', { name: 'Every screen' })).toContainText('4 devices')
  await page.getByRole('button', { name: '2 devices' }).click()
  await expect(page.getByRole('link', { name: 'Every screen' })).toHaveCount(0)
  await page.getByRole('link', { name: 'Laptop and phone' }).click()
  await expect(page).toHaveURL(/\/mockups\/sets\/laptop-and-phone$/)
  await expect(page.getByTestId('frame')).toHaveCount(3)
  // Each screen is offered the captures of its own device.
  await page.getByRole('button', { name: 'Wide 1' }).click()
  await page.getByRole('button', { name: 'Screenshot phone' }).click()
  await expect(uses(page)).toHaveCount(2)
})

test('a wrong address says what there is', async ({ page }) => {
  await create(page, 'Lost', ['phone-1-today.png'])
  const base = page.url().replace(/assets$/, '')
  const main = page.getByRole('main')
  await page.goto(`${base}mockups/nokia-3310`)
  await expect(main).toContainText('There is no device "nokia-3310". There are: samsung-ultra, google-pixel,')
  await page.goto(`${base}mockups/google-pixel/under-leaves`)
  await expect(main).toContainText('It is at mockups/apple-duo/under-leaves.')
  await main.getByRole('link', { name: 'Show all devices' }).click()
  await expect(page.getByRole('region', { name: 'Foldables' })).toBeVisible()
})

test('it all works with the keyboard alone', async ({ page }) => {
  await create(page, 'Keys', ['phone-1-today.png'])
  await page.goto('/#/')
  /** Goes on with Tab until what is wanted has the keyboard. */
  const tabTo = async (name: RegExp, back = false) => {
    for (let n = 0; n < 60; n++) {
      await page.keyboard.press(back ? 'Shift+Tab' : 'Tab')
      const at = await page.evaluate(() => {
        const e = document.activeElement as HTMLElement | null
        return e && e !== document.body ? e.getAttribute('aria-label') || e.textContent?.trim() || e.title : ''
      })
      if (name.test(at ?? '')) return
    }
    throw new Error(`Tab never came to ${name}`)
  }
  const seen = () => page.locator(':focus-visible')
  await tabTo(/^Keys$/)
  await page.keyboard.press('Enter')
  await expect(sections(page)).toBeVisible()
  await tabTo(/^Mockups$/)
  await expect(seen()).toHaveCount(1)
  await page.keyboard.press('Enter')
  await expect(page.getByRole('region', { name: 'Phones' })).toBeVisible()
  await tabTo(/^Google Pixel Style$/)
  await page.keyboard.press('Enter')
  await expect(page.getByRole('region', { name: 'Flat colour' })).toBeVisible()
  await tabTo(/^Leaf shade$/)
  await page.keyboard.press('Enter')
  await expect(path(page)).toContainText('Leaf shade')
  // Another one from the list beside it, which keeps the keyboard.
  await tabTo(/^On marble$/)
  await page.keyboard.press('Enter')
  await expect(path(page)).toContainText('On marble')
  await expect(picks(page).getByRole('link', { name: 'On marble' })).toBeFocused()
  // What stands in the picture is reached too, and with it what turns it.
  await expect(onPicture(page)).toBeVisible({ timeout: 60_000 })
  await tabTo(/^Phone$/)
  await page.keyboard.press('Enter')
  await expect(onPicture(page).getByRole('button', { name: 'Phone' })).toBeFocused()
  await tabTo(/^Turn phone$/)
  await expect(seen()).toHaveCount(1)
  // Away from it, the keyboard is where its row is, and in it on the way out.
  await tabTo(/^Back to the scene$/)
  await page.keyboard.press('Enter')
  const row = page.getByRole('region', { name: 'Devices' }).getByRole('button', { name: 'Phone' })
  await expect(row).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('button', { name: 'Back to the scene' })).toBeFocused()
  await tabTo(/^Use phone-1-today.png$/)
  await page.keyboard.press('Enter')
  await expect(page.getByRole('button', { name: 'Use phone-1-today.png' })).toBeFocused()
  // Its menu opens, takes the keyboard and gives it back.
  await tabTo(/^More for this preset$/, true)
  await page.keyboard.press('Enter')
  const save = page.getByRole('button', { name: 'Save as new mockup…' })
  await expect(save).toBeVisible()
  await page.keyboard.press('Tab')
  await expect(save).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(save).toBeHidden()
  await expect(page.getByRole('button', { name: 'More for this preset' })).toBeFocused()
  await tabTo(/^Google Pixel Style$/, true)
  await page.keyboard.press('Enter')
  await expect(page.getByRole('region', { name: 'Photographed' })).toBeVisible()
})

test.describe('at the width of a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })
  test('everything is within reach, and the way back leads out', async ({ page }) => {
    /** Nothing is wider than the window, and all that can be pressed in the bars lies whole in it. */
    const fits = (what: string) =>
      expect
        .poll(
          () =>
            page.evaluate(() => {
              const out = [...document.querySelectorAll('.shell header :is(a, button), .side a')]
                .filter((e) => e.checkVisibility())
                .filter((e) => {
                  const { left, top, right, bottom } = e.getBoundingClientRect()
                  return left < 0 || top < 0 || right > innerWidth || bottom > innerHeight
                })
                .map((e) => e.getAttribute('aria-label') ?? e.textContent)
              return [document.documentElement.scrollWidth - innerWidth, ...out]
            }),
          { message: what },
        )
        .toEqual([0])
    await create(page, 'Pocket')
    await fits('assets')
    for (const area of ['Overview', 'Store Kits', 'Mockups'] as const) {
      await toArea(page, area)
      await fits(area)
    }
    await toDevice(page, 'Mockups', 'Google Pixel Style')
    await fits('device')
    await page.getByRole('link', { name: 'Leaf shade' }).tap()
    await expect(page.getByTestId('scene')).toBeVisible()
    await fits('photographed mockup')
    await page.getByRole('button', { name: 'Tall' }).tap()
    await expect(page.getByTestId('scene')).toHaveAttribute('aria-label', 'Leaf shade, Tall')
    // The picture keeps enough room, and every setting can be scrolled to.
    expect((await page.getByTestId('scene').boundingBox())!.height).toBeGreaterThan(150)
    await page.getByRole('region', { name: 'Devices' }).getByRole('button', { name: 'Phone' }).tap()
    const near = number(page, 'Forward')
    await near.scrollIntoViewIfNeeded()
    await expect(near).toBeInViewport()
    await pick(page, 'Solo')
    await expect(page.getByTestId('frame').first()).toBeInViewport()
    await fits('flat mockup')
    await toDevice(page, 'Cinematics', 'Google Pixel Style', 'Hero')
    await fits('film')
    await expect(page.getByRole('slider', { name: 'Time' })).toBeInViewport({ ratio: 1 })
    await toArea(page, 'Store Kits')
    await page.getByRole('link', { name: 'Open Play Store kit' }).tap()
    await expect(page.getByTestId('frame').first()).toBeInViewport()
    await fits('kit')

    // One step at a time, up to the list of projects.
    await toDevice(page, 'Mockups', 'Google Pixel Style', 'Solo')
    for (const to of ['Google Pixel Style', 'Mockups']) {
      await page.getByRole('link', { name: `Back to ${to}`, exact: true }).tap()
      await expect(path(page)).toHaveText(to, { useInnerText: true })
    }
    await toArea(page, 'Overview')
    await page.getByRole('link', { name: 'Back to all projects' }).tap()
    await expect(page.getByRole('heading', { name: 'Products' })).toBeVisible()
  })
})
