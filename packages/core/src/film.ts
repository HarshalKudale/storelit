/** What a product's film is made of: the preset with the user's changes, and what plays on each screen. */
import {
  allFilms,
  bothMoved,
  CINEMATICS,
  type Film,
  type FilmDevice,
  type FilmTheme,
  FORMAT_IDS,
  type FormatId,
  films,
  isMoved,
  LookId,
  looksOf,
  type Moved,
  NOT_MOVED,
  STUDIO,
  secondsOf,
} from '@storelit/films'
import type { Issue } from '@storelit/kits'
import {
  type Asset,
  DEVICES,
  type FilmDocument,
  familyOf,
  isFolding,
  kindOf,
  LayerEdit,
  type Product,
  type Shape,
  shapeOf,
} from '@storelit/schema'
import { fontId } from '@storelit/templates/fonts'
import { appleNote, asItComes, misfits, neededFor } from './devices'
import { capturesFor, emptyDocument, keyOn, shapeOfAsset } from './index'
import { brandColours, type Said, toldFor, withRoom } from './story'

/**
 * The user's changes to films. The last ones are kept with the kits' documents rather than in the cinematics: they came
 * later, and a version from before them can still open a project that has them.
 */
export interface FilmChanges extends FilmDocument {
  /** `title.` or `line.` and a shot's id, in a film. */
  words?: Record<string, string>
  /** By film. */
  fonts?: Record<string, string>
  /** What is tapped in a shot of a film, from the upper left corner of the screen. */
  points?: Record<string, { x: number; y: number }>
  /** How far a device of a studio scene was moved, on top of what the scene itself says. Read by `studioDocument`. */
  moved?: Record<string, Moved>
}
export function filmDocument(product: Product): FilmChanges {
  const kept = product.documents[CINEMATICS]
  if (!kept) return product.cinematics
  return {
    ...product.cinematics,
    words: kept.texts,
    fonts: Object.fromEntries(Object.entries(kept.theme).flatMap(([id, t]) => (t.font ? [[id, String(t.font)]] : []))),
    points: Object.fromEntries(
      Object.entries(kept.layers).flatMap(([id, all]) =>
        Object.entries(all).map(([shot, { dx, dy }]) => [inFilm({ id }, shot), { x: dx, y: dy }]),
      ),
    ),
  }
}
/** The product with such changes kept. */
export function withFilmDocument(product: Product, changes: FilmChanges): Product {
  const { words = {}, fonts = {}, points = {}, moved: _, ...cinematics } = changes
  const kept = product.documents[CINEMATICS]
  if (!kept && ![words, fonts, points].some((all) => Object.keys(all).length)) return { ...product, cinematics }
  const layers: Record<string, Record<string, LayerEdit>> = {}
  for (const [key, { x, y }] of Object.entries(points)) {
    const [shot = '', id = ''] = key.split('@')
    layers[id] = { ...layers[id], [shot]: LayerEdit.parse({ dx: x, dy: y }) }
  }
  return {
    ...product,
    cinematics,
    documents: {
      ...product.documents,
      [CINEMATICS]: {
        ...emptyDocument(''),
        texts: words,
        theme: Object.fromEntries(Object.entries(fonts).map(([id, font]) => [id, { font }])),
        layers,
      },
    },
  }
}

/** Key of a device's or slot's changes. */
export const inFilm = (film: Pick<Film, 'id'>, name: string) => `${name}@${film.id}`
export const isVideo = (a: Pick<Asset, 'mime'>) => a.mime.startsWith('video/')

export interface PlannedFilm {
  /** Everything the renderer needs. Slots hold asset hashes. */
  job: {
    film: Film
    slots: Record<string, string>
    starts: Record<string, number>
    /** What its shots say, by their id. Only in a film with words. */
    say?: Record<string, Said>
    /** Hash of the logo, where one is shown. */
    logo?: string
  }
  /** What plays in each slot. */
  media: Record<string, Asset | undefined>
  logo?: Asset
  /** Why it cannot be exported yet. */
  missing?: string
  /** What to know before publishing. */
  issues: Issue[]
  files: { format: FormatId; name: string }[]
}

