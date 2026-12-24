import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { expect, type Locator, type Page, test } from '@playwright/test'
import { BufferSource, Input, MP4 } from 'mediabunny'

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
  for (const n of [1, 8]) await expect(page.getByLabel(`Use of phone-${n}.png`)).toHaveValue('any')
  await openKit(page, 'Play Store')
  await expect(page.getByTestId('frame')).toHaveCount(10)

  await page.getByRole('button', { name: 'Phone screenshots 1' }).click()
  await page.getByRole('button', { name: /^Text headline/ }).dblclick()
  await page.getByRole('textbox', { name: 'Words' }).fill('Maps that work offline')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('textbox', { name: 'Words' })).toHaveCount(0)
  await expect(page.getByRole('status')).toHaveText('Saved')
  await page.reload()
  await page.getByRole('button', { name: 'Phone screenshots 1' }).click()
  await page.getByRole('button', { name: /^Text headline/ }).click()
  await page.getByRole('button', { name: 'Edit words' }).click()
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

  await page.getByRole('button', { name: 'Phone screenshots 4' }).click()
  await page.getByRole('button', { name: 'Use phone-1.png' }).click()
  await expect(page.getByText(/needs a screenshot/)).toHaveCount(4)
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(page.getByText(/needs a screenshot/)).toHaveCount(5)
  await page.getByRole('button', { name: 'Redo' }).click()
  await page.getByRole('button', { name: 'kits', exact: true }).click()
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

test('a launch kit fills itself from an app that only has phone captures', async ({ page }) => {
  await create(page, 'Launch', ['Android app'])
  await page.getByLabel('Drop everything here').setInputFiles(['fixtures/logo.png', ...phones.slice(0, 5)])
  await expect(page.getByTestId('asset')).toHaveCount(6)
  await openKit(page, 'Product Hunt')
  const files = await headers(await exportKit(page))
  expect(files['thumbnail-240.png']).toEqual([240, 240, 2])
  expect(Object.keys(files)).toHaveLength(6)
  for (const n of [1, 2, 3, 4, 5]) expect(files[`gallery-0${n}.png`]).toEqual([1270, 760, 2])
})

test('a kit and template added as data files only can be used', async ({ page }) => {
  await create(page, 'Dummy', ['Dummy product'])
  await openKit(page, 'Dummy Board')
  await page.getByRole('button', { name: 'Card 1' }).click()
  await page.getByRole('button', { name: /^Text/ }).first().dblclick()
  await page.getByRole('textbox', { name: 'Words' }).fill('Added with data only')
  const folder = await exportKit(page)
  expect(await headers(folder)).toEqual({ 'card.png': [600, 400, 2] })
})

