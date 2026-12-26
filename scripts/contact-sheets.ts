// Draws each template with the sample products into out/sheets/, to judge by eye, and lists what the checks found.
// Run: node scripts/contact-sheets.ts [kit/template ...] [--awkward] [--shape=short|tall] [--brand=<sample>] [--swap] [--font=<id>] [--size=220] [--only=phone,feature] [--bytes] [--long] [--sample=loam] [--bare] [--still] [--folding] [--few=1] [--port=4197]
// --folding adds the captures from folding phones, which bring the stores' pictures for them.
// --still draws nothing to look at: it measures that switching device frames off moves no screenshot.
// Mockups (`mockups/<preset>`) are drawn with Loam's phones, Halfpace's tablets and Penmark's desktops, or one --sample.
import { mkdirSync } from 'node:fs'
import { chromium, type Page } from '@playwright/test'
import { createServer } from 'vite'
import { readSample, sampleIds } from './samples/read.ts'
import type { SheetInput } from './sheets/page.ts'

const args = process.argv.slice(2)
const option = (name: string) => args.find((a) => a.startsWith(`--${name}=`))?.split('=')[1]
const wanted = args.filter((a) => !a.startsWith('--'))
const awkward = args.includes('--awkward')
/** The sample screens redrawn at the shortest or tallest shape each store takes, by kind of screen. */
const shape = option('shape') as 'short' | 'tall' | undefined
const SHAPES = {
  short: { phone: [1080, 1920], tablet: [1668, 2224], desktop: [1920, 1080] },
  tall: { phone: [1080, 2520], tablet: [1668, 2388], desktop: [1600, 1200] },
} as const
/** A sample whose logo colours are used, as the app's "Use logo colours" button would. */
const brand = option('brand')
/** Another product's phone screens, to see a template that was not judged on them. */
const swap = args.includes('--swap')

/** An app with only so many captures of each kind. Pictures that need more are left out by the app too. */
const few = Number(option('few') ?? 0)

/** Another font for every headline, as the app's font menu would set. */
const font = option('font')

const vite = await createServer({
  configFile: false,
  root: '.',
  logLevel: 'error',
  // No reloads: files that change during a run must not interrupt it.
  server: { host: '127.0.0.1', port: Number(option('port') ?? 4197), strictPort: true, hmr: false, watch: null },
  optimizeDeps: { entries: ['scripts/sheets/index.html'] },
})
await vite.listen()
// STORELIT_BROWSER=/usr/bin/brave draws with the graphics card, which is much faster. Not through OpenGL: on
// NVIDIA's driver parts of pictures go missing when many are drawn at once.
const own = process.env.STORELIT_BROWSER
const browser = await chromium.launch({
  executablePath: own,
  args: own
    ? ['--use-angle=vulkan', '--ignore-gpu-blocklist', '--enable-features=Vulkan']
    : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
})
/** Drawing is mostly waiting on one thread per page, so a few pages share the work. */
const PAGES = 4
async function openPage() {
  const page = await browser.newPage({ viewport: { width: 2000, height: 1200 } })
  page.on('pageerror', (e) => console.error(e))
  await page.goto(`http://127.0.0.1:${option('port') ?? 4197}/scripts/sheets/index.html`)
  await page.waitForFunction(() => 'list' in window, undefined, { timeout: 8000 })
  return page
}
const first = await openPage()
const list = await first.evaluate(() => (window as unknown as { list: { kit: string; id: string }[] }).list)

const folding = args.includes('--folding')
const samples = sampleIds().map((id) => readSample(id, { folding }))
const forKit: Record<string, string> = {
  'play-store': 'android',
  'app-store': 'ios',
  'chrome-web-store': 'chrome-extension',
  'firefox-addons': 'firefox-addon',
  'edge-addons': 'chrome-extension',
}
/** Every kind of screen in one product, each from the sample that is made for it. */
function everyScreen(): (typeof samples)[number] {
  const all = sampleIds().map((id) => readSample(id, { folding: true }))
  const kinds = { loam: ['logo', 'phone', 'cover', 'inner'], halfpace: ['tablet'], penmark: ['desktop'] } as Record<
    string,
    string[]
  >
  const files = all.flatMap((s) =>
    s.files.filter((f) => kinds[s.product.id.replace('sample-', '')]?.includes(f.asset.name.split(/[-.]/)[0]!)),
  )
  const base = samples.find((s) => s.product.id === 'sample-loam')!
  const types = [...new Set(samples.flatMap((s) => s.product.types))]
  return { ...base, files, product: { ...base.product, types, assets: files.map((f) => f.asset) } }
}
/** One flat colour, for the hardest case: a screenshot that melts into its ground. */
const flat = (c: string, w: number, h: number) => `flat:${c}:${w}:${h}`
const kindOf = (name: string) => name.split('-')[0] as 'phone' | 'tablet' | 'desktop'

