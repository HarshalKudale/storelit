/** What every film that tells about a product must hold, whatever the product has. */
import { type FilmChanges, inFilm, isClose, planFilm } from '@storelit/core'
import { type Film, FORMAT_IDS, FORMATS, slotsNamed, startsOf, stories, wordsFor } from '@storelit/films'
import {
  type Asset,
  DEVICES,
  type DeviceId,
  deviceBy,
  isFolding,
  parseProduct,
  type Shape,
  shapeOf,
} from '@storelit/schema'
import { describe, expect, it, vi } from 'vitest'
import { modelsFromDisk } from '../../../scripts/models/read'
import { clashesOf, outliner } from './clash'
import { OPEN, SHUT } from './hinges.casts'
import { layOut, sheetOf } from './words'

vi.mock('./surfaces', async (original) => {
  const paper = { map: null, roughnessMap: null, bumpScale: 1, metalness: 0, mean: 1, tile: 1, edge: 0.03 }
  return { ...(await original<object>()), surfaceOf: () => paper }
})
// Node has no canvas. What is painted on one counts nothing here: only where things stand does.
vi.stubGlobal(
  'OffscreenCanvas',
  class {
    constructor(
      public width: number,
      public height: number,
    ) {}
    getContext = () => ({ createLinearGradient: () => ({ addColorStop() {} }), fillRect() {}, drawImage() {} })
  },
)

await modelsFromDisk()

const screenAs = (id: DeviceId) => (DEVICES[id] as unknown as { screen: [number, number] }).screen
const SIZE: Record<Shape, [number, number]> = {
  phone: [1080, 2400],
  tablet: [1600, 2400],
  desktop: [2560, 1600],
  cover: screenAs('android-fold'),
  inner: screenAs('android-fold-open'),
}
const LONG = 'Plan every single training run of the coming nine weeks without ever thinking about it'
const LONGER = `${LONG}, whatever the weather is like and however little time there is left in a busy week`
interface Given {
  captures?: number
  size?: [number, number]
  headline?: (n: number) => string | undefined
  line?: (n: number) => string | undefined
  tagline?: string
  logo?: boolean
  /** Slots that someone emptied, from 1. */
  without?: number[]
  /** In place of the film's own. */
  device?: DeviceId
  fold?: number
}
function planned(film: Film, given: Given = {}) {
  const shape = shapeOf(film.devices[0]!.device)
  const [width, height] = given.size ?? SIZE[shape]
  const {
    captures = 5,
    headline = () => 'Wake up to a plan',
    line = () => 'The right run for today, never too much.',
  } = given
  const picture = (n: number): Asset => ({
    id: `a${n}`,
    kind: 'screenshot',
    orientation: width > height ? 'landscape' : 'portrait',
    hash: String(n).padStart(64, '0'),
    file: `${String(n).padStart(64, '0')}.png`,
    name: `screen ${n}`,
    mime: 'image/png',
    width,
    height,
    ...(headline(n) ? { headline: headline(n) } : {}),
    ...(line(n) ? { subline: line(n) } : {}),
  })
  const logo: Asset = { ...picture(99), id: 'logo', kind: 'logo', orientation: 'square', width: 512, height: 512 }
  // What an open phone shows before it opens on camera.
  const [w, h] = given.device ? screenAs(deviceBy(given.device, 'cover')) : SIZE.cover
  const outer: Asset = { ...picture(90), orientation: 'portrait', width: w, height: h, screen: 'cover' }
  const product = parseProduct({
    id: 'p',
    schemaVersion: 3,
    revision: 0,
    name: 'Halfpace',
    tagline: given.tagline ?? 'Train for your first half marathon',
    types: [shape === 'desktop' ? 'web' : 'android'],
    brand: { primary: '#ff6a2b', accent: '#b9d36c', ...(given.logo === false ? {} : { logoAssetId: 'logo' }) },
    assets: [
      ...Array.from({ length: captures }, (_, n) => picture(n + 1)),
      ...(shape === 'inner' ? [outer] : []),
      ...(given.logo === false ? [] : [logo]),
    ],
    documents: {},
    cinematics: {},
  })
  const slots = slotsNamed(film)
  const doc: FilmChanges = {
    ...product.cinematics,
    slots: Object.fromEntries((given.without ?? []).map((n) => [inFilm(film, slots[n - 1]!), null])),
    devices: given.device
      ? Object.fromEntries(
          film.devices.map((d) => [
            inFilm(film, d.id),
            { device: given.device, ...(given.fold === undefined ? {} : { fold: given.fold }) },
          ]),
        )
      : {},
  }
  const plan = planFilm(product, film, doc)
  const aspects = Object.fromEntries(film.devices.map((d) => [d.id, width / height]))
  return { ...plan, film: plan.job.film, say: plan.job.say!, aspects }
}
/** Letters of one width, wide ones. */
const pen = () => {
  const ctx = {
    font: '',
    letterSpacing: '',
    measureText: (t: string) => ({ width: t.length * Number(/ ([\d.]+)px/.exec(ctx.font)?.[1]) * 0.62 }),
  }
  return ctx as unknown as OffscreenCanvasRenderingContext2D
}