test('the canvas zooms, pans and edits, and the layout can be kept as a template', async ({ page }) => {
  await create(page, 'Canvas', ['Android app'])
  await page.getByLabel('Drop everything here').setInputFiles(['fixtures/logo.png', ...phones])
  await expect(page.getByTestId('asset')).toHaveCount(9)
  await openKit(page, 'Play Store')
  const slide = page.getByRole('button', { name: 'Phone screenshots 1' })
  const grips = page.getByTestId('grips')
  const box = async (l: typeof slide) => (await l.boundingBox())!
  await expect(page.getByTestId('redraw')).toHaveText(/redraw/)

  // Zoom keeps the point under the pointer; the wheel alone moves the canvas.
  const before = await box(slide)
  const at = { x: before.x + before.width / 2, y: before.y + before.height / 2 }
  await page.mouse.move(at.x, at.y)
  await page.keyboard.down('Control')
  await page.mouse.wheel(0, -50)
  await page.keyboard.up('Control')
  await expect.poll(async () => (await box(slide)).width).toBeGreaterThan(before.width * 1.2)
  const zoomed = await box(slide)
  expect(zoomed.x + zoomed.width / 2).toBeCloseTo(at.x, 0)
  await page.mouse.wheel(0, 40)
  await expect.poll(async () => (await box(slide)).y).toBeCloseTo(zoomed.y - 40, 0)
  await page.keyboard.press('1')
  const fitted = await box(page.getByTestId('canvas'))
  const last = await box(page.getByTestId('frame').last())
  expect(last.y + last.height).toBeLessThan(fitted.y + fitted.height)

  // Move, resize and turn the screenshot of the first slide.
  await slide.click()
  await page.getByRole('button', { name: 'Fit slide' }).click()
  await page.getByRole('button', { name: /^Screenshot/ }).click()
  await expect(grips).toBeVisible()
  const start = await box(grips)
  await page.mouse.move(start.x + start.width / 2, start.y + 120)
  await page.mouse.down()
  await page.mouse.move(start.x + start.width / 2 + 60, start.y + 150, { steps: 5 })
  await page.mouse.up()
  await expect.poll(async () => (await box(grips)).x).toBeCloseTo(start.x + 60, 0)
  const placed = await box(grips)
  const corner = await box(page.locator('[data-grip="-1,-1"]'))
  await page.mouse.move(corner.x + 5, corner.y + 5)
  await page.mouse.down()
  await page.mouse.move(corner.x + 45, corner.y + 90, { steps: 5 })
  await page.mouse.up()
  // The last of the five steps, or a slow machine measures one on the way.
  await expect.poll(async () => (await box(grips)).x).toBeGreaterThan(placed.x + 36)
  expect((await box(grips)).width).toBeLessThan(placed.width - 20)
  const small = await box(grips)
  expect(small.x + small.width).toBeCloseTo(placed.x + placed.width, 0)

  // Send it behind everything, then keep the result.
  const row = page.getByRole('listitem').filter({ hasText: 'Screenshot' })
  await row.dragTo(page.getByRole('listitem').last())
  await expect(page.getByRole('listitem').last()).toContainText('Screenshot')
  await expect(page.getByRole('region', { name: 'Current template' })).toContainText('changed')
  await page.getByRole('button', { name: 'Save as new template…' }).click()
  await page.getByRole('textbox', { name: 'Template name' }).fill('My layout')
  await page.getByRole('button', { name: 'Save template' }).click()
  await expect(page.getByRole('region', { name: 'My templates' })).toContainText('My layout')
  await expect(page.getByRole('region', { name: 'Current template' })).toContainText('My layout · yours')
  await expect.poll(async () => (await box(grips)).x).toBeCloseTo(small.x, 0)
  await expect(page.getByRole('status')).toHaveText('Saved')
  await page.reload()
  await expect(page.getByRole('region', { name: 'Current template' })).toContainText('My layout · yours')
  expect(Object.keys(await headers(await exportKit(page)))).toHaveLength(10)

  // It is offered to other products too, and can be deleted.
  await page.getByRole('button', { name: 'Delete', exact: true }).click()
  await page.getByRole('button', { name: 'Delete for good?' }).click()
  // Other tests keep templates of their own meanwhile.
  await expect(page.getByRole('button', { name: 'My layout' })).toHaveCount(0)
})

test('a covered layer picked in Layers is the one that moves, and extreme changes can be saved', async ({ page }) => {
  await create(page, 'Covered', ['Android app'])
  await page.getByLabel('Drop everything here').setInputFiles(['fixtures/logo.png', ...phones])
  await expect(page.getByTestId('asset')).toHaveCount(9)
  await openKit(page, 'Play Store')
  await page.getByRole('button', { name: /^Groove/ }).click()
  await page.getByRole('button', { name: 'Fit all' }).click()
  await page.getByRole('button', { name: 'Feature graphic 1' }).click()
  await page.getByRole('button', { name: 'Fit slide' }).click()
  const grips = page.getByTestId('grips')
  const pick = async (name: string) => {
    await page.getByRole('button', { name, exact: true }).click()
    await expect(grips).toBeVisible()
    return (await grips.boundingBox())!
  }
  const drag = async (from: { x: number; y: number }, x: number, y: number) => {
    await page.mouse.move(from.x, from.y)
    await page.mouse.down()
    await page.mouse.move(from.x + x, from.y + y, { steps: 6 })
    await page.mouse.up()
  }
  const top = await pick('Shape arc3')
  const under = await pick('Shape arc0')
  const slide = (await page.getByRole('button', { name: 'Feature graphic 1' }).boundingBox())!
  const from = { x: top.x + top.width * 0.5, y: Math.min(top.y + top.height * 0.5, slide.y + slide.height - 20) }
  await drag(from, 70, -30)
  await expect.poll(async () => (await grips.boundingBox())!.x).toBeCloseTo(under.x + 70, 0)
  expect((await pick('Shape arc3')).x).toBeCloseTo(top.x, 0)

  // Turned far, made huge and dragged away.
  const turner = (await page.locator('[data-grip="turn"]').boundingBox())!
  await drag({ x: turner.x + 5, y: turner.y + 5 }, 60, 500)
  const corner = (await page.locator('[data-grip="1,1"]').boundingBox())!
  await drag({ x: corner.x + 5, y: corner.y + 5 }, -300, -300)
  await expect(page.getByRole('status')).toHaveText('Saved')
  await page.getByRole('button', { name: 'Save as new template…' }).click()
  await page.getByRole('button', { name: 'Save template' }).click()
  await expect(page.getByRole('region', { name: 'My templates' })).toContainText('Groove copy')
  await expect(page.getByRole('status')).toHaveText('Saved')
  await page.getByRole('button', { name: 'Delete', exact: true }).click()
  await page.getByRole('button', { name: 'Delete for good?' }).click()
})

