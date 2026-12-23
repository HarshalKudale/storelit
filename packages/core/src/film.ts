/** What a product's film is made of: the preset with the user's changes, and what plays on each screen. */
import {
  type Film,
  type FilmDevice,
  type FilmTheme,
  FORMAT_IDS,
  type FormatId,
  films,
  LookId,
  looksOf,
  STUDIO,
} from '@storelit/films'
import type { Issue } from '@storelit/kits'
import { type Asset, type FilmDocument, familyOf, type Product, type Shape } from '@storelit/schema'
import { appleNote, asItComes, misfits } from './devices'
import { shapeOfAsset } from './index'

/** Key of a device's or slot's changes. */
export const inFilm = (film: Pick<Film, 'id'>, name: string) => `${name}@${film.id}`
export const isVideo = (a: Pick<Asset, 'mime'>) => a.mime.startsWith('video/')

export interface PlannedFilm {
  /** Everything the renderer needs. Slots hold asset hashes. */
  job: { film: Film; slots: Record<string, string>; starts: Record<string, number> }
  /** What plays in each slot. */
  media: Record<string, Asset | undefined>
  /** Why it cannot be exported yet. */
  missing?: string
  /** What to know before publishing. */
  issues: Issue[]
  files: { format: FormatId; name: string }[]
}

/** Slots in the order they first appear. */
export const slotsOf = (film: Film) => [
  ...new Set([...film.devices.map((d) => d.slot), ...film.shots.flatMap((s) => Object.values(s.slots))]),
]
const shapeIn = (slot: string) => slot.split('.')[0] as Shape

/**
 * What can be on a screen of this slot: recordings first, since a film is there to show movement. In a picture that
 * stands `still` they come last.
 */
export function filmCandidates(product: Product, slot: string, still = false): Asset[] {
  const fits = product.assets.filter((a) => a.kind !== 'logo' && shapeOfAsset(product, a) === shapeIn(slot))
  // A GIF stands still in a film, so it is only used when chosen.
  const [moving, shots] = [fits.filter(isVideo), fits.filter((a) => a.kind === 'screenshot')]
  return still ? [...shots, ...moving] : [...moving, ...shots]
}
function mediaFor(product: Product, film: Film, doc: FilmDocument, slot: string): Asset | undefined {
  const chosen = doc.slots[inFilm(film, slot)]
  if (chosen === null) return undefined
  const asset = chosen && product.assets.find((a) => a.id === chosen)
  if (asset) return asset
  const fits = filmCandidates(product, slot, film.kit === STUDIO)
  return fits[(Number(slot.split('.')[1]) - 1) % fits.length]
}

/** The device the user chose. One only ever gives way to another that stands the same way. */
function chosenDevice(film: Film, doc: FilmDocument, own: FilmDevice) {
  const device = doc.devices[inFilm(film, own.id)]?.device
  return device && familyOf(device) === familyOf(own.device) ? device : undefined
}
/** A film of its own, made from one and the user's changes. Holds light, colours and devices, never files. */
export function savedFilm(film: Film, doc: FilmDocument, as: { id: string; name: string }): Film {
  const look = LookId.safeParse(doc.looks[film.id])
  return {
    ...film,
    id: as.id,
    name: as.name,
    stage: { ...film.stage, ...(look.success && looksOf(film).includes(look.data) ? { look: look.data } : {}) },
    theme: { ...film.theme, ...(doc.theme[film.id] as Partial<FilmTheme>) },
    devices: film.devices.map((d) => {
      const device = chosenDevice(film, doc, d)
      const body = doc.devices[inFilm(film, d.id)]?.body
      return { ...d, ...(device ? { device } : {}), ...(body ? { body } : {}) }
    }),
  }
}
/** The preset with the user's changes, on the devices of the platform that each capture came from. */
export function filmWith(product: Product, film: Film, doc: FilmDocument, media: PlannedFilm['media']): Film {
  const made = savedFilm(film, doc, film)
  return {
    ...made,
    devices: made.devices.map((d) => {
      const own = film.devices.find((o) => o.id === d.id)!
      return chosenDevice(film, doc, own) ? d : { ...d, device: asItComes(product, media[d.slot], d.device) }
    }),
  }
}

/** Whether the film differs from its preset in anything a preset holds. */
export const isFilmChanged = (film: Film, doc: FilmDocument) =>
  JSON.stringify(savedFilm(film, doc, film)) !== JSON.stringify(film)
const without = <T>(all: Record<string, T>, gone: (key: string) => boolean) =>
  Object.fromEntries(Object.entries(all).filter(([key]) => !gone(key)))
/** The document without its changes to one film. What is on its screens stays. */
export const withoutFilmChanges = (doc: FilmDocument, film: Pick<Film, 'id'>): FilmDocument => ({
  ...doc,
  theme: without(doc.theme, (id) => id === film.id),
  looks: without(doc.looks, (id) => id === film.id),
  devices: without(doc.devices, (key) => key.endsWith(inFilm(film, ''))),
})
/**
 * The document once the preset `to` holds what was changed of `from`, which may be the same one. What is on the screens
 * goes along. So does a device someone chose, as it would otherwise follow the capture again.
 */
export function withFilmKept(doc: FilmDocument, from: Pick<Film, 'id'>, to: Pick<Film, 'id'>): FilmDocument {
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
  }
}

export function planFilm(product: Product, film: Film, doc: FilmDocument): PlannedFilm {
  const media: PlannedFilm['media'] = {}
  const slots: Record<string, string> = {}
  const starts: Record<string, number> = {}
  for (const slot of slotsOf(film)) {
    const asset = mediaFor(product, film, doc, slot)
    media[slot] = asset
    if (!asset) continue
    slots[slot] = asset.hash
    const start = doc.starts[inFilm(film, slot)]
    if (start?.at && start.asset === asset.id && isVideo(asset)) starts[slot] = start.at
  }
  const empty = slotsOf(film).find((s) => !media[s])
  const made = filmWith(product, film, doc, media)
  const still = film.kit === STUDIO
  return {
    job: { film: made, slots, starts },
    media,
    ...(empty ? { missing: `needs a ${shapeIn(empty)} ${still ? '' : 'recording or '}screenshot` } : {}),
    issues: [
      ...misfits(
        made.shots.flatMap((shot) =>
          made.devices.flatMap(({ id, slot, device }) => {
            const asset = media[shot.slots[id] ?? slot]
            return asset && !shot.hide.includes(id) ? [{ asset, device }] : []
          }),
        ),
      ),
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
  [...films, ...mine]
    .map((film) => ({ film, missing: planFilm(product, film, { ...product.cinematics, slots: {} }).missing }))
    .sort((a, b) => Number(!!a.missing) - Number(!!b.missing))
/** The film the user chose, or the first one this product can fill. */
export const filmOf = (product: Product, mine: readonly Film[] = []): Film =>
  [...films, ...mine].find((f) => f.id === product.cinematics.filmId) ?? listFilms(product)[0]!.film
