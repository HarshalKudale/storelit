import { resolve } from 'node:path'
import { expect, type Locator, type Page, test } from '@playwright/test'
import { askExport, cell, saved, screenOf, selectDevice, toArea, toDevice, uses } from './pages'

/** Files dragged in from outside, as the browser tells of them when a file manager does it. */
async function fromOutside(page: Page) {
  const browser = await page.context().newCDPSession(page)
  const send = (type: 'dragEnter' | 'dragOver' | 'drop', files: string[], [x, y]: [number, number]) =>
    browser.send('Input.dispatchDragEvent', {
      type,
      x,
      y,
      data: { items: [], files: files.map((f) => resolve('fixtures', f)), dragOperationsMask: 1 },
    })
  return {
    /** Goes on telling where the files are, as a browser does, until `until` holds. */
    async over(files: string[], at: [number, number], until: () => Promise<void>) {
      await send('dragEnter', files, at)
      await expect(async () => {
        await send('dragOver', files, at)
        await until()
      }).toPass({ intervals: [50] })
    },
    drop: (files: string[], at: [number, number]) => send('drop', files, at),
    /** Brought in and let go at once, before the editor can say anything. */
    async throwAt(files: string[], at: [number, number]) {
      for (const type of ['dragEnter', 'dragOver', 'drop'] as const) await send(type, files, at)
    },
  }
}
/** A point of an element, from its upper left corner, as parts of its size. */
async function point(on: Locator, x = 0.5, y = 0.5): Promise<[number, number]> {
  const box = (await on.boundingBox())!
  return [box.x + box.width * x, box.y + box.height * y]
}
async function start(page: Page, name: string, types: string[], files: string[] = []) {
  await page.goto('/#/new')
  await page.getByLabel('Product name').fill(name)
  for (const t of types) await page.getByLabel(t).check()
  await page.getByRole('button', { name: 'Create and add assets' }).click()
  if (files.length)
    await page
      .locator('input[type=file]')
      .first()
      .setInputFiles(files.map((f) => `fixtures/${f}`))
  await expect(page.getByTestId('asset')).toHaveCount(files.length)
  await page.getByRole('link', { name: 'Show my kits' }).click()
  await page.getByRole('link', { name: 'Open Play Store kit' }).click()
}
const tray = (page: Page) => page.getByRole('region', { name: 'Assets' })
const use = (page: Page, name: string) => page.getByRole('button', { name: `Use ${name}`, exact: true })
const slide = (page: Page, n: number) => page.getByRole('button', { name: `Phone screenshots ${n}`, exact: true })
const note = (page: Page) => page.getByRole('status', { name: 'Drop' })
/** Whether the selected device fills its screen by itself. */
const automatic = (page: Page) => screenOf(page).getByRole('button', { name: 'Automatic' })
const layerOptions = (page: Page) => page.getByRole('toolbar', { name: 'Layer options' })
/** How many pixels of a picture have the colour of the sign and words on a blank screen. */
const signs = (canvas: Locator) =>
  canvas.evaluate((from: HTMLCanvasElement) => {
    const { width, height } = from
    const ctx = new OffscreenCanvas(width, height).getContext('2d')!
    ctx.drawImage(from, 0, 0)
    const { data } = ctx.getImageData(0, 0, width, height)
    let n = 0
    for (let i = 0; i < data.length; i += 4)
      if (Math.abs(data[i]! - 0x4a) + Math.abs(data[i + 1]! - 0x4c) + Math.abs(data[i + 2]! - 0x55) < 6) n++
    return n
  })