test('devices are drawn in 3D and can be swapped, turned, kept and exported', async ({ page }) => {
  await create(page, 'Solid', ['Android app', 'iOS app'])
  await page
    .locator('input[type=file]')
    .first()
    .setInputFiles(['fixtures/logo.png', ...phones])
  await expect(page.getByTestId('asset')).toHaveCount(9)
  await openKit(page, 'Play Store')
  await page.getByRole('button', { name: /^Daylight 3D/ }).click()
  const slide = page.getByRole('button', { name: 'Phone screenshots 1' })
  await slide.click()
  await page.getByRole('button', { name: 'Fit slide' }).click()
  await page
    .getByRole('button', { name: /^Screenshot/ })
    .first()
    .click()
  const device = page.getByRole('combobox', { name: 'Device', exact: true })
  const angle = page.getByRole('combobox', { name: 'Angle' })
  const flatDrawing = page.getByText('3D is not available')
  const look = async () => {
    await page.waitForTimeout(400)
    await expect(page.getByTestId('canvas')).toHaveAttribute('aria-busy', 'false', { timeout: 30_000 })
    return slide.screenshot()
  }
  await expect(device).toHaveValue('android-round')
  // An Android listing offers no Apple devices.
  await expect(device.locator('option', { hasText: 'iPhone' })).toHaveCount(0)

  const first = await look()
  await device.selectOption('android-square')
  const second = await look()
  expect(second.equals(first)).toBe(false)
  await angle.selectOption('Lying')
  const lying = await look()
  expect(lying.equals(second)).toBe(false)
  await expect(flatDrawing).toHaveCount(0)

  const grip = (await page.locator('[data-grip="tilt"]').boundingBox())!
  await page.mouse.move(grip.x + 16, grip.y + 16)
  await page.mouse.down()
  await page.mouse.move(grip.x + 76, grip.y + 36, { steps: 5 })
  await page.mouse.up()
  await expect(angle).toHaveValue('own')
  const own = await look()
  expect(own.equals(lying)).toBe(false)
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(angle).toHaveValue('Lying')
  await page.getByRole('button', { name: 'Redo' }).click()
  await expect(angle).toHaveValue('own')

  await page.getByRole('button', { name: 'Save as new template…' }).click()
  await page.getByRole('button', { name: 'Save template' }).click()
  await expect(page.getByRole('region', { name: 'My templates' })).toContainText('Daylight 3D copy')
  await expect(page.getByRole('status')).toHaveText('Saved')
  await page.reload()
  await slide.click()
  await page
    .getByRole('button', { name: /^Screenshot/ })
    .first()
    .click()
  await expect(device).toHaveValue('android-square')
  await expect(angle).toHaveValue('own')
  const files = await headers(await exportKit(page))
  expect(files['phone-01.png']).toEqual([1080, 1920, 2])

  await device.selectOption('flat')
  await expect(angle).toHaveCount(0)
  await page.getByRole('button', { name: 'Delete', exact: true }).click()
  await page.getByRole('button', { name: 'Delete for good?' }).click()

  // An App Store picture offers iPhones and iPads and nothing else, and says what Apple asks for.
  await page.getByRole('link', { name: '← Kits' }).click()
  await page.getByRole('link', { name: 'Open App Store kit' }).click()
  await page
    .getByRole('button', { name: /^iPhone.* 1$/ })
    .first()
    .click()
  await page
    .getByRole('button', { name: /^Screenshot/ })
    .first()
    .click()
  await expect(page.getByRole('toolbar', { name: 'Layer options' })).toContainText('Change…')
  await expect(device).toHaveValue('iphone-pro')
  expect(await device.locator('option:not([value="flat"])').allTextContents()).toEqual([
    'iPhone Pro Model',
    'iPhone Base Model',
    'iPhone Notch Style',
  ])
  await expect(page.getByText('Its marketing guidelines do not permit drawn or 3D Apple devices')).toBeVisible()
})

