import { readdirSync } from 'node:fs'
import { expect, type Page, test } from '@playwright/test'
import { number, onPicture, path, selectDevice, toArea, toDevice } from './pages'

/** Taking hold of the devices of a realistic mockup, by mouse, finger and keyboard. */

type Point = [number, number]
// The processor draws here, beside other tests.
const drawn = { timeout: 60_000 }

async function open(page: Page, device: string, preset: string) {
  await page.goto('/#/new')
  await page.getByLabel('Product name').fill(`Hands on ${preset}`)
  await page.getByLabel('Android app').check()
  await page.getByRole('button', { name: 'Create and add assets' }).click()
  await page.getByLabel('Drop everything here').setInputFiles(['fixtures/logo.png', 'fixtures/phone-1.png'])
  await expect(page.getByTestId('asset')).toHaveCount(2)
  await toDevice(page, 'Mockups', device, preset)
  await expect(onPicture(page)).toBeVisible({ timeout: 120_000 })
}
/** The middle of what is seen of a device, where nothing else can be meant. */
const middleOf = (page: Page, name: string) =>
  onPicture(page)
    .getByRole('button', { name, exact: true })
    .evaluate((e): Point => {
      const { left, top, width, height } = e.getBoundingClientRect()
      const all = getComputedStyle(e)
        .clipPath.match(/-?[\d.]+(?=%)/g)!
        .map((n) => Math.min(100, Math.max(0, Number(n))) / 100)
      const mean = (from: number) => {
        const its = all.filter((_, i) => i % 2 === from)
        return its.reduce((a, b) => a + b, 0) / its.length
      }
      return [left + width * mean(0), top + height * mean(1)]
    })
const knob = async (page: Page, name: string): Promise<Point> => {
  const { x, y, width, height } = (await page.getByRole('slider', { name, exact: true }).boundingBox())!
  return [x + width / 2, y + height / 2]
}
async function drag(page: Page, [x, y]: Point, ways: Point[], pause = 0) {
  await page.mouse.move(x, y)
  await page.mouse.down()
  for (const [dx, dy] of ways) {
    await page.mouse.move(x + dx, y + dy, { steps: 6 })
    if (pause) await page.waitForTimeout(pause)
  }
  await page.mouse.up()
}
const undo = (page: Page) => page.getByRole('button', { name: 'Undo' })
const back = (page: Page) => page.getByRole('button', { name: 'Back to the scene' })
const read = async (page: Page, name: Parameters<typeof number>[1]) => Number(await number(page, name).inputValue())

