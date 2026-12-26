import { execFile, spawn } from 'node:child_process'
import { existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, join, resolve } from 'node:path'
import { chromium, expect, test } from '@playwright/test'
import { decodePng } from '../../packages/export/src/png'

const app = resolve('test-results-app')
const work = mkdtempSync(join(tmpdir(), 'ak-test-'))
const env = {
  ...process.env,
  STORELIT_HOME: join(work, 'home'),
  STORELIT_WEB: `${app}/web`,
  STORELIT_BROWSER: chromium.executablePath(),
  // Where the hidden browser's profile goes, to see that it is taken away again.
  TMPDIR: work,
  DISPLAY: '',
  WAYLAND_DISPLAY: '',
}
const main = `${app}/server/main.js`
/** Runs a command and gives what it printed. */
const storelit = (args: string[], more: Record<string, string> = {}) =>
  new Promise<{ code: number; out: string; err: string }>((done) => {
    const child = execFile('node', [main, ...args], { env: { ...env, ...more } }, (_, out, err) =>
      done({ code: child.exitCode ?? -1, out, err }),
    )
  })
const json = async (...args: string[]) => {
  const { code, out, err } = await storelit([...args, '--json'])
  expect(code, out + err).toBe(0)
  return JSON.parse(out)
}
/** Rows of a dark screen's upper left corner, on a light ground, that begin with a pixel in between. */
function smoothRows(png: Uint8Array) {
  const { data, width, height } = decodePng(png)
  const green = (x: number, y: number) => data[(y * width + x) * 4 + 1]!
  const start = (y: number) => {
    let x = 0
    while (x < width && green(x, y) >= 140) x++
    return x
  }
  const side = start(height >> 1)
  let rows = 0
  // Up along the side until the corner ends; what is above it are words.
  for (let y = height >> 1; y > 0; y--) {
    const x = start(y)
    if (x > side + width * 0.1) break
    if (x > side && green(x, y) > 50) rows++
  }
  return rows
}
const profiles = () => readdirSync(work).filter((n) => n.startsWith('storelit-'))

test('it says its version and saves the whole guide for agents', async () => {
  const { version } = JSON.parse(readFileSync('package.json', 'utf8'))
  expect((await storelit(['--version'])).out.trim()).toBe(version)
  await json('skill', '--to', join(work, 'skills'))
  const files = readdirSync('skills/storelit').sort()
  expect(readdirSync(join(work, 'skills/storelit')).sort()).toEqual(files)
  for (const name of files)
    expect(readFileSync(join(work, 'skills/storelit', name), 'utf8')).toBe(
      readFileSync(`skills/storelit/${name}`, 'utf8'),
    )
})

test('the command line makes a project, changes it and exports, with no window', async () => {
  const made = await json('create', 'Loam', '--type', 'android', '--tagline', 'Know your soil')
  const { added, project } = await json('add', 'Loam', 'fixtures/samples/loam')
  expect(added).toHaveLength(9)
  expect(project.logo).toBe('logo.png')
  expect(project.brand.primary).not.toBe('#3b4a5a')

  const change = join(work, 'change.json')
  writeFileSync(
    change,
    JSON.stringify({ kits: { 'product-hunt': { template: 'orbit', words: { 'head.1': 'Grow' } } } }),
  )
  await json('set', 'Loam', change)
  const [checked] = await json('check', made.folder, 'product-hunt')
  expect(checked.template).toBe('orbit')
  expect(checked.pictures[0].pictures[0].words['head.1']).toBe('Grow')

  const { files } = await json('preview', 'Loam', 'product-hunt')
  expect(readFileSync(files[0]).readUInt32BE(16)).toBeGreaterThan(1000)

  const { ok, exports } = await json('export', 'Loam', 'product-hunt', 'mockups')
  expect(ok).toBe(true)
  expect(exports.map((e: { kit: string }) => e.kit)).toEqual(['product-hunt', 'mockups'])
  const [first] = exports[0].files
  expect([16, 20].map((at) => readFileSync(first).readUInt32BE(at))).toEqual([1270, 760])

  const still = await json('export', 'Loam', 'cinematics', '--film', 'turntable', '--quality', 'quick', '--still', '1')
  expect(still.exports[0].light).toBe('quick')
  expect(existsSync(still.exports[0].files[0])).toBe(true)
  expect(profiles()).toEqual([])
})