test('changing the screenshot of one device leaves the same screenshot on other slides alone', async ({ page }) => {
  await create(page, 'Apart', ['Android app'])
  await page
    .locator('input[type=file]')
    .first()
    .setInputFiles(['fixtures/logo.png', ...phones])
  await expect(page.getByTestId('asset')).toHaveCount(9)
  await openKit(page, 'Play Store')
  await page.getByRole('button', { name: /^Isometric 3D/ }).click()
  const slide = (n: number) => page.getByRole('button', { name: `Phone screenshots ${n}`, exact: true })
  const use = (n: number) => page.getByRole('button', { name: `Use phone-${n}.png` })
  await slide(4).click()
  const second = page.getByRole('button', { name: 'Screenshot screen2' })
  await second.click()
  await expect(use(1)).toHaveAttribute('aria-pressed', 'true')
  await use(7).click()
  await expect(use(7)).toHaveAttribute('aria-pressed', 'true')
  await slide(1).click()
  await expect(use(1)).toHaveAttribute('aria-pressed', 'true')
  await use(3).click()
  await expect(use(3)).toHaveAttribute('aria-pressed', 'true')
  await slide(4).click()
  await second.click()
  await expect(use(7)).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: 'Automatic' }).click()
  await expect(use(1)).toHaveAttribute('aria-pressed', 'true')
  await slide(1).click()
  await expect(use(3)).toHaveAttribute('aria-pressed', 'true')
})

