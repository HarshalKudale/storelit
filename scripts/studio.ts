// Draws the studio scenes with the sample products into out/studio/, to judge by eye.
// Run: STORELIT_BROWSER=/usr/bin/brave node scripts/studio.ts [scene ...] [--file=my.json,other.json] [--format=wide,square,tall] [--width=1920] [--samples=64] [--captures=dark|bright|ios] [--quick] [--device=iphone-duo-open] [--fold=120,90] [--port=4198]
// Traced light needs the graphics card; --quick draws the way the editor does while something moves.
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from '@playwright/test'
import { createServer } from 'vite'
import { type DeviceId, deviceBy, foldingOf, shapeOf, sideAt } from '../packages/schema/src/devices.ts'
import { readSample } from './samples/read.ts'

const args = process.argv.slice(2)
const option = (name: string, other: string) => args.find((a) => a.startsWith(`--${name}=`))?.split('=')[1] ?? other
const wanted = args.filter((a) => !a.startsWith('--'))
const quick = args.includes('--quick')
const port = Number(option('port', '4198'))

const shots = (id: string, kind: string, order: number[]) => {
  const files = readSample(id, { folding: true }).files.filter((f) => f.asset.name.startsWith(kind))
  return order.map((n) => `/${files[n - 1]!.path}`)
}
const SETS: Record<string, Record<string, string[]>> = {
  dark: {
    phone: shots('halfpace', 'phone', [2, 1, 5]),
    tablet: shots('halfpace', 'tablet', [1, 2]),
    desktop: shots('penmark', 'desktop', [7, 2, 5]),
  },
  bright: {
    phone: shots('loam', 'phone', [1, 2, 3]),
    tablet: shots('halfpace', 'tablet', [8, 4]),
    desktop: shots('penmark', 'desktop', [2, 1, 6]),
  },
}
const captures = option('captures', 'dark')
const kinds = SETS[captures === 'ios' ? 'dark' : captures]!
const APPLE: Record<string, string> = {
  'android-round': 'iphone-pro',
  'android-square': 'iphone-pro',
  'android-tablet': 'ipad',
  laptop: 'macbook-pro',
  'laptop-dark': 'macbook-pro',
  'android-fold': 'iphone-duo',
  'android-fold-open': 'iphone-duo-open',
}

interface Scene {
  id: string
  devices: { device: string; also?: string[]; slot: string }[]
}
const files = option('file', '')
const scenes: Scene[] = (
  files
    ? files.split(',')
    : readdirSync('packages/films/studio')
        .filter((f) => f.endsWith('.json') && (!wanted.length || wanted.includes(f.replace('.json', ''))))
        .map((f) => `packages/films/studio/${f}`)
).map((f) => JSON.parse(readFileSync(f, 'utf8')))
/** The two foldables have screens of their own shapes, so each has captures of its own. */
const chosen = option('device', '')
const duo = captures === 'ios' || chosen.startsWith('iphone-duo')
for (const kind of ['cover', 'inner']) kinds[kind] = shots(duo ? 'halfpace' : 'loam', kind, duo ? [2, 1, 3] : [1, 2, 3])
// A tablet in a phone's place shows what a tablet shows.
if (/tablet|ipad/.test(chosen)) kinds.phone = [...kinds.tablet!, kinds.tablet![0]!]
/** That device in every place for it. */
for (const s of scenes)
  for (const d of s.devices) {
    const alike = !!chosen && shapeOf(chosen as DeviceId) === shapeOf(d.device as DeviceId)
    if (alike) d.device = chosen
    else if (d.also?.includes(chosen)) Object.assign(d, { device: chosen, also: [d.device] })
  }