test('a file dropped on a slide is added and shown there, and one undo takes both back', async ({ page }) => {
  await start(page, 'Dropped', ['Android app'])
  // One without a photograph, where nothing else has the colour of the sign. Opened anew, so that there is nothing to undo.
  await page.getByRole('button', { name: 'Field Notes' }).click()
  await saved(page)
  await page.reload()
  const files = await fromOutside(page)
  const third = slide(page, 3)
  // A blank screen asks for a file, and stands out as it will look.
  await expect.poll(() => signs(third.locator('canvas'))).toBeGreaterThan(20)
  await expect(third).not.toHaveClass(/opacity/)

  const at = await point(third, 0.6, 0.7)
  await files.over(['phone-2.png'], at, () =>
    expect(note(page)).toHaveText('Drop to show it on Phone screenshots 3', { timeout: 1 }),
  )
  await expect(page.getByTestId('aim')).toBeVisible()
  await expect(slide(page, 1)).toHaveAttribute('aria-pressed', 'false')
  await files.drop(['phone-2.png'], at)
  await expect(use(page, 'phone-2.png')).toHaveAttribute('aria-pressed', 'true')
  await expect(note(page)).toHaveCount(0)
  await expect(third).toHaveAttribute('aria-pressed', 'true')
  await expect(layerOptions(page)).toContainText('phone-2.png')
  await expect.poll(() => signs(third.locator('canvas'))).toBeLessThan(20)

  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(tray(page).getByRole('button', { name: /^Use / })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Undo' })).toBeDisabled()
  await page.getByRole('button', { name: 'Redo' }).click()
  await expect(use(page, 'phone-2.png')).toHaveAttribute('aria-pressed', 'true')

  // Beside the slides it is for the one that is selected. Of several files the first goes there, by name.
  const list = await point(page.getByRole('complementary', { name: 'Templates' }), 0.5, 0.6)
  const two = ['phone-5.png', 'phone-4.png']
  await files.over(two, list, () =>
    expect(note(page)).toContainText('show the first on Phone screenshots 3', { timeout: 1 }),
  )
  await files.drop(two, list)
  await expect(tray(page).getByRole('button', { name: /^Use / })).toHaveCount(3)
  await expect(use(page, 'phone-4.png')).toHaveAttribute('aria-pressed', 'true')

  // A file that is there already is not added again.
  await files.over(['phone-2.png'], at, () => expect(note(page)).toBeVisible({ timeout: 1 }))
  await files.drop(['phone-2.png'], at)
  await expect(use(page, 'phone-2.png')).toHaveAttribute('aria-pressed', 'true')
  await expect(tray(page).getByRole('button', { name: /^Use / })).toHaveCount(3)
  await saved(page)
  await page.reload()
  await slide(page, 3).click()
  await expect(use(page, 'phone-2.png')).toHaveAttribute('aria-pressed', 'true')
})

test('what a picture cannot show is added all the same, and it says why', async ({ page }) => {
  await start(page, 'Cannot', ['Android app', 'iOS app'])
  const files = await fromOutside(page)
  const put = async (file: string, at: [number, number], said: string) => {
    await files.over([file], at, () => expect(note(page)).toHaveText(said, { timeout: 1 }))
    await files.drop([file], at)
  }
  const first = await point(slide(page, 1), 0.5, 0.7)
  await put('recordings/phone.mp4', first, 'Drop to show it on Phone screenshots 1')
  await expect(page.getByText(/“phone.mp4” is a recording/)).toBeVisible()
  await page.getByRole('button', { name: 'Dismiss' }).click()
  await expect(tray(page).getByRole('button', { name: /^Use / })).toHaveCount(0)

  // The place says which platform a file is from, where the product has two.
  await put('phone-1.png', first, 'Drop to show it on Phone screenshots 1')
  await expect(use(page, 'phone-1.png')).toHaveAttribute('aria-pressed', 'true')

  // On the icon it can only be the logo.
  await page.getByRole('button', { name: 'Fit all' }).click()
  const icon = page.getByRole('button', { name: /^App icon/ })
  await expect(icon).toBeInViewport({ ratio: 0.9 })
  await put('phone-3.png', await point(icon), 'Drop to make it the logo')
  await expect(page.getByText(/“phone-3.png” does not look like a logo/)).toBeVisible()
  await page.getByRole('button', { name: 'Dismiss' }).click()
  await expect(page.getByText('needs a logo').first()).toBeAttached()
  await put('logo.png', await point(icon), 'Drop to make it the logo')
  await expect(page.getByText('needs a logo')).toHaveCount(0)

  await toArea(page, 'Assets')
  await expect(page.getByLabel('Use of phone-1.png')).toHaveValue('android')
  await expect(page.getByLabel('Use of logo.png')).toHaveValue('logo')
  await expect(page.getByTestId('asset')).toHaveCount(4)
})

test('a file goes on the device of a realistic mockup that it is dropped on', async ({ page }) => {
  await start(page, 'Trio', ['Android app'])
  const files = await fromOutside(page)
  await toDevice(page, 'Mockups', 'Google Pixel Style', 'Clay trio')
  const scene = page.locator('[data-testid=scene][data-light]')
  // Without a graphics card the first one takes its time.
  await expect(scene).toBeVisible({ timeout: 60_000 })
  await expect.poll(() => signs(scene)).toBeGreaterThan(50)

  // What it asks for is only on the screen: no file is made of it.
  const popup = await askExport(page)
  // It asks first what light there can be, which takes long without a graphics card.
  await expect(popup).toContainText('This mockup needs a screenshot for “', { timeout: 120_000 })
  await expect(popup.getByRole('button', { name: 'Export', exact: true })).toBeDisabled()
  await popup.getByRole('button', { name: 'Close' }).click()

  const devices = page.getByRole('region', { name: 'Devices' })
  const row = (name: string) => devices.getByRole('button', { name })
  const right = await point(scene, 0.67, 0.45)
  await files.over(['phone-1.png'], right, () =>
    expect(note(page)).toHaveText('Drop to show it on the right phone', { timeout: 1 }),
  )
  await expect(page.getByTestId('aim').locator('polygon')).toHaveCount(1)
  await files.drop(['phone-1.png'], right)
  // What it was dropped on is selected.
  await expect(page.getByRole('heading', { name: 'Right phone' })).toBeVisible()
  await expect(screenOf(page)).toContainText('Shows phone-1.png')
  await expect(automatic(page)).toHaveAttribute('aria-pressed', 'false')
  // Every other device fills itself with what there is.
  await page.getByRole('button', { name: 'Back to the scene' }).click()
  for (const name of ['Left phone', 'Middle phone', 'Right phone']) await expect(row(name)).toContainText('phone-1.png')
  await selectDevice(page, 'Left phone')
  await expect(automatic(page)).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: 'Back to the scene' }).click()
  // Drawn by the processor beside other tests, this takes two to six seconds.
  await expect.poll(() => signs(scene), { timeout: 60_000 }).toBeLessThan(50)

  // On its row in the settings it goes on that screen.
  const second = await point(row('Left phone'))
  await files.over(['phone-6.png'], second, () =>
    expect(note(page)).toHaveText('Drop to show it on the left phone', { timeout: 1 }),
  )
  await files.drop(['phone-6.png'], second)
  await expect(page.getByRole('heading', { name: 'Left phone' })).toBeVisible()
  await expect(screenOf(page)).toContainText('Shows phone-6.png')
  await expect(uses(page)).toHaveCount(2)

  // One of those on offer can be dragged as well, on what is in the picture.
  const { width, height } = (await scene.boundingBox())!
  const middle = { x: width * 0.505, y: height * 0.65 }
  await use(page, 'phone-6.png').dragTo(scene, { targetPosition: middle, force: true })
  await expect(page.getByRole('heading', { name: 'Middle phone' })).toBeVisible()
  await expect(screenOf(page)).toContainText('Shows phone-6.png')
  await expect(automatic(page)).toHaveAttribute('aria-pressed', 'false')
  await selectDevice(page, 'Right phone')
  await expect(screenOf(page)).toContainText('Shows phone-1.png')
})