const cases: [string, Given][] = [
  ['five captures', {}],
  ...[1, 2, 3, 4].map((n): [string, Given] => [`${n} of five captures`, { captures: n }]),
  ...[1, 2, 3, 4, 5].map((n): [string, Given] => [`without capture ${n}`, { without: [n] }]),
  ['without two in the middle', { without: [2, 4] }],
  ['long words', { headline: () => LONG, line: () => LONGER, tagline: LONG }],
  ['one long headline', { headline: (n) => (n === 3 ? LONG : 'Short') }],
  ['no headlines', { headline: () => undefined, line: () => undefined }],
  ['headlines for some', { headline: (n) => (n % 2 ? 'Routes worth running' : undefined), line: () => undefined }],
  ['no tagline and no logo', { tagline: '', logo: false }],
]
const shapes: Record<Shape, [string, [number, number]][]> = {
  phone: [
    ['a short phone', [1080, 1920]],
    ['a long phone', [1080, 2520]],
  ],
  tablet: [],
  cover: [],
  inner: [],
  desktop: [
    ['a wide window', [2560, 1200]],
    ['a square window', [1400, 1200]],
  ],
}

/** Each foldable that can be in it, as far open as it can be in this layout, with captures either way up. */
const folded = (film: Film) => {
  const own = shapeOf(film.devices[0]!.device)
  if (!isFolding(own)) return []
  const fits = (Object.keys(DEVICES) as DeviceId[]).filter((id) => shapeOf(id) === own)
  return fits.flatMap((device) => {
    const [width, height] = screenAs(device)
    return (own === 'inner' ? OPEN : SHUT).flatMap((fold): [string, Given][] => [
      [`${device} at ${fold}°`, { device, fold, size: [width, height] }],
      [`${device} at ${fold}°, turned`, { device, fold, size: [height, width] }],
    ])
  })
}