test('mockups fill themselves, take another device and are exported beside each other', async ({ page }) => {
  await create(page, 'Shown', ['Android app'])
  await page.getByLabel('Drop everything here').setInputFiles(['fixtures/logo.png', ...phones])
  await expect(page.getByTestId('asset')).toHaveCount(9)
  await openKit(page, 'Play Store')
  const rail = page.getByRole('navigation', { name: 'Sections' })
  const section = (name: string) => rail.getByRole('button', { name, exact: true })
  const kitFolder = await exportKit(page)
  const kitFiles = await headers(kitFolder)

  await section('mockups').click()
  await page.getByRole('button', { name: 'Solo', exact: true }).click()
  // On the canvas. The list says it of mockups that this product has no captures for.
  const lacking = page.getByText(/needs a/).and(page.locator(':not(aside *)'))
  await expect(page.getByTestId('frame')).toHaveCount(3)
  await expect(lacking).toHaveCount(0)

  // A laptop's mockup wants a desktop capture, which this product does not have.
  await page.getByRole('button', { name: /^Laptop(?! and)/ }).click()
  await expect(lacking.first()).toHaveText('needs a screenshot for “Dell XPS Style”, 2880 × 1800')
  await page.getByRole('button', { name: 'Solo', exact: true }).click()
  await expect(lacking).toHaveCount(0)

  // Any phone may be chosen here, and nothing else. The warning about Apple's rules comes with its styles.
  await page.getByRole('button', { name: 'Wide 1' }).click()
  await page
    .getByRole('button', { name: /^Screenshot/ })
    .first()
    .click()
  const device = page.getByRole('combobox', { name: 'Device', exact: true })
  await expect(page.getByText(/marketing guidelines/)).toHaveCount(0)
  await device.selectOption('iphone-pro')
  await expect(page.getByText(/marketing guidelines/)).toBeVisible()
  await expect(device.getByRole('option', { name: /laptop|tablet|fold/i })).toHaveCount(0)
  await device.selectOption('android-square')
  await expect(lacking).toHaveText('needs a screenshot for “Samsung Ultra Style”, 1440 × 3120')
  await device.selectOption('android-round')
  await expect(lacking).toHaveCount(0)

  // Choosing a screenshot stays with the mockup. The button leads to the one that is there now.
  await page.getByRole('button', { name: 'Change…' }).click()
  await expect(page.getByRole('region', { name: 'Assets' }).locator('[aria-pressed=true]')).toBeFocused()
  await page.getByRole('button', { name: 'Use phone-5.png' }).click()
  await expect(page.getByRole('button', { name: 'Use phone-5.png' })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('button', { name: 'Wide 1' })).toBeVisible()

  const exportMockup = async () => {
    await page.getByRole('button', { name: 'Export mockup' }).click()
    const dialog = page.getByRole('dialog', { name: 'Export result' })
    await expect(dialog).toBeVisible({ timeout: 90_000 })
    await expect(dialog.locator('.text-bad')).toHaveCount(0)
    const folder = (await dialog.locator('p').first().innerText()).trim()
    await dialog.getByRole('button', { name: 'Close' }).click()
    return folder
  }
  const sizes = (id: string) => ({
    [`${id}-wide.png`]: [2400, 1350, 2],
    [`${id}-square.png`]: [2000, 2000, 2],
    [`${id}-tall.png`]: [1600, 2000, 2],
  })
  const folder = await exportMockup()
  expect(await headers(folder)).toEqual(sizes('solo'))
  await section('mockups').click()
  await page.getByRole('button', { name: 'Duo', exact: true }).click()
  await exportMockup()
  expect(await headers(folder)).toEqual({ ...sizes('solo'), ...sizes('duo') })

  // Without a desktop screenshot this one cannot be made, and says why.
  await page.getByRole('button', { name: 'Laptop', exact: true }).click()
  await page.getByRole('button', { name: 'Export mockup' }).click()
  const refused = page.getByRole('dialog', { name: 'Export result' })
  await expect(refused).toContainText('0 files written')
  // Said once, with the three pictures it is about.
  const remark = refused
    .getByRole('listitem')
    .filter({ hasText: 'Not exported: needs a screenshot for “Dell XPS Style”' })
  await expect(remark).toHaveCount(1)
  await expect(remark.locator('span')).toHaveText(/^[^,]+, [^,]+, [^,]+$/)
  await refused.getByRole('button', { name: 'Close' }).click()
  await page.getByRole('button', { name: 'Duo', exact: true }).click()

  // The kit is as it was.
  await section('kits').click()
  await page.getByRole('link', { name: 'Open Play Store kit' }).click()
  await expect(page.getByTestId('frame')).toHaveCount(10)
  expect(await headers(kitFolder)).toEqual(kitFiles)
  await expect(page.getByRole('status')).toHaveText('Saved')
  await page.reload()
  await section('mockups').click()
  await expect(page.getByRole('region', { name: 'Current mockup' })).toContainText('Duo')
})