test('a file that is let go at once still goes on the device under it', async ({ page }) => {
  await start(page, 'Hasty', ['Android app'])
  const files = await fromOutside(page)
  await toDevice(page, 'Mockups', 'Google Pixel Style', 'Clay trio')
  const scene = page.locator('[data-testid=scene][data-light]')
  await expect(scene).toBeVisible({ timeout: 60_000 })
  const heading = (name: string) => page.getByRole('heading', { name })
  const shows = async (all: Record<string, [file: string | RegExp, automatic: boolean]>) => {
    for (const [name, [file, filled]] of Object.entries(all)) {
      await selectDevice(page, name)
      await expect(screenOf(page).getByText('Shows ')).toHaveText(file)
      await expect(automatic(page)).toHaveAttribute('aria-pressed', String(filled))
    }
  }
  const [left, right] = [await point(scene, 0.33, 0.45), await point(scene, 0.67, 0.45)]
  await files.throwAt(['phone-1.png'], right)
  await files.throwAt(['phone-2.png'], left)
  await expect(uses(page)).toHaveCount(2, { timeout: 30_000 })
  await expect(heading('Left phone')).toBeVisible()
  await shows({
    'Right phone': ['Shows phone-1.png', false],
    'Left phone': ['Shows phone-2.png', false],
    // The one that was read first.
    'Middle phone': [/phone-[12]\.png/, true],
  })

  // The picture is a new one now, and is being drawn again.
  await selectDevice(page, 'Left phone')
  await files.throwAt(['phone-3.png'], await point(scene, 0.505, 0.65))
  await expect(heading('Middle phone')).toBeVisible({ timeout: 30_000 })
  await expect(uses(page)).toHaveCount(3)
  await shows({
    'Middle phone': ['Shows phone-3.png', false],
    'Right phone': ['Shows phone-1.png', false],
    'Left phone': ['Shows phone-2.png', false],
  })

  // Each drop is a step of its own.
  for (const left of [2, 1, 0]) {
    await page.getByRole('button', { name: 'Undo' }).click()
    await expect(uses(page)).toHaveCount(left)
  }
})