test('one mockup on two devices keeps two sets of changes and writes two files', async () => {
  await json('create', 'Pair', '--type', 'android')
  await json('add', 'Pair', 'fixtures/samples/loam/phone-1-today.png', '--device', 'samsung-ultra')
  await json('add', 'Pair', 'fixtures/samples/loam/phone-2-plants.png', '--device', 'google-pixel')
  const [ultra, pixel] = ['mockups/samsung-ultra/solo', 'mockups/google-pixel/solo'] as const
  await json('set', 'Pair', ultra, '{ "theme": { "ground": "#aa2211" } }')
  await json('set', 'Pair', pixel, '{ "theme": { "ground": "#1122aa" } }')
  const { exports } = await json('export', 'Pair', ultra, pixel)
  const corner = (file: string) => [...decodePng(readFileSync(file)).data.slice(0, 3)]
  const files: string[][] = exports.map((e: { files: string[] }) => e.files)
  expect(files.map(([first]) => first!.split('exports/')[1])).toEqual([
    'mockups/samsung-ultra/solo-wide.png',
    'mockups/google-pixel/solo-wide.png',
  ])
  expect(files.map(([first]) => corner(first!))).toEqual([
    [0xaa, 0x22, 0x11],
    [0x11, 0x22, 0xaa],
  ])
  // Room to move is measured by what draws the picture.
  const { devices } = await json('show', 'Pair', 'mockups/google-pixel/leaf-shade')
  expect(devices.phone.right.least).toBeLessThan(0)
  expect(devices.phone).toMatchObject({ is: 'google-pixel', screen: 'phone-2-plants.png' })
})

test('an agent gives one scene of a film a capture of its own, and reads what every scene shows', async () => {
  await json('create', 'Scenes', '--type', 'android')
  await json(
    'add',
    'Scenes',
    'fixtures/samples/loam/phone-1-today.png',
    'fixtures/samples/loam/phone-2-plants.png',
    '--device',
    'samsung-ultra',
  )
  const hero = 'cinematics/samsung-ultra/hero'
  await json('set', 'Scenes', hero, '{"screens":{"close.phone":"phone-2-plants.png"}}')
  const { out } = await storelit(['show', 'Scenes', hero])
  expect(out).toContain('    turn (0 to 3.2 s): phone phone-1-today.png\n')
  expect(out).toMatch(/ {4}close \(3\.2 to [\d.]+ s\): phone phone-2-plants\.png for this scene alone\n/)
  const wrong = await storelit(['set', 'Scenes', hero, '{"screens":{"end.phone":null}}'])
  expect(wrong.code).not.toBe(0)
  expect(wrong.err).toContain('close.phone')
})

test('an agent moves devices and the camera of a film, as far as there is room', async () => {
  await json('create', 'Moves', '--type', 'android')
  await json('add', 'Moves', 'fixtures/samples/loam/phone-1-today.png', '--device', 'samsung-ultra')
  const hero = 'cinematics/samsung-ultra/hero'
  const keysOf = async (address: string) => (await json('show', 'Moves', address)).keys
  const usual = await keysOf(hero)
  const change = {
    'close.start': { camera: { orbit: -25 } },
    'close.end': { phone: { turn: 20, at: 1 }, camera: { ease: 'settle' } },
  }
  const { now } = await json('set', 'Moves', hero, JSON.stringify({ keys: change }))
  expect(now.held).toBeUndefined()
  expect(now.keys['close.start'].camera.orbit).toBe(-25)
  expect(now.keys['close.end']).toMatchObject({ phone: { turn: 20, at: 1 }, camera: { ease: 'settle' } })
  const { limits } = await json('show', 'Moves', hero, '--scene', 'close')
  expect(limits['close.end'].camera.zoom).toEqual([10, 800])
  await json('set', 'Moves', hero, '{"keys":null}')
  expect(await keysOf(hero)).toEqual(usual)

  // In Glide the phone leans on a stone.
  const glide = 'cinematics/samsung-ultra/glide'
  const { out } = await storelit(['set', 'Moves', glide, '{"keys":{"glide":{"phone":{"turn":40}}}}'])
  expect(out).toMatch(/"phone" in glide and settle goes \d+% of the way that was asked for, as "\S+" is in its way\./)
  const stands = (await keysOf(glide)).glide.phone.turn
  expect(stands).toBeGreaterThan(0)
  expect(stands).toBeLessThan(40)
  const [checked] = await json('check', 'Moves', glide)
  expect(checked.faults.join()).toContain('is in its way')

  const wrong = await storelit(['set', 'Moves', glide, '{"keys":{"glide":{"phone":{"up":5}}}}'])
  expect(wrong.err).toContain('It stands on something there')
})

