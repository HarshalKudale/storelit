/** The rows of what moves in a film: its keyframes, by hand, by number and in time. */
import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { expect, type Locator, type Page, test } from '@playwright/test'
import { cell, keyframe, middleOf, movesRow, number, onPicture, path, saveAs, setTo, toDevice } from './pages'

// The processor draws here, beside other tests.
const drawn = { timeout: 60_000 }
const phones = [1, 2, 3].map((n) => `fixtures/phone-${n}.png`)
async function open(page: Page, name: string, preset: string, files = phones) {
  await page.goto('/#/new')
  await page.getByLabel('Product name').fill(name)
  await page.getByLabel('Android app').check()
  await page.getByRole('button', { name: 'Create and add assets' }).click()
  await page.getByLabel('Drop everything here').setInputFiles(files)
  await expect(page.getByTestId('asset')).toHaveCount(files.length)
  await toDevice(page, 'Cinematics', 'Google Pixel Style', preset)
  await expect(onPicture(page)).toBeVisible(drawn)
}
const names = (page: Page, what: string) =>
  movesRow(page, what)
    .getByRole('button')
    .evaluateAll((all) => all.map((b) => b.getAttribute('aria-label')))
const read = async (field: Locator) => Number(await field.inputValue())
const undo = (page: Page) => page.getByRole('button', { name: 'Undo' })
const saved = (page: Page) => expect(page.getByRole('status').filter({ hasText: /^Saved$/ })).toBeVisible()
const ring = (page: Page) => page.getByTestId('ring')
const seconds = async (page: Page) => (await read(page.getByRole('slider', { name: 'Time' }))) / 30
async function drag(page: Page, [x, y]: readonly [number, number], dx: number, dy: number) {
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + dx, y + dy, { steps: 6 })
  await page.mouse.up()
}
const centre = async (on: Locator) => {
  const { x, y, width, height } = (await on.boundingBox())!
  return [x + width / 2, y + height / 2] as const
}
/** What is on show, in small and without colour noise. */
const small = (page: Page) =>
  page.getByTestId('film').evaluate((from: HTMLCanvasElement) => {
    const to = new OffscreenCanvas(48, 48)
    const ctx = to.getContext('2d')!
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(from, 0, 0, 48, 48)
    return [...ctx.getImageData(0, 0, 48, 48).data]
  })
const apart = (a: number[], b: number[]) => a.reduce((n, v, i) => n + Math.abs(v - b[i]!), 0) / a.length

test('a keyframe is chosen in its row, and changed by number, by hand and in time', async ({ page }) => {
  await open(page, 'Keyframes', 'Hero')
  await expect
    .poll(() => names(page, 'Phone'))
    .toEqual([
      'Phone in Turn, start: Turn, Lift, Spin',
      'Phone in Turn, end: Turn, Lift, Spin',
      'Phone in Close: Stands still',
      'Phone in Rest, start: Turn',
      'Phone in Rest, end: Turn',
    ])
  await expect(ring(page)).toHaveCount(0)
  await keyframe(page, 'Phone', 'Turn', 'end').click()
  await expect(page.getByRole('heading', { name: 'Phone in “Turn”' })).toBeVisible()
  await expect(ring(page)).toBeVisible(drawn)
  const end = await seconds(page)
  await setTo(number(page, 'Turn'), 20)
  await expect(keyframe(page, 'Phone', 'Turn', 'end')).toHaveAttribute('data-changed')
  await expect(ring(page)).toBeVisible(drawn)

  // On the picture it goes the way of the hand, and one drag is one step to undo.
  await drag(page, await middleOf(page, 'Phone'), 60, 0)
  await expect.poll(() => read(number(page, 'Sideways'))).toBeGreaterThan(0.8)
  await expect(page.getByRole('status', { name: 'Movement notes' })).toBeEmpty()
  await undo(page).click()
  await expect(number(page, 'Sideways')).toHaveValue('0')
  await expect(number(page, 'Turn')).toHaveValue('20')

  // Its foot stays on what it stands on, and the panel says that this is why.
  await number(page, 'Sideways').fill('30')
  await number(page, 'Sideways').press('Enter')
  await expect(page.getByRole('status', { name: 'Movement notes' })).toContainText('Sideways goes no further')
  expect(await read(number(page, 'Sideways'))).toBeLessThan(8)
  await undo(page).click()

  // In time it is dragged along its row, and the picture goes along.
  await drag(page, await centre(keyframe(page, 'Phone', 'Turn', 'end')), -120, 0)
  await expect.poll(() => read(number(page, 'Ends at'))).toBeLessThan(2.5)
  expect(await seconds(page)).toBeLessThan(end - 0.4)
  const at = await read(number(page, 'Ends at'))
  await keyframe(page, 'Phone', 'Turn', 'end').press('ArrowRight')
  await expect.poll(() => read(number(page, 'Ends at'))).toBeCloseTo(at + 0.1, 1)
  await page.getByRole('combobox', { name: 'Pace' }).selectOption('Steady')

  // All of it is there again, and goes back to how it came.
  await saved(page)
  await page.reload()
  await keyframe(page, 'Phone', 'Turn', 'end').click()
  await expect(number(page, 'Turn')).toHaveValue('20')
  expect(await read(number(page, 'Ends at'))).toBeCloseTo(at + 0.1, 1)
  await expect(page.getByRole('combobox', { name: 'Pace' })).toHaveValue('linear')
  await page.getByRole('button', { name: 'Reset End' }).click()
  await expect(number(page, 'Turn')).toHaveValue('-10')
  await expect(page.getByRole('button', { name: 'Reset End' })).toBeDisabled()
  // Escape goes back to the film, and to the keyframe.
  await number(page, 'Turn').focus()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('heading', { name: /^Phone in/ })).toHaveCount(0)
  await expect(keyframe(page, 'Phone', 'Turn', 'end')).toBeFocused()
})

