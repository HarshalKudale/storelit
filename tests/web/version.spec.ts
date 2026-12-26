import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { sections } from '../e2e/pages'
import { add, asked, create, phones, SITE } from './ways'

const site = 'test-results-web/site/storelit'

test('holds nothing that only the desktop app needs', async () => {
  const files = (await readdir(site, { recursive: true, withFileTypes: true }))
    .filter((f) => f.isFile())
    .map((f) => join(f.parentPath, f.name).slice(site.length + 1))
  expect(files).toEqual(expect.arrayContaining(['index.html', 'licences.txt', 'manifest.webmanifest', 'icon-192.png']))
  expect(files.filter((f) => /hidden|film|trace|\.tza$/.test(f))).toEqual([])
  const code = await Promise.all(
    files.filter((f) => /\.(js|html|txt)$/.test(f)).map((f) => readFile(join(site, f), 'utf8')),
  )
  for (const words of [
    // Films and their light, the local server and its key, folders on the disk.
    ...['three-gpu-pathtracer', 'oidn', 'mediabunny', 'film.worker'],
    ...['/api/', 'storelit-token', '__STORELIT_TOKEN__', 'local server', 'Open a folder', 'Import old backup'],
  ])
    expect(code.filter((text) => text.includes(words)).length, words).toBe(0)
  const page = await readFile(join(site, 'index.html'), 'utf8')
  expect(page.indexOf('Content-Security-Policy')).toBeLessThan(page.indexOf('<script'))
  const { start_url, icons } = JSON.parse(await readFile(join(site, 'manifest.webmanifest'), 'utf8'))
  for (const path of [start_url, ...icons.map((i: { src: string }) => i.src)])
    expect(new URL(path, `${SITE}manifest.webmanifest`).href.startsWith(SITE), path).toBe(true)
})

test('makes kits only, and says where mockups and films are made', async ({ page }) => {
  const outside = asked(page)
  await create(page, 'Kits only')
  await add(page, ['fixtures/logo.png', phones[0]!])
  await expect(page.getByRole('link', { name: /mockups|films/i })).toHaveCount(0)
  await expect(sections(page).getByRole('link')).toHaveText(['Overview', 'Assets', 'Store Kits', 'Exports'])
  const project = page.url().replace(/assets$/, '')
  for (const area of ['mockups', 'cinematics', 'mockups/pixel-pro', 'cinematics/iphone-pro/hero', 'kit/mockups']) {
    await page.goto(`${project}${area}`)
    await expect(page.getByText(/(Mockups|Cinematics) are made in the desktop app/), area).toBeVisible()
    await expect(page.getByRole('link', { name: 'Get the desktop app' })).toHaveAttribute(
      'href',
      /github\.com\/storelit/,
    )
  }
  await page.goto(`${project}overview`)
  await expect(page.getByRole('region', { name: 'Store Kits' })).toBeVisible()
  await expect(page.getByRole('region', { name: /Mockups|Cinematics/ })).toHaveCount(0)
  await page.goto(`${project}exports`)
  await expect(page.getByText('Nothing is exported yet')).toBeVisible()
  await expect(page.getByRole('main').getByRole('link')).toHaveText(['Store Kits'])
  expect(outside).toEqual([])
})
