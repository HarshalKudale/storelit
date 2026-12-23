import { execFileSync } from 'node:child_process'
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { chromium, expect, type Page, test } from '@playwright/test'
import { decodePng } from '../../packages/export/src/png'

/** A logo can be an SVG: whatever program wrote it, it is drawn the same everywhere, and is sharp in every picture. */
const svg = (attributes: string, content: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" ${attributes}>${content}</svg>`
const file = (name: string, text: string) => ({ name, mimeType: 'image/svg+xml', buffer: Buffer.from(text) })
const full = (fill: string) => `<rect width="24" height="24" fill="${fill}"/>`

async function start(page: Page, name: string, type: string) {
  await page.goto('/#/new')
  await page.getByLabel('Product name').fill(name)
  await page.getByLabel(type).check()
  await page.getByRole('button', { name: 'Create and add assets' }).click()
}
/** Name, size and colour in the middle and near the lower right corner, for every file on the assets screen. */
const shown = (page: Page) =>
  page.getByTestId('asset').evaluateAll((cards) =>
    Object.fromEntries(
      cards.map((card) => {
        const img = card.querySelector('img')!
        const ctx = new OffscreenCanvas(img.naturalWidth, img.naturalHeight).getContext('2d')!
        ctx.drawImage(img, 0, 0)
        const at = (x: number, y: number) =>
          [...ctx.getImageData(img.naturalWidth * x, img.naturalHeight * y, 1, 1).data].join()
        return [
          img.alt,
          { size: `${img.naturalWidth}×${img.naturalHeight}`, middle: at(0.5, 0.5), end: at(0.95, 0.95) },
        ]
      }),
    ),
  )
const RED = '255,0,0,255'
const NONE = '0,0,0,0'

test.describe('on a dark desktop', () => {
  test.use({ colorScheme: 'dark' })
  test('SVG files of every kind are drawn whole, and nothing in them is run or fetched', async ({ page }) => {
    const elsewhere: string[] = []
    page.on('request', (r) => {
      if (!/^(data:|blob:|http:\/\/127\.0\.0\.1:4199\/)/.test(r.url())) elsewhere.push(r.url())
    })
    await start(page, 'Vectors', 'Chrome extension')
    const web = 'http://127.0.0.1:9/pixel.png'
    const good = {
      // As drawing programs write them: sizes, an entity and a style sheet.
      'styled.svg': `<?xml version="1.0" encoding="utf-8"?><!DOCTYPE svg [<!ENTITY ns "http://www.w3.org/2000/svg">]>
        <svg xmlns="&ns;" width="24px" height="24px" viewBox="0 0 24 24"><style>.a{fill:#ff0000}</style><path class="a" d="M0 0h24v24H0z"/></svg>`,
      'no-size.svg': svg('viewBox="0 0 24 24"', full('#ff0000')),
      'no-view.svg': svg('width="24" height="24"', full('#ff0000')),
      'relative.svg': svg('width="1em" height="1em" viewBox="0 0 24 24"', full('#ff0000')),
      'own-size.svg': svg('viewBox="0 0 24 24" style="width:24px;max-width:50%"', full('#ff0000')),
      'dark.svg': svg(
        'viewBox="0 0 24 24"',
        `<style>rect{fill:#ff0000}@media (prefers-color-scheme: dark){rect{fill:#ffffff}}</style>${full('')}`,
      ),
      'moving.svg': svg(
        'viewBox="0 0 24 24"',
        `<style>@keyframes in{from{opacity:0}}g{animation:in 9s}</style><g><rect width="24" height="24" fill="#ff0000"><animate attributeName="opacity" from="0" to="1" dur="9s"/></rect></g>`,
      ),
      'page.svg': svg(
        'viewBox="0 0 24 24"',
        `<foreignObject width="24" height="24"><div xmlns="http://www.w3.org/1999/xhtml" style="background:#ff0000;height:24px"></div></foreignObject>`,
      ),
      'script.svg': svg(
        'viewBox="0 0 24 24" onload="fetch(\'http://127.0.0.1:9/load\')"',
        `${full('#ff0000')}<script>fetch('http://127.0.0.1:9/script')</script>`,
      ),
      // No name says that this is a logo, and it is wide like a window.
      'word.svg': svg('viewBox="0 0 48 24"', '<rect width="24" height="24" fill="#ff0000"/>'),
    }
    const drop = page.getByLabel('Drop everything here')
    await drop.setInputFiles(Object.entries(good).map(([name, text]) => file(name, text)))
    const cards = page.getByTestId('asset')
    await expect(cards).toHaveCount(Object.keys(good).length)
    await expect(cards.locator('img')).toHaveCount(Object.keys(good).length)
    const seen = await shown(page)
    for (const name of Object.keys(good).filter((n) => n !== 'word.svg'))
      expect(seen[name], name).toEqual({ size: '2048×2048', middle: RED, end: RED })
    expect(seen['word.svg']).toMatchObject({ size: '2048×1024', end: NONE })
    await expect(page.locator('select[aria-label^="Use of"]')).toHaveCount(Object.keys(good).length)
    for (const use of await page.locator('select[aria-label^="Use of"]').all())
      await expect(use).toHaveValue(/^(logo|spare)$/)
    // A wrong guess is put right like any other.
    await page.getByLabel('Use of word.svg').selectOption('any')
    await expect(page.getByLabel('Headline of word.svg', { exact: true })).toBeVisible()

    // What may look different here is said.
    await drop.setInputFiles([
      file('text.svg', svg('viewBox="0 0 24 24"', '<text y="20">Aa</text>')),
      file('linked.svg', svg('viewBox="0 0 24 24"', `${full('#ff0000')}<image href="${web}" width="9" height="9"/>`)),
    ])
    await expect(cards).toHaveCount(Object.keys(good).length + 2)
    await expect(page.getByText('text.svg: It has words in it')).toContainText('linked.svg: It links to a picture')

    // What cannot be used is refused with the reason.
    await drop.setInputFiles([
      file('broken.svg', '<svg xmlns="http://www.w3.org/2000/svg"><g></svg>'),
      file('copied.svg', '<svg viewBox="0 0 24 24"><path d="M0 0h24v24H0z"/></svg>'),
      file('sizeless.svg', svg('', full('#ff0000'))),
      file('empty.svg', svg('viewBox="0 0 24 24"', '')),
    ])
    const alert = page.getByRole('alert')
    await expect(alert).toContainText('broken.svg: This SVG file is damaged')
    await expect(alert).toContainText('copied.svg: This SVG file lacks xmlns')
    await expect(alert).toContainText('sizeless.svg: This SVG file does not say how large it is')
    await expect(alert).toContainText('empty.svg: This SVG file draws nothing')
    await expect(cards).toHaveCount(Object.keys(good).length + 2)
    expect(elsewhere).toEqual([])
  })
})

/** Left half blue, right half orange, in a file that says it is 24 pixels wide. */
const HALVES = svg(
  'width="24" height="24" viewBox="0 0 24 24"',
  '<rect width="24" height="24" fill="#1144cc"/><rect x="12" width="12" height="24" fill="#ee7711"/>',
)
/** Pixels that are neither colour, across the middle of a picture. One enlarged from 24 pixels has a dozen. */
function between(path: string) {
  const { data, width, height } = decodePng(readFileSync(path))
  const row = Array.from({ length: width }, (_, x) => data[((height >> 1) * width + x) * 4]!)
  expect([row[width >> 2], row[(width * 3) >> 2]]).toEqual([0x11, 0xee])
  return row.filter((r) => r > 0x11 + 8 && r < 0xee - 8).length
}

async function exportEdge(page: Page, name: string) {
  await page.getByRole('link', { name: 'Show my kits' }).click()
  await page.getByRole('link', { name: 'Open Edge Add-ons kit' }).click()
  await page.getByRole('button', { name: 'Export', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Export result' })
  await expect(dialog).toBeVisible({ timeout: 90_000 })
  await expect(dialog).not.toContainText('looks soft')
  const home = resolve('test-results-app/home', name)
  expect(between(join(home, 'exports/edge-addons/logo-300.png'))).toBeLessThan(3)
  return home
}

test('an SVG logo is sharp in what the editor exports, and gives the colours', async ({ page }) => {
  await start(page, 'Sharp', 'Chrome extension')
  const drop = page.getByLabel('Drop everything here')
  await drop.setInputFiles([file('mark.svg', HALVES)])
  await expect(page.getByTestId('asset')).toHaveCount(1)
  await drop.setInputFiles(['fixtures/desktop-1.png', 'fixtures/desktop-2.png'])
  await expect(page.getByTestId('asset')).toHaveCount(3)
  await expect(page.getByLabel('Use of mark.svg')).toHaveValue('logo')
  const home = await exportEdge(page, 'Sharp')
  const { brand, assets } = JSON.parse(readFileSync(join(home, 'project.json'), 'utf8'))
  expect([brand.primary, brand.accent].sort()).toEqual(['#1144cc', '#ee7711'])
  // The file itself is kept, not the picture made from it.
  expect(readFileSync(join(home, 'assets', assets[0].file), 'utf8')).toBe(HALVES)
})

test('an SVG that only came along is not the logo, and one takes the place of a logo in pixels', async ({ page }) => {
  await start(page, 'Swapped', 'Chrome extension')
  const [logo, desk] = ['fixtures/logo.png', 'fixtures/desktop-1.png'].map((path) => ({
    name: path.slice(9),
    mimeType: 'image/png',
    buffer: readFileSync(path),
  }))
  await page
    .getByLabel('Drop everything here')
    .setInputFiles([file('arrow.svg', svg('viewBox="0 0 24 24"', full('#00aa00'))), desk!, logo!])
  await expect(page.getByLabel('Use of arrow.svg')).toHaveValue('spare')
  await expect(page.getByLabel('Use of logo.png')).toHaveValue('logo')
  await page.getByLabel('Replace logo.png').setInputFiles([file('mark.svg', HALVES)])
  await expect(page.getByLabel('Use of mark.svg')).toHaveValue('logo')
  await exportEdge(page, 'Swapped')
})

test('and in what the command line exports', () => {
  const work = mkdtempSync(join(tmpdir(), 'ak-svg-'))
  const run = (...args: string[]) =>
    JSON.parse(
      execFileSync('node', [resolve('test-results-app/server/main.js'), ...args, '--json'], {
        env: {
          ...process.env,
          STORELIT_HOME: join(work, 'home'),
          STORELIT_WEB: resolve('test-results-app/web'),
          STORELIT_BROWSER: chromium.executablePath(),
        },
        encoding: 'utf8',
      }),
    )
  run('create', 'Lines', '--type', 'chrome-extension')
  const folder = join(work, 'captures')
  mkdirSync(folder)
  writeFileSync(join(folder, 'arrow.svg'), svg('viewBox="0 0 24 24"', full('#00aa00')))
  writeFileSync(join(folder, 'logo.svg'), HALVES)
  for (const name of ['logo.png', 'desktop-1.png']) copyFileSync(join('fixtures', name), join(folder, name))
  writeFileSync(join(work, 'words.svg'), svg('viewBox="0 0 24 24"', '<text y="20">Aa</text>'))
  const { added, project } = run('add', 'Lines', folder)
  expect(added.map((a: { kind: string }) => a.kind).sort()).toEqual(['logo', 'logo', 'logo', 'screenshot'])
  expect(project.logo).toBe('logo.svg')
  expect(run('add', 'Lines', join(work, 'words.svg')).added[0].remark).toContain('fonts of this computer')
  const [{ files, issues }] = run('export', 'Lines', 'edge-addons').exports
  expect(between(files.find((f: string) => f.endsWith('logo-300.png')))).toBeLessThan(3)
  expect(JSON.stringify(issues)).not.toContain('looks soft')
})