test('the assets are in sight in every place, beside what is made from them', async ({ page }) => {
  await create(page, 'In sight', ['Android app'])
  await page
    .getByLabel('Drop everything here')
    .setInputFiles(['fixtures/logo.png', 'fixtures/recordings/phone.mp4', ...phones])
  await expect(page.getByTestId('asset')).toHaveCount(10)
  await openKit(page, 'Play Store')
  const rail = page.getByRole('navigation', { name: 'Sections' })
  await expect(rail.getByRole('button')).toHaveText(['kits', 'mockups', 'cinematics'])
  const tray = page.getByRole('region', { name: 'Assets' })
  const use = (name: string) => tray.getByRole('button', { name: `Use ${name}`, exact: true })
  const uses = tray.getByRole('button', { name: /^Use / })
  const list = page.locator('aside').first()

  // A kit takes no recordings. A picture without a place for a capture says so.
  await expect(uses).toHaveCount(8)
  await expect(list.getByRole('button', { name: /^Night Run/ })).toBeVisible()
  await expect(use('phone-1.png')).toBeInViewport({ ratio: 1 })
  await page.getByRole('button', { name: 'Phone screenshots 2', exact: true }).click()
  await expect(tray).toContainText('put it in Phone screenshots 2.')
  await expect(use('phone-2.png')).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: 'Fit all' }).click()
  await page.getByRole('button', { name: /^App icon/ }).click()
  await expect(tray).toContainText('has no place for a screenshot')
  await expect(use('phone-1.png')).toBeDisabled()

  await rail.getByRole('button', { name: 'mockups', exact: true }).click()
  await expect(list.getByRole('button', { name: /^Solo/ })).toBeVisible()
  await expect(use('phone-1.png')).toBeInViewport({ ratio: 1 })
  await list.getByRole('button', { name: /^Edge of night/ }).click()
  await expect(page.getByTestId('scene')).toBeVisible()
  await expect(uses).toHaveCount(9)
  await expect(tray).toContainText('show it on Phone 1.')
  await use('phone-3.png').click()
  await expect(page.getByRole('region', { name: 'Screens' })).toContainText('phone-3.png')

  await rail.getByRole('button', { name: 'cinematics', exact: true }).click()
  await expect(list.getByRole('button', { name: /^Story, phone/ })).toBeVisible()
  await expect(use('phone-1.png')).toBeInViewport({ ratio: 1 })
  // More can be added without leaving.
  await tray.getByLabel('Add assets…').setInputFiles(['fixtures/desktop-1.png'])
  await expect(use('desktop-1.png')).toBeAttached()
})

test('without any assets the tray says so, and is where they are added', async ({ page }) => {
  await create(page, 'Bare', ['Android app'])
  await openKit(page, 'Play Store')
  const tray = page.getByRole('region', { name: 'Assets' })
  await expect(tray).toContainText('No screenshots for this kit yet.')
  await page
    .getByRole('button', { name: /^Screenshot/ })
    .first()
    .click()
  await page.getByRole('button', { name: 'Change…' }).click()
  const adding = tray.getByLabel('Add assets…')
  await expect(adding).toBeFocused()
  await adding.setInputFiles(phones.slice(0, 2))
  await expect(tray.getByRole('button', { name: /^Use / })).toHaveCount(2)
  await expect(tray.locator('[aria-pressed=true]')).toHaveAccessibleName('Use phone-1.png')
})

test('cinematics play a recording, and changes to a film are kept', async ({ page }) => {
  await create(page, 'Moving', ['Android app'])
  await page
    .getByLabel('Drop everything here')
    .setInputFiles(['fixtures/logo.png', 'fixtures/recordings/phone.mp4', phones[0]!])
  await expect(page.getByTestId('asset')).toHaveCount(3)
  await openKit(page, 'Play Store')
  const section = (name: string) =>
    page.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name, exact: true })
  await section('cinematics').click()
  // Films without a capture for every screen say so.
  await expect(page.getByRole('button', { name: /^Desk/ })).toContainText(
    'needs a recording or screenshot for “Dell XPS Style”',
  )

  await page.getByRole('button', { name: /^Hero/ }).click()
  const film = page.getByTestId('film')
  // However slowly it draws, it shows every picture in its turn.
  const seen = await film.evaluate(
    (canvas) =>
      new Promise<number[]>((done) => {
        const list: number[] = []
        new MutationObserver(() => {
          list.push(Number((canvas as HTMLElement).dataset.frame))
          if (list.length === 12) done(list)
        }).observe(canvas, { attributes: true, attributeFilter: ['data-frame'] })
      }),
  )
  expect(seen.at(-1)).toBeGreaterThan(5)
  for (const [i, n] of seen.entries()) if (i) expect(n - seen[i - 1]!, seen.join()).toBeLessThanOrEqual(1)
  await page.getByRole('button', { name: 'Pause' }).click()
  await page.getByRole('slider', { name: 'Time' }).fill('30')
  await expect(film).toHaveAttribute('data-frame', '30')

  // The recording is used on its own; anything else can be chosen.
  const screens = page.getByRole('region', { name: 'Screens' })
  await expect(screens).toContainText('phone.mp4')
  await page.getByLabel('Starts at').fill('2')
  await page.getByRole('combobox', { name: 'Light' }).selectOption('glow')
  await page.getByRole('button', { name: 'Change Phone 1' }).click()
  await page.getByRole('button', { name: 'Use phone-1.png' }).click()
  await expect(screens).toContainText('phone-1.png')
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(screens).toContainText('phone.mp4')
  await expect(page.getByLabel('Starts at')).toHaveValue('2')
  // Another phone has captures of its own, and there are none yet.
  await page.getByRole('combobox', { name: 'Device phone' }).selectOption('android-square')
  await expect(page.getByText(/^This film needs a recording or screenshot for “Samsung Ultra/)).toBeVisible()
  await expect(page.getByRole('region', { name: 'Assets' })).toContainText('2 are for other devices.')

  await expect(page.getByRole('status').filter({ hasText: /^Saved$/ })).toBeVisible()
  await page.reload()
  await section('cinematics').click()
  await expect(page.getByRole('button', { name: /^Hero/ })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('combobox', { name: 'Device phone' })).toHaveValue('android-square')
  await expect(page.getByRole('combobox', { name: 'Light' })).toHaveValue('glow')
})

