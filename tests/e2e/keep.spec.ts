import { type ChildProcess, execFile, spawn } from 'node:child_process'
import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { expect, type Page, test } from '@playwright/test'
import { projectNamed } from './pages'

/** Work is kept, whatever else happens to the project or the server. */
const app = resolve('test-results-app')
const main = `${app}/server/main.js`
const own = `${app}/home`

const storelit = (home: string, ...args: string[]) =>
  new Promise<string>((done, fail) => {
    execFile('node', [main, ...args], { env: { ...process.env, STORELIT_HOME: home } }, (e, out, err) =>
      e ? fail(new Error(out + err)) : done(out),
    )
  })
const onDisk = (folder: string) => JSON.parse(readFileSync(join(folder, 'project.json'), 'utf8'))
async function create(page: Page, name: string, base = '') {
  await page.goto(`${base}/#/new`)
  await page.getByLabel('Product name').fill(name)
  await page.getByLabel('Android app').check()
  await page.getByRole('button', { name: 'Create and add assets' }).click()
  await expect(page.getByRole('link', { name: 'Show my kits' })).toBeVisible()
}
const open = async (page: Page) => {
  await page.getByRole('link', { name: 'Show my kits' }).click()
  await page.getByRole('link', { name: 'Open Play Store kit' }).click()
}
const size = (page: Page) => page.getByRole('slider', { name: 'Text size' })
const status = (page: Page) => page.getByRole('status')

test('an open editor takes in what the command line changes, and both keep their work', async ({ page }) => {
  await create(page, 'Together')
  await open(page)
  const folder = join(own, 'Together')
  const before = await size(page).inputValue()
  await size(page).fill('1.1')
  await expect(status(page)).toHaveText('Saved')

  await storelit(own, 'set', 'Together', '{"name":"Together again","kits":{"play-store":{"words":{"head.1":"Hello"}}}}')
  await expect(projectNamed(page, 'Together again')).toBeVisible()
  await size(page).fill('1.2')
  await expect(status(page)).toHaveText('Saved')
  const kit = () => onDisk(folder).documents['play-store']
  await expect.poll(() => Object.values(kit().theme)).toEqual([{ textScale: 1.2 }])
  expect(kit().texts['head.1']).toBe('Hello')

  // Undo takes back what was done here, and nothing of what came from outside.
  for (let i = 0; i < 2; i++) await page.getByRole('button', { name: 'Undo' }).click()
  await expect(page.getByRole('button', { name: 'Undo' })).toBeDisabled()
  await expect(size(page)).toHaveValue(before)
  await expect(status(page)).toHaveText('Saved')
  await expect.poll(() => kit()?.texts['head.1']).toBe('Hello')
  expect(onDisk(folder).name).toBe('Together again')
})

test('two saves at the same moment are joined', async ({ page }) => {
  await create(page, 'Clash')
  await open(page)
  const folder = join(own, 'Clash')
  await size(page).fill('1.1')
  await expect(status(page)).toHaveText('Saved')
  // The window is not told, so it saves on top of a project that has moved on.
  await page.route('**/revision', (r) => r.abort())
  await storelit(own, 'set', 'Clash', '{"tagline":"From outside","kits":{"play-store":{"theme":{"textScale":0.8}}}}')
  await size(page).fill('1.25')
  await expect(page.getByText('yours stays')).toBeVisible()
  await expect(status(page)).toHaveText('Saved')
  const now = onDisk(folder)
  expect(now.tagline).toBe('From outside')
  expect(Object.values(now.documents['play-store'].theme)).toEqual([{ textScale: 1.25 }])
})

test('work that cannot be saved is not dropped on leaving', async ({ page }) => {
  await create(page, 'Other')
  await create(page, 'Stuck')
  await open(page)
  await page.route('**/api/projects/*', (r) =>
    r.request().method() === 'PUT' ? r.fulfill({ status: 500, json: { error: 'The disk is full.' } }) : r.fallback(),
  )
  await size(page).fill('1.2')
  await expect(page.getByRole('alert')).toContainText('The disk is full.')
  await expect(status(page)).toHaveText('Not saved')
  await page.goto('/#/')
  await page.getByRole('link', { name: 'Other', exact: true }).click()
  await expect(page.getByText('“Stuck” has changes that could not be saved')).toBeVisible()
  // Once there is room again, it is saved by itself and the other project opens.
  await page.unroute('**/api/projects/*')
  await expect(projectNamed(page, 'Other')).toBeVisible({ timeout: 10_000 })
  expect(Object.values(onDisk(join(own, 'Stuck')).documents['play-store'].theme)).toEqual([{ textScale: 1.2 }])
})

test('a restart of the local server costs nothing', async ({ page }) => {
  const home = mkdtempSync(join(tmpdir(), 'ak-restart-'))
  const port = 4300 + (process.pid % 200)
  const start = async () => {
    const child = spawn('node', [main], {
      env: {
        ...process.env,
        STORELIT_HOME: home,
        STORELIT_WEB: `${app}/web`,
        STORELIT_PORT: `${port}`,
        STORELIT_NO_OPEN: '1',
      },
    })
    await new Promise((done) => child.stdout.once('data', done))
    return child
  }
  const stop = (child: ChildProcess) =>
    new Promise((done) => {
      if (child.exitCode !== null || child.signalCode) return done(null)
      child.once('exit', done)
      child.kill()
    })
  let server = await start()
  try {
    await create(page, 'Restart', `http://127.0.0.1:${port}`)
    await open(page)
    await stop(server)
    await size(page).fill('1.15')
    await expect(page.getByText('does not answer')).toBeVisible()
    await size(page).fill('1.25')
    server = await start()
    await expect(status(page)).toHaveText('Saved', { timeout: 10_000 })
    await expect(page.getByRole('alert')).toHaveCount(0, { timeout: 10_000 })
    // What could not be drawn meanwhile is drawn now.
    await expect(page.locator('[data-testid="frame"] canvas')).toHaveCount(await page.getByTestId('frame').count())
    expect(Object.values(onDisk(join(home, 'Restart')).documents['play-store'].theme)).toEqual([{ textScale: 1.25 }])
  } finally {
    await stop(server)
  }
})
