import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { chromium, expect, type Locator, type Page, test } from '@playwright/test'
import {
  captures,
  menu,
  number,
  onPicture,
  path,
  pick,
  picks,
  remove,
  saveAs,
  screenOf,
  selectDevice,
  toArea,
  toDevice,
} from './pages'

/** Templates and films that people keep as their own, for every product. */
async function create(page: Page, name: string) {
  await page.goto('/#/new')
  await page.getByLabel('Product name').fill(name)
  await page.getByLabel('Android app').check()
  await page.getByRole('button', { name: 'Create and add assets' }).click()
  await page.getByLabel('Drop everything here').setInputFiles(['fixtures/logo.png', 'fixtures/phone-1.png'])
  await expect(page.getByTestId('asset')).toHaveCount(2)
}
const openKit = async (page: Page) => {
  await page.getByRole('link', { name: 'Show my kits' }).click()
  await page.getByRole('link', { name: 'Open Play Store kit' }).click()
}
const own = (kit: string) => join('test-results-app/home/_templates', kit)
const named = (kit: string, name: string) =>
  readdirSync(own(kit)).filter((file) => JSON.parse(readFileSync(join(own(kit), file), 'utf8')).name === name)

test('a template is renamed for every product, without the changes that were not saved', async ({ page }) => {
  await create(page, 'Namer')
  await openKit(page)
  await saveAs(page, 'template', 'First name')
  await expect(path(page)).toContainText('First name, yours')
  const [file] = named('play-store', 'First name')
  const before = JSON.parse(readFileSync(join(own('play-store'), file!), 'utf8'))

  await page.getByLabel('ground', { exact: true }).fill('#123456')
  await expect(path(page)).toContainText('First name, changed')
  const current = await menu(page)
  await current.getByRole('button', { name: 'Rename…' }).click()
  await page.getByRole('textbox', { name: 'Template name' }).fill('Second name')
  await current.getByRole('button', { name: 'Rename', exact: true }).click()
  await expect(current).toContainText('Second name · changed')
  expect(named('play-store', 'Second name')).toEqual([file])
  expect(JSON.parse(readFileSync(join(own('play-store'), file!), 'utf8'))).toEqual({ ...before, name: 'Second name' })

  await create(page, 'Other product')
  await openKit(page)
  await expect(page.getByRole('region', { name: 'My templates' })).toContainText('Second name')
})