test('an agent writes a film with camera moves of its own', async () => {
  await json('create', 'Agent', '--type', 'android')
  await json('add', 'Agent', 'fixtures/samples/loam/phone-1-today.png')
  const shown = JSON.parse((await storelit(['template', 'show', 'cinematics', 'hero'])).out)
  const [shot] = shown.shots
  const mine = {
    ...shown,
    id: 'my-push',
    name: 'Push in',
    shots: [{ ...shot, seconds: 2, slots: {}, moves: {}, hide: [] }],
  }
  const file = join(work, 'film.json')
  writeFileSync(file, JSON.stringify(mine))
  expect(await json('template', 'save', file)).toEqual({ saved: 'my-push', kit: 'cinematics' })
  const listed = (await json('list', 'films')).find((f: { id: string }) => f.id === 'my-push')
  expect(listed).toMatchObject({ name: 'Push in', seconds: 2 })
  await json('set', 'Agent', '{"cinematics":{"film":"my-push","look":"dark"}}')
  const [checked] = await json('check', 'Agent', 'cinematics')
  expect(checked).toMatchObject({ id: 'my-push', look: 'dark', problem: null })
  const still = await json('export', 'Agent', 'cinematics', '--quality', 'quick', '--still', '1')
  expect(still.exports[0].files[0]).toMatch(/my-push-wide-030\.png$/)
  expect(existsSync(still.exports[0].files[0])).toBe(true)

  writeFileSync(file, JSON.stringify({ ...mine, shots: [{ ...shot, from: { ...shot.from, on: 'nobody' } }] }))
  const wrong = await storelit(['template', 'save', file])
  expect(wrong.code).toBe(1)
  expect(wrong.err).toContain('There is no device "nobody"')
})

test('an agent makes a realistic mockup of its own, and hears what is wrong with it', async () => {
  await json('create', 'Scenic', '--type', 'android')
  await json('add', 'Scenic', 'fixtures/samples/loam/phone-1-today.png')
  const shown = JSON.parse((await storelit(['template', 'show', 'mockups', 'night-edge'])).out)
  const mine = { ...shown, id: 'my-dusk', name: 'Dusk' }
  const file = join(work, 'scene.json')
  const save = (scene: object) => {
    writeFileSync(file, JSON.stringify(scene))
    return json('template', 'save', file)
  }
  const [device] = shown.devices
  // Turned round and in the air.
  const wrong = { ...device, place: { ...device.place, yaw: 180, y: 1 } }
  expect(await save({ ...mine, devices: [wrong] })).toEqual({ saved: 'my-dusk', kit: 'mockups' })
  await json('set', 'Scenic', '{"kits":{"mockups":{"template":"my-dusk","look":"dark","formats":["square"]}}}')
  const [first] = await json('check', 'Scenic', 'mockups')
  expect(first).toMatchObject({
    kit: 'mockups',
    id: 'my-dusk',
    look: 'dark',
    files: ['my-dusk-square.png (2880×2880)'],
  })
  expect(first.faults.join()).toMatch(/shows its back.*hangs 1\.00 above/)

  await save(mine)
  const preview = await json('preview', 'Scenic', 'mockups')
  expect(preview.faults).toEqual([])
  const heightOf = (path: string) => readFileSync(path).readUInt32BE(20)
  const usual = heightOf(preview.files[0])
  const { files } = await json('preview', 'Scenic', 'mockups', '--picture', 'square')
  expect(heightOf(files[0])).toBeGreaterThan(usual)
  expect((await storelit(['preview', 'Scenic', 'mockups', '--picture', 'wide'])).err).toContain('square')
  const { exports } = await json('export', 'Scenic', 'mockups', '--quality', 'quick')
  expect(exports[0]).toMatchObject({ kit: 'mockups', light: 'quick' })
  const png = readFileSync(exports[0].files[0])
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([2880, 2880])
  // Colour type 2: no alpha.
  expect(png[25]).toBe(2)
  // Something is on it: neither black all over nor one plain colour.
  const { data } = decodePng(png)
  const reds = new Set<number>()
  for (let i = 0; i < data.length; i += 4 * 997) reds.add(data[i]!)
  expect(reds.size).toBeGreaterThan(20)

  // A simple one for one run, in one size, beside the other. The project keeps its choice.
  const simple = await json('export', 'Scenic', 'mockups', '--template', 'solo', '--format', 'square')
  expect(simple.exports[0].files.map((f: string) => basename(f))).toEqual(['solo-square.png'])
  expect(readdirSync(dirname(simple.exports[0].files[0])).sort()).toEqual(['my-dusk-square.png', 'solo-square.png'])
  expect((await json('check', 'Scenic', 'mockups'))[0].id).toBe('my-dusk')
  const wrongId = await storelit(['preview', 'Scenic', 'mockups', '--template', 'nothing'])
  expect(wrongId.err).toMatch(/no mockup "nothing".*plinth.*solo/)
  expect((await storelit(['check', 'Scenic', 'studio'])).err).toContain('There is no kit "studio"')

  // On one list with ours of both kinds, and none among films.
  const listed: { id: string; kind: string }[] = await json('list', 'templates', 'mockups')
  expect(listed.map((m) => m.id)).toEqual(expect.arrayContaining(['my-dusk', 'plinth', 'solo']))
  expect(listed.filter((m) => m.kind === 'realistic')).toHaveLength(19)
  expect((await json('list', 'films')).map((f: { id: string }) => f.id)).not.toContain('my-dusk')
})