describe.each(stories.map((s) => [s.id, s] as const))('film %s', (_, film) => {
  const all = [
    ...cases,
    ...shapes[shapeOf(film.devices[0]!.device)].map(([name, size]): [string, Given] => [name, { size }]),
    ...folded(film),
  ]
  it.each(all)('keeps its words clear of every device: %s', (_, given) => {
    const { film: made, aspects } = planned(film, given)
    expect(clashesOf(made, aspects, FORMAT_IDS)).toEqual([])
  })
  it('is found out when a device comes into the words, in the scene and the format where it does', () => {
    const { film: made, aspects } = planned(film)
    for (const format of FORMAT_IDS) {
      // The words of the first capture's scene are laid over the middle of the picture, where its device is.
      const shots = made.shots.map((s) => {
        if (s.id !== 'one') return s
        const at = { x: 0.3, y: 0.35, w: 0.4, h: 0.6 }
        const words = format === 'wide' ? { ...s.words!, at } : { ...s.words!, [format]: { ...s.words![format], at } }
        return { ...s, words }
      })
      const found = clashesOf({ ...made, shots }, aspects, FORMAT_IDS)
      expect(found.map((c) => [c.format, c.shot])).toEqual([[format, 'one']])
      expect(found[0]!.deep).toBeGreaterThan(0.05)
    }
  })
  it.each(all)('sets all of its words, inside their place: %s', (_, given) => {
    const { film: made, say } = planned(film, given)
    const image = { width: 512, height: 512 } as ImageBitmap
    for (const format of FORMAT_IDS)
      for (const shot of made.shots) {
        const said = say[shot.id]
        if (!shot.words || !said) continue
        const ratio = FORMATS[format].width / FORMATS[format].height
        const { width: W, height: H } = sheetOf(ratio)
        const { at } = wordsFor(shot.words, ratio)
        const { box, title, line } = layOut(pen(), made, shot.words, said, said.logo ? image : undefined, ratio)
        const where = `${format} ${shot.id}`
        expect(box.x, where).toBeGreaterThanOrEqual(at.x * W - 1)
        expect(box.y, where).toBeGreaterThanOrEqual(at.y * H - 1)
        expect(box.x + box.w, where).toBeLessThanOrEqual((at.x + at.w) * W + 1)
        expect(box.y + box.h, where).toBeLessThanOrEqual((at.y + at.h) * H + 1)
        const told = (b: typeof title) => b?.lines.flatMap((l) => l.words.map((w) => w.text)).join(' ')
        if (said.title) expect(told(title)?.toLowerCase(), where).toBe(said.title.toLowerCase())
        if (said.line) expect(told(line), where).toBe(said.line)
        // Legible on a phone: 2 % of the shorter side.
        for (const b of [title, line]) if (b) expect(b.size, where).toBeGreaterThan(21)
      }
  })
  it('has a scene for each capture, none twice and none empty', () => {
    const every = [1, 2, 3, 4, 5]
    const given = [
      ...every.map((captures) => ({ captures })),
      ...every.map((n) => ({ without: [n] })),
      { without: [2, 4] },
    ]
    for (const g of given) {
      const { film: made } = planned(film, g)
      const shown = made.shots.flatMap((s) =>
        made.devices.filter((d) => !s.hide.includes(d.id)).map((d) => s.slots[d.id] ?? d.slot),
      )
      const there = every
        .filter((n) => n <= ('captures' in g ? g.captures : 5) && !('without' in g && g.without.includes(n)))
        .map((n) => slotsNamed(film)[n - 1])
      // The last one may stay on while the device leaves.
      expect(shown.filter((slot, i) => slot !== shown[i - 1])).toEqual(there)
    }
  })
  it('stands in the middle where it has nothing to say, and beside its words otherwise', () => {
    /** How far the middle of what is seen of a device is from the picture's, at rest in each scene about a capture. */
    const off = (given: Given) => {
      const { film: made, aspects } = planned(film, given)
      const devices = outliner(made, aspects)
      const starts = startsOf(made)
      const all = FORMAT_IDS.flatMap((format) =>
        made.shots.flatMap((shot, i) => {
          if (!shot.id || shot.id === 'end') return []
          const tall = FORMATS[format].height / FORMATS[format].width
          return devices.at(format, starts[i]! + shot.seconds * 0.97, shot.hide).map(({ outline }) => {
            const middle = (values: number[], size: number) => {
              const [low, high] = [Math.max(0, Math.min(...values)), Math.min(size, Math.max(...values))]
              return Math.abs((low + high) / 2 / size - 0.5)
            }
            return {
              where: `${format} ${shot.id}`,
              words: !!shot.words,
              close: isClose(shot),
              far: Math.max(
                middle(
                  outline.map((p) => p[0]),
                  1,
                ),
                middle(
                  outline.map((p) => p[1]),
                  tall,
                ),
              ),
            }
          })
        }),
      )
      devices.clear()
      return all
    }
    const silent = off({ headline: () => undefined, line: () => undefined })
    expect(silent.length).toBeGreaterThan(10)
    // Close to a laptop's screen, the screen is in the middle and its keys hang below.
    for (const { where, far, close } of silent) expect(far, where).toBeLessThan(close ? 0.15 : 0.1)
    // One capture has words, so there is a place for them in every scene, unless each scene begins anew.
    const one = off({ headline: (n) => (n === 2 ? 'One' : undefined), line: () => undefined })
    const anew = film.shots.some((s) => s.enter?.by === 'sweep')
    for (const { where, words, far } of one) if (anew && !words) expect(far, where).toBeLessThan(0.1)
    expect(Math.max(...one.filter((s) => s.words).map((s) => s.far))).toBeGreaterThan(0.1)
  })
  it('stays long enough to be read, and never drags', () => {
    for (const [, given] of all)
      for (const s of planned(film, given).film.shots) expect(s.seconds).toBeLessThanOrEqual(7)
  })
})
