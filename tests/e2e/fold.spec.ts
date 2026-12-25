import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, type Page, test } from '@playwright/test'
import { cell, number, path, picks, screenOf, selectDevice, setTo, toDevice } from './pages'

/** Folding phones have store pictures, mockups and films made for them. */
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
  await expect(page.getByLabel('Device of cover-1-today.png')).toHaveValue('iphone-duo')
  await expect(page.getByLabel('Device of phone-1-today.png')).toHaveValue('iphone-pro')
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

test('one device goes into all pictures of a kind, opens, and gives way only to one of its size', async ({ page }) => {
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

test('a foldable is one device, and how far it is open says which screen is on', async ({ page }) => {
  await create(page, 'Reel fold', 'Android app', [
    'fixtures/samples/loam/logo.png',
    ...samples('loam'),
    ...folder('loam'),
  ])
  const screens = page.getByRole('region', { name: 'Screens' })
  const hinge = page.getByRole('region', { name: 'Hinge' })
  const opened = number(page, 'Opened')
  await toDevice(page, 'Cinematics', 'Google Pixel Style', 'Turntable')
  await expect(screens).toContainText('phone-1-today.png')
  await expect(hinge).toHaveCount(0)

  // One card for both screens.
  await toDevice(page, 'Cinematics', 'Samsung Fold Style', 'Podium')
  await expect(picks(page).getByRole('link', { name: /^Podium/ })).toHaveCount(1)
  await expect(screens).toContainText('cover-1-today.png')
  await expect(opened).toHaveValue('0')
  // The captures of its inner screen are not called those of another device.
  await cell(page, 'Phone, outer screen,', 'Turn').click()
  await expect(screenOf(page, 'Outer screen')).toContainText(
    /\d+ are for its other screen\. \d+ are for other devices\./,
  )
  await page.keyboard.press('Escape')
  for (const [angle, name] of [
    [90, 'cover-1-today.png'],
    [91, 'inner-1-today.png'],
    [110, 'inner-1-today.png'],
  ] as const) {
    await setTo(opened, angle)
    await expect(screens).toContainText(name)
    await expect(hinge).toContainText(angle > 90 ? 'Inner screen on' : 'Outer screen on')
  }
  await expect(picks(page).getByRole('link', { name: /^Podium/ })).toHaveAttribute('aria-current', 'page')
  await saved(page)
  // It is kept for this device, and the film that the project has chosen for whoever names none stays.
  expect(JSON.stringify(project('Reel fold').cinematics.devices)).toContain('"fold":110')
  expect(project('Reel fold').cinematics.filmId).toBe('')
  await page.reload()
  await expect(opened).toHaveValue('110')
  await expect(screens).toContainText('inner-1-today.png')
  await setTo(opened, 0)
  await expect(screens).toContainText('cover-1-today.png')

  // One in flat colour has a hinge for each phone in it, and one can be open beside a shut one.
  await toDevice(page, 'Mockups', 'Samsung Fold Style', 'Together')
  const each = hinge.getByRole('spinbutton')
  await expect(each).toHaveCount(2)
  await setTo(each.first(), 120)
  await expect(each.last()).toHaveValue('0')
  await expect(hinge).toContainText(/Inner screen on.*Outer screen on/)
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(each.first()).toHaveValue('0')
  await expect(hinge).not.toContainText('Inner screen on')

  // One in real light, too.
  await toDevice(page, 'Mockups', 'Samsung Fold Style', 'Night fold')
  await selectDevice(page, 'Phone')
  await expect(screenOf(page, 'Outer screen')).toContainText('Shows cover-1-today.png')
  await expect(screenOf(page, 'Inner screen')).toContainText('Will show inner-1-today.png')
  await setTo(opened, 140)
  await expect(screenOf(page, 'Inner screen')).toContainText('Shows inner-1-today.png')
  await expect(screenOf(page, 'Outer screen')).toContainText('Will show cover-1-today.png')
})

test('a foldable with captures of its inner screen alone comes open, and there is nothing to reset', async ({
  page,
}) => {
  await create(
    page,
    'Comes open',
    'Android app',
    folder('loam').filter((f) => f.includes('/inner')),
  )
  await toDevice(page, 'Mockups', 'Samsung Fold Style', 'Night fold')
  await selectDevice(page, 'Phone')
  await expect(screenOf(page, 'Inner screen')).toContainText('Shows inner-1-today.png')
  await expect(page.getByRole('button', { name: 'Reset this device' })).toBeDisabled()
  // It goes no further than there is something to show, and says what would let it.
  const hinge = page.getByRole('region', { name: 'Hinge' })
  await expect(hinge).toContainText('add a capture of 1248 × 1972')
  const opened = number(page, 'Opened')
  await expect(opened).toHaveValue('140')
  await opened.fill('20')
  await opened.press('Enter')
  await expect(opened).toHaveValue('91')
  await expect(hinge).toContainText('Inner screen on')
})

test('a foldable that is reset is shut, stands and shows as it came, and one undo takes that back', async ({
  page,
}) => {
  await create(page, 'Back shut', 'Android app', folder('loam'))
  await toDevice(page, 'Mockups', 'Samsung Fold Style', 'Night fold')
  await selectDevice(page, 'Phone')
  const [opened, turn] = [number(page, 'Opened'), number(page, 'Turn')]
  const [outer, inner] = [screenOf(page, 'Outer screen'), screenOf(page, 'Inner screen')]
  const use = (name: string) => page.getByRole('button', { name: `Use ${name}` })
  const reset = page.getByRole('button', { name: 'Reset this device' })
  await expect(turn).toBeVisible({ timeout: 60_000 })
  await expect(reset).toBeDisabled()
  // Until it is turned it stands as each of the two layouts has it. A turn that was set stays when it opens.
  const came = await turn.inputValue()
  await setTo(opened, 140)
  await expect(turn).not.toHaveValue(came)
  const cameOpen = await turn.inputValue()
  await setTo(opened, 0)
  await expect(turn).toHaveValue(came)
  await setTo(turn, 33)
  await use('cover-2-plants.png').click()
  await expect(outer).toContainText('Shows cover-2-plants.png')
  await setTo(opened, 140)
  await expect(turn).toHaveValue('33')
  await expect(inner).toContainText('Shows inner-1-today.png')
  await expect(outer).toContainText('Will show cover-2-plants.png')
  await setTo(turn, -22)
  await use('inner-2-plants.png').click()
  await expect(inner).toContainText('Shows inner-2-plants.png')

  await reset.click()
  await expect(opened).toHaveValue('0')
  await expect(turn).toHaveValue(came)
  await expect(outer).toContainText('Shows cover-1-today.png')
  await expect(inner).toContainText('Will show inner-1-today.png')
  await expect(reset).toBeDisabled()
  await expect(path(page)).not.toContainText('changed')
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(opened).toHaveValue('140')
  await expect(turn).toHaveValue('-22')
  await expect(inner).toContainText('Shows inner-2-plants.png')
  await page.getByRole('button', { name: 'Redo' }).click()
  // Opened again, it is as it came there too.
  await expect(opened).toHaveValue('0')
  await setTo(opened, 140)
  await expect(turn).toHaveValue(cameOpen)
  await expect(inner).toContainText('Shows inner-1-today.png')
})