/** Every text of a film, by the name its words are kept under: `title.` or `line.` and the shot's id. */
export const textsOf = (film: Film) =>
  film.shots.flatMap((s) =>
    (['title', 'line'] as const).flatMap((part) => (s.words?.[part] ? [`${part}.${s.id}`] : [])),
  )
/** Slots in the order they first appear. */
export const slotsOf = (film: Film) => [
  ...new Set([...film.devices.map((d) => d.slot), ...film.shots.flatMap((s) => Object.values(s.slots))]),
]
const shapeIn = (slot: string) => slot.split('.')[0] as Shape
/** The device a slot plays on, with the user's choice. */
function deviceOn(film: Film, doc: FilmDocument, slot: string) {
  const own = film.devices.find((d) => d.slot === slot || film.shots.some((s) => s.slots[d.id] === slot))
  return own && (chosenDevice(film, doc, own) ?? own.device)
}
/** The kind of screen a slot plays on: the one it is named after, or that of a folding phone standing there. */
export function screenOn(film: Film, doc: FilmDocument, slot: string): Shape {
  const device = deviceOn(film, doc, slot)
  return device && isFolding(shapeOf(device)) ? shapeOf(device) : shapeIn(slot)
}
/** Where the choice for a slot is kept. Both screens of a folding phone have one of their own, as in pictures. */
export function placeInFilm(film: Film, doc: FilmDocument, slot: string) {
  const shape = screenOn(film, doc, slot)
  return keyOn(inFilm(film, slot), isFolding(shape) ? shape : undefined)
}

/**
 * What can be on a screen of this slot: recordings first, since a film is there to show movement. In a picture that
 * stands `still` they come last.
 */
export function filmCandidates(product: Product, film: Film, doc: FilmDocument, slot: string): Asset[] {
  const still = film.kit === STUDIO
  const fits = fitting(product, film, doc, slot)
  // A GIF stands still in a film, so it is only used when chosen.
  const [moving, shots] = [fits.filter(isVideo), fits.filter((a) => a.kind === 'screenshot')]
  return still ? [...shots, ...moving] : [...moving, ...shots]
}
function fitting(product: Product, film: Film, doc: FilmDocument, slot: string): Asset[] {
  const device = deviceOn(film, doc, slot)
  const may = (a: Asset) => a.kind !== 'logo'
  return device && isFolding(shapeOf(device))
    ? capturesFor(product, device, may)
    : product.assets.filter((a) => may(a) && shapeOfAsset(product, a) === shapeIn(slot))
}
function mediaFor(product: Product, film: Film, doc: FilmDocument, slot: string): Asset | undefined {
  const chosen = doc.slots[placeInFilm(film, doc, slot)]
  if (chosen === null) return undefined
  const asset = chosen && product.assets.find((a) => a.id === chosen)
  if (asset) return asset
  const nth = Number(slot.split('.')[1]) - 1
  if (film.story) return storyCandidates(product, film, doc, slot)[nth]
  const fits = filmCandidates(product, film, doc, slot)
  return fits[nth % fits.length]
}
/**
 * What a film that tells about a product shows on its screens, in the product's own order. Of a product for Android and
 * iOS it shows one: that of the device someone chose, or else of the first capture.
 */
export function storyCandidates(product: Product, film: Film, doc: FilmDocument, slot: string): Asset[] {
  const fits = fitting(product, film, doc, slot)
  const chosen = film.devices
    .filter((d) => kindOf(d.device) === shapeIn(slot))
    .map((d) => doc.devices[inFilm(film, d.id)]?.device)
    .find(Boolean)
  const of = chosen && DEVICES[chosen].of
  const wanted = of === 'apple' ? 'ios' : of === 'android' ? 'android' : undefined
  const one = fits.find((a) => a.platform === wanted)?.platform ?? fits.find((a) => a.platform)?.platform
  // A GIF stands still in a film, so it is only used when chosen.
  return fits.filter((a) => (isVideo(a) || a.kind === 'screenshot') && (!a.platform || a.platform === one))
}

/** The device the user chose. One only ever gives way to another that stands the same way. */
function chosenDevice(film: Film, doc: FilmDocument, own: FilmDevice) {
  const device = doc.devices[inFilm(film, own.id)]?.device
  return device && familyOf(device) === familyOf(own.device) ? device : undefined
}
/**
 * A film of its own, made from one and the user's changes. Holds light, colours, letters and devices, never files or
 * words. Colours that follow the brand go on doing so, unless someone changed one: then all are kept as they are now.
 */