test('a device is dragged, turned and leaned on the picture, and one undo takes back one drag', async ({ page }) => {
  await open(page, 'Google Pixel Style', 'Leaf shade')
  await expect(page.getByTestId('ring')).toHaveCount(0)
  // A click selects, and is nothing that could be undone.
  await page.mouse.click(...(await middleOf(page, 'Phone')))
  await expect(page.getByRole('heading', { name: 'Phone' })).toBeVisible()
  await expect(page.getByTestId('ring')).toBeVisible()
  await expect(number(page, 'Turn')).toHaveValue('14')
  await expect(undo(page)).toBeDisabled()
  await expect(path(page)).not.toContainText('changed')
  const [first] = await knob(page, 'Turn phone')
  const isBack = () =>
    expect.poll(async () => Math.abs((await knob(page, 'Turn phone'))[0] - first), drawn).toBeLessThan(2)

  // However long the hand rests on the way, it is one drag.
  await drag(
    page,
    await middleOf(page, 'Phone'),
    [
      [-40, 0],
      [-90, 0],
    ],
    1200,
  )
  await expect.poll(() => read(page, 'Sideways'), drawn).toBeLessThan(-3)
  await expect(page.getByTestId('value')).toHaveCount(0)
  expect(await read(page, 'Forward')).toBe(0)
  await undo(page).click()
  await expect(number(page, 'Sideways')).toHaveValue('0')
  await expect(undo(page)).toBeDisabled()
  // Nothing of it comes later.
  await page.waitForTimeout(700)
  await expect(number(page, 'Sideways')).toHaveValue('0')
  await expect(undo(page)).toBeDisabled()

  await isBack()

  // Two are two, however soon the second follows.
  const at = await knob(page, 'Turn phone')
  await drag(page, at, [[50, 0]])
  await drag(page, await knob(page, 'Lean phone'), [[0, 60]])
  await expect.poll(() => read(page, 'Lean back')).toBe(21)
  const turned = await read(page, 'Turn')
  expect(turned).toBeGreaterThan(25)
  await undo(page).click()
  await expect(number(page, 'Lean back')).toHaveValue('0')
  await expect(number(page, 'Turn')).toHaveValue(String(turned))
  await undo(page).click()
  await expect(number(page, 'Turn')).toHaveValue('14')
  await expect(undo(page)).toBeDisabled()

  // The picture comes a little later than the number, and the knob is where the picture has it.
  await isBack()
  // With Shift it goes in steps, and the value is said beside the hand.
  const [x, y] = await knob(page, 'Turn phone')
  await page.keyboard.down('Shift')
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + 60, y, { steps: 6 })
  await expect(page.getByTestId('value')).toHaveText(/^Turn (30|45|60)°$/)
  // Escape in the middle of it leaves nothing held.
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('ring')).toHaveCount(0)
  await expect(page.getByTestId('value')).toHaveCount(0)
  await page.mouse.up()
  await page.keyboard.up('Shift')
  await drag(page, await middleOf(page, 'Phone'), [[60, 0]])
  await expect.poll(() => read(page, 'Sideways'), drawn).toBeGreaterThan(2)

  // Beside it there is nothing to take hold of.
  const box = (await onPicture(page).boundingBox())!
  await page.mouse.click(box.x + 20, box.y + 20)
  await expect(back(page)).toHaveCount(0)
  await expect(page.getByRole('region', { name: 'Devices' })).toBeVisible()
})

test('a device is selected, moved, turned and left with the keyboard alone', async ({ page }) => {
  await open(page, 'Google Pixel Style', 'Clay trio')
  const devices = onPicture(page).getByRole('button')
  await expect(devices).toHaveCount(3)
  const right = devices.and(page.getByRole('button', { name: 'Right phone' }))
  await right.focus()
  await page.keyboard.press('Enter')
  await expect(right).toHaveAttribute('aria-pressed', 'true')
  await expect(right).toBeFocused()
  await page.keyboard.press('ArrowRight')
  await expect(number(page, 'Sideways')).toHaveValue('0.5', drawn)
  // It stands on a block, and that is where it stays.
  for (let n = 0; n < 3; n++) await page.keyboard.press('Shift+ArrowRight')
  await expect.poll(() => read(page, 'Sideways'), drawn).toBeGreaterThan(1)
  await page.waitForTimeout(500)
  expect(await read(page, 'Sideways')).toBeLessThan(15.5)

  const turn = page.getByRole('slider', { name: 'Turn right phone' })
  await turn.focus()
  const from = await read(page, 'Turn')
  await page.keyboard.press('ArrowRight')
  await expect(number(page, 'Turn')).toHaveValue(String(from + 1))
  await page.keyboard.press('Shift+ArrowRight')
  await expect.poll(async () => Math.abs((await read(page, 'Turn')) % 15)).toBe(0)
  await expect(turn).toBeFocused()
  // Out of its settings, to its row in those of the scene.
  await back(page).focus()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('region', { name: 'Devices' }).getByRole('button', { name: 'Right phone' })).toBeFocused()

  // A number that is being typed is let go of first, and the device only after that.
  await selectDevice(page, 'Left phone')
  const sideways = number(page, 'Sideways')
  await sideways.fill('7')
  await page.keyboard.press('Escape')
  await expect(sideways).toHaveValue('0')
  await expect(back(page)).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(back(page)).toHaveCount(0)
})