const logo = samples.find((s) => s.product.id === `sample-${brand}`)?.product.brand
const folder = `out/sheets${awkward ? '-awkward' : ''}${args.includes('--long') ? '-long' : ''}${shape ? `-${shape}` : ''}${brand ? `-brand-${brand}` : ''}${swap ? '-swap' : ''}${font ? `-font-${font}` : ''}${option('sample') ? `-sample-${option('sample')}` : ''}${args.includes('--bare') ? '-bare' : ''}${folding ? '-folding' : ''}${few ? `-few-${few}` : ''}`
if (!args.includes('--still')) mkdirSync(folder, { recursive: true })
interface Moved {
  key: string
  points: number
  mean: number
  lost: number
}
let far = 0
let count = 0
async function sheet(page: Page, { kit, id }: { kit: string; id: string }) {
  const only = option('sample')
  const sample = only
    ? samples.find((s) => s.product.id === `sample-${only}`)
    : kit === 'mockups'
      ? everyScreen()
      : samples.find((s) => s.product.types.includes(forKit[kit] ?? 'chrome-extension'))
  if (!sample) return
  const { files, document } = sample
  let product = sample.product
  let texts = document(id).texts
  const urls = Object.fromEntries(files.map((f) => [f.asset.hash, `/${f.path}`]))
  if (awkward) {
    texts = Object.fromEntries(
      Object.keys(texts)
        .filter((k) => k.startsWith('head.'))
        .map((k, i) => [k, i % 2 ? 'Go' : 'Everything you planned for this week, together']),
    )
    files.forEach((f, i) => {
      if (f.asset.kind === 'screenshot')
        urls[f.asset.hash] = flat(i % 2 ? '#ffffff' : '#0a0a0a', f.asset.width, f.asset.height)
    })
  }
  if (few) {
    // Pieces go with the captures they are from.
    const count: Record<string, number> = {}
    const kept = product.assets.filter((a) => {
      if (a.kind !== 'screenshot') return true
      const kind = kindOf(a.name)
      count[kind] = (count[kind] ?? 0) + 1
      return count[kind] <= few
    })
    const has = new Set(kept.map((a) => a.id))
    product = { ...product, assets: kept.filter((a) => !a.from || has.has(a.from)) }
  }
  if (shape) {
    // A piece belongs to its capture as it was.
    const assets = product.assets
      .filter((a) => a.kind !== 'art')
      .map((a) => {
        if (a.kind === 'logo') return a
        const [width, height] = SHAPES[shape][kindOf(a.name)]
        urls[a.hash] = awkward ? flat('#ffffff', width, height) : `fit:${urls[a.hash]}:${width}:${height}`
        return { ...a, width, height }
      })
    product = { ...product, assets }
  }
  if (swap) {
    const other = samples.find((s) => s !== sample && s.files.some((f) => kindOf(f.asset.name) === 'phone'))!
    const phones = other.files.filter((f) => kindOf(f.asset.name) === 'phone')
    for (const f of files.filter((f) => kindOf(f.asset.name) === 'phone'))
      urls[f.asset.hash] = `/${phones.shift()!.path}`
  }
  const input: SheetInput = {
    kit,
    template: id,
    product: args.includes('--long')
      ? {
          ...product,
          name: 'Pocket Garden Journal',
          tagline: 'Everything your plants need this week, sorted by room and by day',
        }
      : awkward
        ? { ...product, name: 'Go', tagline: 'A rather long line about what this product does' }
        : product,
    texts,
    urls,
    colours: {
      ...(logo ? { accent: logo.accent, alt: logo.primary } : {}),
      ...(font ? { font } : {}),
    },
    size: Number(option('size') ?? 220),
    bytes: args.includes('--bytes'),
    only: option('only')?.split(',') ?? [],
    bare: args.includes('--bare'),
  }
  if (args.includes('--still')) {
    const moved = await page.evaluate(
      (i) => (window as unknown as { still(i: SheetInput): Promise<Moved[]> }).still(i),
      input,
    )
    count += moved.length
    for (const m of moved) {
      far = Math.max(far, m.mean)
      // Round corners, where the device had a bar with corners of its own, take well under a thousandth.
      // On a Mac the ruler is rounded to whole pixels beside the camera, which this measures and a real capture hardly has.
      if (m.points && m.mean < (kit === 'mac-app-store' ? 2 : 0.5) && m.lost < 0.001) continue
      process.exitCode = 1
      console.log(
        `${kit}/${id} ${m.key}: ${m.points} points, mean ${m.mean.toFixed(2)} px, lost ${(m.lost * 100).toFixed(3)}%`,
      )
    }
    return
  }
  const problems = await page.evaluate(
    (i) => (window as unknown as { draw(i: SheetInput): Promise<string[]> }).draw(i),
    input,
  )
  await page.locator('#sheet').screenshot({ path: `${folder}/${kit}--${id}.png` })
  count++
  if (problems.length) console.log(`${kit}/${id}\n  ${problems.join('\n  ')}`)
}
const queue = list.filter((t) => !wanted.length || wanted.some((w) => `${t.kit}/${t.id}`.includes(w)))
const pages = [first, ...(await Promise.all(Array.from({ length: Math.min(PAGES, queue.length) - 1 }, openPage)))]
await Promise.all(
  pages.map(async (page) => {
    for (let next = queue.shift(); next; next = queue.shift()) await sheet(page, next)
  }),
)
console.log(
  args.includes('--still')
    ? `${count} pictures measured, moved ${far.toFixed(2)} px at most on average`
    : `${count} sheets in ${folder}/`,
)
await browser.close()
await vite.close()
