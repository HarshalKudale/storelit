// Draws the films with the sample products into out/films/, to judge by eye.
// Run: node scripts/films.ts [film ...] [--format=wide,tall] [--every=0.4] [--width=320] [--across=5] [--make [--check]] [--look=dark] [--steady] [--stills] [--traced [--samples=32]] [--apple] [--device=imac] [--fold=120] [--capture=out/odd.png] [--port=4197]
// --make also writes the MP4 files, --check compares them with their frames drawn again, --look lights them another way, --steady checks that frames do not depend on each other, --stills uses screenshots
// in place of recordings, --traced follows real light and needs the graphics card. STORELIT_BROWSER=/usr/bin/brave draws with the graphics card.
// --apple shows Apple-style devices, --device that one in every place for such a device, and --capture puts one picture on every screen, to see what a wrong shape does.
import { mkdirSync, writeFileSync } from 'node:fs'
import { chromium } from '@playwright/test'
import { createServer } from 'vite'
import { readSample } from './samples/read.ts'

const args = process.argv.slice(2)
const option = (name: string, other: string) => args.find((a) => a.startsWith(`--${name}=`))?.split('=')[1] ?? other
const wanted = args.filter((a) => !a.startsWith('--'))
const has = (name: string) => args.includes(`--${name}`)
const port = Number(option('port', '4197'))

const shots = (id: string, kind: string) =>
  readSample(id, { folding: true })
    .files.filter((f) => f.asset.name.startsWith(kind))
    .map((f) => `/${f.path}`)
const kinds: Record<string, string[]> = {
  phone: shots('loam', 'phone'),
  tablet: shots('halfpace', 'tablet'),
  desktop: shots('penmark', 'desktop'),
}
/** The two foldables have screens of their own shapes, so each has captures of its own. */
const duo = has('apple') || option('device', '').startsWith('iphone-duo')
for (const kind of ['cover', 'inner']) kinds[kind] = shots(duo ? 'halfpace' : 'loam', kind)
if (!has('stills'))
  for (const kind of ['phone', 'tablet', 'desktop']) kinds[kind]![0] = `/fixtures/recordings/${kind}.mp4`
// A tablet in a phone's place shows what a tablet shows.
if (/tablet|ipad/.test(option('device', ''))) kinds.phone = kinds.tablet!
const capture = option('capture', '')
if (capture) for (const kind of Object.keys(kinds)) kinds[kind] = Array(9).fill(`/${capture}`)

const vite = await createServer({
  configFile: false,
  root: '.',
  logLevel: 'error',
  server: { host: '127.0.0.1', port, strictPort: true, hmr: false, watch: null },
  // Afresh each time: with an old cache, a package new to it is loaded a second time, and pictures come out blank.
  optimizeDeps: { entries: ['scripts/films/index.html'], force: true },
})
await vite.listen()
const own = process.env.STORELIT_BROWSER
const browser = await chromium.launch({
  executablePath: own,
  args: own
    ? has('traced')
      ? ['--enable-unsafe-webgpu', '--enable-features=Vulkan,WebGPU', '--use-angle=vulkan', '--ignore-gpu-blocklist']
      : ['--use-angle=vulkan', '--ignore-gpu-blocklist', '--enable-features=Vulkan']
    : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
})
interface Page {
  list: { id: string; seconds: number; slots: string[] }[]
  strip(...a: unknown[]): Promise<void>
  make(...a: unknown[]): Promise<{ data: string; ms: number }>
  check(...a: unknown[]): Promise<object>
  steady(...a: unknown[]): Promise<{ values: number; again: string[]; alone: string[] }>
}
async function openPage() {
  const page = await browser.newPage({ viewport: { width: 2000, height: 1200 } })
  page.on('pageerror', (e) => console.error(e))
  page.on('console', (m) => m.type() === 'error' && console.error(m.text()))
  await page.goto(
    `http://127.0.0.1:${port}/scripts/films/index.html?look=${option('look', '')}&light=${has('traced') ? 'traced' : ''}&samples=${option('samples', '')}&apple=${has('apple') ? 1 : ''}&device=${option('device', '')}&fold=${option('fold', '')}`,
  )
  await page.waitForFunction(() => 'list' in window, undefined, { timeout: 15000 })
  return page
}
mkdirSync('out/films', { recursive: true })
const first = await openPage()
const list = await first.evaluate(() => (window as unknown as Page).list)
const queue = list
  .filter((f) => !wanted.length || wanted.includes(f.id))
  .flatMap((f) =>
    option('format', 'wide,square,tall')
      .split(',')
      .map((format) => ({ ...f, format })),
  )
const pages = [
  first,
  ...(await Promise.all(Array.from({ length: Math.min(has('traced') ? 1 : 3, queue.length) - 1 }, openPage))),
]
await Promise.all(
  pages.map(async (page) => {
    for (let next = queue.shift(); next; next = queue.shift()) {
      const { id, format } = next
      const slots = Object.fromEntries(
        next.slots.map((s) => {
          const [kind, n] = s.split('.') as [string, string]
          return [s, kinds[kind]![(Number(n) - 1) % kinds[kind]!.length]!]
        }),
      )
      const tall = format === 'tall'
      const width = Number(option('width', tall ? '200' : '320'))
      const across = Number(option('across', tall ? '8' : '5'))
      await page.evaluate(([a, b, c, d, e, f]) => (window as unknown as Page).strip(a, b, c, d, e, f), [
        id,
        slots,
        format,
        Number(option('every', '0.4')),
        width,
        across,
      ] as const)
      await page.locator('#strip').screenshot({ path: `out/films/${id}-${format}.png` })
      if (has('steady') && format === 'wide')
        console.log(id, await page.evaluate(([a, b]) => (window as unknown as Page).steady(a, b), [id, slots] as const))
      if (has('make')) {
        const { data, ms } = await page.evaluate(([a, b, c]) => (window as unknown as Page).make(a, b, c), [
          id,
          slots,
          format,
        ] as const)
        writeFileSync(`out/films/${id}-${format}.mp4`, Buffer.from(data, 'base64'))
        console.log(`${id}-${format}.mp4: ${next.seconds} s of film in ${(ms / 1000).toFixed(1)} s`)
        if (has('check'))
          console.log(
            await page.evaluate(([a, b, c]) => (window as unknown as Page).check(a, b, c), [
              id,
              slots,
              format,
            ] as const),
          )
      }
    }
  }),
)
await browser.close()
await vite.close()
