import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, type Page, test } from '@playwright/test'

/** Folding phones: their own store pictures, and one in place of another device in pictures, mockups and films. */
const folder = (of: string) => readdirSync(`fixtures/folding/${of}`).map((f) => `fixtures/folding/${of}/${f}`)
const samples = (of: string, n = 3) =>
  readdirSync(`fixtures/samples/${of}`)
    .filter((f) => f.startsWith('phone'))
    .slice(0, n)
    .map((f) => `fixtures/samples/${of}/${f}`)

async function create(page: Page, name: string, type: string, files: string[]) {
  await page.goto('/#/new')
  await page.getByLabel('Product name').fill(name)
  await page.getByLabel(type).check()
  await page.getByRole('button', { name: 'Create and add assets' }).click()
  await page.getByLabel('Drop everything here').setInputFiles(files)
  await expect(page.getByTestId('asset')).toHaveCount(files.length)
}
const project = (name: string) => JSON.parse(readFileSync(join('test-results-app/home', name, 'project.json'), 'utf8'))
const saved = (page: Page) => expect(page.getByRole('status').filter({ hasText: /^Saved$/ })).toBeVisible()
/** Every file of an export: size and colour as they stand in the file itself. */
async function exported(page: Page, name: string, kit: string) {
  await page.getByRole('button', { name: 'Export', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Export result' })
  await expect(dialog).toBeVisible({ timeout: 100_000 })
  await expect(dialog.locator('.text-bad')).toHaveCount(0)
  await dialog.getByRole('button', { name: 'Close' }).click()
  const at = join('test-results-app/home', name, 'exports', kit)
  return Object.fromEntries(
    readdirSync(at)
      .filter((f) => f.endsWith('.png'))
      .sort()
      .map((f) => {
        const png = readFileSync(join(at, f))
        expect(png.length, f).toBeLessThan(8 * 1024 * 1024)
        const colour = png[25] === 2 ? 'RGB' : `colour ${png[25]}`
        return [f, `${png.readUInt32BE(16)}x${png.readUInt32BE(20)} ${colour}, ${png[24]} bit`]
      }),
  )
}

test('captures from both displays of an iPhone Duo bring its pictures, in the sizes that Apple takes', async ({
  page,
}) => {
  await create(page, 'Duo', 'iOS app', [
    'fixtures/samples/halfpace/logo.png',
    ...samples('halfpace'),
    ...folder('halfpace'),
  ])
  await expect(page.getByLabel('Screen of cover-1-today.png')).toContainText('Foldable, outer screen (by its size)')
  await expect(page.getByLabel('Screen of phone-1-today.png')).toContainText('Phone (by its size)')
  await page.getByRole('link', { name: 'Show my kits' }).click()
  await page.getByRole('link', { name: 'Open App Store kit' }).click()
  await expect(page.getByRole('button', { name: 'iPhone Duo, outer display 1' })).toBeVisible()
  // Pictures of one screen are of that one, so there is nothing to choose but the angle.
  const inner = page.getByRole('group', { name: 'Folding of inner screen pictures' })
  await expect(inner.getByRole('slider')).toHaveValue('180')
  await expect(inner.getByRole('button')).toHaveCount(0)
  const files = await exported(page, 'Duo', 'app-store')
  const of = (kind: string) => Object.entries(files).filter(([f]) => f.startsWith(kind))
  expect(of('duo-outer').map(([, is]) => is)).toEqual(Array(5).fill('1398x2034 RGB, 8 bit'))
  expect(of('duo-inner').map(([, is]) => is)).toEqual(Array(5).fill('2853x2007 RGB, 8 bit'))
  expect(of('iphone-large').map(([, is]) => is)).toEqual(Array(3).fill('1320x2868 RGB, 8 bit'))
})

test('Google gets the three shapes it asks of a foldable', async ({ page }) => {
  await create(page, 'Fold', 'Android app', ['fixtures/samples/loam/logo.png', ...samples('loam'), ...folder('loam')])
  await page.getByRole('link', { name: 'Show my kits' }).click()
  await page.getByRole('link', { name: 'Open Play Store kit' }).click()
  const files = await exported(page, 'Fold', 'play-store')
  expect(Object.entries(files).filter(([f]) => f.startsWith('fold'))).toEqual([
    ['fold-outer-01.png', '1260x2016 RGB, 8 bit'],
    ['fold-outer-02.png', '1260x2016 RGB, 8 bit'],
    ['fold-outer-03.png', '1260x2016 RGB, 8 bit'],
    ['fold-square-01.png', '2106x2106 RGB, 8 bit'],
    ['fold-square-02.png', '2106x2106 RGB, 8 bit'],
    ['fold-wide-01.png', '2688x2016 RGB, 8 bit'],
    ['fold-wide-02.png', '2688x2016 RGB, 8 bit'],
    ['fold-wide-03.png', '2688x2016 RGB, 8 bit'],
  ])
})

test('one device goes into all pictures of a kind, opens, and gives way to the template’s own', async ({ page }) => {
  await create(page, 'Swap', 'iOS app', [
    'fixtures/samples/halfpace/logo.png',
    ...samples('halfpace'),
    ...folder('halfpace'),
  ])
  await page.getByRole('link', { name: 'Show my kits' }).click()
  await page.getByRole('link', { name: 'Open App Store kit' }).click()
  const devices = page.getByRole('region', { name: 'Devices' })
  const select = devices.getByLabel('Device in phone pictures')
  await expect(select).toHaveValue('own')
  await expect(select.locator('optgroup')).toHaveCount(3)
  await select.selectOption({ label: 'iPhone Duo style' })
  const folding = devices.getByRole('group', { name: 'Folding of phone pictures' })
  await expect(folding.getByRole('button', { name: 'Outer screen' })).toHaveAttribute('aria-pressed', 'true')
  await expect(
    devices.getByText(/^These files are for “iPhone, large”, but show “iPhone Duo style”/).first(),
  ).toBeVisible()
  await folding.getByRole('button', { name: 'Inner screen' }).click()
  await folding.getByRole('slider').fill('130')
  await expect(folding.getByText('130°')).toBeVisible()
  await saved(page)
  const edits = () =>
    Object.values(project('Swap').documents['app-store'].layers).flatMap((t) =>
      Object.entries(t as Record<string, { device?: string; fold?: number }>).filter(([k]) => k.startsWith('iphone')),
    )
  await expect
    .poll(() => new Set(edits().map(([, e]) => `${e.device} ${e.fold}`)))
    .toEqual(new Set(['iphone-duo-open 130']))

  // One picture can have another one, and the list says that they differ.
  await page.getByRole('button', { name: 'iPhone, large 1' }).click()
  await page
    .getByRole('button', { name: /^Screenshot/ })
    .first()
    .click()
  const bar = page.getByRole('toolbar', { name: 'Layer options' })
  await expect(bar.getByText('inner-1-today.png')).toBeVisible()
  await bar.getByRole('button', { name: 'Outer screen' }).click()
  await expect(bar.getByText('cover-1-today.png')).toBeVisible()
  await bar.getByLabel('Device').selectOption({ label: 'iPhone, narrow frame' })
  await expect(bar.getByText('phone-1-today.png')).toBeVisible()
  await expect(select).toHaveValue('mixed')
  await select.selectOption({ label: 'From the template' })
  await expect(select).toHaveValue('own')
  await expect(folding).toHaveCount(0)
})

test('a folding phone stands in a film and in a mockup, with its own capture on each screen', async ({ page }) => {
  await create(page, 'Reel fold', 'Android app', [
    'fixtures/samples/loam/logo.png',
    ...samples('loam'),
    ...folder('loam'),
  ])
  await page.getByRole('link', { name: 'Show my kits' }).click()
  await page.getByRole('link', { name: 'Open Play Store kit' }).click()
  const rail = page.getByRole('navigation', { name: 'Sections' })
  await rail.getByRole('button', { name: 'cinematics', exact: true }).click()
  await page
    .getByRole('region', { name: 'Cinematics', exact: true })
    .getByRole('button', { name: /^Turntable/ })
    .click()
  const screens = page.getByRole('region', { name: 'Screens' })
  const devices = page.getByRole('region', { name: 'Devices' })
  await expect(screens.getByText('phone-1-today.png')).toBeVisible()
  await devices.getByLabel('Device phone').selectOption({ label: 'Android foldable' })
  await expect(screens.getByText('Phone 1, inner screen')).toBeVisible()
  await expect(screens.getByText('inner-1-today.png')).toBeVisible()
  await devices.getByRole('slider').fill('110')
  await devices.getByRole('button', { name: 'Outer screen' }).click()
  await expect(screens.getByText('cover-1-today.png')).toBeVisible()
  await saved(page)
  expect(Object.values(project('Reel fold').cinematics.devices)).toEqual([{ device: 'android-fold' }])

  await rail.getByRole('button', { name: 'mockups', exact: true }).click()
  await page.getByRole('button', { name: /^Solo/ }).first().click()
  const kit = page.getByRole('region', { name: 'Devices' }).getByLabel('Device in phone pictures')
  await kit.selectOption({ label: 'Android foldable' })
  await expect(page.getByRole('group', { name: 'Folding of phone pictures' })).toBeVisible()
})
