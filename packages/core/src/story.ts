/** Films told in scenes: what of one there is something to show for, what it says, and in which colours. */
import { type Film, type FilmTheme, groundOf, type Shot, type View, type WordsFrom } from '@storelit/films'
import type { Issue } from '@storelit/kits'
import {
  type Asset,
  clearest,
  contrast,
  hexToRgb,
  mix,
  type Product,
  plainWords,
  type Rgb,
  rgbToHex,
  shapeOf,
  withLightness,
} from '@storelit/schema'
import { goesAlong } from './scenes'

/** What a shot says, in the product's words. */
export interface Said {
  title?: string
  line?: string
  logo?: boolean
}
const WHITE: Rgb = [255, 255, 255]
const LIGHT = '#fbfaf8'
const DARK = '#16161a'

const apart = (a: Rgb, b: Rgb) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])

/** A film's colours made from a brand's two. They are readable whatever the brand is. */
export function brandColours(brand: Product['brand'], how: 'deep' | 'pale' | 'bold'): FilmTheme {
  const [main, second] = [hexToRgb(brand.primary), hexToRgb(brand.accent)]
  const at = (c: Rgb, l: number, grey = 0) =>
    rgbToHex(mix(withLightness(c, l), withLightness([128, 128, 128], l), grey))
  if (how === 'deep') {
    // Nearly grey: a dark orange is brown. The brand is in the captures, the logo and the light on the edges.
    const ground = at(main, 0.07, 0.82)
    return {
      ground,
      ink: rgbToHex(mix(WHITE, main, 0.04)),
      accent: clearest(ground, [brand.primary, brand.accent, at(main, 0.6)], 3),
      alt: at(main, 0.13, 0.82),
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
  // Colours that are hardly told apart would make a scene change nobody sees.
  const other = (from: string[], than: string[]) =>
    from.find((c) => than.every((t) => apart(hexToRgb(c), hexToRgb(t)) > 70)) ?? from[0]!
  // A dark yellow is olive, which no yellow brand would call its own. So it is nearly brown.
  const [r, g, b] = main
  const muddy = r > b * 1.3 && g > b * 1.3 && g > r * 0.68
  const alt = other([brand.accent, at(second, 0.86), at(second, 0.5)], [brand.primary])
  return {
    ground: brand.primary,
    ink: clearest(brand.primary, [LIGHT, DARK]),
    accent: other([at(main, 0.14, muddy ? 0.72 : 0.2), at(main, 0.92, 0.2), at(main, 0.55, 0.3)], [brand.primary, alt]),
    alt,
  }
}

const count = (words = '') => words.split(/\s+/).filter(Boolean).length
/** Seconds after which nobody still reads. */
const LONGEST = 7
/**
 * The shot for as long as its words take to read, and never shorter than it was made. What moves is slower in a longer
 * one, so its words come later by as much: they wait until the device has made room for them.
 */
function timed(shot: Shot, said: Said): Shot {
  if (!shot.words || !(said.title || said.line)) return shot
  const { after, before = 0 } = shot.words
  const read = before + 0.45 + count(said.title) / 3 + count(said.line) / 6
  const needed = Math.ceil((read / (1 - after / shot.seconds)) * 10 - 1e-6) / 10
  const seconds = Math.max(shot.seconds, Math.min(LONGEST, needed))
  return { ...shot, seconds, words: { ...shot.words, after: (after * seconds) / shot.seconds } }
}
/** The shot with what it shows in the middle, for one that has nothing to say beside it. */
function centred(shot: Shot, wide: boolean): Shot {
  const middle = (v: Pick<View, 'fill' | 'focus'>, close: boolean) => {
    // A close look stays one, and so does a wide screen that a narrow picture passes along.
    const large = v.fill > 1.1 && (close || wide)
    return {
      // Anything else is seen whole. A larger one stays larger, so that a slow zoom is still one.
      fill: large ? v.fill : Math.min(v.fill, 0.85 + (v.fill - 0.85) * 0.2),
      focus: [large ? v.focus[0] : 0, large && !wide ? v.focus[1] : 0] as [number, number],
      shift: [0, 0] as [number, number],
    }
  }
  const at = (v: View): View => {
    const close = v.on.endsWith('/screen')
    const other = (own: View['square']) => ({ ...own, ...middle({ fill: v.fill, focus: v.focus, ...own }, close) })
    return {
      ...v,
      ...middle(v, close),
      ...(v.square ? { square: other(v.square) } : {}),
      ...(v.tall ? { tall: other(v.tall) } : {}),
    }
  }
  return { ...shot, from: at(shot.from), ...(shot.to ? { to: at(shot.to) } : {}) }
}
const shownIn = (film: Film, shot: Shot) => film.devices.filter((d) => !shot.hide.includes(d.id))
/**
 * The captures there are, in the first scenes made for one each. A scene goes on where the one before ends, so leaving
 * out one in the middle would tear the camera away. A scene's name, and the words someone wrote for it, go along with
 * its capture.
 */
function packed(film: Film, has: (slot: string) => boolean): { shot: Shot; place: string }[] {
  const about = (s: Shot) => {
    const [only, ...more] = shownIn(film, s)
    // One that goes on with the capture before it is about none, also when someone gave it another.
    if (!only || more.length || goesAlong(s, only)) return undefined
    return { shape: shapeOf(only.device), slot: slotIn(film, s)! }
  }
  const left = film.shots.filter((s) => {
    const own = about(s)
    return own && has(own.slot)
  })
  return film.shots.flatMap((scene) => {
    const own = about(scene)
    const place = scene.id
    if (!own) return [{ shot: scene, place }]
    const next = left.findIndex((s) => about(s)!.shape === own.shape)
    if (next < 0) return []
    const [taken] = left.splice(next, 1)
    const device = shownIn(film, scene)[0]!.id
    return [{ shot: { ...scene, id: taken!.id, slots: { ...scene.slots, [device]: slotIn(film, taken!)! } }, place }]
  })
}

/** The slot of the capture that a shot is about: the one on its first device. */
export function slotIn(film: Film, shot: Shot): string | undefined {
  const [device] = shownIn(film, shot)
  return device && (shot.slots[device.id] ?? device.slot)
}
const isWide = (film: Film, shot: Shot) => shownIn(film, shot).some((d) => shapeOf(d.device) === 'desktop')
/** Whether a scene ends close to a screen, where only a part of it is seen. */
export const isClose = (shot: Shot) => (shot.to ?? shot.from).on.endsWith('/screen')

/** Contrast at which words are read without effort. */
export const CLEAR = 4.5
/** Remarks about words, which the editor shows beside them. */
export const WORD_RULES = ['long-words', 'no-words', 'faint-words']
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
): {
  film: Film
  /** Which scene of the film as it was made each shot stands in the place of. */
  places: string[]
  say: Record<string, Said>
  issues: Issue[]
} {
  const say: Record<string, Said> = {}
  const issues: Issue[] = []
  const note = (rule: string, message: string) => issues.push({ level: 'warning', rule, message })
  const hasLogo = product.assets.some((a) => a.id === product.brand.logoAssetId)
  const shots: Shot[] = []
  const places: string[] = []
  const wordless: string[] = []
  const alone = new Set<string>()
  /** Whether any capture has words. The name and the logo at the end stand by themselves. */
  let silent = true
  const scenes = packed(film, (slot) => !!media[slot])
  for (const { shot: own, place } of scenes) {
    const last = shots.at(-1)
    const shot: Shot =
      own.follows && last ? { ...own, from: last.to ?? last.from, slots: { ...last.slots, ...own.slots } } : own
    const shown = shownIn(film, shot)
    if (shown.some((d) => !media[shot.slots[d.id] ?? d.slot])) continue
    const asset = media[slotIn(film, shot) ?? '']
    const from = (what: WordsFrom | undefined) =>
      what === undefined ? undefined : what === 'name' || what === 'tagline' ? product[what] : asset?.[what]
    const said: Said = {}
    for (const part of ['title', 'line'] as const) {
      const source = shot.words?.[part]
      if (!source) continue
      const own = words(`${part}.${shot.id}`)
      const text = plainWords(own ?? from(source) ?? '').trim()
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
    let next = timed(shot, said)
    if ((said.title || said.line) && [shot.words?.title, shot.words?.line].includes('headline')) silent = false
    if (!said.title && !said.line && !said.logo) next = { ...next, words: undefined }
    if (point) next = { ...next, tap: [point.x, point.y] }
    // Behind a sweep the camera starts anew, so such a scene can be framed by itself.
    if (shown.length && !next.words && next.enter?.by === 'sweep') alone.add(next.id)
    shots.push(next)
    places.push(place)
  }
  if (wordless.length)
    note(
      'no-words',
      `Nothing to say in ${wordless.join(', ')}. Give the screenshot a headline or the product a tagline, or write words for the film alone.`,
    )
  // A scene with a colour of its own takes whichever of the film's colours is clear on it.
  const plain = shots.some((s) => say[s.id]!.title && (s.sky ?? 'ground') === 'ground')
  if (plain && contrast(hexToRgb(groundOf(film)), hexToRgb(film.theme.ink)) < CLEAR)
    note('faint-words', 'The colour “ink” is hard to read in this film, so some of its words are set in another one.')
  // Without a shot of a device there is no film yet, and `shots` may not be empty.
  const first = (id: string) => shots.find((s) => !s.hide.includes(id))?.slots[id]
  if (!shots.some((s) => slotIn(film, s))) return { film, places: film.shots.map((s) => s.id), say, issues }
  return {
    film: {
      ...film,
      // Beside words that nobody wrote, a device would stand next to nothing.
      shots: shots.map((s) => (silent || alone.has(s.id) ? centred(s, isWide(film, s)) : s)),
      // A device has the shape of its own capture, so that is the first one it shows.
      devices: film.devices.map((d) => ({ ...d, slot: first(d.id) ?? d.slot })),
    },
    places,
    say,
    issues,
  }
}