/** The short film that was added for the tests as a data file only, in one format. In plain light: soft light takes minutes without a graphics card. */
async function dummyFilm(page: Page, name: string) {
  await create(page, name, ['Android app'])
  await page
    .getByLabel('Drop everything here')
    .setInputFiles(['fixtures/logo.png', 'fixtures/recordings/phone.mp4', phones[0]!])
  await expect(page.getByTestId('asset')).toHaveCount(3)
  await openKit(page, 'Play Store')
  const cinematics = page
    .getByRole('navigation', { name: 'Sections' })
    .getByRole('button', { name: 'cinematics', exact: true })
  await cinematics.click()
  await page.getByRole('button', { name: /^Dummy film/ }).click()
  const popup = await exportPopup(page)
  for (const format of ['Wide', 'Tall']) await popup.getByRole('checkbox', { name: format }).uncheck()
  await popup.getByRole('radio', { name: /^Custom/ }).check()
  await popup.getByRole('combobox', { name: 'Speed' }).selectOption('60')
  await popup.getByRole('button', { name: 'Close' }).click()
  await expect(popup).toHaveCount(0)
  return cinematics
}
async function exportPopup(page: Page) {
  await page.getByRole('button', { name: 'Export film' }).click()
  return page.getByRole('dialog', { name: 'Export film' })
}
/** It can be pressed once the browser has said what light it can draw, which takes long without a graphics card. */
const start = (popup: Locator) => popup.getByRole('button', { name: 'Export', exact: true }).click({ timeout: 120_000 })
const exportsOf = (project: string) => join('test-results-app/home', project, 'exports/cinematics/google-pixel')

test('a moment of a film is saved as a large picture', async ({ page }) => {
  const cinematics = await dummyFilm(page, 'Still')
  await page.getByRole('button', { name: 'Save this moment as PNG' }).click()
  await expect(page.getByRole('dialog', { name: 'Export result' })).toContainText('1 file written', {
    timeout: 120_000,
  })
  const [still, ...others] = await readdir(exportsOf('Still'))
  expect(others).toEqual([])
  expect(still).toMatch(/^dummy-film-wide-\d+\.png$/)
  const png = await readFile(join(exportsOf('Still'), still!))
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([3840, 2160])

  await expect(page.getByRole('status').filter({ hasText: /^Saved$/ })).toBeVisible()
  await page.reload()
  await cinematics.click()
  await expect(page.getByRole('button', { name: /^Dummy film/ })).toHaveAttribute('aria-pressed', 'true')
})

