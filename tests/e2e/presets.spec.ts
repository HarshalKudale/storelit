import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { chromium, expect, type Page, test } from '@playwright/test'

/** Templates and films that people keep as their own, for every product. */
async function create(page: Page, name: string) {
  await page.goto('/#/new')
  await page.getByLabel('Product name').fill(name)
  await page.getByLabel('Android app').check()
  await page.getByRole('button', { name: 'Create and add assets' }).click()
  await page.getByLabel('Drop everything here').setInputFiles(['fixtures/logo.png', 'fixtures/phone-1.png'])
  await expect(page.getByTestId('asset')).toHaveCount(2)
  await page.getByRole('link', { name: 'Show my kits' }).click()
  await page.getByRole('link', { name: 'Open Play Store kit' }).click()
}
const own = (kit: string) => join('test-results-app/home/_templates', kit)
const named = (kit: string, name: string) =>
  readdirSync(own(kit)).filter((file) => JSON.parse(readFileSync(join(own(kit), file), 'utf8')).name === name)

test('a template is renamed for every product, without the changes that were not saved', async ({ page }) => {
  await create(page, 'Namer')
  const current = page.getByRole('region', { name: 'Current template' })
  await page.getByRole('button', { name: 'Save as new template…' }).click()
  await page.getByRole('textbox', { name: 'Template name' }).fill('First name')
  await page.getByRole('button', { name: 'Save template' }).click()
  await expect(current).toContainText('First name · yours')
  const [file] = named('play-store', 'First name')
  const before = JSON.parse(readFileSync(join(own('play-store'), file!), 'utf8'))

  await page.getByLabel('ground', { exact: true }).fill('#123456')
  await expect(current).toContainText('First name · changed')
  await current.getByRole('button', { name: 'Rename…' }).click()
  await page.getByRole('textbox', { name: 'Template name' }).fill('Second name')
  await current.getByRole('button', { name: 'Rename', exact: true }).click()
  await expect(current).toContainText('Second name · changed')
  expect(named('play-store', 'Second name')).toEqual([file])
  expect(JSON.parse(readFileSync(join(own('play-store'), file!), 'utf8'))).toEqual({ ...before, name: 'Second name' })

  await create(page, 'Other product')
  await expect(page.getByRole('region', { name: 'My templates' })).toContainText('Second name')
})

test('a changed film is kept, renamed, updated and offered to every product', async ({ page }) => {
  await create(page, 'Filmer')
  const cinematics = page
    .getByRole('navigation', { name: 'Sections' })
    .getByRole('button', { name: 'cinematics', exact: true })
  await cinematics.click()
  await page.getByRole('button', { name: /^Turntable/ }).click()
  const current = page.getByRole('region', { name: 'Current film' })
  const light = page.getByRole('combobox', { name: 'Light' })
  const device = page.getByRole('combobox', { name: 'Device phone' })
  const usual = await light.inputValue()
  await expect(current).not.toContainText('changed')
  await light.selectOption('glow')
  await device.selectOption('android-square')
  await expect(current).toContainText('Turntable · changed')

  await page.getByRole('button', { name: 'Save as new film…' }).click()
  await page.getByRole('textbox', { name: 'Film name' }).fill('Evening')
  await page.getByRole('button', { name: 'Save film' }).click()
  await expect(current).toContainText('Evening · yours')
  await expect(light).toHaveValue('glow')
  await expect(device).toHaveValue('android-square')
  // The film it was made from is as it came.
  await page.getByRole('button', { name: /^Turntable/ }).click()
  await expect(light).toHaveValue(usual)
  await expect(current).not.toContainText('changed')

  const mine = page.getByRole('region', { name: 'My films' })
  await mine.getByRole('button', { name: /^Evening/ }).click()
  await light.selectOption('dark')
  await current.getByRole('button', { name: 'Update film' }).click()
  await expect(current).toContainText('Evening · yours')
  await current.getByRole('button', { name: 'Rename…' }).click()
  await page.getByRole('textbox', { name: 'Film name' }).fill('Night')
  await current.getByRole('button', { name: 'Rename', exact: true }).click()
  await expect(current).toContainText('Night · yours')
  const [file] = named('cinematics', 'Night')
  expect(JSON.parse(readFileSync(join(own('cinematics'), file!), 'utf8')).stage.look).toBe('dark')

  await create(page, 'Second filmer')
  await cinematics.click()
  await mine.getByRole('button', { name: /^Night/ }).click()
  await expect(light).toHaveValue('dark')
  // A product with captures for another phone sees it on that one.
  await expect(device).toHaveValue('android-round')
  await current.getByRole('button', { name: 'Delete', exact: true }).click()
  await current.getByRole('button', { name: 'Delete for good?' }).click()
  await expect(page.getByRole('button', { name: /^Night/ })).toHaveCount(0)
  expect(named('cinematics', 'Night')).toEqual([])
})