export function savedFilm(
  film: Film,
  doc: FilmChanges,
  as: { id: string; name: string },
  brand?: Product['brand'],
): Film {
  const look = LookId.safeParse(doc.looks[film.id])
  const font = doc.fonts?.[film.id]
  const painted = Object.keys(doc.theme[film.id] ?? {}).length > 0
  const devices = film.devices.map((d) => {
    const device = chosenDevice(film, doc, d)
    const { body, fold } = doc.devices[inFilm(film, d.id)] ?? {}
    const further = doc.moved?.[inFilm(film, d.id)]
    return {
      ...d,
      ...(device ? { device } : {}),
      ...(body ? { body } : {}),
      ...(fold === undefined ? {} : { fold }),
      ...(isMoved(further) ? { moved: bothMoved(d.moved ?? NOT_MOVED, further) } : {}),
    }
  })
  return {
    ...film,
    ...(film.story && painted ? { story: {} } : {}),
    ...(film.type && font ? { type: { ...film.type, font: fontId(font) } } : {}),
    id: as.id,
    name: as.name,
    stage: { ...film.stage, ...(look.success && looksOf(film).includes(look.data) ? { look: look.data } : {}) },
    theme:
      brand && painted
        ? themeOf({ brand }, film, doc)
        : { ...film.theme, ...(doc.theme[film.id] as Partial<FilmTheme>) },
    devices,
    shots: withRoom(film, devices),
  }
}
/** The preset with the user's changes, on the devices of the platform that each capture came from. */
export function filmWith(product: Product, film: Film, doc: FilmChanges, media: PlannedFilm['media']): Film {
  const made = savedFilm(film, doc, film)
  return {
    ...made,
    theme: themeOf(product, film, doc),
    devices: made.devices.map((d) => {
      const own = film.devices.find((o) => o.id === d.id)!
      // In a story the first capture may be left out. The others are of the same platform.
      const on = media[d.slot] ?? (film.story ? Object.values(media).find(Boolean) : undefined)
      return chosenDevice(film, doc, own) ? d : { ...d, device: asItComes(product, on, d.device) }
    }),
  }
}

/** A film's colours: the user's, or else the preset's, which may follow the brand. */
export const themeOf = (product: Pick<Product, 'brand'>, film: Film, doc: FilmDocument): FilmTheme => ({
  ...(film.story?.colours ? brandColours(product.brand, film.story.colours) : film.theme),
  ...(doc.theme[film.id] as Partial<FilmTheme>),
})

/** Whether the film differs from its preset in anything a preset holds. */
export const isFilmChanged = (film: Film, doc: FilmChanges) =>
  JSON.stringify(savedFilm(film, doc, film)) !== JSON.stringify(film)
const without = <T>(all: Record<string, T>, gone: (key: string) => boolean) =>
  Object.fromEntries(Object.entries(all).filter(([key]) => !gone(key)))
/** The document without its changes to one film. What is on its screens stays, and so do its words. */
export const withoutFilmChanges = (doc: FilmChanges, film: Pick<Film, 'id'>): FilmChanges => ({
  ...doc,
  ...(doc.fonts ? { fonts: without(doc.fonts, (id) => id === film.id) } : {}),
  ...(doc.moved ? { moved: without(doc.moved, (key) => key.endsWith(inFilm(film, ''))) } : {}),
  theme: without(doc.theme, (id) => id === film.id),
  looks: without(doc.looks, (id) => id === film.id),
  devices: without(doc.devices, (key) => key.endsWith(inFilm(film, ''))),
})
/**
 * The document once the preset `to` holds what was changed of `from`, which may be the same one. What is on the screens
 * and its words go along. So does a device someone chose, as it would otherwise follow the capture again.
 */