test('what is close to the camera can be taken hold of too, and films have nothing of it', async ({ page }) => {
  await page.goto('/#/new')
  await page.getByLabel('Product name').fill('Close')
  await page.getByLabel('Web app').check()
  await page.getByRole('button', { name: 'Create and add assets' }).click()
  await page.getByLabel('Drop everything here').setInputFiles(['fixtures/desktop-1.png'])
  await expect(page.getByTestId('asset')).toHaveCount(1)
  await toDevice(page, 'Mockups', 'Dell XPS Style', 'Close at night')
  await expect(onPicture(page)).toBeVisible({ timeout: 120_000 })
  await page.mouse.click(...(await middleOf(page, 'Laptop')))
  await expect(page.getByRole('heading', { name: 'Laptop' })).toBeVisible()
  const from = await read(page, 'Turn')
  // Its ring reaches far out of the picture. What turns it does not.
  const at = await knob(page, 'Turn laptop')
  expect(await page.evaluate(([x, y]) => !!document.elementFromPoint(x, y)?.closest('label'), at)).toBe(true)
  await drag(page, at, [[-80, 0]])
  await expect.poll(() => read(page, 'Turn')).not.toBe(from)

  await toArea(page, 'Cinematics')
  await toDevice(page, 'Cinematics', 'Dell XPS Style', 'Desk')
  await expect(page.locator('[data-testid=film][data-frame]')).toBeVisible({ timeout: 60_000 })
  await expect(onPicture(page)).toHaveCount(0)
  await expect(page.getByRole('region', { name: 'Position' })).toHaveCount(0)
})

test('a folding phone goes from shut to flat in one drag, or as far as it has something to show', async ({ page }) => {
  const add = async (which: string, n: number) => {
    const files = readdirSync('fixtures/folding/loam').filter((f) => f.startsWith(which))
    await page.getByLabel('Drop everything here').setInputFiles(files.map((f) => `fixtures/folding/loam/${f}`))
    await expect(page.getByTestId('asset')).toHaveCount(n)
    return n
  }
  const toFold = async () => {
    await toDevice(page, 'Mockups', 'Samsung Fold Style', 'Night fold')
    await expect(onPicture(page)).toBeVisible({ timeout: 120_000 })
    await selectDevice(page, 'Phone')
  }
  /** Its free edge follows the hand, to the left as from the front, so three times across is more than enough. */
  const open = async (to: number, said: string) => {
    const [x, y] = await knob(page, 'Open phone')
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x - 60, y, { steps: 6 })
    await expect.poll(() => read(page, 'Opened')).toBeGreaterThan(10)
    expect(await read(page, 'Opened')).toBeLessThan(90)
    await page.mouse.move(Math.max(4, x - 700), y, { steps: 20 })
    await expect(page.getByTestId('value')).toHaveText(`Opened ${to}°, ${said}`)
    // The hand rests while its picture is drawn. That is still the same drag.
    await page.waitForTimeout(1200)
    await page.mouse.up()
    await expect(number(page, 'Opened')).toHaveValue(String(to))
    await expect(page.getByTestId('value')).toHaveCount(0)
  }
  await page.goto('/#/new')
  await page.getByLabel('Product name').fill('Hands on a hinge')
  await page.getByLabel('Android app').check()
  await page.getByRole('button', { name: 'Create and add assets' }).click()
  const outer = await add('cover', readdirSync('fixtures/folding/loam').filter((f) => f.startsWith('cover')).length)
  await toFold()
  const hinge = page.getByRole('region', { name: 'Hinge' })
  await open(90, 'the inner screen has no capture yet')
  await expect(hinge).toContainText('add a capture of 2448 × 1848')
  await undo(page).click()
  await expect(number(page, 'Opened')).toHaveValue('0')
  await expect(undo(page)).toBeDisabled()

  await toArea(page, 'Assets')
  await add('inner', outer + readdirSync('fixtures/folding/loam').filter((f) => f.startsWith('inner')).length)
  await toFold()
  await open(180, 'inner screen on')
  await expect(hinge).not.toContainText('add a capture')
  // The knob is where the free edge went, and the keyboard takes it from there.
  const handle = page.getByRole('slider', { name: 'Open phone', exact: true })
  await expect(handle).toHaveValue('180')
  await undo(page).click()
  await expect(number(page, 'Opened')).toHaveValue('0')
  await handle.focus()
  await page.keyboard.press('ArrowRight')
  await expect(number(page, 'Opened')).toHaveValue('1')
  for (const n of [15, 30]) {
    await page.keyboard.press('Shift+ArrowRight')
    await expect(number(page, 'Opened')).toHaveValue(String(n))
  }
  await expect(handle).toBeFocused()
})