test('the camera goes round by hand, and stays out of the floor', async ({ page }) => {
  await open(page, 'Camera', 'Hero')
  await keyframe(page, 'Camera', 'Turn', 'end').click()
  const hold = page.getByTestId('camera')
  await expect(hold).toBeVisible(drawn)
  const [orbit, height, zoom] = [number(page, 'Orbit'), number(page, 'Height'), number(page, 'Zoom')]
  const [was, high] = [await read(orbit), await read(height)]
  await drag(page, await centre(hold), 80, 40)
  await expect.poll(() => read(orbit)).toBeCloseTo(was - 20, 0)
  expect(await read(height)).toBeCloseTo(high + 10, 0)
  const far = await read(zoom)
  await page.mouse.wheel(0, 200)
  await expect.poll(() => read(zoom)).toBeLessThan(far * 0.9)
  await height.fill('-30')
  await height.press('Enter')
  await expect(page.getByRole('status', { name: 'Movement notes' })).toContainText('Height goes no further')
  expect(await read(height)).toBeGreaterThan(-29)
  // The same change counts for every canvas, from how each is framed.
  const now = await read(orbit)
  await page.getByRole('button', { name: 'Tall' }).click()
  await expect(keyframe(page, 'Camera', 'Turn', 'end')).toHaveAttribute('data-changed')
  await expect(orbit).toBeVisible()
  expect(Math.abs((await read(orbit)) - now)).toBeLessThan(90)
  // A click beside every handle lets go of it.
  await expect(hold).toBeVisible(drawn)
  await hold.click()
  await expect(page.getByRole('region', { name: 'Colours' })).toBeVisible()
})