test('a changed film is kept, renamed, updated and offered to every product', async ({ page }) => {
  await create(page, 'Filmer')
  await toDevice(page, 'Cinematics', 'Google Pixel Style', 'Turntable')
  const light = page.getByRole('combobox', { name: 'Light' })
  const usual = await light.inputValue()
  await expect(await menu(page)).not.toContainText('changed')
  await light.selectOption('glow')
  await expect(await menu(page)).toContainText('Turntable · changed')
  await expect(path(page)).toContainText('changed')

  await saveAs(page, 'film', 'Evening')
  await expect(path(page)).toHaveText(/Cinematics.*Google Pixel Style.*Evening.*yours/)
  await expect(page).toHaveURL(/\/cinematics\/google-pixel\/my-evening-[0-9a-f]+$/)
  await expect(light).toHaveValue('glow')
  // The film it was made from is as it came.
  await pick(page, 'Turntable')
  await expect(light).toHaveValue(usual)
  await expect(path(page)).not.toContainText('changed')

  await pick(page, 'Evening')
  await light.selectOption('dark')
  const current = await menu(page)
  await current.getByRole('button', { name: 'Update film' }).click()
  await expect(current).toContainText('Evening · yours')
  await current.getByRole('button', { name: 'Rename…' }).click()
  await page.getByRole('textbox', { name: 'Film name' }).fill('Night')
  await current.getByRole('button', { name: 'Rename', exact: true }).click()
  await expect(current).toContainText('Night · yours')
  const [file] = named('cinematics', 'Night')
  expect(JSON.parse(readFileSync(join(own('cinematics'), file!), 'utf8')).stage.look).toBe('dark')

  // It is there for every device of its size, among one's own.
  await create(page, 'Second filmer')
  await toDevice(page, 'Cinematics', 'Dell XPS Style')
  await expect(page.getByRole('link', { name: 'Night', exact: true })).toHaveCount(0)
  await toDevice(page, 'Cinematics', 'Samsung Ultra Style')
  const mine = page.getByRole('region', { name: 'My films' })
  await mine.getByRole('link', { name: 'Night', exact: true }).click()
  await expect(light).toHaveValue('dark')
  await remove(page)
  // Back among the films for that device.
  await expect(page).toHaveURL(/\/cinematics\/samsung-ultra$/)
  await expect(page.getByRole('link', { name: 'Hero', exact: true })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Night', exact: true })).toHaveCount(0)
  expect(named('cinematics', 'Night')).toEqual([])
})

test('both kinds of mockup are on one page, and each keeps what was changed in it', async ({ page }) => {
  await create(page, 'Studied')
  await toDevice(page, 'Mockups', 'Google Pixel Style')
  const photographed = page.getByRole('region', { name: 'Photographed' }).getByRole('link')
  const flat = page.getByRole('region', { name: 'Flat colour' }).getByRole('link')
  await expect(photographed).toHaveCount(4)
  await expect(flat).toHaveCount(4)
  await page.getByRole('button', { name: '1 device', exact: true }).click()
  await expect(flat).toHaveText([/^Solo/])
  await page.getByRole('button', { name: '3 devices' }).click()
  await expect(photographed).toHaveText([/^Clay trio/])
  await page.getByRole('button', { name: 'All', exact: true }).click()

  await flat.filter({ hasText: 'Solo' }).click()
  await expect(page.getByTestId('frame')).toHaveCount(3)
  const ground = page.getByLabel('ground', { exact: true })
  await ground.fill('#123456')
  await expect(path(page)).toContainText('changed')

  await pick(page, 'Edge of night')
  const scene = page.getByTestId('scene')
  await expect(scene).toHaveAttribute('aria-label', 'Edge of night, Wide')
  // Drawn by the processor here, beside other tests.
  await expect(scene).toHaveAttribute('data-light', /quick|traced/, { timeout: 120_000 })
  const light = page.getByRole('combobox', { name: 'Light' })
  await expect(light.locator('option')).toHaveCount(6)
  await light.selectOption('glow')
  await expect(path(page)).toContainText('changed')

  // From one kind to the other and back.
  await pick(page, 'Duo')
  await expect(page.getByTestId('frame')).toHaveCount(3)
  await expect(picks(page).getByRole('link', { name: 'Duo' })).toBeInViewport({ ratio: 1 })
  await expect(path(page)).not.toContainText('changed')
  await pick(page, 'Solo')
  await expect(ground).toHaveValue('#123456')
  await pick(page, 'Edge of night')
  await expect(light).toHaveValue('glow')

  // On another phone it is as it came. What is added there is for that one.
  await toDevice(page, 'Mockups', 'Samsung Ultra Style', 'Edge of night')
  await expect(light).not.toHaveValue('glow')
  await expect(page.getByRole('region', { name: 'Devices' })).toContainText('Empty')
  await selectDevice(page, 'Phone')
  await expect(screenOf(page)).toContainText('Empty')
  await captures(page).getByLabel('Add captures for Samsung Ultra Style').setInputFiles(['fixtures/phone-2.png'])
  await expect(screenOf(page)).toContainText('Shows phone-2.png')
  await page.getByRole('button', { name: 'Back to the scene' }).click()
  await light.selectOption('glow')
  await saveAs(page, 'mockup', 'Neon')
  const [file] = named('studio', 'Neon')
  expect(JSON.parse(readFileSync(join(own('studio'), file!), 'utf8'))).toMatchObject({
    kit: 'studio',
    stage: { look: 'glow' },
    devices: [{ device: 'android-square' }],
  })

  const popup = page.getByRole('dialog', { name: 'Export mockup' })
  const exported = async (count: string, device: string, realistic = false) => {
    await page.getByRole('button', { name: 'Export mockup' }).click()
    if (realistic) {
      for (const size of ['Wide', 'Tall']) await popup.getByRole('checkbox', { name: size }).uncheck()
      await popup.getByRole('button', { name: 'Export', exact: true }).click({ timeout: 120_000 })
    }
    const dialog = page.getByRole('dialog', { name: 'Export result' })
    await expect(dialog).toContainText(count, { timeout: 120_000 })
    await dialog.getByRole('button', { name: 'Close' }).click()
    return readdirSync(`test-results-app/home/Studied/exports/mockups/${device}`).sort()
  }
  const neon = file!.replace('.json', '-square.png')
  expect(await exported('1 file written', 'samsung-ultra', true)).toEqual([neon])
  // A simple one is kept like that too, under the same heading. Its files go to the folder of its own device.
  await toDevice(page, 'Mockups', 'Google Pixel Style', 'Solo')
  await saveAs(page, 'mockup', 'Navy')
  const navy = named('mockups', 'Navy')[0]!.replace('.json', '')
  expect(await exported('3 files written', 'google-pixel')).toEqual(
    ['square', 'tall', 'wide'].map((size) => `${navy}-${size}.png`),
  )
  await expect(page.getByRole('status').filter({ hasText: /^Saved$/ })).toBeVisible()
  await page.reload()
  await expect(path(page)).toHaveText(/Navy.*yours/)
  await expect(ground).toHaveValue('#123456')

  // Both are for any phone. The films know nothing of them.
  await toDevice(page, 'Cinematics', 'Google Pixel Style')
  await expect(page.getByRole('link', { name: 'Turntable', exact: true })).toBeVisible()
  await expect(page.getByRole('link', { name: /^(Neon|Navy)/ })).toHaveCount(0)
  await toDevice(page, 'Mockups', 'Google Pixel Style')
  // Tests run side by side in one home, so another one's mockup can be here too.
  const both = page.getByRole('region', { name: 'My mockups' }).getByRole('link', { name: /^(Neon|Navy)/ })
  await expect(both).toHaveCount(2)
  for (const name of ['Neon', 'Navy']) {
    await both.filter({ hasText: name }).click()
    const current = await menu(page)
    await current.getByRole('button', { name: 'Rename…' }).click()
    await page.getByRole('textbox', { name: 'Mockup name' }).fill(`${name} two`)
    await current.getByRole('button', { name: 'Rename', exact: true }).click()
    await expect(current).toContainText(`${name} two · yours`)
    await remove(page)
    await expect(both.filter({ hasText: name })).toHaveCount(0)
  }
  await expect(flat).toHaveCount(4)
})

test('a device of a realistic mockup is turned and moved, and stays that way in one’s own', async ({ page }) => {
  await create(page, 'Mover')
  await toDevice(page, 'Mockups', 'Google Pixel Style', 'On marble')
  const phone = onPicture(page).getByRole('button', { name: 'Phone' })
  const [turn, lean] = ['Turn phone', 'Lean phone'].map((name) => page.getByRole('slider', { name }))
  const [turned, leaned, across, forward] = (['Turn', 'Lean back', 'Sideways', 'Forward'] as const).map((name) =>
    number(page, name),
  )
  const put = async (field: Locator, n: number) => {
    await field.fill(String(n))
    await field.press('Enter')
  }
  const reset = page.getByRole('button', { name: 'Reset this device' })
  const notes = page.getByRole('status', { name: 'Position notes' })
  // Drawn and measured by the processor here, beside other tests.
  await expect(phone).toBeVisible({ timeout: 120_000 })
  await selectDevice(page, 'Phone')
  // What lies on its back can be turned right round, but not leaned.
  await expect(turn!).toHaveAttribute('max', '180')
  await expect(turned!).toHaveAttribute('max', '180')
  await expect(lean!).toHaveCount(0)
  await expect(leaned!).toHaveCount(0)

  await pick(page, 'Leaf shade')
  // What was selected belongs to the mockup it was selected in.
  await expect(turned!).toHaveCount(0)
  await selectDevice(page, 'Phone')
  await expect(turned!).toHaveValue('14')
  await expect(reset).toBeDisabled()
  await expect(notes).toBeEmpty()
  await put(across!, 99)
  await expect(across!).toHaveValue('30', { timeout: 60_000 })
  await expect(notes).toContainText('Phone: outside the picture.', { timeout: 60_000 })
  await expect(path(page)).toContainText('changed')
  // The wall ends the way back.
  await put(forward!, -99)
  await expect.poll(async () => Number(await forward!.inputValue()), { timeout: 60_000 }).toBeLessThan(-5)
  expect(Number(await forward!.inputValue())).toBeGreaterThan(-17)

  await reset.click()
  await expect(across!).toHaveValue('0')
  await expect(path(page)).not.toContainText('changed')
  await expect(notes).toBeEmpty({ timeout: 60_000 })
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(across!).toHaveValue('30')
  await reset.click()

  for (let n = 0; n < 4; n++) await turn!.press('ArrowLeft')
  for (let n = 0; n < 9; n++) await lean!.press('ArrowRight')
  for (let n = 0; n < 4; n++) await phone.press('ArrowRight')
  await expect(across!).toHaveValue('2', { timeout: 60_000 })
  await saveAs(page, 'mockup', 'Aside')
  const moved = { right: 0.2, near: 0, turn: -4, lean: 9 }
  const [file] = named('studio', 'Aside')
  expect(JSON.parse(readFileSync(join(own('studio'), file!), 'utf8')).devices[0].moved).toEqual(moved)
  await selectDevice(page, 'Phone')
  // There is nothing to set back in it, as this is how it is now.
  await expect(reset).toBeDisabled()
  await expect(turned!).toHaveValue('10')
  await pick(page, 'Leaf shade')
  await selectDevice(page, 'Phone')
  await expect(turned!).toHaveValue('14')

  // Moved again, it is still there after the page is opened anew.
  await turn!.press('ArrowRight')
  await expect(turned!).toHaveValue('15')
  await expect(page.getByRole('status').filter({ hasText: /^Saved$/ })).toBeVisible()
  await page.reload()
  await selectDevice(page, 'Phone')
  await expect(turned!).toHaveValue('15')
  // Films move their devices themselves.
  await toDevice(page, 'Cinematics', 'Google Pixel Style', 'Hero')
  await expect(page.getByRole('region', { name: 'Screens' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Position' })).toHaveCount(0)
  await expect(onPicture(page)).toHaveCount(0)
  await toDevice(page, 'Mockups', 'Google Pixel Style', 'Aside')
  await remove(page)
  await expect(page.getByRole('link', { name: 'Leaf shade' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Aside' })).toHaveCount(0)
})

test('without 3D there are the simple mockups, and no error', async ({ baseURL }) => {
  const flat = await chromium.launch({ args: ['--disable-gpu', '--disable-software-rasterizer'] })
  try {
    const page = await flat.newPage({ baseURL: baseURL! })
    await create(page, 'Flat')
    expect(await page.evaluate(() => !!new OffscreenCanvas(1, 1).getContext('webgl2'))).toBe(false)
    await toArea(page, 'Mockups')
    // A capture stands in for the device that cannot be drawn.
    const pixel = page.getByRole('link', { name: 'Google Pixel Style' })
    await expect(pixel.locator('canvas, img')).toBeVisible()
    await pixel.click()
    await expect(page.getByRole('main')).toContainText('need WebGL')
    await expect(page.getByRole('region', { name: 'Photographed' })).toHaveCount(0)
    const duo = page.getByRole('link', { name: 'Duo' })
    await expect(duo.locator('canvas')).toBeVisible()
    await duo.click()
    await expect(page.getByTestId('frame')).toHaveCount(3)
    await expect(page.getByRole('alert')).toHaveCount(0)
  } finally {
    await flat.close()
  }
})