test('three foldables take no more than ten controls, in any light and whatever is selected', async ({ page }) => {
  await page.goto('/#/new')
  await page.getByLabel('Product name').fill('Few controls')
  await page.getByLabel('Android app').check()
  await page.getByRole('button', { name: 'Create and add assets' }).click()
  await page.getByLabel('Drop everything here').setInputFiles(['fixtures/logo.png', 'fixtures/recordings/phone.mp4'])
  await page.getByLabel('Device of phone.mp4').selectOption('android-fold')
  await toDevice(page, 'Mockups', 'Samsung Fold Style', 'Clay steps')
  await expect(onPicture(page)).toBeVisible({ timeout: 120_000 })
  /** All that can be clicked or typed in. The captures to choose from are one. */
  const controls = () =>
    page.getByRole('complementary', { name: 'Settings' }).evaluate((panel) => {
      const all = [...panel.querySelectorAll('button, input, select, textarea, a')].filter((e) => e.checkVisibility())
      return new Set(all.map((e) => e.closest('fieldset[aria-label^="Captures for"]') ?? e)).size
    })
  const light = page.getByRole('combobox', { name: 'Light' })
  const lights = await light.locator('option').evaluateAll((all) => all.map((e) => (e as HTMLOptionElement).value))
  expect(lights.length).toBeGreaterThan(3)
  const counts: Record<string, number> = {}
  for (const one of lights) {
    await light.selectOption(one)
    await expect(light).toHaveValue(one)
    counts[one] = await controls()
  }
  const names = await onPicture(page)
    .getByRole('button')
    .evaluateAll((all) => all.map((e) => e.getAttribute('aria-label')!))
  expect(names).toHaveLength(3)
  for (const name of names) {
    await selectDevice(page, name)
    await page.getByRole('button', { name: 'Use phone.mp4' }).click()
    // All that there can be: a recording has a start as well.
    await expect(page.getByLabel('Starts at')).toBeVisible()
    await expect(number(page, 'Forward')).toBeVisible()
    await expect(number(page, 'Opened')).toHaveCount(1)
    counts[name] = await controls()
  }
  for (const [where, n] of Object.entries(counts)) {
    expect(n, where).toBeGreaterThan(4)
    expect(n, where).toBeLessThanOrEqual(10)
  }
})

test.describe('with a finger, at the width of a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })
  test('a device is tapped and dragged, and the page stays where it is', async ({ page }) => {
    await open(page, 'Google Pixel Style', 'Leaf shade')
    const [x, y] = await middleOf(page, 'Phone')
    await page.touchscreen.tap(x, y)
    await expect(page.getByRole('heading', { name: 'Phone' })).toBeVisible()
    await expect(undo(page)).toBeDisabled()
    const browser = await page.context().newCDPSession(page)
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', at?: Point) =>
      browser.send('Input.dispatchTouchEvent', { type, touchPoints: at ? [{ x: at[0], y: at[1] }] : [] })
    await touch('touchStart', [x, y])
    for (let n = 1; n <= 8; n++) await touch('touchMove', [x - 6 * n, y + 2 * n])
    // What is said of it lies whole in the window.
    const said = page.getByTestId('value')
    await expect(said).toContainText('left')
    await expect(said).toBeInViewport({ ratio: 1 })
    await touch('touchEnd')
    await expect(said).toHaveCount(0)
    await expect.poll(() => read(page, 'Sideways'), drawn).toBeLessThan(-3)
    expect(await page.evaluate(() => [scrollX, scrollY])).toEqual([0, 0])
    await undo(page).click()
    await expect(number(page, 'Sideways')).toHaveValue('0')
    await expect(undo(page)).toBeDisabled()
  })
})
