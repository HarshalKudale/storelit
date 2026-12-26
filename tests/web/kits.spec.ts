import { spawn } from 'node:child_process'
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises'
import { type AddressInfo, createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { askExport, exportNow, openExports, saved, startExport, toArea } from '../e2e/pages'
import { add, asked, create, exportZip, headline, openKit, phones, writeHeadline, zipOf } from './ways'

test('from nothing to a ZIP for the Play Store, also after a reload', async ({ page }) => {
  const outside = asked(page)
  await page.goto('./')
  await expect(page.getByRole('note')).toContainText('Clearing the data of this site deletes them')
  await expect(page.getByText('None yet.')).toBeVisible()
  await create(page, 'Trail')
  await add(page, ['fixtures/logo.png', ...phones])
  await openKit(page, 'Play Store')
  await expect(page.getByTestId('frame')).toHaveCount(10)
  await writeHeadline(page, 'Maps that work offline')
  await saved(page)

  await page.reload()
  await expect(await headline(page)).toHaveValue('Maps that work offline')
  await page.keyboard.press('Escape')

  const { name, files } = await exportZip(page)
  expect(name).toBe('trail-play-store.zip')
  const pictures = Object.fromEntries(
    Object.entries(files)
      .filter(([file]) => file.endsWith('.png'))
      .map(([file, bytes]) => {
        const b = Buffer.from(bytes)
        return [file, [b.readUInt32BE(16), b.readUInt32BE(20), b[25]]]
      }),
  )
  // Colour type 2 has no alpha channel, which the stores ask for.
  expect(pictures).toEqual({
    ...Object.fromEntries([1, 2, 3, 4, 5, 6, 7, 8].map((n) => [`phone-0${n}.png`, [1080, 1920, 2]])),
    'feature-graphic.png': [1024, 500, 2],
    'icon-512.png': [512, 512, 6],
  })

  await page.reload()
  const made = await openExports(page, 'Play Store')
  await expect(made.getByText('trail-play-store.zip')).toBeVisible()
  await expect(made.getByRole('button', { name: 'Copy path' })).toHaveCount(0)
  const again = await zipOf(page, () => made.getByRole('button', { name: 'Download ZIP' }).click())
  expect(again.name).toBe(name)
  expect(again.files).toEqual(files)
  await toArea(page, 'Store Kits')
  await expect(page.getByRole('region', { name: 'Play Store' }).getByText(/^Exported .*, \d+ files$/)).toBeVisible()
  expect(outside).toEqual([])
})

const freePort = () =>
  new Promise<number>((done, fail) => {
    const probe = createServer().on('error', fail)
    probe.listen(0, '127.0.0.1', () => {
      const { port } = probe.address() as AddressInfo
      probe.close(() => done(port))
    })
  })

test('all kits in one ZIP, each file the same as from the desktop app', async ({ page, context }) => {
  test.slow()
  const home = await mkdtemp(join(tmpdir(), 'storelit-desktop-'))
  const port = await freePort()
  const out = 'test-results-web/desktop'
  const env = { STORELIT_HOME: home, STORELIT_WEB: `${out}/web`, STORELIT_PORT: String(port), STORELIT_NO_OPEN: '1' }
  const server = spawn('node', [`${out}/server/main.js`], { env: { ...process.env, ...env }, stdio: 'ignore' })
  try {
    const desktop = `http://127.0.0.1:${port}/`
    await expect
      .poll(() =>
        fetch(`${desktop}api/ping`).then(
          (r) => r.ok,
          () => false,
        ),
      )
      .toBe(true)
    const prepare = async (on: typeof page, at?: string) => {
      await create(on, 'Trail Two', ['Android app', 'Chrome extension'], at)
      await add(on, ['fixtures/logo.png', ...phones.slice(0, 4), 'fixtures/desktop-1.png', 'fixtures/desktop-2.png'])
      await openKit(on, 'Play Store')
      await writeHeadline(on, 'Every path, offline')
      await saved(on)
      await toArea(on, 'Store Kits')
    }
    const other = await context.newPage()
    await prepare(page)
    await prepare(other, desktop)
    const { name, files } = await exportZip(page)
    const sheet = await askExport(other)
    const kits = await sheet.getByRole('checkbox', { name: /picture/ }).count()
    await startExport(sheet)
    await expect(other.getByRole('link', { name: `Exports ${kits} new` })).toBeVisible({ timeout: 100_000 })

    expect(name).toBe('trail-two-store-kits.zip')
    const folder = join(home, 'Trail Two', 'exports')
    const written = (await readdir(folder, { recursive: true, withFileTypes: true }))
      .filter((f) => f.isFile())
      .map((f) => join(f.parentPath, f.name).slice(folder.length + 1))
      .sort()
    expect(new Set(written.map((f) => f.split('/')[0])).size).toBeGreaterThan(3)
    expect(Object.keys(files).sort()).toEqual(written)
    for (const file of written)
      expect(Buffer.from(files[file]!).equals(await readFile(join(folder, file))), file).toBe(true)
  } finally {
    server.kill()
    await rm(home, { recursive: true, force: true })
  }
})

test('a kit that is stopped is left out of the ZIP of the others', async ({ page }) => {
  await create(page, 'Stopped')
  await add(page, ['fixtures/logo.png', ...phones])
  await page.getByRole('link', { name: 'Show my kits' }).click()
  const sheet = await askExport(page)
  const { name, files } = await zipOf(page, async () => {
    await startExport(sheet)
    await page
      .getByRole('navigation', { name: 'Sections' })
      .getByRole('link', { name: /^Exports/ })
      .click()
    await page.getByRole('button', { name: 'Stop Product Hunt' }).click()
  })
  expect(name).toBe('stopped-store-kits.zip')
  const folders = new Set(Object.keys(files).map((f) => f.split('/')[0]))
  expect(folders).toContain('play-store')
  expect(folders).not.toContain('product-hunt')
})

test('a kit without a picture gives no ZIP', async ({ page }) => {
  await create(page, 'Empty')
  await openKit(page, 'Play Store')
  const sheet = await askExport(page)
  await expect(sheet.getByRole('button', { name: 'Export', exact: true })).toBeDisabled()
  await expect(sheet.getByText('.zip')).toHaveCount(0)
})

test('a second export takes the place of the first', async ({ page }) => {
  await create(page, 'Again')
  await add(page, ['fixtures/logo.png', ...phones.slice(0, 3)])
  await openKit(page, 'Play Store')
  await exportNow(page)
  await page.getByRole('button', { name: 'Phone screenshots 3' }).click()
  await page.getByRole('checkbox', { name: 'Include in export' }).uncheck()
  const { files } = await exportZip(page)
  expect(Object.keys(files).filter((f) => f.startsWith('phone-'))).toHaveLength(2)
  const made = await openExports(page, 'Play Store')
  await expect(made.getByRole('button', { name: /^(New )?phone-/ })).toHaveCount(2)
})