test('an agent moves a device of a realistic mockup, and hears where what it stands on ends', async () => {
  await json('create', 'Shifted', '--type', 'android')
  await json('add', 'Shifted', 'fixtures/samples/loam/phone-1-today.png')
  const set = (devices: object) =>
    storelit(['set', 'Shifted', JSON.stringify({ kits: { mockups: { template: 'clay-trio', devices } } })])
  const check = async () => (await json('check', 'Shifted', 'mockups'))[0]
  expect((await set({ left: { moved: { right: 0.2, turn: -10 } } })).code).toBe(0)
  const little = await check()
  expect(little.moved).toEqual({ left: { right: 0.2, near: 0, turn: -10, lean: 0 } })
  expect(little.faults).toEqual([])
  await set({ left: { moved: { near: 5 } } })
  expect((await check()).faults.join()).toMatch(
    /"left" stays on "disc", so it was moved less far: "right" \d\.\d+, "near" 1\.\d+/,
  )
  const wrong = await set({ left: { moved: { up: 1 } } })
  expect(wrong.err).toMatch(/no "up" here.*right, near, turn, lean/)
  await set({ left: { moved: null } })
  expect((await check()).moved).toBeUndefined()
})

test('one size of a mockup is written as it is among all, with the note about Apple’s rules', async () => {
  await json('create', 'Sized', '--type', 'ios')
  await json('add', 'Sized', 'fixtures/samples/halfpace/phone-1-today.png')
  const solo = async (...options: string[]) => {
    const { exports } = await json('export', 'Sized', 'mockups', '--template', 'solo', ...options)
    const { files, issues } = exports[0]
    const square = files.find((f: string) => f.endsWith('solo-square.png'))
    return { count: files.length, square: readFileSync(square), notes: issues.map((i: { rule: string }) => i.rule) }
  }
  const all = await solo()
  const one = await solo('--format', 'square')
  expect([all.count, one.count]).toEqual([3, 1])
  expect(one.square.equals(all.square)).toBe(true)
  expect(one.notes).toEqual(['apple-style'])
  expect(one.notes).toEqual(all.notes)
})

test('screens have smooth round corners', async () => {
  await json('create', 'Smooth', '--type', 'ios')
  await json('add', 'Smooth', 'fixtures/samples/halfpace/phone-1-today.png')
  // It is one picture of a set, so the store's count is not met; the picture itself is what matters here.
  const { out } = await storelit(['export', 'Smooth', 'app-store', '--template', 'clean', '--json'])
  const [first] = JSON.parse(out).exports[0].files
  // 9 when smoothed, 2 when cut with a clip.
  expect(smoothRows(readFileSync(first))).toBeGreaterThan(5)
})

