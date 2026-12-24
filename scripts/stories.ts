// Draws the films that tell about a product, with the sample products, into out/stories/, to judge by eye.
// Run: node scripts/stories.ts [film ...] [--format=wide,tall] [--every=0.5] [--width=380] [--across=5] [--sample=loam] [--product=change.json] [--make] [--traced [--samples=32]] [--name=x] [--port=4196]
// --product changes the sample first, with what `storelit set` takes. --make also writes MP4 files. STORELIT_BROWSER=/usr/bin/brave draws with the graphics card.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { chromium } from '@playwright/test'
import { createServer } from 'vite'
import { readSample } from './samples/read.ts'

const args = process.argv.slice(2)
const option = (name: string, other: string) => args.find((a) => a.startsWith(`--${name}=`))?.split('=')[1] ?? other
const wanted = args.filter((a) => !a.startsWith('--'))
const has = (name: string) => args.includes(`--${name}`)
const port = Number(option('port', '4196'))
const vite = await createServer({
  configFile: false,
  root: '.',
  logLevel: 'error',
  server: { host: '127.0.0.1', port, strictPort: true, hmr: false, watch: null },
  optimizeDeps: { entries: ['scripts/films/stories.html'], force: true },
})
await vite.listen()
const own = process.env.STORELIT_BROWSER
const browser = await chromium.launch({
  executablePath: own,
  args: own
    ? has('traced')
      ? ['--enable-unsafe-webgpu', '--enable-features=Vulkan,WebGPU', '--use-angle=vulkan', '--ignore-gpu-blocklist']
      : ['--use-angle=gl-egl', '--ignore-gpu-blocklist']
    : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
})
interface Page {
  list: { id: string; kind: string }[]
  strip(...a: unknown[]): Promise<string>
  make(...a: unknown[]): Promise<{ data: string; ms: number }>
}
async function openPage() {
  const page = await browser.newPage({ viewport: { width: 2600, height: 1400 } })
  page.on('pageerror', (e) => console.error(e))
  page.on('console', (m) => m.type() === 'error' && console.error(m.text()))
  await page.goto(
    `http://127.0.0.1:${port}/scripts/films/stories.html?light=${has('traced') ? 'traced' : ''}&samples=${option('samples', '')}`,
  )
  await page.waitForFunction(() => 'list' in window, undefined, { timeout: 15000 })
  return page
}
mkdirSync('out/stories', { recursive: true })
const change = option('product', '')
const given: unknown = change ? JSON.parse(readFileSync(change, 'utf8')) : undefined
const first = await openPage()
const list = await first.evaluate(() => (window as unknown as Page).list)
const queue = list
  .filter((f) => !wanted.length || wanted.includes(f.id))
  .flatMap(({ id, kind }) =>
    option('sample', kind === 'desktop' ? 'penmark' : kind === 'phone' ? 'loam,halfpace' : 'halfpace')
      .split(',')
      .flatMap((sample) =>
        option('format', 'wide,square,tall')
          .split(',')
          .map((format) => ({ id, sample, format })),
      ),
  )
const pages = [
  first,
  ...(await Promise.all(Array.from({ length: Math.min(has('traced') ? 1 : 3, queue.length) - 1 }, openPage))),
]
await Promise.all(
  pages.map(async (page) => {
    for (let next = queue.shift(); next; next = queue.shift()) {
      const { id, sample, format } = next
      const { product, files } = readSample(sample, { folding: true })
      const { texts } = JSON.parse(readFileSync(`fixtures/samples/${sample}/sample.json`, 'utf8')) as {
        texts: { headline: string; subline: string }[]
      }
      // What a user would have written on the captures.
      for (const kind of ['phone', 'tablet', 'desktop', 'cover', 'inner'])
        product.assets
          .filter((a) => a.name.startsWith(kind))
          .forEach((a, i) => {
            Object.assign(a, texts[i % texts.length])
          })
      const paths = Object.fromEntries(files.map((f) => [f.asset.hash, `/${f.path}`]))
      const tall = format === 'tall'
      const name = `${option('name', '') && `${option('name', '')}-`}${id}-${sample}-${format}`
      const said = await page.evaluate(([a, b]) => (window as unknown as Page).strip(...a, b), [
        [id, product, paths, format, Number(option('every', '0.5')), Number(option('width', tall ? '230' : '380'))],
        [Number(option('across', tall ? '9' : '6')), given],
      ] as const)
      await page.locator('#strip').screenshot({ path: `out/stories/${name}.png` })
      console.log(name, said)
      if (has('make')) {
        const { data, ms } = await page.evaluate((a) => (window as unknown as Page).make(...a), [
          id,
          product,
          paths,
          format,
          given,
        ] as const)
        writeFileSync(`out/stories/${name}.mp4`, Buffer.from(data, 'base64'))
        console.log(`${name}.mp4 in ${(ms / 1000).toFixed(1)} s`)
      }
    }
  }),
)
await browser.close()
await vite.close()
