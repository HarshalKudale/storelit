import { expect, type Page, test } from '@playwright/test'
import { createServer, type ViteDevServer } from 'vite'
import {
  DEVICE_IDS,
  type DeviceId,
  emptyOn,
  familyOf,
  isWindow,
  recordOf,
  shapeOf,
  takesShape,
} from '../../packages/schema/src/devices'
import type { all, Measured } from './circles/page'

/** Nothing is ever stretched: a circle on a capture is a circle on every device, flat, in 3D, in films and recordings. */

let server: ViteDevServer
test.beforeAll(async ({ browserName: _ }, info) => {
  // Every worker has a page of its own, which nothing but this test uses.
  const cacheDir = `node_modules/.vite-circles/${info.parallelIndex}`
  server = await createServer({
    ...{ configFile: false, root: '.', logLevel: 'error', cacheDir },
    server: { host: '127.0.0.1', port: 4210 + info.parallelIndex, strictPort: true, hmr: false, watch: null },
    optimizeDeps: { entries: ['tests/e2e/circles/index.html'], force: true },
  })
  await server.listen()
})
test.afterAll(() => server.close())

async function open(page: Page) {
  await page.goto(`${server.resolvedUrls!.local[0]}tests/e2e/circles/index.html`)
  await page.waitForFunction(() => 'slide' in window, undefined, { timeout: 60_000 })
}
type All = typeof all
const ask = <K extends keyof All>(page: Page, what: K, ...given: Parameters<All[K]>) =>
  page.evaluate(
    ([what, given]) => (window as unknown as Record<string, (...a: unknown[]) => unknown>)[what as string]!(...given),
    [what, given] as const,
  ) as Promise<Awaited<ReturnType<All[K]>>>

type Size = [number, number]
/** Captures from every device of today and some others, a Galaxy S26 and an old 9:16 phone among them. */
const SIZES: Size[] = [
  ...DEVICE_IDS.flatMap((id) => (recordOf(id).screen ? [[...recordOf(id).screen!] as Size] : [])),
  ...([
    [1080, 2340],
    [1080, 1920],
    [1440, 900],
  ] as Size[]),
]
/**
 * Of those that a device takes the one that fits best, the one that is trimmed most, and the one that leaves most empty.
 * `devices.test.ts` has the numbers for all of them.
 */
function takenBy(id: DeviceId): Size[] {
  const off = ([w, h]: Size) => (isWindow(id) ? 0 : emptyOn(id, w / h))
  const all = SIZES.filter(([w, h]) => takesShape(id, w / h)).sort((a, b) => off(a) - off(b))
  return [...new Set([all[0]!, all.filter((s) => off(s) <= 0.05).at(-1)!, all.at(-1)!])]
}
const isRound = (m: Measured, where: string) => {
  expect(Math.abs(m.stretched - 1), where).toBeLessThan(0.002 + m.unsure)
  // Which must say something: a page in a window is drawn narrow, and still it is right to less than one part in a hundred.
  expect(m.unsure, where).toBeLessThan(0.008)
  expect(Math.abs(m.round - 1), where).toBeLessThan(0.02)
}
for (const kind of new Set(DEVICE_IDS.map(familyOf))) {
  const ids = DEVICE_IDS.filter((id) => familyOf(id) === kind)
  test(`circles stay round on every ${kind}, flat and in 3D, in the editor and in a file`, async ({ page }) => {
    await open(page)
    // Drawn flat there is one phone and one window, which stand for all.
    for (const id of ids)
      for (const size of takenBy(id))
        for (const as of recordOf(id).frame ? (['flat', 'solid'] as const) : (['solid'] as const)) {
          const where = `${size.join(' × ')} on ${id}, ${as}`
          const file = await ask(page, 'scene', id, size, as, 1)
          const editor = await ask(page, 'scene', id, size, as, 0.6)
          isRound(file, where)
          // What one sees before is what the file has.
          expect(Math.abs(file.scale / editor.scale - 1), where).toBeLessThan(0.006 + file.unsure + editor.unsure)
          for (const n of [0, 1]) expect(Math.abs(file.middle[n]! - editor.middle[n]!), where).toBeLessThan(0.002)
          if (isWindow(id)) continue
          // Chosen by hand only its size changes, and by itself it has one of the two.
          const [whole, fill] = [
            await ask(page, 'scene', id, size, as, 1, 'whole'),
            await ask(page, 'scene', id, size, as, 1, 'fill'),
          ]
          for (const m of [whole, fill]) isRound(m, where)
          const near = (m: Measured) => Math.abs(m.scale / file.scale - 1) < 0.003
          expect(near(whole) || near(fill), where).toBe(true)
          expect(fill.scale, where).toBeGreaterThan(whole.scale * 0.997)
        }
  })
  test(`and in films, with a screenshot or a recording on every ${kind}`, async ({ page }) => {
    await open(page)
    for (const id of ids)
      for (const [n, size] of takenBy(id).entries()) {
        const where = `${size.join(' × ')} on ${id}`
        const still = await ask(page, 'film', id, size, 600, false)
        isRound(still, where)
        // As large as is said, when it is asked whether it would be soft.
        expect(Math.abs(still.said - 1), where).toBeLessThan(0.02)
        // What is left over beside a recording is darker, and its circles are where they are on a screenshot.
        expect(await ask(page, 'film', id, size, 600, true), `a recording of ${where}`).toEqual(still)
        if (n) continue
        const large = await ask(page, 'film', id, size, 1200, false)
        expect(Math.abs(large.scale / still.scale - 1), where).toBeLessThan(0.006)
        const fill = await ask(page, 'film', id, size, 600, false, 'fill')
        isRound(fill, where)
      }
  })
}

test('a tap stays on what is tapped, while pages of two shapes change places', async ({ page }) => {
  await open(page)
  for (const id of DEVICE_IDS.filter((d) => shapeOf(d) === 'phone'))
    for (const now of takenBy(id))
      for (const part of [0.5, 0.9]) {
        const { touched, expected, on } = await ask(page, 'slide', id, [1080, 1920], now, part)
        const where = `${now.join(' × ')} on ${id}, ${part}`
        for (const n of [0, 1]) expect(touched[n], where).toBeCloseTo(expected[n]!)
        // Half way there that circle is still outside of the screen.
        if (part > 0.5) expect(on, where).toEqual([255, 255, 0, 255])
      }
})

test('beside a capture its own edge goes on, and nothing of what is near it', async ({ page }) => {
  await open(page)
  for (const [on, size] of [
    [
      [1280, 2856],
      [1080, 1920],
    ],
    [
      [1080, 1920],
      [1080, 2400],
    ],
    [
      [2752, 2064],
      [1600, 2560],
    ],
    [
      [1206, 2622],
      [540, 960],
    ],
  ] as [Size, Size][]) {
    const { most, wide } = await ask(page, 'strips', on, size)
    expect(wide).toBeGreaterThan(50)
    expect(most, `${size.join(' × ')} on ${on.join(' × ')}`).toBeLessThan(2)
  }
})