test('a card is cut off a capture with its own round corners, also where a ring lies round it', async () => {
  await json('create', 'Cut', '--type', 'ios')
  await json('add', 'Cut', 'fixtures/samples/halfpace')
  const plain = await json('cut', 'Cut', 'phone-1-today.png', '66,1492,1188,378')
  // The chosen week has an orange line round it. Written as Android's tool prints a place.
  const ringed = await json('cut', 'Cut', 'phone-4-plan.png', '[66,460][1254,862]')
  // A part without corners of its own stays square, though its colour goes on for a while from there.
  const square = await json('cut', 'Cut', 'phone-1-today.png', '160,1640,400,300', '--name', 'part')
  expect(square.made[0].round).toBe(0)
  const { files, folder } = await json('show', 'Cut')
  const own = files.filter((f: { kind: string }) => f.kind === 'art')
  expect(own.map((f: { name: string }) => f.name)).toEqual([
    'phone-1-today-piece-1.png',
    'phone-4-plan-piece-1.png',
    'part.png',
  ])
  expect(own[0].screen).toBeUndefined()
  for (const { made } of [plain, ringed]) {
    expect(made).toHaveLength(1)
    // Drawn with 24 on a screen with 3 pixels for each.
    expect(Math.abs(made[0].round - 72)).toBeLessThan(9)
  }
  const { assets } = JSON.parse(readFileSync(join(folder, 'project.json'), 'utf8'))
  const { file } = assets.find((f: { name: string }) => f.name === 'phone-4-plan-piece-1.png')
  const { data, width } = decodePng(readFileSync(join(folder, 'assets', file)))
  let seen = 0
  for (let y = 0; y < 70; y++)
    for (let x = 0; x < 70; x++) {
      const [r, , b, a] = data.subarray((y * width + x) * 4)
      if (a! < 255) continue
      seen++
      expect(r! - b!, `orange at ${x}, ${y}`).toBeLessThan(40)
    }
  expect(seen).toBeGreaterThan(2000)
  // A design of one's own is a template of every kit. Until it is chosen the first one is used, and that is said.
  const design = join(work, 'design.json')
  const theme = { ground: '#f3efe6', ink: '#1a1d21', accent: '#ff6a2b', alt: '#b9d36c', font: 'nunito' }
  writeFileSync(design, JSON.stringify({ id: 'my-run', name: 'Run', theme, tall: ['stand', 'lift'], wide: ['left'] }))
  expect((await storelit(['template', 'save', design])).out).toContain('"template":"my-run"')
  expect((await storelit(['check', 'Cut', 'app-store'])).out).toContain(
    'template dunes (the first one, as none was chosen)',
  )
  await json('set', 'Cut', '{"kits":{"app-store":{"template":"my-run"}}}')
  const [now] = await json('check', 'Cut', 'app-store')
  expect([now.template, now.unchosen]).toEqual(['my-run', undefined])
  // And a template shows it.
  const { out } = await storelit(['check', 'Cut', 'app-store', '--template', 'worktable'])
  expect(out).toContain('phone-4-plan-piece-1.png')
})