test('an export of a film can be stopped', async ({ page }) => {
  await dummyFilm(page, 'Stopped')
  const popup = await exportPopup(page)
  await start(popup)
  await popup.getByRole('button', { name: 'Cancel' }).click()
  await expect(page.getByRole('button', { name: 'Export film' })).toBeEnabled({ timeout: 120_000 })
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('a film is exported as video, beside what is there', async ({ page }) => {
  await dummyFilm(page, 'Filmed')
  await mkdir(exportsOf('Filmed'), { recursive: true })
  await writeFile(join(exportsOf('Filmed'), 'dummy-film-wide-010.png'), 'an earlier moment')
  await start(await exportPopup(page))
  const dialog = page.getByRole('dialog', { name: 'Export result' })
  await expect(dialog).toBeVisible({ timeout: 240_000 })
  const folder = (await dialog.locator('p').first().innerText()).trim()
  expect((await readdir(folder)).sort()).toEqual(['dummy-film-square-60fps.mp4', 'dummy-film-wide-010.png'])
  const input = new Input({
    source: new BufferSource(await readFile(join(folder, 'dummy-film-square-60fps.mp4'))),
    formats: [MP4],
  })
  const track = (await input.getPrimaryVideoTrack())!
  expect(await track.getCodec()).toBe('avc')
  expect([await track.getDisplayWidth(), await track.getDisplayHeight()]).toEqual([1080, 1080])
  expect((await track.computePacketStats()).packetCount).toBe(18)
})

test('one frame shows what an export will be, and its settings are kept', async ({ page }) => {
  const cinematics = await dummyFilm(page, 'Tried')
  const popup = await exportPopup(page)
  const said = popup.getByRole('status', { name: 'Export time' })
  await expect(popup.getByRole('radio', { name: /^Custom/ })).toBeChecked()
  await expect(said).toContainText('1 film, 18 frames.', { timeout: 120_000 })
  await popup.getByRole('combobox', { name: 'Speed' }).selectOption('24')
  await popup.getByRole('combobox', { name: 'Size' }).selectOption('720p')
  await expect(said).toContainText('1 film, 7 frames.')
  // A film in plain colours has no light to follow, and the popup says so.
  await expect(popup.getByRole('spinbutton', { name: 'Samples' })).toBeDisabled()
  await expect(popup).toContainText('This film stands in plain colours.')

  await popup.getByRole('slider', { name: 'Moment' }).fill('5')
  await popup.getByRole('button', { name: 'Preview this frame' }).click()
  const picture = popup.getByRole('img')
  await expect(picture).toHaveAttribute('alt', /^Custom, 720 × 720, drawn in/, { timeout: 60_000 })
  expect(await picture.evaluate((i: HTMLImageElement) => [i.naturalWidth, i.naturalHeight])).toEqual([720, 720])
  // It stays in sight while something else is chosen, and is there again at once when that is taken back.
  const about = popup.getByRole('status', { name: 'Preview' })
  await popup.getByRole('combobox', { name: 'Size' }).selectOption('1080p')
  await expect(about).toContainText('Still the one before')
  await popup.getByRole('combobox', { name: 'Size' }).selectOption('720p')
  await expect(about).toContainText('Click it to see every pixel')
  await popup.getByRole('button', { name: 'Show it pixel for pixel' }).click()
  await expect(about).toContainText('Shown pixel for pixel')

  await start(popup)
  const result = page.getByRole('dialog', { name: 'Export result' })
  await expect(result).toContainText('1 file written', { timeout: 240_000 })
  await result.getByRole('button', { name: 'Close' }).click()
  const [file, ...others] = await readdir(exportsOf('Tried'))
  expect([file, others]).toEqual(['dummy-film-square-720p-24fps.mp4', []])
  const input = new Input({ source: new BufferSource(await readFile(join(exportsOf('Tried'), file!))), formats: [MP4] })
  const track = (await input.getPrimaryVideoTrack())!
  expect([await track.getDisplayWidth(), await track.getDisplayHeight()]).toEqual([720, 720])
  expect((await track.computePacketStats()).packetCount).toBe(7)

  await expect(page.getByRole('status').filter({ hasText: /^Saved$/ })).toBeVisible()
  await page.reload()
  await cinematics.click()
  const again = await exportPopup(page)
  await expect(again.getByRole('combobox', { name: 'Size' })).toHaveValue('720p')
  await again.getByRole('radio', { name: /^Quick/ }).check()
  await expect(again.getByRole('combobox', { name: 'Size' })).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(again).toHaveCount(0)
})
