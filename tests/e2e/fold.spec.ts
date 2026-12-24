import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, type Page, test } from '@playwright/test'

/** Folding phones are a category of their own, with store pictures, mockups and films made for them. */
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

test('one device goes into all pictures of a kind, opens, and gives way only to one of its category', async ({
  page,
}) => {
  await create(page, 'Swap', 'Android app', ['fixtures/samples/loam/logo.png', ...samples('loam'), ...folder('loam')])
  await page.getByRole('link', { name: 'Show my kits' }).click()
  await page.getByRole('link', { name: 'Open Play Store kit' }).click()
  const devices = page.getByRole('region', { name: 'Devices' })
  const select = devices.getByLabel('Device in phone pictures')
  await expect(select).toHaveValue('own')
  // Phones are there to choose from, and nothing else.
  await expect(select.getByRole('option', { name: /fold|tablet|laptop|Duo/i })).toHaveCount(0)
  await expect(devices.getByRole('group', { name: 'Folding of phone pictures' })).toHaveCount(0)
  const names = await select.getByRole('option').allTextContents()
  expect(names.length).toBeGreaterThan(2)
  await select.selectOption({ label: names.at(-1)! })
  await saved(page)

  // The inner screen's pictures open as far as is asked, and the phones stay as they were.
  const inner = devices.getByRole('group', { name: 'Folding of inner screen pictures' })
  await inner.getByRole('slider').fill('130')
  await expect(inner.getByText('130°')).toBeVisible()
  await saved(page)
  const edits = () =>
    Object.values(project('Swap').documents['play-store'].layers).flatMap((t) =>
      Object.entries(t as Record<string, { device?: string; fold?: number }>),
    )
  await expect.poll(() => new Set(edits().flatMap(([, e]) => e.fold ?? []))).toEqual(new Set([130]))
  for (const [key, e] of edits()) if (e.fold) expect(key).toMatch(/^fold-(square|wide)/)

  // It is the same for one picture alone.
  await page.getByRole('button', { name: 'Phone screenshots 1' }).click()
  await page
    .getByRole('button', { name: /^Screenshot/ })
    .first()
    .click()
  const bar = page.getByRole('toolbar', { name: 'Layer options' })
  await expect(bar.getByLabel('Device').getByRole('option', { name: /fold|tablet/i })).toHaveCount(0)
  await select.selectOption({ label: 'From the template' })
  await expect(select).toHaveValue('own')
})

test('foldables have films and mockups of their own, with a layout and captures for each screen', async ({ page }) => {
  await create(page, 'Reel fold', 'Android app', [
    'fixtures/samples/loam/logo.png',
    ...samples('loam'),
    ...folder('loam'),
  ])
  await page.getByRole('link', { name: 'Show my kits' }).click()
  await page.getByRole('link', { name: 'Open Play Store kit' }).click()
  const rail = page.getByRole('navigation', { name: 'Sections' })
  await rail.getByRole('button', { name: 'cinematics', exact: true }).click()
  const films = page.getByRole('region', { name: 'Cinematics', exact: true })
  const screens = page.getByRole('region', { name: 'Screens' })
  const devices = page.getByRole('region', { name: 'Devices' })
  await films.getByRole('button', { name: /^Turntable/ }).click()
  await expect(screens.getByText('phone-1-today.png')).toBeVisible()
  await expect(devices.getByLabel('Device phone').getByRole('option', { name: /fold/i })).toHaveCount(0)

  // One card for both screens of a foldable.
  await expect(films.getByRole('button', { name: /^Podium/ })).toHaveCount(1)
  await films.getByRole('button', { name: /^Podium/ }).click()
  await expect(screens.getByText('cover-1-today.png')).toBeVisible()
  await devices.getByRole('button', { name: 'Inner screen' }).click()
  await expect(screens.getByText('inner-1-today.png')).toBeVisible()
  await expect(films.getByRole('button', { name: /^Podium/ })).toHaveAttribute('aria-pressed', 'true')
  await devices.getByRole('slider').fill('110')
  await saved(page)
  expect(project('Reel fold').cinematics.filmId).toBe('fold-podium-open')
  expect(Object.values(project('Reel fold').cinematics.devices)).toEqual([{ fold: 110 }])
  await devices.getByRole('button', { name: 'Outer screen' }).click()
  await expect(screens.getByText('cover-1-today.png')).toBeVisible()

  await rail.getByRole('button', { name: 'mockups', exact: true }).click()
  const simple = page.getByRole('region', { name: 'Simple' })
  await expect(simple.getByRole('button', { name: /^Together/ })).toHaveCount(1)
  await simple.getByRole('button', { name: /^Together/ }).click()
  await expect(devices.getByLabel('Device in outer screen pictures')).toBeVisible()
  await devices.getByRole('button', { name: 'Inner screen' }).click()
  await expect(devices.getByRole('group', { name: 'Folding of inner screen pictures' })).toBeVisible()
  await saved(page)
  expect(project('Reel fold').documents.mockups.templateId).toBe('fold-two-open')

  // One in real light, too.
  await page
    .getByRole('region', { name: 'Realistic' })
    .getByRole('button', { name: /^Night fold/ })
    .click()
  await devices.getByRole('button', { name: 'Inner screen' }).click()
  await expect(devices.getByRole('slider')).toHaveValue('140')
  await expect(screens.getByText('inner-1-today.png')).toBeVisible()
})
