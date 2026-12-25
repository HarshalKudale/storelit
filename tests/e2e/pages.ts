import { expect, type Locator, type Page } from '@playwright/test'

/** Ways through the app that several tests take. */
export const sections = (page: Page) => page.getByRole('navigation', { name: 'Sections' })
export const toArea = (page: Page, name: 'Overview' | 'Assets' | 'Store Kits' | 'Mockups' | 'Cinematics') =>
  sections(page).getByRole('link', { name, exact: true }).click()
/** Whether what was changed last is on disk. */
export const saving = (page: Page) => page.getByRole('status').filter({ hasText: /^(Saved|Not saved|Saving…)$/ })
export const saved = (page: Page) => expect(saving(page)).toHaveText('Saved')
/** Where one is, and what is to know about it. */
export const path = (page: Page) => page.getByRole('navigation', { name: 'Path' })
/** The project that is open, as the side of the window names it. */
export const projectNamed = (page: Page, name: string) =>
  page.getByRole('complementary', { name: `Areas of ${name}`, exact: true })
/** The other presets for the same device, beside the one that is open. */
export const picks = (page: Page) => page.getByRole('navigation', { name: /^Presets for / })
export async function pick(page: Page, name: string) {
  const link = picks(page).getByRole('link', { name, exact: true })
  await link.click()
  // What is changed next is changed in this one, not in the one before.
  await expect(link).toHaveAttribute('aria-current', 'page')
}
/** Opens the page of a device, or one of its presets. */
export async function toDevice(page: Page, area: 'Mockups' | 'Cinematics', device: string, preset?: string) {
  await toArea(page, area)
  await page.getByRole('main').getByRole('link', { name: device, exact: true }).click()
  await expect(path(page)).toContainText(device)
  if (!preset) return
  await page.getByRole('main').getByRole('link', { name: preset, exact: true }).click()
  await expect(picks(page)).toBeVisible()
}
/** What can be done with what is open as a whole. It lies over the page until something else is clicked. */
export async function menu(page: Page) {
  const all = page.getByRole('region', { name: /^Current (template|mockup|film)$/ })
  if (!(await all.isVisible())) await page.getByRole('button', { name: /^More for this/ }).click()
  await expect(all).toBeVisible()
  return all
}
/** Keeps what is open under a name of its own. */
export async function saveAs(page: Page, what: 'template' | 'mockup' | 'film', name: string) {
  await (await menu(page)).getByRole('button', { name: `Save as new ${what}…` }).click()
  await page.getByRole('textbox', { name: new RegExp(`^${what} name$`, 'i') }).fill(name)
  await page.getByRole('button', { name: `Save ${what}` }).click()
  await expect(path(page)).toContainText('yours')
}
export async function remove(page: Page) {
  const all = await menu(page)
  await all.getByRole('button', { name: 'Delete', exact: true }).click()
  await all.getByRole('button', { name: 'Delete for good?' }).click()
}
/** The captures on offer for the screen that is chosen. */
export const captures = (page: Page) => page.getByRole('group', { name: /^Captures for / })
export const uses = (page: Page) => captures(page).getByRole('button', { name: /^Use / })

/** The devices of a realistic mockup as they can be taken hold of. There once the picture is drawn. */
export const onPicture = (page: Page) => page.getByRole('group', { name: 'On the picture' })
/** Selects a device in the settings of a realistic mockup, whether or not another one is. */
export async function selectDevice(page: Page, name: string) {
  const back = page.getByRole('button', { name: 'Back to the scene' })
  if (await back.isVisible()) await back.click()
  await page.getByRole('region', { name: 'Devices' }).getByRole('button', { name }).click()
  await expect(page.getByRole('heading', { name })).toBeVisible()
}
/** What the selected device shows, and the captures that it could. A folding phone has two of them. */
export const screenOf = (page: Page, which: 'Screen' | 'Outer screen' | 'Inner screen' = 'Screen') =>
  page.getByRole('region', { name: which, exact: true })
/** The row of screens below a film, and one device in one of its scenes. */
export const screensRow = (page: Page) => page.getByRole('region', { name: 'Screens' })
export const cell = (page: Page, device: string, scene: string) =>
  screensRow(page).getByRole('button', { name: new RegExp(`^${device} in ${scene}:`) })
/** The row of what the camera or a device of a film does, and the keyframe at one end of that in a scene. */
export const movesRow = (page: Page, what: string) =>
  page.getByRole('region', { name: `${what} movements`, exact: true })
export const keyframe = (page: Page, what: string, scene: string, end?: 'start' | 'end') =>
  movesRow(page, what).getByRole('button', { name: new RegExp(`^${what} in ${scene}${end ? `, ${end}` : ''}:`) })
/** One of the numbers of where the selected device stands, or how far it is open. */
export const number = (
  page: Page,
  name:
    | 'Turn'
    | 'Lean back'
    | 'Spin'
    | 'Sideways'
    | 'Forward'
    | 'Up'
    | 'Opened'
    | 'Orbit'
    | 'Height'
    | 'Zoom'
    | 'Ends at',
) => page.getByRole('spinbutton', { name, exact: true })
/** The middle of what is seen of a device on the picture, where nothing else can be meant. */
export const middleOf = (page: Page, name: string) =>
  onPicture(page)
    .getByRole('button', { name, exact: true })
    .evaluate((e): [number, number] => {
      const { left, top, width, height } = e.getBoundingClientRect()
      const all = getComputedStyle(e)
        .clipPath.match(/-?[\d.]+(?=%)/g)!
        .map((n) => Math.min(100, Math.max(0, Number(n))) / 100)
      const mean = (from: number) => {
        const its = all.filter((_, i) => i % 2 === from)
        return its.reduce((a, b) => a + b, 0) / its.length
      }
      return [left + width * mean(0), top + height * mean(1)]
    })
export async function setTo(field: Locator, n: number) {
  await field.fill(String(n))
  await field.press('Enter')
  await expect(field).toHaveValue(String(n))
}

/** The sheet that asks what to export, and how good. */
export async function askExport(page: Page) {
  await page.getByRole('button', { name: /^Export/ }).click()
  const sheet = page.getByRole('dialog', { name: /^Export / })
  await expect(sheet).toBeVisible()
  return sheet
}
/** Its button can be pressed once the browser has said what light it can draw, which takes long without a graphics card. */
export async function startExport(sheet: Locator) {
  await sheet.getByRole('button', { name: 'Export', exact: true }).click({ timeout: 120_000 })
  await expect(sheet).toHaveCount(0)
}
/** The way to the page Exports, which says how far they are and then how many are new. */
export const toExports = (page: Page) => sections(page).getByRole('link', { name: /^Exports/ })
/** Exports what is open, or what is asked for in a sheet that is, and waits until it is written. Says what came of it. */
export async function exportNow(page: Page, sheet?: Locator) {
  const asked = sheet ?? (await askExport(page))
  const news = async () => Number(/(\d+) new/.exec((await toExports(page).textContent())!)?.[1] ?? 0)
  const before = await news()
  await startExport(asked)
  await expect.poll(news, { timeout: 240_000 }).toBeGreaterThan(before)
  return page.getByRole('status', { name: 'Exports' }).innerText()
}
/** The files of a kit or a device on the page Exports. */
export async function openExports(page: Page, name: string) {
  await toExports(page).click()
  const folder = page.getByRole('region', { name, exact: true })
  await expect(folder).toBeVisible()
  return folder
}