if (captures === 'ios') for (const s of scenes) for (const d of s.devices) d.device = APPLE[d.device] ?? d.device
/** Every foldable in it open that far, with the screen on that is on there. */
const opened = (scene: Scene, fold: string): Scene =>
  fold
    ? {
        ...scene,
        devices: scene.devices.map((d) => {
          if (!foldingOf(d.device as DeviceId)) return d
          const side = sideAt(Number(fold))
          const device = deviceBy(d.device as DeviceId, side)
          return { ...d, device, slot: `${side}.${d.slot.split('.')[1]}`, fold: Number(fold) }
        }),
      }
    : scene
const folds = option('fold', '').split(',')

const vite = await createServer({
  configFile: false,
  root: '.',
  logLevel: 'error',
  server: { host: '127.0.0.1', port, strictPort: true, hmr: false, watch: null },
  // Afresh each time: with an old cache, a package new to it is loaded a second time, and pictures come out blank.
  optimizeDeps: { entries: ['scripts/films/index.html'], force: true },
})
await vite.listen()
// Started as the app starts its own: Playwright's usual switches can keep the graphics card from being offered.
const profile = mkdtempSync(join(tmpdir(), 'storelit-studio-'))
const own = spawn(
  process.env.STORELIT_BROWSER ?? chromium.executablePath(),
  [
    '--headless=new',
    '--no-first-run',
    // Or it waits for the desktop's keyring, which is locked after a restart.
    '--password-store=basic',
    '--disable-extensions',
    '--disable-background-networking',
    '--force-color-profile=srgb',
    '--ignore-gpu-blocklist',
    '--enable-unsafe-webgpu',
    '--enable-features=Vulkan,WebGPU',
    '--use-angle=vulkan',
    '--remote-debugging-port=0',
    `--user-data-dir=${profile}`,
    'about:blank',
  ],
  { stdio: 'ignore' },
)
let address = ''
for (let n = 0; n < 100 && !address; n++) {
  await new Promise((r) => setTimeout(r, 100))
  const file = join(profile, 'DevToolsActivePort')
  if (existsSync(file)) address = `http://127.0.0.1:${readFileSync(file, 'utf8').split('\n')[0]}`
}
const browser = await chromium.connectOverCDP(address)
try {
  const page = await browser.contexts()[0]!.newPage()
  page.on('pageerror', (e) => console.error(e))
  page.on('console', (m) => m.type() === 'error' && console.error(m.text()))
  await page.goto(`http://127.0.0.1:${port}/scripts/films/index.html?light=${quick ? '' : 'traced'}`)
  await page.waitForFunction(() => 'list' in window, undefined, { timeout: 15000 })
  mkdirSync('out/studio', { recursive: true })
  const SHAPES: Record<string, number> = { wide: 9 / 16, square: 1, tall: 5 / 4 }
  for (const [made, fold] of scenes.flatMap((s) => folds.map((f) => [s, f] as const)))
    for (const format of option('format', 'wide').split(',')) {
      const scene = opened(made, fold)
      const width = Math.round(Number(option('width', '1920')) / (format === 'wide' ? 1 : 1.6))
      const height = Math.round(width * SHAPES[format]!)
      const slots = Object.fromEntries(
        scene.devices.map(({ slot }) => {
          const [kind, n] = slot.split('.') as [string, string]
          return [slot, kinds[kind]![(Number(n) - 1) % kinds[kind]!.length]!]
        }),
      )
      const { data, ms } = await page.evaluate(
        ([a, b, c, d, e]) =>
          (window as unknown as { still(...a: unknown[]): Promise<{ data: string; ms: number }> }).still(a, b, c, d, e),
        [scene, slots, width, height, Number(option('samples', '64'))] as const,
      )
      const name = `out/studio/${scene.id}-${format}${captures === 'dark' ? '' : `-${captures}`}${chosen && `-${chosen}`}${fold && `-${fold}`}${quick ? '-quick' : ''}.png`
      writeFileSync(name, Buffer.from(data, 'base64'))
      console.log(`${name} ${width}×${height} ${(ms / 1000).toFixed(1)} s`)
    }
} finally {
  const gone = new Promise((r) => own.once('exit', r))
  own.kill()
  await gone
  await vite.close()
  rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })
}
