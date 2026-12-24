import { execFile } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, join, resolve } from 'node:path'
import { promisify } from 'node:util'
import { chromium, expect, type Page, test } from '@playwright/test'
import { BufferSource, Input, MP4 } from 'mediabunny'
import { decodePng } from '../../packages/export/src/png'

/** Promo films: made from captures and a logo alone, in the editor and by command. */
const work = mkdtempSync(join(tmpdir(), 'ak-story-'))
const run = async (...args: string[]) => {
  const env = {
    ...process.env,
    STORELIT_HOME: join(work, 'home'),
    STORELIT_WEB: resolve('test-results-app/web'),
    STORELIT_BROWSER: chromium.executablePath(),
  }
  const made = await promisify(execFile)('node', [resolve('test-results-app/server/main.js'), ...args, '--json'], {
    env,
  })
  return JSON.parse(made.stdout)
}
/** An SVG logo of two flat colours, without a ground, and captures beside it. */
function captures(...names: string[]) {
  const folder = mkdtempSync(join(work, 'captures-'))
  mkdirSync(folder, { recursive: true })
  writeFileSync(
    join(folder, 'logo.svg'),
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M2 2h20v10H2z" fill="#1144cc"/><path d="M2 12h20v10H2z" fill="#ffcc22"/></svg>`,
  )
  for (const name of names) copyFileSync(name, join(folder, basename(name)))
  return folder
}
/** Which of these colours one meets on the way down through the middle of a picture's upper half. */
function downThrough(file: string, colours: Record<string, [number, number, number]>) {
  const { data, width, height } = decodePng(readFileSync(file))
  const step = data.length / (width * height)
  const met: string[] = []
  for (let y = 0; y < height / 2; y++) {
    const i = (y * width + (width >> 1)) * step
    const near = Object.entries(colours).find(([, c]) => c.every((v, k) => Math.abs(v - data[i + k]!) < 6))?.[0]
    if (near && near !== met.at(-1)) met.push(near)
  }
  return met
}

const LOGO = { blue: [17, 68, 204], yellow: [255, 204, 34], plate: [255, 255, 255] } as Record<
  string,
  [number, number, number]
>
for (const [type, film, capture, colours] of [
  ['android', 'story', 'fixtures/samples/loam/phone-1-today.png', ['blue', 'yellow']],
  // On a ground of its own blue, half of the logo would vanish without a plate.
  [
    'desktop',
    'poster-window',
    'fixtures/samples/penmark/desktop-1-article.png',
    ['blue', 'plate', 'blue', 'yellow', 'plate', 'blue'],
  ],
] as const)
  test(`one command makes ${film} in all three sizes, from a capture and an SVG logo`, async () => {
    await run('create', `Film ${film}`, '--type', type)
    await run('add', `Film ${film}`, captures(capture))
    const [made] = (await run('export', `Film ${film}`, 'cinematics', '--film', film, '--quality', 'quick')).exports
    expect(made.files.map((f: string) => basename(f)).sort()).toEqual(
      ['square', 'tall', 'wide'].map((f) => `${film.replace('-window', '')}-${f}.mp4`),
    )
    const [checked] = await run('check', `Film ${film}`, 'cinematics', '--film', film)
    for (const file of made.files) {
      const input = new Input({ source: new BufferSource(await readFile(file)), formats: [MP4] })
      const track = (await input.getPrimaryVideoTrack())!
      expect(await track.getCodec()).toBe('avc')
      expect((await track.computePacketStats()).packetCount).toBe(Math.round(checked.seconds * 30))
    }
    // All of the logo is seen at the end.
    const last = await run(
      ...['export', `Film ${film}`, 'cinematics', '--film', film, '--quality', 'quick', '--format', 'wide'],
      ...['--still', String(checked.seconds - 0.2)],
    )
    expect(downThrough(last.exports[0].files[0], LOGO)).toEqual(colours)
  })

test('an agent hears what is missing, changes words by the names it reads, and is told when it errs', async () => {
  await run('create', 'Told', '--type', 'android')
  await run('add', 'Told', 'fixtures/samples/loam/phone-1-today.png', 'fixtures/samples/loam/phone-2-plants.png')
  const film = async () => (await run('check', 'Told', 'cinematics', '--film', 'story'))[0]
  const bare = await film()
  expect(bare.logo).toBeNull()
  expect(JSON.stringify(bare.notes)).toContain('phone-1-today.png')
  await run(
    'set',
    'Told',
    '{"cinematics":{"film":"story","words":{"title.one":"Water on time"},"screens":{"phone.2":null}}}',
  )
  const told = await film()
  expect(told.words['title.one']).toBe('Water on time')
  expect(told.words).not.toHaveProperty('title.two')
  expect(told.seconds).toBeLessThan(bare.seconds)
  const refused = await run('set', 'Told', '{"cinematics":{"film":"story","words":{"title.first":"x"}}}').catch(
    (e: { stdout: string }) => e.stdout,
  )
  expect(refused).toMatch(/title\.first.*title\.one/)
  const list = (await run('list', 'films')) as { id: string; kind: string }[]
  expect(list.filter((f) => f.kind.startsWith('promo film')).map((f) => f.id)).toEqual([
    'story',
    'story-laptop',
    'poster',
    'poster-window',
    'fold-story',
    'fold-story-open',
    'fold-poster',
    'fold-poster-open',
  ])
})

