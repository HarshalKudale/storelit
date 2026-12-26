/** What a product's film is made of: the preset with the user's changes, and what plays on each screen. */
import {
  allFilms,
  aloneIn,
  atRest,
  bothBy,
  bothMoved,
  CINEMATICS,
  type Film,
  type FilmDevice,
  type FilmTheme,
  FORMAT_IDS,
  type FormatId,
  films,
  hingedWithin,
  hingeIn,
  isMoved,
  LookId,
  looksOf,
  type Moved,
  NOT_MOVED,
  nthOf,
  type Offset,
  portraitOf,
  STUDIO,
  secondsOf,
  sideOf,
  sidesIn,
  slotBy,
  slotShared,
  slotsNamed,
  slotsOf,
} from '@storelit/films'
import type { Issue } from '@storelit/kits'
import {
  type Asset,
  DEVICE_IDS,
  DEVICES,
  type DeviceId,
  deviceBy,
  FilmDocument,
  type Fit,
  hingeOf,
  LayerEdit,
  OPENS,
  type Product,
  type Side,
  shapeOf,
} from '@storelit/schema'
import { fontId } from '@storelit/templates/fonts'
import { folderOf, stemOf } from './address'
import {
  alikeIn3d,
  appleNote,
  areLent,
  asItComes,
  capturesOn,
  capturesShown,
  mayBeOn,
  misfits,
  neededOn,
  otherSystems,
  type Standing3d,
} from './devices'
import { emptyDocument } from './index'
import { type Kept, keysIn, withKeys, withSwitches } from './keys'
import { type Kind, kindOf, type Quality, qualityOf, sizeOf, withQuality } from './quality'
import { screenKey, sidesOf, withOwnScreens } from './scenes'
import { brandColours, type Said, toldFor } from './story'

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
  /** What was changed of its movements, by keyframe. See `keyOf`. */
  keys?: Record<string, Kept>
  /** How far a device of a studio scene was moved, on top of what the scene itself says. Read by `studioDocument`. */
  moved?: Record<string, Moved>
  /** How it is exported. Stands above `quality`, `resolution` and `fps`, which hold what a version before it can read. */
  export?: Quality
}
export function filmDocument(product: Product): FilmChanges {
  const kept = product.documents[CINEMATICS]
  const keys = product.documents[TIMELINE]?.theme
  const own = { ...product.cinematics, export: qualityOf(product, 'film'), ...(keys ? { keys } : {}) }
  if (!kept) return own
  return {
    ...own,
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
export function withFilmDocument(before: Product, changes: FilmChanges): Product {
  const { words = {}, fonts = {}, points = {}, keys = {}, moved: _, export: quality, ...rest } = changes
  const dated = quality ? withQuality({ ...before, cinematics: rest }, 'film', quality) : before
  const cinematics = quality ? dated.cinematics : rest
  const product = withTimeline(dated, keys)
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

/**
 * Where keyframes stand among the documents. It is one of their own, as 0.1.0 writes that of the films anew and would drop
 * them there. This one it opens and leaves alone.
 */
export const TIMELINE = 'timeline'
const withTimeline = (product: Product, keys: Record<string, Kept>): Product =>
  product.documents[TIMELINE] || Object.keys(keys).length
    ? { ...product, documents: { ...product.documents, [TIMELINE]: { ...emptyDocument(''), theme: keys } } }
    : product

/** Key of a device's or slot's changes. */
export const inFilm = (film: Pick<Film, 'id'>, name: string) => `${name}@${film.id}`
/**
 * Key of what is on a screen. A folding phone has one capture for each of its screens, in both of its layouts: what the
 * outer one shows is kept with the layout for the shut phone, and what the inner one shows with that for the open one.
 * What it shows in one scene alone has a key of its own.
 */
export function onScreen(film: Pick<Film, 'id' | 'otherScreen' | 'devices' | 'shots'>, slot: string) {
  const alone = aloneIn(slot)
  if (alone) return screenKey(film, alone.scene, alone.device, sideOf(slot))
  const isOwn = !film.otherScreen || !sideOf(slot) || slotsNamed(film).some((s) => sideOf(s) === sideOf(slot))
  return inFilm(isOwn ? film : { id: film.otherScreen! }, slot)
}
/** What someone chose for a screen. In one scene alone, that lies over what was chosen for the whole film. */
export const choiceOn = (film: Film, doc: Pick<FilmDocument, 'slots'>, slot: string) => {
  const own = doc.slots[onScreen(film, slot)]
  return own === undefined && aloneIn(slot) ? doc.slots[onScreen(film, slotShared(slot))] : own
}
/** Where a recording on a screen starts, the same way. */
export const startOn = (film: Film, doc: Pick<FilmDocument, 'starts'>, slot: string) =>
  doc.starts[onScreen(film, slot)] ?? (aloneIn(slot) ? doc.starts[onScreen(film, slotShared(slot))] : undefined)
/** Every screen of a film, with both of each folding phone. */
export const screensOf = (film: Film): string[] => [...new Set(slotsNamed(film).flatMap(bothBy))]
export const isVideo = (a: Pick<Asset, 'mime'>) => a.mime.startsWith('video/')

export interface PlannedFilm {
  /** Everything the renderer needs. Slots hold asset hashes. */
  job: {
    film: Film
    /** The same film before anyone moved anything in it. Only where someone did: what does not fit goes back towards it. */
    base?: Film
    slots: Record<string, string>
    /** How what is in a slot lies on a screen of another shape, where someone said so. */
    fits?: Record<string, Fit>
    starts: Record<string, number>
    /** What its shots say, by their id. Only in a film with words. */
    say?: Record<string, Said>
    /** Hash of the logo, where one is shown. */
    logo?: string
    /** A folding phone that a hand opens or shuts: see `withHeld`. */
    held?: string
  }
  /** The film before anyone moved anything in it, and which scene of the preset each of its shots is. */
  made: Film
  places: string[]
  /** What plays in each slot. */
  media: Record<string, Asset | undefined>
  /** How far each folding phone is open where it rests, and how far it can go. By device. */
  hinges: Record<string, Hinge>
  /** What is on the screen of each folding phone that is off, by its slot. */
  behind: Record<string, Asset | undefined>
  logo?: Asset
  /** Why it cannot be exported yet. */
  missing?: string
  /** Something in it is of another device than the one that shows it. */
  lent: boolean
  /** What to know before publishing. */
  issues: Issue[]
  kind: Kind
  /** How it is exported. Plain colours have no light to follow, whatever was chosen. */
  quality: Quality
  /** Where its files go, below `exports`: by its device. */
  folder: string
  files: PlannedFile[]
}
/** A folding phone stops where its other screen would come on without a capture to show. */
export interface Hinge {
  now: number
  least: number
  most: number
  /** The half that has no capture yet while the other one does. */
  lacks?: DeviceId
}
/** How far a folding phone can go with the captures it has for its screens. */
export function hingeWith(device: DeviceId, fold: number | undefined, has: Record<Side, boolean>): Hinge | undefined {
  const now = hingeOf(device, fold)
  if (now === undefined) return undefined
  const lacks = has.cover === has.inner ? undefined : has.cover ? 'inner' : 'cover'
  return {
    now,
    least: lacks === 'cover' ? OPENS + 1 : 0,
    most: lacks === 'inner' ? OPENS : 180,
    ...(lacks ? { lacks: deviceBy(device, lacks) } : {}),
  }
}
export interface PlannedFile {
  format: FormatId
  name: string
  width: number
  height: number
}

/** Every text of a film, by the name its words are kept under: `title.` or `line.` and the shot's id. */
export const textsOf = (film: Film) =>
  film.shots.flatMap((s) =>
    (['title', 'line'] as const).flatMap((part) => (s.words?.[part] ? [`${part}.${s.id}`] : [])),
  )
/** Every device that can be in a place of a film: those of about the same size, and others that were tried there. */
export const choicesAt = ({ device, also = [] }: Pick<FilmDevice, 'device' | 'also'>): DeviceId[] => {
  const alike = alikeIn3d(device)
  return DEVICE_IDS.filter((id) => alike.includes(id) || also.includes(id))
}
/** Another device in a place, where everything that could be there still can. */
function standingIn(place: FilmDevice, device: DeviceId): Pick<FilmDevice, 'device' | 'also'> {
  const alike = alikeIn3d(device)
  if (alike.includes(place.device)) return { device }
  return { device, also: choicesAt(place).filter((id) => !alike.includes(id)) }
}
/** A device by the half of it that a slot is on. */
const bySlot = (id: DeviceId, slot: string) => deviceBy(id, sideOf(slot) ?? 'cover')
/** The place that a slot is on. For one of a folding phone that is either of its screens, whichever the film was made for. */
export const placeOfSlot = (film: Film, doc: FilmDocument, slot: string): Standing3d => {
  const has = (name: string) =>
    film.devices.find((d) => d.slot === name || film.shots.some((s) => s.slots[d.id] === name))
  const alone = aloneIn(slot)
  const on = alone
    ? film.devices.find((d) => d.id === alone.device)!
    : (has(slot) ?? bothBy(slot).map(has).find(Boolean)!)
  const by = (id: DeviceId) => (sideOf(slot) ? bySlot(id, slot) : id)
  const chosen = chosenDevice(film, doc, on)
  return { own: by(on.device), choices: choicesAt(on).map(by), chosen: chosen && by(chosen) }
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
function fitting(product: Product, film: Film, doc: FilmDocument, slot: string, place = placeOfSlot(film, doc, slot)) {
  return capturesOn(
    product,
    product.assets.filter((a) => a.kind !== 'logo'),
    place,
  )
}
function mediaFor(product: Product, film: Film, doc: FilmDocument, slot: string): Asset | undefined {
  const chosen = choiceOn(film, doc, slot)
  if (chosen === null) return undefined
  const asset = chosen && product.assets.find((a) => a.id === chosen)
  // One that this screen does not take waits for a device that does.
  if (asset && mayBeOn(asset, placeOfSlot(film, doc, slot))) return asset
  const nth = nthOf(slot) - 1
  if (film.story) return storyCandidates(product, film, doc, slot)[nth]
  const fits = filmCandidates(product, film, doc, slot)
  return fits[nth % fits.length]
}
/**
 * What is on the screen of a folding phone that is off where it rests: of that phone, whichever it is there. A film that
 * tells a story opens its phone once, so any capture of that screen will do.
 */
function mediaBehind(product: Product, film: Film, doc: FilmDocument, slot: string, phone: DeviceId) {
  const chosen = choiceOn(film, doc, slot)
  if (chosen === null) return undefined
  const device = bySlot(phone, slot)
  const place = { own: device, choices: [device], chosen: device }
  const asset = chosen && product.assets.find((a) => a.id === chosen)
  if (asset && mayBeOn(asset, place)) return asset
  const fits = fitting(product, film, doc, slot, place)
  const [moving, shots] = [fits.filter(isVideo), fits.filter((a) => a.kind === 'screenshot')]
  const all = film.story || film.kit === STUDIO ? [...shots, ...moving] : [...moving, ...shots]
  return all[(nthOf(slot) - 1) % all.length]
}
/**
 * What a film that tells about a product shows on its screens, in the product's own order. Of a product for Android and
 * iOS it shows one: that of the device someone chose, or else of the first capture.
 */
export function storyCandidates(product: Product, film: Film, doc: FilmDocument, slot: string): Asset[] {
  const fits = fitting(product, film, doc, slot)
  const { own } = placeOfSlot(film, doc, slot)
  const chosen = film.devices
    .filter((d) => shapeOf(bySlot(d.device, slot)) === shapeOf(own))
    .map((d) => doc.devices[inFilm(film, d.id)]?.device)
    .find(Boolean)
  const of = chosen && DEVICES[chosen].of
  const wanted = of === 'apple' ? 'ios' : of === 'android' ? 'android' : undefined
  const one = fits.find((a) => a.platform === wanted)?.platform ?? fits.find((a) => a.platform)?.platform
  // A GIF stands still in a film, so it is only used when chosen.
  return fits.filter((a) => (isVideo(a) || a.kind === 'screenshot') && (!a.platform || a.platform === one))
}

/** The device the user chose, if it can be there. */
function chosenDevice(film: Film, doc: FilmDocument, own: FilmDevice) {
  const device = doc.devices[inFilm(film, own.id)]?.device
  return device && choicesAt(own).includes(device) ? device : undefined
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
  return withKeys(dressedFilm(film, doc, as, brand), keysIn(film, doc))
}
/** The same without what was changed of its movements. */
function dressedFilm(film: Film, doc: FilmChanges, as: { id: string; name: string }, brand?: Product['brand']): Film {
  const look = LookId.safeParse(doc.looks[film.id])
  const font = doc.fonts?.[film.id]
  const painted = Object.keys(doc.theme[film.id] ?? {}).length > 0
  // The one for the other screen is not made along with it.
  const { otherScreen: _, ...alone } = withSwitches(film, keysIn(film, doc))
  return {
    ...(as.id === film.id ? { ...alone, ...(film.otherScreen ? { otherScreen: film.otherScreen } : {}) } : alone),
    ...(film.story && painted ? { story: {} } : {}),
    ...(film.type && font ? { type: { ...film.type, font: fontId(font) } } : {}),
    id: as.id,
    name: as.name,
    stage: { ...film.stage, ...(look.success && looksOf(film).includes(look.data) ? { look: look.data } : {}) },
    theme:
      brand && painted
        ? themeOf({ brand }, film, doc)
        : { ...film.theme, ...(doc.theme[film.id] as Partial<FilmTheme>) },
    devices: film.devices.map((d) => {
      const device = chosenDevice(film, doc, d)
      const { body, fold } = doc.devices[inFilm(film, d.id)] ?? {}
      const further = doc.moved?.[inFilm(film, d.id)]
      return {
        ...d,
        ...(device ? standingIn(d, device) : {}),
        ...(body ? { body } : {}),
        ...(fold === undefined ? {} : { fold }),
        ...(isMoved(further) ? { moved: bothMoved(d.moved ?? NOT_MOVED, further) } : {}),
      }
    }),
  }
}
/**
 * The preset with the user's changes, on the devices of the platform that each capture came from, its folding phones by
 * the screen that is on where they rest.
 */
function filmWith(product: Product, film: Film, made: Film, doc: FilmChanges, media: PlannedFilm['media']): Film {
  return {
    ...made,
    theme: themeOf(product, film, doc),
    devices: made.devices.map((d) => {
      const own = film.devices.find((o) => o.id === d.id)!
      // In a story the first capture may be left out. The others are of the same platform.
      const on = media[d.slot] ?? (film.story ? Object.values(media).find(Boolean) : ofOther(product, film, doc, d))
      return chosenDevice(film, doc, own) ? d : { ...d, device: asItComes(product, on, d.device, choicesAt(d)) }
    }),
  }
}
/** What says which folding phone it is where the screen that is on has no capture: the one on its other screen. */
function ofOther(product: Product, film: Film, doc: FilmDocument, { slot }: FilmDevice): Asset | undefined {
  const other = bothBy(slot).find((s) => s !== slot)
  const asset = other ? mediaFor(product, film, doc, other) : undefined
  return asset?.device ? { ...asset, device: bySlot(asset.device, slot) } : asset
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
/**
 * The document without its changes to one film, in both of its layouts where it has two. What is on its screens stays,
 * and so do its words.
 */
export function withoutFilmChanges(doc: FilmChanges, film: Pick<Film, 'id' | 'otherScreen'>): FilmChanges {
  const isIts = (id: string) => id === film.id || id === film.otherScreen
  const ofIts = (key: string) => isIts(key.slice(key.indexOf('@') + 1))
  return {
    ...doc,
    ...(doc.keys ? { keys: without(doc.keys, ofIts) } : {}),
    ...(doc.fonts ? { fonts: without(doc.fonts, isIts) } : {}),
    ...(doc.moved ? { moved: without(doc.moved, ofIts) } : {}),
    theme: without(doc.theme, isIts),
    looks: without(doc.looks, isIts),
    devices: without(doc.devices, ofIts),
  }
}
/**
 * The document once the preset `to` holds what was changed of `from`, which may be the same one. What is on the screens
 * and its words go along. So does a device someone chose, as it would otherwise follow the capture again.
 */
export function withFilmKept(doc: FilmChanges, from: Film, to: Pick<Film, 'id'>): FilmChanges {
  const along = <T>(all: Record<string, T>) =>
    Object.entries(all).flatMap(([key, value]): [string, T][] => {
      const name = key.endsWith(inFilm(from, '')) && key.slice(0, -inFilm(from, '').length)
      return name === false ? [] : [[inFilm(to, name), value]]
    })
  // The captures of a phone's other screen are with its other layout, which the one saved from it does not have.
  const captures = <T>(all: Record<string, T>) =>
    to.id === from.id
      ? {}
      : Object.fromEntries([
          ...screensOf(from).flatMap((slot) => {
            const key = onScreen(from, slot)
            return key in all ? [[inFilm(to, slot), all[key] as T]] : []
          }),
          // Those of single scenes.
          ...from.shots.flatMap((shot) =>
            from.devices.flatMap((d) =>
              sidesOf(d).flatMap((side) => {
                const key = screenKey(from, shot.id, d.id, side)
                return key in all ? [[screenKey(to, shot.id, d.id, side), all[key] as T]] : []
              }),
            ),
          ),
        ])
  const rest = withoutFilmChanges(doc, from)
  const devices = along(doc.devices).flatMap(([key, { device }]) => (device ? [[key, { device }] as const] : []))
  return {
    ...rest,
    filmId: to.id,
    devices: { ...rest.devices, ...Object.fromEntries(devices) },
    slots: { ...doc.slots, ...captures(doc.slots) },
    starts: { ...doc.starts, ...captures(doc.starts) },
    ...(doc.words ? { words: { ...doc.words, ...Object.fromEntries(along(doc.words)) } } : {}),
    ...(doc.points ? { points: { ...doc.points, ...Object.fromEntries(along(doc.points)) } } : {}),
  }
}

/** The device that a slot is on. */
const shownAt = (film: Film, slot: string): DeviceId =>
  film.devices.find((d) => d.slot === slot || film.shots.some((s) => s.slots[d.id] === slot))!.device
/**
 * The film with its folding phones going as far as they have something to show: one with only a capture of its inner
 * screen sets out at 91 degrees, and one with only an outer one stops at 90. Where a phone rests is never changed: there
 * a missing capture is asked for.
 */
function hinged(product: Product, film: Film, doc: FilmDocument, made: Film, media: PlannedFilm['media']) {
  const [hinges, behind]: [PlannedFilm['hinges'], PlannedFilm['behind']] = [{}, {}]
  const hingeAt = (d: FilmDevice, slot: string) => {
    for (const other of bothBy(slot))
      if (!(other in media) && !(other in behind)) behind[other] = mediaBehind(product, film, doc, other, d.device)
    const has = (side: Side) => !!(media[slotBy(slot, side)] ?? behind[slotBy(slot, side)])
    return hingeWith(d.device, d.fold, { cover: has('cover'), inner: has('inner') })
  }
  for (const d of made.devices) {
    const hinge = hingeAt(d, d.slot)
    if (hinge) hinges[d.id] = hinge
  }
  const lacking = new Map<string, Hinge>()
  const within = hingedWithin(made, (shot, d) => {
    const slot = shot.slots[d.id] ?? d.slot
    const { least, most, lacks, ...hinge } = hingeAt(d, slot)!
    if (!lacks || !media[slot]) return [0, 180]
    const [from, to] = hingeIn(shot, d)!
    if (from < least || to > most) lacking.set(d.id, { ...hinge, least, most, lacks })
    return [least, most]
  })
  const stops = [...lacking.values()].map(
    ({ least, lacks }): Issue => ({
      level: 'warning',
      rule: 'one-screen',
      message: `The phone ${least ? `starts at ${least}°, as its outer` : `stops at ${OPENS}°, as its inner`} screen has nothing to show. It ${neededOn(lacks!)}.`,
    }),
  )
  return { made: within, hinges, behind, stops }
}

/** A film as someone changed it, before captures say which devices it is on. */
const stagedFilm = (product: Product, film: Film, doc: FilmChanges) =>
  withOwnScreens(film, atRest(dressedFilm(film, doc, film)), doc, (slot) => mediaFor(product, film, doc, slot)?.id)
/**
 * The film with every phone that rests shut and opens in some scene framed as an open one, or it would reach past the
 * picture there. It goes on doing what it did, only counted from flat. `moved` is the film that says which phones open.
 */
function framedOpen(film: Film, moved = film): Film {
  const opens = moved.devices.filter((d) => {
    const rest = hingeOf(d.device, d.fold)
    if (rest === undefined || rest > OPENS) return false
    return moved.shots.some((s) => !s.hide.includes(d.id) && hingeIn(s, d)![1] > OPENS)
  })
  if (!opens.length) return film
  const shots = film.shots.map((shot) => {
    const moves = { ...shot.moves }
    for (const d of opens) {
      const less = hingeOf(d.device, d.fold)! - 180
      const end = (at: Offset | undefined): Offset => ({ ...STILL, ...at, fold: (at?.fold ?? 0) + less })
      const { from, to, ...how } = moves[d.id] ?? { ease: 'linear' as const, start: 0, end: 1 }
      moves[d.id] = { from: end(from), to: end(to), ...how }
    }
    return { ...shot, moves }
  })
  const isOpen = (id: string) => opens.some((d) => d.id === id)
  return atRest({ ...film, shots, devices: film.devices.map((d) => (isOpen(d.id) ? { ...d, fold: 180 } : d)) })
}
const STILL: Offset = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, spin: 0 }
/** How far a folding phone can go in one shot of a planned film, by what there is for its screens there. */
export function hingeThere(
  product: Product,
  film: Film,
  doc: FilmChanges,
  planned: PlannedFilm,
  nth: number,
  id: string,
) {
  const d = planned.job.film.devices.find((d) => d.id === id)!
  const slot = planned.job.film.shots[nth]!.slots[id] ?? d.slot
  const has = (side: Side) => {
    const on = slotBy(slot, side)
    return !!(planned.media[on] ?? planned.behind[on] ?? mediaBehind(product, film, doc, on, d.device))
  }
  return hingeWith(d.device, d.fold, { cover: has('cover'), inner: has('inner') })
}

/**
 * The plan of a picture while a hand opens or shuts one of its phones: with what is on both screens, so that one can
 * fade into the other. A phone with something on one screen only stays as it is.
 */
export function withHeld(planned: PlannedFilm, device: string | undefined): PlannedFilm {
  const { job, media, behind } = planned
  const own = job.film.devices.find((d) => d.id === device)
  const other = own && bothBy(own.slot).find((slot) => slot !== own.slot)
  const asset = other && behind[other]
  if (!own || !asset || !media[own.slot]) return planned
  return {
    ...planned,
    job: {
      ...job,
      slots: { ...job.slots, [other]: asset.hash },
      ...(asset.fit ? { fits: { ...job.fits, [other]: asset.fit } } : {}),
      held: own.id,
    },
    media: { ...media, [other]: asset },
  }
}
/** Whether a device was switched on in a scene that the preset leaves it out of. */
const isSwitchedOn = (film: Film, doc: FilmChanges, scene: string, device: string) =>
  keysIn(film, doc)(scene, device)?.off === 0 && !!film.shots.find((s) => s.id === scene)?.hide.includes(device)
const hasSwitchedOn = (film: Film, doc: FilmChanges) =>
  !film.kit && film.shots.some((s) => s.hide.some((d) => isSwitchedOn(film, doc, s.id, d)))
/** The film as it is made, without the devices that someone switched on. */
const withoutSwitches = (made: Film, film: Film, doc: FilmChanges, places: readonly string[]): Film => ({
  ...made,
  shots: made.shots.map((s, nth) => {
    const isOn = (id: string) => !s.hide.includes(id) && isSwitchedOn(film, doc, places[nth]!, id)
    const hidden = made.devices.map((d) => d.id).filter((id) => s.hide.includes(id) || isOn(id))
    return hidden.length > s.hide.length ? { ...s, hide: hidden } : s
  }),
})
export function planFilm(product: Product, film: Film, doc: FilmChanges): PlannedFilm {
  const media: PlannedFilm['media'] = {}
  const slots: Record<string, string> = {}
  const fits: Record<string, Fit> = {}
  const starts: Record<string, number> = {}
  const show = (slot: string, asset: Asset | undefined) => {
    // A story leaves out what it has nothing for, so only a screen that someone emptied is worth a word.
    if (asset || !film.story || choiceOn(film, doc, slot) === null) media[slot] = asset
    if (!asset) return
    slots[slot] = asset.hash
    if (asset.fit) fits[slot] = asset.fit
    const start = startOn(film, doc, slot)
    if (start?.at && start.asset === asset.id && isVideo(asset)) starts[slot] = start.at
  }
  const staged = stagedFilm(product, film, doc)
  const all = slotsNamed(staged)
  for (const slot of all) show(slot, mediaFor(product, film, doc, slot))
  const empty = film.story && all.some((s) => media[s]) ? undefined : all.find((s) => !media[s])
  const dressed = filmWith(product, film, staged, doc, media)
  const told = film.shots.some((s) => s.words)
    ? toldFor(
        product,
        dressed,
        media,
        (key) => doc.words?.[inFilm(film, key)],
        (shot) => doc.points?.[inFilm(film, shot)],
      )
    : undefined
  const asMade = told?.film ?? dressed
  const places = told?.places ?? asMade.shots.map((s) => s.id)
  // Only now, as a story frames its scenes by what there is to say.
  const moved = withKeys(asMade, keysIn(film, doc), places)
  const { made, hinges, behind, stops } = hinged(product, film, doc, moved, media)
  const before = moved === asMade && !hasSwitchedOn(film, doc) ? undefined : withoutSwitches(asMade, film, doc, places)
  // A phone that opens on camera shows its other screen as well.
  for (const slot of slotsOf(moved)) if (!(slot in media)) show(slot, behind[slot])
  const logo = Object.values(told?.say ?? {}).some((s) => s.logo)
    ? product.assets.find((a) => a.id === product.brand.logoAssetId)
    : undefined
  const still = film.kit === STUDIO
  const kind = kindOf(film)
  const chosen = doc.export ?? qualityOf({ documents: {}, cinematics: doc }, kind)
  const quality: Quality = made.stage.look === 'flat' ? { ...chosen, light: 'quick' } : chosen
  const { resolution, fps } = quality
  // Each size and speed has its own file, so one never replaces another. The usual ones go without a name.
  const as = still
    ? `${resolution === '4k' ? '' : `-${resolution}`}.png`
    : `${resolution === '1080p' ? '' : `-${resolution}`}${fps === 30 ? '' : `-${fps}fps`}.mp4`
  /** Every capture with the device it is seen on. */
  const on = made.shots.flatMap((shot) =>
    made.devices.flatMap((d) =>
      shot.hide.includes(d.id)
        ? []
        : (sidesIn(shot, d) ?? [undefined]).flatMap((side) => {
            const slot = shot.slots[d.id] ?? d.slot
            const asset = media[side ? slotBy(slot, side) : slot]
            return asset ? [{ asset, device: side ? deviceBy(d.device, side) : d.device }] : []
          }),
    ),
  )
  return {
    job: {
      film: doc.keys ? framedOpen(made) : made,
      ...(before ? { base: framedOpen(hinged(product, film, doc, before, media).made, made) } : {}),
      slots,
      ...(Object.keys(fits).length ? { fits } : {}),
      starts,
      ...(told ? { say: told.say } : {}),
      ...(logo ? { logo: logo.hash } : {}),
    },
    made: asMade,
    places,
    media,
    hinges,
    behind,
    ...(logo ? { logo } : {}),
    ...(empty ? { missing: neededOn(shownAt(made, empty), `${still ? '' : 'recording or '}screenshot`) } : {}),
    lent: areLent(product, on),
    issues: [
      ...misfits(on),
      ...otherSystems(on),
      ...stops,
      ...(told && !empty ? told.issues : []),
      ...appleNote(
        made.devices.map((d) => d.device),
        still ? 'this picture' : 'this film',
      ),
    ],
    kind,
    quality,
    folder: folderOf(
      still ? 'mockups' : CINEMATICS,
      made.devices.map((d) => d.device),
    ),
    files: FORMAT_IDS.filter((f) => !doc.skip.includes(f)).map((format) => ({
      format,
      name: `${stemOf(film)}-${format}${as}`,
      ...sizeOf(kind, format, resolution),
    })),
  }
}
/**
 * One device by itself, on the page where people choose one. It is always that device, whatever the first capture is for,
 * and shows a screenshot of its own rather than the start of a recording.
 */
export function planPortrait(product: Product, device: DeviceId, ground: string): PlannedFilm {
  const film = portraitOf(device, ground)
  const shots = capturesShown(product, device).filter((a) => !isVideo(a))
  const devices = Object.fromEntries(film.devices.map(({ id }) => [inFilm(film, id), { device }]))
  return planFilm(shots.length ? { ...product, assets: shots } : product, film, FilmDocument.parse({ devices }))
}

/** First what shows captures of its own devices, then what shows those of others, then what lacks something. */
export const byReady = (a: Pick<PlannedFilm, 'missing' | 'lent'>, b: Pick<PlannedFilm, 'missing' | 'lent'>) => {
  const [x, y] = [a, b].map((one) => (one.missing ? 2 : Number(one.lent))) as [number, number]
  return x - y
}
/**
 * Every film, ours and the user's own, with what this product lacks for it; those that it is ready for come first. The
 * user's own choices do not count, so that editing never moves a film in the list.
 */
export const listFilms = (product: Product, mine: readonly Film[] = []) =>
  [...allFilms, ...mine]
    .map((film) => {
      const { missing, lent, job } = planFilm(product, film, { ...filmDocument(product), slots: {} })
      return { film, missing, lent, seconds: secondsOf(job.film) }
    })
    .sort(byReady)
/** The film the user chose, or the first one this product can fill: one without words, as before there were others. */
export const filmOf = (product: Product, mine: readonly Film[] = []): Film =>
  [...allFilms, ...mine].find((f) => f.id === product.cinematics.filmId) ??
  listFilms(product).find(({ film }) => films.includes(film))!.film
