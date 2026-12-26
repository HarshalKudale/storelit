import { type ChildProcess, spawn } from 'node:child_process'
import { existsSync, mkdtempSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { chromium, expect, test } from '@playwright/test'
import { projectNamed } from './pages'

/** An agent's program that has only `storelit mcp`. */
const app = resolve('test-results-app')
const loam = resolve('fixtures/samples/loam')

// biome-ignore lint/suspicious/noExplicitAny: messages have no fixed shape
type Any = any
const children: ChildProcess[] = []
test.afterAll(() => {
  for (const child of children) child.kill('SIGKILL')
})

async function connect({
  wait = 300,
  home,
  browser = chromium.executablePath(),
}: {
  wait?: number
  home?: string
  browser?: string
} = {}) {
  const work = mkdtempSync(join(tmpdir(), 'ak-mcp-'))
  const child = spawn('node', [`${app}/server/main.js`, 'mcp'], {
    env: {
      ...process.env,
      STORELIT_HOME: home ?? join(work, 'home'),
      STORELIT_WEB: `${app}/web`,
      STORELIT_BROWSER: browser,
      STORELIT_WAIT: String(wait),
      TMPDIR: work,
      DISPLAY: '',
      WAYLAND_DISPLAY: '',
    },
    stdio: ['pipe', 'pipe', 'inherit'],
  })
  children.push(child)
  const waiting = new Map<unknown, (m: Any) => void>()
  const steps: Any[] = []
  let rest = ''
  child.stdout.setEncoding('utf8').on('data', (part: string) => {
    const lines = (rest + part).split('\n')
    rest = lines.pop()!
    for (const line of lines) {
      const message = JSON.parse(line)
      if (message.method === 'notifications/progress') steps.push(message.params)
      waiting.get(message.id)?.(message)
    }
  })
  let n = 0
  const send = (message: object) => child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', ...message })}\n`)
  const ask = (method: string, params: object) => {
    const id = ++n
    const reply = new Promise<Any>((done) => waiting.set(id, done))
    send({ id, method, params })
    return { id, reply }
  }
  const call = async (name: string, given: object, _meta?: object) => {
    const { result } = await ask('tools/call', { name, arguments: given, _meta }).reply
    const [first, ...more] = result.content as Any[]
    expect(result.isError, first.text).toBe(false)
    const pictures = more.filter((c) => c.type === 'image')
    return { data: /^[[{]/.test(first.text) ? JSON.parse(first.text) : first.text, pictures }
  }
  /** Waits for the result, however often the answer is that the work goes on. */
  const whole = async (name: string, given: object) => {
    let { data } = await call(name, given)
    const waited = !!data.working
    while (data.working) data = (await call('job', { id: data.job })).data
    return { data, waited }
  }
  await ask('initialize', { protocolVersion: '2025-11-25', capabilities: {} }).reply
  const end = async () => {
    const exit = new Promise((done) => child.once('exit', done))
    child.stdin.end()
    expect(await exit).toBe(0)
    // The hidden browser and its profile are gone too.
    expect(readdirSync(work).filter((f) => f.startsWith('storelit-'))).toEqual([])
  }
  return { ask, send, call, whole, steps, end }
}

test('from captures to a finished kit, seeing every preview', async () => {
  const { call, steps, end } = await connect()
  await call('create', { name: 'Loam', type: ['android'], tagline: 'Know your soil' })
  const { data } = await call('add', { project: 'Loam', files: [loam] }, { progressToken: 'adding' })
  expect(data.added).toHaveLength(9)
  // Each step is told while it happens, counting up.
  expect(steps.map((s) => s.progress)).toEqual(steps.map((_, i) => i + 1))
  expect(steps[0]).toMatchObject({ progressToken: 'adding', message: expect.stringContaining('logo.png') })

  // Two at once share one browser and do not mix.
  const [kit, mockups] = await Promise.all([
    call('preview', { project: 'Loam', kits: ['product-hunt'], template: 'orbit' }),
    call('preview', { project: 'Loam', kits: ['mockups'] }),
  ])
  expect(kit.data.files[0]).toMatch(/product-hunt\.png$/)
  expect(mockups.data.files[0]).toMatch(/mockups\.png$/)
  for (const { pictures } of [kit, mockups]) {
    expect(pictures.length).toBeGreaterThan(0)
    for (const { data: base64, mimeType } of pictures) {
      expect(mimeType).toBe('image/jpeg')
      const bytes = Buffer.from(base64, 'base64')
      expect([...bytes.subarray(0, 3)]).toEqual([0xff, 0xd8, 0xff])
      expect(bytes.length).toBeGreaterThan(10_000)
    }
  }
  const { data: made } = await call('export', { project: 'Loam', kits: ['product-hunt'] })
  expect(made.ok).toBe(true)
  const [first] = made.exports[0].files
  expect([16, 20].map((at) => readFileSync(first).readUInt32BE(at))).toEqual([1270, 760])
  await end()
})

test('many pictures in one answer get lighter, and none is left out', async () => {
  const { call, end } = await connect()
  await call('create', { name: 'Loam', type: ['android'] })
  await call('add', { project: 'Loam', files: [loam] })
  const long = (pictures: Any[]) => pictures.reduce((n, p) => n + p.data.length, 0)
  const wide = (p: Any) => {
    const bytes = Buffer.from(p.data, 'base64')
    // The size stands after the marker that begins the picture.
    return bytes.readUInt16BE(bytes.indexOf(Buffer.from([0xff, 0xc0])) + 7)
  }
  // Every template of the largest kit: over the limit at full quality, and still large enough to choose from.
  const all = await call('preview', { project: 'Loam', kits: ['play-store'], all: true })
  expect(all.pictures.length).toBeGreaterThan(3)
  expect(long(all.pictures)).toBeLessThan(1_000_000)
  // Five pictures of a template side by side, of which every headline can be read.
  expect(wide(all.pictures[0])).toBeGreaterThan(550)
  // The last kit gets its share too.
  const several = ['play-store', 'product-hunt', 'link-previews']
  const { pictures } = await call('preview', { project: 'Loam', kits: several, all: true })
  expect(long(pictures)).toBeLessThan(1_000_000)
  expect(pictures.length).toBeGreaterThan(all.pictures.length)
  expect(wide(pictures.at(-1))).toBeGreaterThan(500)
  await end()
})

test('an agent sees one frame of a film as the export will have it', async () => {
  const { call, end } = await connect()
  await call('create', { name: 'Loam', type: ['android'] })
  await call('add', { project: 'Loam', files: [`${loam}/phone-1-today.png`] })
  const settings = { quality: 'quick', resolution: '720p', fps: 24 }
  const { data, pictures } = await call('preview', { ...FILM, ...settings, film: 'hero', still: 1 })
  expect(data).toMatchObject({ size: '720×720', light: 'quick', export: { files: ['hero-square-720p-24fps.mp4'] } })
  expect(pictures).toHaveLength(1)
  await end()
})

/** Whether a program is there, or with a minus any of its group. */
const running = (pid: number) => {
  try {
    return process.kill(pid, 0)
  } catch {
    return false
  }
}
const FILM = { project: 'Loam', kits: ['cinematics'], format: ['square'], quality: 'quick' }

test('work that takes longer than an agent waits goes on, and arrives or is stopped', async () => {
  // So short that all drawing takes longer, on any computer.
  const { call, whole, end } = await connect({ wait: 0.02 })
  await whole('create', { name: 'Loam', type: ['android'] })
  expect((await whole('add', { project: 'Loam', files: [`${loam}/phone-1-today.png`] })).data.added).toHaveLength(1)
  // As short a film as there can be: drawing without a graphics card is slow.
  const { data: hero } = await whole('template_show', { kit: 'cinematics', id: 'hero' })
  const [shot] = hero.shots
  const template = { ...hero, id: 'my-short', shots: [{ ...shot, seconds: 0.5, slots: {}, moves: {}, hide: [] }] }
  await whole('template_save', { template })
  const film = await whole('export', { ...FILM, film: 'my-short' })
  expect(film.waited).toBe(true)
  expect(statSync(film.data.exports[0].files[0]).size).toBeGreaterThan(1000)

  const { data } = await call('export', { ...FILM, film: 'hero' })
  expect(data).toMatchObject({ working: 'export', job: expect.any(String) })
  // Meanwhile everything else goes on, however much it is, and the job can still be found.
  await Promise.all(Array.from({ length: 30 }, () => whole('show', { project: 'Loam' })))
  expect((await call('job', { id: data.job, stop: true })).data).toBe('Stopped export.')
  await end()
})

test('a browser that does not end when it is asked to is ended all the same', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'ak-stubborn-'))
  const [browser, pid] = [join(folder, 'browser'), join(folder, 'pid')]
  const script = `#!/bin/sh\necho $$ > "${pid}"\ntrap '' TERM\n"${chromium.executablePath()}" "$@"\n`
  writeFileSync(browser, script, { mode: 0o755 })
  const { call, whole, end } = await connect({ wait: 0.02, browser })
  try {
    await whole('create', { name: 'Loam', type: ['android'] })
    await whole('add', { project: 'Loam', files: [`${loam}/phone-1-today.png`] })
    let { data } = await call('export', { ...FILM, film: 'hero' })
    while (!data.now.startsWith('Making')) data = (await call('job', { id: data.job })).data
    await call('job', { id: data.job, stop: true })
    // The program ends while the browser is still being ended.
    await end()
    await expect.poll(() => running(-Number(readFileSync(pid, 'utf8')))).toBe(false)
  } finally {
    const left = existsSync(pid) && Number(readFileSync(pid, 'utf8'))
    if (left && running(-left)) process.kill(-left, 'SIGKILL')
  }
})

