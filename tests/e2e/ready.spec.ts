import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, type Page, test } from '@playwright/test'

/** What makes a kit ready to upload without writing or placing things twice. */
async function create(page: Page, name: string, types: string[], files: string[]) {
  await page.goto('/#/new')
  await page.getByLabel('Product name').fill(name)
  for (const type of types) await page.getByLabel(type).check()
  await page.getByRole('button', { name: 'Create and add assets' }).click()
  await page.getByLabel('Drop everything here').setInputFiles(files)
  await expect(page.getByTestId('asset')).toHaveCount(files.length)
}
const project = (name: string) => JSON.parse(readFileSync(join('test-results-app/home', name, 'project.json'), 'utf8'))
const openKit = (page: Page, name: string) => page.getByRole('link', { name: `Open ${name} kit` }).click()
/** The words of the first picture's headline, read where they are changed. */
async function headline(page: Page, picture: string) {
  await page.getByRole('button', { name: `${picture} 1` }).click()
  await page.getByRole('button', { name: /^Text headline/ }).click()
  await page.getByRole('button', { name: 'Edit words' }).click()
  return page.getByRole('textbox', { name: 'Words' })
}

test('a headline is written once, for every kit, until one has its own', async ({ page }) => {
  await create(
    page,
    'Once',
    ['Chrome extension'],
    ['fixtures/logo.png', 'fixtures/desktop-1.png', 'fixtures/desktop-2.png'],
  )
  await page.getByLabel('Headline of desktop-1.png', { exact: true }).fill('Find it faster')
  await page.getByLabel('Line below the headline of desktop-1.png').fill('In every tab')
  await expect(page.getByLabel('Headline of logo.png', { exact: true })).toHaveCount(0)
  await page.getByRole('link', { name: 'Show my kits' }).click()
  const kits = page.url()
  for (const [kit, picture] of [
    ['Chrome Web Store', 'Screenshots'],
    ['Product Hunt', 'Gallery images'],
  ] as const) {
    await openKit(page, kit)
    await expect(await headline(page, picture)).toHaveValue('Find it faster')
    await page.goto(kits)
  }

  await openKit(page, 'Chrome Web Store')
  const bar = page.getByRole('toolbar', { name: 'Layer options' })
  const words = await headline(page, 'Screenshots')
  await words.press('Enter')
  // Looking at the words does not make them the kit's own.
  await expect(bar.getByRole('button', { name: 'Automatic' })).toHaveCount(0)
  await bar.getByRole('button', { name: 'Edit words' }).click()
  await words.fill('Only in Chrome')
  await words.press('Enter')
  await expect(page.getByRole('status').filter({ hasText: /^Saved$/ })).toBeVisible()
  expect(project('Once').documents['chrome-web-store'].texts).toEqual({ 'head.1': 'Only in Chrome' })

  await bar.getByRole('button', { name: 'Automatic' }).click()
  await expect(await headline(page, 'Screenshots')).toHaveValue('Find it faster')
  await words.fill('Better for all')
  await words.press('Enter')
  await bar.getByRole('button', { name: 'Use in every kit' }).click()
  await expect(bar.getByRole('button', { name: 'Use in every kit' })).toHaveCount(0)
  await page.goto(kits)
  await openKit(page, 'Product Hunt')
  await expect(await headline(page, 'Gallery images')).toHaveValue('Better for all')
  await expect
    .poll(() => project('Once').assets.find((a: { name: string }) => a.name === 'desktop-1.png').headline)
    .toBe('Better for all')
  expect(project('Once').documents['chrome-web-store'].texts).toEqual({})
})

test('tablet pictures come with the first capture from a tablet', async ({ page }) => {
  await create(page, 'Slate', ['Android app'], ['fixtures/logo.png', 'fixtures/phone-1.png', 'fixtures/phone-2.png'])
  await page.getByRole('link', { name: 'Show my kits' }).click()
  const kits = page.url()
  const card = page.getByRole('region', { name: 'Play Store' })
  await card.locator('summary').click()
  await expect(card.getByText('Appears with the first screenshot from a tablet')).toHaveCount(2)
  await openKit(page, 'Play Store')
  await expect(page.getByTestId('frame')).toHaveCount(10)

  await page.goto(kits.replace(/kits$/, 'assets'))
  const tablets = readdirSync('fixtures/samples/halfpace')
    .filter((f) => f.startsWith('tablet'))
    .slice(0, 4)
  await page.getByLabel('Drop everything here').setInputFiles(tablets.map((f) => `fixtures/samples/halfpace/${f}`))
  await expect(page.getByTestId('asset')).toHaveCount(7)
  await page.goto(kits)
  await openKit(page, 'Play Store')
  await expect(page.getByTestId('frame')).toHaveCount(18)
  await page.getByRole('button', { name: 'Export', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Export result' })
  await expect(dialog).toBeVisible({ timeout: 90_000 })
  await expect(dialog.locator('.text-bad')).toHaveCount(0)
  const folder = join('test-results-app/home/Slate/exports/play-store')
  expect(readdirSync(folder).sort()).toEqual([
    'feature-graphic.png',
    'icon-512.png',
    'phone-01.png',
    'phone-02.png',
    'tablet-01.png',
    'tablet-02.png',
    'tablet-03.png',
    'tablet-04.png',
  ])
  const png = readFileSync(join(folder, 'tablet-01.png'))
  // Width, height and colour without transparency.
  expect([png.readUInt32BE(16), png.readUInt32BE(20), png[25]]).toEqual([1440, 2560, 2])
})

test('a wide capture counts as the website until it is said to be from the tablet app', async ({ page }) => {
  await create(page, 'Both', ['Android app', 'Website'], ['fixtures/phone-1.png', 'fixtures/desktop-1.png'])
  const assets = page.url()
  const kits = assets.replace(/assets$/, 'kits')
  await page.goto(kits)
  await openKit(page, 'Play Store')
  await expect(page.getByTestId('frame')).toHaveCount(10)
  await page.goto(assets)
  await page.getByLabel('Use of desktop-1.png').selectOption({ label: 'Android screenshot' })
  await page.goto(kits)
  await openKit(page, 'Play Store')
  await expect(page.getByTestId('frame')).toHaveCount(18)
})

test('film previews come while a film plays, and are still there on coming back', async ({ page }) => {
  await create(page, 'Reel', ['Android app'], ['fixtures/logo.png', 'fixtures/phone-1.png'])
  await page.getByRole('link', { name: 'Show my kits' }).click()
  await openKit(page, 'Play Store')
  const rail = page.getByRole('navigation', { name: 'Sections' })
  await rail.getByRole('button', { name: 'cinematics', exact: true }).click()
  const list = page.getByRole('region', { name: 'Cinematics', exact: true })
  const top = list.getByRole('button').first()
  await expect(top.getByTestId('loading')).toBeVisible()
  // It starts again at its end, so waiting for it to finish would be waiting for ever.
  await list.getByRole('button', { name: /^Hero/ }).click()
  await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible()
  await expect(top.locator('canvas')).toBeVisible({ timeout: 60_000 })
  await expect(top.getByTestId('loading')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible()

  await rail.getByRole('button', { name: 'mockups', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Export mockup' })).toBeVisible()
  await rail.getByRole('button', { name: 'cinematics', exact: true }).click()
  await expect(top).toBeVisible()
  expect(await top.locator('canvas').count()).toBe(1)
})