test('a promo film of one’s own is measured too: words over a device are named', async () => {
  await run('create', 'Own', '--type', 'android')
  await run('add', 'Own', 'fixtures/samples/loam/phone-1-today.png')
  await run('set', 'Own', '{"captures":{"phone-1-today.png":{"headline":"Water on time"}}}')
  const story = JSON.parse(readFileSync('packages/films/stories/story.json', 'utf8'))
  const mine = { ...story, id: 'my-story', name: 'Mine' }
  const save = async (film: object) => {
    writeFileSync(join(work, 'mine.json'), JSON.stringify(film))
    expect((await run('template', 'save', join(work, 'mine.json'))).saved).toBe('my-story')
  }
  const faults = async (command: string) => {
    const made = await run(command, 'Own', 'cinematics', '--film', 'my-story', '--format', 'wide')
    return ((command === 'check' ? made[0] : made).faults as string[]).join()
  }
  await save({
    ...mine,
    shots: mine.shots.map((s: { id: string; words: object }) =>
      s.id === 'one' ? { ...s, words: { ...s.words, at: { x: 0.5, y: 0.3, w: 0.4, h: 0.4 } } } : s,
    ),
  })
  expect(await faults('check')).toMatch(/one.*phone|phone.*one/)
  expect(await faults('preview')).toMatch(/one.*phone|phone.*one/)
  await save(mine)
  expect(await faults('check')).toBe('')
})

async function start(page: Page, name: string, files: string[]) {
  await page.goto('/#/new')
  await page.getByLabel('Product name').fill(name)
  await page.getByLabel('One-line description').fill('Maps that work anywhere')
  await page.getByLabel('Android app').check()
  await page.getByRole('button', { name: 'Create and add assets' }).click()
  await page.getByLabel('Drop everything here').setInputFiles(files)
  await expect(page.getByTestId('asset')).toHaveCount(files.length)
}
const section = (page: Page) =>
  page.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name: 'cinematics', exact: true })
async function toFilms(page: Page) {
  await page.getByRole('link', { name: 'Show my kits' }).click()
  await page.getByRole('link', { name: 'Open Play Store kit' }).click()
  await section(page).click()
}

test('the words of a promo film are its own, and come back with undo and after a reload', async ({ page }) => {
  await start(page, 'Told here', ['fixtures/logo.png', 'fixtures/phone-1.png', 'fixtures/phone-2.png'])
  await page.getByLabel('Headline').first().fill('From the project')
  await toFilms(page)
  const promo = page.getByRole('region', { name: 'Promo films', exact: true })
  await expect(promo.getByRole('button', { name: /^Story, laptop/ })).toContainText('for “Dell XPS Style”')
  await promo.getByRole('button', { name: /^Story, phone/ }).click()

  const words = page.getByRole('region', { name: 'Words' })
  const opening = words.getByLabel('Title, Opening')
  const first = words.getByLabel('Title, phone-1.png')
  await expect(opening).toHaveValue('Maps that work anywhere')
  await expect(first).toHaveValue('From the project')
  await expect(words.getByLabel('Title, End')).toHaveValue('Told here')
  // Writing shows the scene that is written for.
  await first.click()
  const time = page.getByRole('slider', { name: 'Time' })
  await expect.poll(async () => Number(await time.inputValue())).toBeGreaterThan(30)
  await first.fill('For this film alone')
  await words.getByRole('combobox', { name: 'Font' }).selectOption('nunito')
  await expect(page.getByRole('status').filter({ hasText: /^Saved$/ })).toBeVisible()

  // Another film still says what the project says.
  await promo.getByRole('button', { name: /^Poster, phone/ }).click()
  await expect(first).toHaveValue('From the project')
  // It stands in plain colours, so there is no light to choose.
  await expect(page.getByRole('combobox', { name: 'Light' })).toHaveCount(0)
  await promo.getByRole('button', { name: /^Story, phone/ }).click()
  await expect(page.getByRole('combobox', { name: 'Light' })).toHaveValue('dark')
  await expect(first).toHaveValue('For this film alone')

  // A capture that is left out takes its scene with it.
  const screens = page.getByRole('region', { name: 'Screens' })
  await screens.getByRole('button', { name: 'Leave out' }).last().click()
  await expect(words.getByLabel('Title, phone-2.png')).toHaveCount(0)
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(words.getByLabel('Title, phone-2.png')).toHaveCount(1)

  await expect(page.getByRole('status').filter({ hasText: /^Saved$/ })).toBeVisible()
  await page.reload()
  await section(page).click()
  await expect(first).toHaveValue('For this film alone')
  await expect(words.getByRole('combobox', { name: 'Font' })).toHaveValue('nunito')
  await words.getByRole('button', { name: 'Automatic' }).click()
  await expect(first).toHaveValue('From the project')

  // The project’s own words were never touched.
  const saved = JSON.parse(readFileSync('test-results-app/home/Told here/project.json', 'utf8'))
  expect(JSON.stringify(saved.assets)).toContain('From the project')
  expect(JSON.stringify(saved.assets)).not.toContain('For this film alone')
  expect(existsSync('test-results-app/home/Told here/exports')).toBe(false)
})

test('films without words have no place for them, and are as they were', async ({ page }) => {
  await start(page, 'Quiet', ['fixtures/phone-1.png'])
  await toFilms(page)
  await page
    .getByRole('region', { name: 'Cinematics', exact: true })
    .getByRole('button', { name: /^Turntable/ })
    .click()
  await expect(page.getByRole('region', { name: 'Screens' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Words' })).toHaveCount(0)
})