export function withFilmKept(doc: FilmChanges, from: Pick<Film, 'id'>, to: Pick<Film, 'id'>): FilmChanges {
  const along = <T>(all: Record<string, T>) =>
    Object.entries(all).flatMap(([key, value]): [string, T][] => {
      const name = key.endsWith(inFilm(from, '')) && key.slice(0, -inFilm(from, '').length)
      return name === false ? [] : [[inFilm(to, name), value]]
    })
  const rest = withoutFilmChanges(doc, from)
  const devices = along(doc.devices).flatMap(([key, { device }]) => (device ? [[key, { device }] as const] : []))
  return {
    ...rest,
    filmId: to.id,
    devices: { ...rest.devices, ...Object.fromEntries(devices) },
    slots: { ...doc.slots, ...Object.fromEntries(along(doc.slots)) },
    starts: { ...doc.starts, ...Object.fromEntries(along(doc.starts)) },
    ...(doc.words ? { words: { ...doc.words, ...Object.fromEntries(along(doc.words)) } } : {}),
    ...(doc.points ? { points: { ...doc.points, ...Object.fromEntries(along(doc.points)) } } : {}),
  }
}

export function planFilm(product: Product, film: Film, doc: FilmChanges): PlannedFilm {
  const media: PlannedFilm['media'] = {}
  const slots: Record<string, string> = {}
  const starts: Record<string, number> = {}
  for (const slot of slotsOf(film)) {
    const asset = mediaFor(product, film, doc, slot)
    // A story leaves out what it has nothing for, so only a screen that someone emptied is worth a word.
    if (asset || !film.story || doc.slots[placeInFilm(film, doc, slot)] === null) media[slot] = asset
    if (!asset) continue
    slots[slot] = asset.hash
    const start = doc.starts[inFilm(film, slot)]
    if (start?.at && start.asset === asset.id && isVideo(asset)) starts[slot] = start.at
  }
  const all = slotsOf(film)
  const empty = film.story && all.some((s) => media[s]) ? undefined : all.find((s) => !media[s])
  const dressed = filmWith(product, film, doc, media)
  const told = film.shots.some((s) => s.words)
    ? toldFor(
        product,
        dressed,
        media,
        (key) => doc.words?.[inFilm(film, key)],
        (shot) => doc.points?.[inFilm(film, shot)],
      )
    : undefined
  const made = told?.film ?? dressed
  const logo = Object.values(told?.say ?? {}).some((s) => s.logo)
    ? product.assets.find((a) => a.id === product.brand.logoAssetId)
    : undefined
  const still = film.kit === STUDIO
  return {
    job: { film: made, slots, starts, ...(told ? { say: told.say } : {}), ...(logo ? { logo: logo.hash } : {}) },
    media,
    ...(logo ? { logo } : {}),
    ...(empty ? { missing: neededFor(screenOn(film, doc, empty), `${still ? '' : 'recording or '}screenshot`) } : {}),
    issues: [
      ...misfits(
        made.shots.flatMap((shot) =>
          made.devices.flatMap(({ id, slot, device }) => {
            const asset = media[shot.slots[id] ?? slot]
            return asset && !shot.hide.includes(id) ? [{ asset, device }] : []
          }),
        ),
      ),
      ...(told && !empty ? told.issues : []),
      ...appleNote(
        made.devices.map((d) => d.device),
        still ? 'this picture' : 'this film',
      ),
    ],
    files: FORMAT_IDS.filter((f) => !doc.skip.includes(f)).map((format) => ({
      format,
      // Each size and speed has its own file, so one never replaces another.
      name: still
        ? `${film.id}-${format}.png`
        : `${film.id}-${format}${doc.resolution === '4k' ? '-4k' : ''}${doc.fps === 60 ? '-60fps' : ''}.mp4`,
    })),
  }
}

/**
 * Every film, ours and the user's own, with what this product lacks for it; those that lack nothing come first. The user's own choices do not
 * count, so that editing never moves a film in the list.
 */
export const listFilms = (product: Product, mine: readonly Film[] = []) =>
  [...allFilms, ...mine]
    .map((film) => {
      const { missing, job } = planFilm(product, film, { ...filmDocument(product), slots: {} })
      return { film, missing, seconds: secondsOf(job.film) }
    })
    .sort((a, b) => Number(!!a.missing) - Number(!!b.missing))
/** The film the user chose, or the first one this product can fill: one without words, as before there were others. */
export const filmOf = (product: Product, mine: readonly Film[] = []): Film =>
  [...allFilms, ...mine].find((f) => f.id === product.cinematics.filmId) ??
  listFilms(product).find(({ film }) => films.includes(film))!.film