test('both kinds of mockup are on one list, and each keeps what was changed in it', async ({ page }) => {
  await create(page, 'Studied')
  const place = (name: string) =>
    page.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name, exact: true })
  await expect(place('studio')).toHaveCount(0)
  await place('mockups').click()
  const list = page.locator('aside').first()
  const card = (name: RegExp) => list.getByRole('button', { name })
  await expect(page.getByRole('region', { name: 'Realistic' }).getByRole('button')).toHaveCount(14)
  await expect(page.getByRole('region', { name: 'Simple' }).getByRole('button')).toHaveCount(16)
  // A simple one is on show at first, and the list opens where it is.
  await expect(card(/^Solo/)).toHaveAttribute('aria-pressed', 'true')
  await expect(card(/^Solo/)).toBeInViewport({ ratio: 1 })
  await expect(page.getByTestId('frame')).toHaveCount(3)
  const ground = page.getByLabel('ground', { exact: true })
  await ground.fill('#123456')

  // Those that this product has no capture for say so.
  await expect(card(/^Concrete plinth/)).toContainText('needs a screenshot for “Dell XPS Style”')
  await card(/^Edge of night/).click()
  const scene = page.getByTestId('scene')
  await expect(scene).toHaveAttribute('aria-label', 'Edge of night, Wide')
  // Drawn by the processor here, beside other tests.
  await expect(scene).toHaveAttribute('data-light', /quick|traced/, { timeout: 120_000 })
  const light = page.getByRole('combobox', { name: 'Light' })
  await expect(light.locator('option')).toHaveCount(6)
  await light.selectOption('glow')
  const current = page.getByRole('region', { name: 'Current mockup' })
  await expect(current).toContainText('Edge of night · changed')

  // From one kind to the other and back, also by undo. The list stays where it was.
  await card(/^Duo/).click()
  await expect(page.getByTestId('frame')).toHaveCount(3)
  await expect(card(/^Duo/)).toBeInViewport({ ratio: 1 })
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(scene).toHaveAttribute('aria-label', 'Edge of night, Wide')
  await expect(light).toHaveValue('glow')
  await card(/^Solo/).click()
  await expect(ground).toHaveValue('#123456')
  await card(/^Edge of night/).click()
  await expect(light).toHaveValue('glow')

  await page.getByRole('combobox', { name: 'Device phone' }).selectOption('android-square')
  // What is added while a device is on show is for that one.
  const screens = page.getByRole('region', { name: 'Screens' })
  await expect(screens).toContainText('Empty')
  await page.getByRole('region', { name: 'Assets' }).getByLabel('Add assets…').setInputFiles(['fixtures/phone-2.png'])
  await expect(screens).toContainText('phone-2.png')
  await page.getByRole('button', { name: 'Save as new mockup…' }).click()
  await page.getByRole('textbox', { name: 'Mockup name' }).fill('Neon')
  await page.getByRole('button', { name: 'Save mockup' }).click()
  await expect(current).toContainText('Neon · yours')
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
  await card(/^Solo/).click()
  await page.getByRole('button', { name: 'Save as new mockup…' }).click()
  await page.getByRole('textbox', { name: 'Mockup name' }).fill('Navy')
  await page.getByRole('button', { name: 'Save mockup' }).click()
  await expect(current).toContainText('Navy · yours')
  const mine = page.getByRole('region', { name: 'My mockups' })
  // Tests run side by side in one home, so another one's mockup can be here too.
  const both = mine.getByRole('button', { name: /^(Neon|Navy)/ })
  await expect(both).toHaveCount(2)
  const navy = named('mockups', 'Navy')[0]!.replace('.json', '')
  expect(await exported('3 files written', 'google-pixel')).toEqual(
    ['square', 'tall', 'wide'].map((size) => `${navy}-${size}.png`),
  )

  // The choice is kept, and the films know nothing of it.
  await mine.getByRole('button', { name: /^Neon/ }).click()
  await expect(page.getByRole('status').filter({ hasText: /^Saved$/ })).toBeVisible()
  await page.reload()
  await place('cinematics').click()
  await expect(page.getByRole('button', { name: /^Turntable/ })).toBeVisible()
  await expect(page.getByRole('button', { name: /^Neon/ })).toHaveCount(0)
  await expect(light.locator('option')).toHaveCount(4)
  await place('mockups').click()
  await expect(card(/^Neon/)).toHaveAttribute('aria-pressed', 'true')

  for (const name of ['Neon', 'Navy']) {
    await card(new RegExp(`^${name}`)).click()
    await current.getByRole('button', { name: 'Rename…' }).click()
    await page.getByRole('textbox', { name: 'Mockup name' }).fill(`${name} two`)
    await current.getByRole('button', { name: 'Rename', exact: true }).click()
    await expect(current).toContainText(`${name} two · yours`)
    await current.getByRole('button', { name: 'Delete', exact: true }).click()
    await current.getByRole('button', { name: 'Delete for good?' }).click()
    await expect(card(new RegExp(`^${name}`))).toHaveCount(0)
  }
  // With both gone, one of ours is on show.
  await expect(both).toHaveCount(0)
  await expect(list.locator('[aria-pressed=true]')).toHaveCount(1)
})