test('a recording dropped on a film plays in it, and the film waits meanwhile', async ({ page }) => {
  await start(page, 'Rolling', ['Android app'])
  const files = await fromOutside(page)
  await toDevice(page, 'Cinematics', 'Google Pixel Style', 'Hero')
  const film = page.locator('[data-testid=film][data-frame]')
  await expect(film).toBeVisible({ timeout: 60_000 })
  const name = await film.getAttribute('aria-label')
  const at = await point(film, 0.02, 0.02)
  await files.over(['recordings/phone.mp4'], at, () =>
    expect(note(page)).toHaveText('Drop to show it on the phone in “Rest”', { timeout: 1 }),
  )
  await files.drop(['recordings/phone.mp4'], at)
  await expect(use(page, 'phone.mp4')).toHaveAttribute('aria-pressed', 'true')
  // The same film as before, though others lack nothing now either.
  await expect(film).toHaveAttribute('aria-label', name!)
  // It is what that scene shows now, and the panel is about it.
  await expect(cell(page, 'Phone', 'Rest')).toHaveAccessibleName(/phone\.mp4, chosen for this scene/)
  await expect(cell(page, 'Phone', 'Turn')).toHaveAccessibleName(/phone\.mp4$/)
  await expect(page.getByLabel('Starts at')).toBeVisible()
  await expect(page.getByText(/^This film needs/)).toHaveCount(0)

  // While files are held over it a film that plays stands still, so that one can aim.
  const time = page.getByRole('slider', { name: 'Time' })
  const rest = await time.inputValue()
  await page.getByRole('button', { name: 'Play', exact: true }).click()
  await expect(time).not.toHaveValue(rest)
  const aim = () => expect(note(page)).toContainText('Drop to', { timeout: 1 })
  await files.over(['phone-2.png'], at, aim)
  await page.waitForTimeout(150)
  await files.over(['phone-2.png'], at, aim)
  const stood = await time.inputValue()
  await page.waitForTimeout(300)
  expect(await time.inputValue()).toBe(stood)
})

test('a capture of the tray is dragged onto a slide', async ({ page }) => {
  await start(page, 'Within', ['Android app'], ['phone-1.png', 'phone-2.png', 'phone-3.png'])
  await expect(use(page, 'phone-3.png')).toBeVisible()
  await use(page, 'phone-3.png').dragTo(slide(page, 2), { targetPosition: { x: 90, y: 60 } })
  await expect(slide(page, 2)).toHaveAttribute('aria-pressed', 'true')
  await expect(use(page, 'phone-3.png')).toHaveAttribute('aria-pressed', 'true')
  await expect(layerOptions(page)).toContainText('phone-3.png')
  await expect(tray(page).getByRole('button', { name: /^Use / })).toHaveCount(3)
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(use(page, 'phone-2.png')).toHaveAttribute('aria-pressed', 'true')
})