test('a call that is taken back ends, says nothing more and leaves the next one its turn', async () => {
  const { ask, send, call, steps, end } = await connect()
  await call('create', { name: 'Loam', type: ['android'] })
  await call('add', { project: 'Loam', files: [`${loam}/phone-1-today.png`] })
  const given = { name: 'export', arguments: { ...FILM, film: 'hero' }, _meta: { progressToken: 'film' } }
  const { id, reply } = ask('tools/call', given)
  let answered = false
  void reply.then(() => {
    answered = true
  })
  await expect.poll(() => steps.some((s) => s.message.startsWith('Making'))).toBe(true)
  send({ method: 'notifications/cancelled', params: { requestId: id } })
  const { data: still } = await call('export', { ...FILM, film: 'hero', still: 0 })
  expect(existsSync(still.exports[0].files[0])).toBe(true)
  expect(answered).toBe(false)
  await end()
})

test('an open editor shows what an agent changes', async ({ page }) => {
  await page.goto('/#/new')
  await page.getByLabel('Product name').fill('Watched')
  await page.getByLabel('Android app').check()
  await page.getByRole('button', { name: 'Create and add assets' }).click()
  await page.getByRole('link', { name: 'Show my kits' }).click()
  await page.getByRole('link', { name: 'Open Play Store kit' }).click()
  const { call, end } = await connect({ home: `${app}/home` })
  await call('set', {
    project: 'Watched',
    change: { name: 'Seen', kits: { 'play-store': { theme: { textScale: 1.3 } } } },
  })
  await expect(projectNamed(page, 'Seen')).toBeVisible()
  await expect(page.getByRole('slider', { name: 'Text size' })).toHaveValue('1.3')
  await end()
})