test('a device of a realistic mockup is turned and moved, and stays that way in one’s own', async ({ page }) => {
  await create(page, 'Mover')
  const sections = page.getByRole('navigation', { name: 'Sections' })
  await sections.getByRole('button', { name: 'mockups', exact: true }).click()
  const list = page.locator('aside').first()
  const phone = page.getByRole('group', { name: 'Position of phone' })
  const slider = (name: RegExp) => phone.getByRole('slider', { name })
  const notes = page.getByRole('status', { name: 'Position notes' })
  const current = page.getByRole('region', { name: 'Current mockup' })
  // What lies on its back can be turned right round, but not leaned.
  await list.getByRole('button', { name: /^On marble/ }).click()
  await expect(slider(/^Turn/)).toHaveAttribute('max', '180')
  await expect(slider(/^Lean/)).toHaveCount(0)

  await list.getByRole('button', { name: /^Leaf shade/ }).click()
  await expect(slider(/^Turn/)).toHaveValue('14')
  const across = slider(/^Left, right/)
  // Drawn and measured by the processor here, beside other tests.
  await expect(across).toBeEnabled({ timeout: 120_000 })
  await expect(phone.getByRole('button', { name: 'Reset' })).toBeDisabled()
  await expect(notes).toBeEmpty()
  await across.press('End')
  await expect(across).toHaveAttribute('aria-valuetext', '30.0 cm')
  await expect(notes).toContainText('Phone: outside the picture.', { timeout: 60_000 })
  await expect(current).toContainText('Leaf shade · changed')
  // The wall ends the way back.
  await slider(/^Back, front/).press('Home')
  const back = Number(await slider(/^Back, front/).inputValue())
  expect(back).toBeLessThan(-0.5)
  expect(back).toBeGreaterThan(-1.7)

  await phone.getByRole('button', { name: 'Reset' }).click()
  await expect(across).toHaveValue('0')
  await expect(current).not.toContainText('changed')
  await expect(notes).toBeEmpty({ timeout: 60_000 })
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(across).toHaveAttribute('aria-valuetext', '30.0 cm')
  await phone.getByRole('button', { name: 'Reset' }).click()

  for (let n = 0; n < 4; n++) await slider(/^Turn/).press('ArrowLeft')
  for (let n = 0; n < 9; n++) await slider(/^Lean back/).press('ArrowRight')
  for (let n = 0; n < 10; n++) await across.press('ArrowRight')
  await expect(across).toHaveAttribute('aria-valuetext', '2.0 cm')
  await page.getByRole('button', { name: 'Save as new mockup…' }).click()
  await page.getByRole('textbox', { name: 'Mockup name' }).fill('Aside')
  await page.getByRole('button', { name: 'Save mockup' }).click()
  await expect(current).toContainText('Aside · yours')
  const moved = { right: 0.2, near: 0, turn: -4, lean: 9 }
  const [file] = named('studio', 'Aside')
  expect(JSON.parse(readFileSync(join(own('studio'), file!), 'utf8')).devices[0].moved).toEqual(moved)
  // There is nothing to set back in it, as this is how it is now.
  await expect(phone.getByRole('button', { name: 'Reset' })).toBeDisabled()
  await expect(slider(/^Turn/)).toHaveValue('10')
  await list.getByRole('button', { name: /^Leaf shade/ }).click()
  await expect(slider(/^Turn/)).toHaveValue('14')

  // Moved again, it is still there after the page is opened anew.
  await slider(/^Turn/).press('ArrowRight')
  await expect(page.getByRole('status').filter({ hasText: /^Saved$/ })).toBeVisible()
  await page.reload()
  await sections.getByRole('button', { name: 'mockups', exact: true }).click()
  await expect(slider(/^Turn/)).toHaveValue('15')
  // Films move their devices themselves.
  await sections.getByRole('button', { name: 'cinematics', exact: true }).click()
  await expect(page.getByRole('region', { name: 'Devices' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Position' })).toHaveCount(0)
  await sections.getByRole('button', { name: 'mockups', exact: true }).click()
  await list.getByRole('button', { name: /^Aside/ }).click()
  await current.getByRole('button', { name: 'Delete', exact: true }).click()
  await current.getByRole('button', { name: 'Delete for good?' }).click()
  await expect(list.getByRole('button', { name: /^Aside/ })).toHaveCount(0)
})

test('without 3D there are the simple mockups, and no error', async ({ baseURL }) => {
  const flat = await chromium.launch({ args: ['--disable-gpu', '--disable-software-rasterizer'] })
  try {
    const page = await flat.newPage({ baseURL: baseURL! })
    await create(page, 'Flat')
    expect(await page.evaluate(() => !!new OffscreenCanvas(1, 1).getContext('webgl2'))).toBe(false)
    await page
      .getByRole('navigation', { name: 'Sections' })
      .getByRole('button', { name: 'mockups', exact: true })
      .click()
    const realistic = page.getByRole('region', { name: 'Realistic' })
    await expect(realistic).toContainText('need WebGL')
    await expect(realistic.getByRole('button')).toHaveCount(0)
    const duo = page.getByRole('button', { name: /^Duo/ })
    await expect(duo.locator('canvas')).toBeVisible()
    await duo.click()
    await expect(page.getByTestId('frame')).toHaveCount(3)
    await expect(page.getByRole('alert')).toHaveCount(0)
  } finally {
    await flat.close()
  }
})