test('one frame is tried in the quality of the export, which the project can keep', async () => {
  await json('create', 'Fine', '--type', 'android')
  await json('add', 'Fine', 'fixtures/samples/loam/phone-1-today.png')
  const film = ['Fine', 'cinematics', '--film', 'hero', '--format', 'square']
  const small = ['--quality', 'quick', '--resolution', '720p', '--fps', '24']
  const tried = await json('preview', ...film, ...small, '--still', '1')
  expect(tried).toMatchObject({ size: '720×720', quality: 'custom', light: 'quick', fps: 24 })
  expect(tried.export).toEqual({
    files: ['hero-square-720p-24fps.mp4'],
    frames: expect.any(Number),
    seconds: expect.any(Number),
  })
  expect(tried.files[0]).toMatch(/exports.previews.hero-square-030-custom\.png$/)
  const png = readFileSync(tried.files[0])
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([720, 720])
  const [checked] = await json('check', ...film, '--quality', 'best')
  expect(checked.export).toBe('best: traced light, 128 samples, 30 fps')
  expect(checked.files[0]).toMatch(/^hero-square-4k\.mp4 \(2160×2160, \d+ frames\)$/)
  // Twice as many pixels are more than the screenshot has, which is said and stops nothing.
  expect(checked.problem).toBeNull()
  expect(checked.faults.join()).toMatch(
    /drawn [\d.]+ times as large here, so it looks soft.* or export in a lower resolution/,
  )
  expect((await json('check', ...film))[0].faults).toEqual([])
  // It is only a note, so a computer without a browser that can draw checks the rest as before.
  const without = await storelit(['check', ...film, '--quality', 'best', '--json'], { STORELIT_BROWSER: '/no/browser' })
  expect(JSON.parse(without.out)[0]).toEqual({ ...checked, faults: [] })
  expect(without.err).toContain('The size of its screenshots was not measured.')

  // Also for a mockup that is only named here, while the project shows a simple one.
  const named = await json('check', 'Fine', 'mockups', '--template', 'leaf-shade', '--quality', 'best')
  expect(named[0].export).toBe('best: traced light, 512 samples')

  // Kept for films and for mockups apart.
  const kept = {
    cinematics: { quality: 'high' },
    kits: { mockups: { template: 'night-edge', quality: 'best', samples: 300 } },
  }
  await json('set', 'Fine', JSON.stringify(kept))
  const [own, mockup] = await json('check', 'Fine', 'cinematics', 'mockups')
  expect(own.export).toBe('high: traced light, 128 samples, 30 fps')
  expect(mockup.export).toBe('custom: traced light, 300 samples')

  for (const [args, said] of [
    [['export', ...film, '--quality', 'ultra'], '"standard"'],
    [['export', ...film, '--samples', '9999'], '1024'],
    [['export', ...film, '--quality', 'quick', '--samples', '64'], 'no samples'],
    [['export', 'Fine', 'cinematics', '--film', 'poster', '--samples', '64'], 'plain colours'],
    [['export', 'Fine', 'play-store', '--samples', '64'], 'realistic mockups only'],
    [['export', 'Fine', 'mockups', '--template', 'solo', '--quality', 'best'], 'realistic mockups only'],
    [['export', 'Fine', 'mockups', '--fps', '60'], 'cinematics only'],
    [['preview', ...film, '--quality', 'best'], '--still'],
  ] as const) {
    const wrong = await storelit([...args])
    expect(wrong.code, args.join(' ')).toBe(1)
    expect(wrong.err).toContain(said)
  }
})

test('the command line says what is wrong and never lowers quality in silence', async () => {
  const wrong = await storelit(['export', 'Nobody', 'mockups'])
  expect(wrong.code).toBe(1)
  expect(wrong.err).toContain('There is no project "Nobody"')
  expect((await storelit(['list', 'kits', '--nope'])).code).toBe(1)
  const none = await storelit(['doctor'], { STORELIT_BROWSER: '/no/such/browser' })
  expect(none.err).toContain('/no/such/browser')

  // A browser that only writes down how it was started. It must never ask for the desktop's keyring: while that is locked,
  // as after a restart, a browser opens no page.
  const asked = join(work, 'asked.txt')
  const writes = join(work, 'writes.sh')
  writeFileSync(writes, `#!/bin/sh\nprintf '%s\\n' "$@" > '${asked}'\n`, { mode: 0o755 })
  expect((await storelit(['doctor'], { STORELIT_BROWSER: writes })).err).toContain('The hidden browser stopped')
  expect(readFileSync(asked, 'utf8').split('\n')).toEqual(
    expect.arrayContaining(['--password-store=basic', '--use-mock-keychain']),
  )

  await json('create', 'Dark', '--type', 'android')
  await json('add', 'Dark', 'fixtures/samples/loam/phone-1-today.png')
  const able = JSON.parse((await storelit(['doctor', '--json'])).out)
  if (!able.trace) {
    const film = await storelit(['export', 'Dark', 'cinematics', '--film', 'turntable'])
    expect(film.code).toBe(1)
    expect(film.err).toContain('--quality quick')
  }

  // Cut short, or with its terminal closed, it takes the browser and its profile with it.
  for (const [signal, code] of [
    ['SIGINT', 130],
    ['SIGHUP', 129],
  ] as const) {
    const child = spawn('node', [main, 'export', 'Dark', 'cinematics', '--film', 'turntable', '--quality', 'quick'], {
      env,
    })
    await new Promise<void>((go) => child.stderr.on('data', (d) => String(d).includes('Making') && go()))
    child.kill(signal)
    expect(await new Promise((done) => child.on('exit', done))).toBe(code)
    expect(profiles()).toEqual([])
  }
})