test('something that stands still is given a movement, and devices leave a scene and come back', async ({ page }) => {
  await open(page, 'Moves', 'Trio')
  await keyframe(page, 'First phone', 'Two').click()
  await page.getByRole('button', { name: 'Add Movement' }).click()
  await expect(page.getByRole('button', { name: 'End', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await setTo(number(page, 'Turn'), 40)
  await expect(keyframe(page, 'First phone', 'Two', 'end')).toHaveAccessibleName(/: Turn$/)
  await page.getByRole('button', { name: 'Start', exact: true }).click()
  await expect(number(page, 'Turn')).toHaveValue('6')
  await page.getByRole('button', { name: 'Remove Movement' }).click()
  await expect(keyframe(page, 'First phone', 'Two')).toHaveAccessibleName(/: Stands still$/)

  await page.getByRole('button', { name: 'Take Out of This Scene' }).click()
  await expect(cell(page, 'First phone', 'Two')).toHaveCount(0)
  // Another one can be picked on the picture. It is shown where its nearest keyframe is.
  await keyframe(page, 'Second phone', 'Two', 'start').click()
  await expect(ring(page)).toBeVisible(drawn)
  await expect(page.getByRole('button', { name: 'Take Out of This Scene' })).toBeDisabled()
  await movesRow(page, 'First phone').getByRole('button', { name: 'Show first phone in Two' }).click()
  await expect(cell(page, 'First phone', 'Two')).toHaveCount(1)
  await expect(page.getByRole('heading', { name: 'First phone in “Two”' })).toBeVisible()

  await keyframe(page, 'Camera', 'Group', 'end').click()
  await expect(page.getByTestId('camera')).toBeVisible(drawn)
  await page.keyboard.press('Escape')
  await expect(onPicture(page)).toBeVisible(drawn)
  await page.mouse.click(...(await middleOf(page, 'Third phone')))
  await expect(page.getByRole('heading', { name: 'Third phone in “Group”' })).toBeVisible()
  await expect(ring(page)).toBeVisible(drawn)
  const near = await read(number(page, 'Sideways'))
  await page.keyboard.press('ArrowRight')
  await expect.poll(() => read(number(page, 'Sideways'))).toBeCloseTo(near + 0.5, 1)
})

test('in a film that runs on, two scenes share a keyframe, and the words have a row', async ({ page }) => {
  await open(page, 'Shared', 'Story')
  await cell(page, 'Phone', 'Two').click()
  await page.getByRole('button', { name: 'Movement', exact: true }).click()
  await expect(page.getByText('The film goes on from “One” without a cut')).toBeVisible()
  await setTo(number(page, 'Turn'), 30)
  await keyframe(page, 'Phone', 'One', 'end').click()
  await expect(number(page, 'Turn')).toHaveValue('30')
  await undo(page).click()
  await expect(number(page, 'Turn')).toHaveValue('0')

  const words = page.getByRole('region', { name: 'Words in time' })
  await words.getByRole('button', { name: /^Words in Two/ }).click()
  await expect(page.getByRole('textbox', { name: 'Title, phone-2.png' })).toBeFocused()
  await page.keyboard.type('Grown')
  await expect(words.getByRole('button', { name: /^Words in Two: .*Grown/ })).toBeVisible()
})

test('a changed keyframe looks the same in the preview, in the exported film, and in one of my own', async ({
  page,
}) => {
  test.slow()
  await open(page, 'Alike', 'Dummy film')
  const film = page.getByTestId('film')
  await page.getByRole('button', { name: 'Square' }).click()
  await keyframe(page, 'Camera', 'Turn', 'end').click()
  await expect(page.getByTestId('camera')).toBeVisible(drawn)
  const last = await film.getAttribute('data-frame')
  const usual = await small(page)
  await setTo(number(page, 'Orbit'), (await read(number(page, 'Orbit'))) + 40)
  await setTo(number(page, 'Zoom'), 40)
  await movesRow(page, 'Phone').getByRole('button').first().click()
  await setTo(number(page, 'Turn'), 40)
  await keyframe(page, 'Camera', 'Turn', 'end').click()
  await expect(page.getByTestId('camera')).toBeVisible(drawn)
  await expect(film).toHaveAttribute('data-frame', last!)
  await expect.poll(async () => apart(await small(page), usual), drawn).toBeGreaterThan(8)
  await page.getByRole('button', { name: 'Export film' }).click()
  const popup = page.getByRole('dialog', { name: 'Export film' })
  for (const format of ['Wide', 'Tall']) await popup.getByRole('checkbox', { name: format }).uncheck()
  await popup.getByRole('button', { name: 'Export', exact: true }).click({ timeout: 120_000 })
  const result = page.getByRole('dialog', { name: 'Export result' })
  await expect(result).toBeVisible({ timeout: 240_000 })
  await result.getByRole('button', { name: 'Close' }).click()
  // By now nothing that was changed is still on its way to the picture.
  const preview = await small(page)
  const folder = 'test-results-app/home/Alike/exports/cinematics/google-pixel'
  const [file] = await readdir(folder)
  const bytes = (await readFile(join(folder, file!))).toString('base64')
  // Beside the app, whose page takes nothing from elsewhere.
  const blank = await page.context().newPage()
  const exported = await blank.evaluate(async (bytes) => {
    const video = document.createElement('video')
    video.src = `data:video/mp4;base64,${bytes}`
    video.muted = true
    await new Promise((done, fail) => {
      video.onloadeddata = done
      video.onerror = () => fail(new Error(video.error?.message))
    })
    video.currentTime = video.duration - 0.001
    await new Promise((done) => {
      video.onseeked = done
    })
    const ctx = new OffscreenCanvas(48, 48).getContext('2d')!
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(video, 0, 0, 48, 48)
    return [...ctx.getImageData(0, 0, 48, 48).data]
  }, bytes)
  await blank.close()
  expect(apart(exported, usual)).toBeGreaterThan(8)
  expect(apart(exported, preview)).toBeLessThan(2.5)

  await page.keyboard.press('Escape')
  await saveAs(page, 'film', 'Mine')
  await expect(path(page)).toContainText('Mine')
  await page.getByRole('button', { name: 'Square' }).click()
  await keyframe(page, 'Camera', 'Turn', 'end').click()
  await expect(page.getByTestId('camera')).toBeVisible(drawn)
  await expect(keyframe(page, 'Camera', 'Turn', 'end')).not.toHaveAttribute('data-changed')
  await expect(number(page, 'Zoom')).toHaveValue('40')
  await expect.poll(async () => apart(await small(page), preview), drawn).toBeLessThan(0.5)
})

test.describe('on a telephone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })
  test('both ends of every movement can be reached and told apart', async ({ page }) => {
    await open(page, 'Tapped', 'Story')
    for (const what of ['Camera', 'Phone']) {
      const all = movesRow(page, what).locator('.key')
      expect(await all.count()).toBeGreaterThan(1)
      for (const one of await all.all()) {
        await one.scrollIntoViewIfNeeded()
        await one.tap()
        await expect(one).toHaveAttribute('aria-pressed', 'true')
      }
    }
  })
})
