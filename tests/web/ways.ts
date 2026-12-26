import { readFile } from 'node:fs/promises'
import { expect, type Page } from '@playwright/test'
import { unzipSync } from 'fflate'
import { askExport, startExport } from '../e2e/pages'

export const SITE = 'http://127.0.0.1:4196/storelit/'
export const phones = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => `fixtures/phone-${n}.png`)

/** Everything that a page and its workers ask for from anywhere but the files of the web version. Nothing ever should be. */
export function asked(page: Page) {
  const outside: string[] = []
  page.context().on('request', (r) => {
    if (/^(https?|wss?):/.test(r.url()) && !r.url().startsWith(SITE)) outside.push(r.url())
  })
  return outside
}

/** The same in both versions. `at` is where the app is. */
export async function create(page: Page, name: string, types = ['Android app'], at = './') {
  await page.goto(`${at}#/new`)
  await page.getByLabel('Product name').fill(name)
  await page.getByLabel('One-line description').fill('Maps that work anywhere')
  for (const t of types) await page.getByLabel(t).check()
  await page.getByRole('button', { name: 'Create and add assets' }).click()
}
export async function add(page: Page, files: string[]) {
  await page.getByLabel('Drop everything here').setInputFiles(files)
  await expect(page.getByTestId('asset')).toHaveCount(files.length)
}
export async function openKit(page: Page, name: string) {
  await page.getByRole('link', { name: 'Show my kits' }).click()
  await page.getByRole('link', { name: `Open ${name} kit` }).click()
}
export async function writeHeadline(page: Page, words: string) {
  await page.getByRole('button', { name: 'Phone screenshots 1' }).click()
  await page.getByRole('button', { name: /^Text headline/ }).dblclick()
  await page.getByRole('textbox', { name: 'Words' }).fill(words)
  await page.keyboard.press('Enter')
  await expect(page.getByRole('textbox', { name: 'Words' })).toHaveCount(0)
}
export async function headline(page: Page) {
  await page.getByRole('button', { name: 'Phone screenshots 1' }).click()
  await page.getByRole('button', { name: /^Text headline/ }).click()
  await page.getByRole('button', { name: 'Edit words' }).click()
  return page.getByRole('textbox', { name: 'Words' })
}
/** What is in the ZIP that comes of doing this. */
export async function zipOf(page: Page, doing: () => Promise<unknown>) {
  const [download] = await Promise.all([page.waitForEvent('download', { timeout: 100_000 }), doing()])
  const files = unzipSync(new Uint8Array(await readFile(await download.path())))
  return { name: download.suggestedFilename(), files }
}
export const exportZip = async (page: Page) => {
  const sheet = await askExport(page)
  return zipOf(page, () => startExport(sheet))
}
