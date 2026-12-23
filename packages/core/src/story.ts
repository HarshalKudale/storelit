/** Films told in scenes: what of one there is something to show for, what it says, and in which colours. */
import type { Film, FilmTheme, Shot, WordsFrom } from '@storelit/films'
import type { Issue } from '@storelit/kits'
import {
  type Asset,
  clearest,
  contrast,
  hexToRgb,
  mix,
  type Product,
  type Rgb,
  rgbToHex,
  withLightness,
} from '@storelit/schema'

/** What a shot says, in the product's words. */
export interface Said {
  title?: string
  line?: string
  logo?: boolean
}
const WHITE: Rgb = [255, 255, 255]
const LIGHT = '#fbfaf8'
const DARK = '#16161a'

/** A film's colours made from a brand's two. They are readable whatever the brand is. */
export function brandColours(brand: Product['brand'], how: 'deep' | 'pale' | 'bold'): FilmTheme {
  const [main, second] = [hexToRgb(brand.primary), hexToRgb(brand.accent)]
  const at = (c: Rgb, l: number, grey = 0) =>
    rgbToHex(mix(withLightness(c, l), withLightness([128, 128, 128], l), grey))
  if (how === 'deep') {
    const ground = at(main, 0.075, 0.55)
    return {
      ground,
      ink: rgbToHex(mix(WHITE, main, 0.04)),
      accent: clearest(ground, [brand.primary, brand.accent, at(main, 0.6)], 3),
      alt: at(main, 0.2, 0.5),
    }
  }
  if (how === 'pale') {
    const ground = rgbToHex(mix(WHITE, withLightness(main, 0.55), 0.13))
    return {
      ground,
      ink: at(main, 0.12, 0.4),
      accent: clearest(ground, [brand.primary, brand.accent, at(main, 0.4)], 2.5),
      alt: rgbToHex(mix(WHITE, withLightness(main, 0.55), 0.3)),
    }
  }
  return {
    ground: brand.primary,
    ink: clearest(brand.primary, [LIGHT, DARK]),
    accent: at(main, 0.14, 0.2),
    // Two brand colours that are hardly told apart would make a scene change nobody sees.
    alt: contrast(main, second) < 1.25 ? at(second, 0.86) : brand.accent,
  }
}

const count = (words = '') => words.split(/\s+/).filter(Boolean).length
/** As long as its words take to read, and never shorter than it was made. */
function secondsFor(shot: Shot, said: Said) {
  if (!shot.words) return shot.seconds
  const read = shot.words.after + (shot.words.before ?? 0) + 0.45 + count(said.title) / 3 + count(said.line) / 6
  return Math.max(shot.seconds, Math.min(7, Math.ceil(read * 10 - 1e-6) / 10))
}

/** The slot of the capture that a shot is about: the one on its first device. */
export function slotIn(film: Film, shot: Shot): string | undefined {
  const device = film.devices.find((d) => !shot.hide.includes(d.id))
  return device && (shot.slots[device.id] ?? device.slot)
}
/** Whether a device's picture is taken from close by, so that it is looked at rather than tapped on. */
export const isClose = (shot: Shot) => shot.from.on.endsWith('/screen')

/** Words longer than this are set small, or do not stand long enough to be read. */
const MOST = { title: 44, line: 90 }

/**
 * The film as it is for a product. `words` holds what the user wrote for this film alone, by `title.` or `line.` and the
 * shot's id; empty words are left out on purpose.
 */
export function toldFor(
  product: Product,
  film: Film,
  media: Record<string, Asset | undefined>,
  words: (key: string) => string | undefined,
  tap: (shot: string) => { x: number; y: number } | undefined,
): { film: Film; say: Record<string, Said>; issues: Issue[] } {
  const say: Record<string, Said> = {}
  const issues: Issue[] = []
  const note = (rule: string, message: string) => issues.push({ level: 'warning', rule, message })
  const hasLogo = product.assets.some((a) => a.id === product.brand.logoAssetId)
  const shots: Shot[] = []
  const wordless: string[] = []
  for (const own of film.shots) {
    const last = shots.at(-1)
    const shot: Shot =
      own.follows && last ? { ...own, from: last.to ?? last.from, slots: { ...last.slots, ...own.slots } } : own
    const shown = film.devices.filter((d) => !shot.hide.includes(d.id))
    if (shown.some((d) => !media[shot.slots[d.id] ?? d.slot])) continue
    const asset = media[slotIn(film, shot) ?? '']
    const from = (what: WordsFrom | undefined) =>
      what === undefined ? undefined : what === 'name' || what === 'tagline' ? product[what] : asset?.[what]
    const said: Said = {}
    for (const part of ['title', 'line'] as const) {
      const source = shot.words?.[part]
      if (!source) continue
      const own = words(`${part}.${shot.id}`)
      const text = (own ?? from(source) ?? '').trim()
      if (text) said[part] = text
      else if (part === 'title' && own === undefined)
        wordless.push(asset ? `“${shot.id}” (${asset.name})` : `“${shot.id}”`)
      if (text.length > MOST[part])
        note(
          'long-words',
          `“${text.slice(0, 32)}…” is long for a film, so it is set small. Up to ${MOST[part]} letters read best.`,
        )
    }
    if (shot.words?.logo && hasLogo) said.logo = true
    if (!shown.length && !said.title && !said.line && !said.logo) continue
    say[shot.id] = said
    const point = shown.length ? tap(shot.id) : undefined
    let next: Shot = { ...shot, seconds: secondsFor(shot, said) }
    if (point) next = isClose(shot) ? lookedAt(next, point) : { ...next, tap: [point.x, point.y] }
    shots.push(next)
  }
  if (wordless.length)
    note(
      'no-words',
      `Nothing to say in ${wordless.join(', ')}. Give the screenshot a headline or the product a tagline, or write words for the film alone.`,
    )
  const { ground, ink } = film.theme
  if (Object.values(say).some((s) => s.title || s.line) && contrast(hexToRgb(ground), hexToRgb(ink)) < 3)
    note('faint-words', 'The words are hard to read: the colours “ground” and “ink” are too much alike.')
  // Without a shot of a device there is no film yet, and `shots` may not be empty.
  return { film: { ...film, shots: shots.some((s) => slotIn(film, s)) ? shots : film.shots }, say, issues }
}
/** The shot with its camera on a point of the screen. */
function lookedAt(shot: Shot, { x, y }: { x: number; y: number }): Shot {
  const focus: [number, number] = [x * 2 - 1, 1 - y * 2]
  const at = (v: Shot['from']): Shot['from'] => ({
    ...v,
    focus,
    ...(v.square ? { square: { ...v.square, focus } } : {}),
    ...(v.tall ? { tall: { ...v.tall, focus } } : {}),
  })
  return { ...shot, from: at(shot.from), ...(shot.to ? { to: at(shot.to) } : {}) }
}
