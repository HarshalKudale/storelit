/** What a product's film is made of: the preset with the user's changes, and what plays on each screen. */
import { type Film, type FilmTheme, FORMAT_IDS, type FormatId, films, LookId } from '@assetkit/films'
import type { Issue } from '@assetkit/kits'
import { type Asset, DEVICES, type FilmDocument, familyOf, type Product, type Shape } from '@assetkit/schema'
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

/** What can be on a screen of this slot: recordings first, since a film is there to show movement. */
export function filmCandidates(product: Product, slot: string): Asset[] {
  const fits = product.assets.filter((a) => a.kind !== 'logo' && shapeOfAsset(product, a) === shapeIn(slot))
  // A GIF stands still in a film, so it is only used when chosen.
  return [...fits.filter(isVideo), ...fits.filter((a) => a.kind === 'screenshot')]
}
function mediaFor(product: Product, film: Film, doc: FilmDocument, slot: string): Asset | undefined {
  const chosen = doc.slots[inFilm(film, slot)]
  if (chosen === null) return undefined
  const asset = chosen && product.assets.find((a) => a.id === chosen)
  if (asset) return asset
  const fits = filmCandidates(product, slot)
  return fits[(Number(slot.split('.')[1]) - 1) % fits.length]
}

/** The preset with the user's colours and devices. A device only ever gives way to one that stands the same way. */
export function filmWith(film: Film, doc: FilmDocument): Film {
  const look = LookId.safeParse(doc.looks[film.id])
  return {
    ...film,
    stage: { ...film.stage, ...(look.success ? { look: look.data } : {}) },
    theme: { ...film.theme, ...(doc.theme[film.id] as Partial<FilmTheme>) },
    devices: film.devices.map((d) => {
      const { device, body } = doc.devices[inFilm(film, d.id)] ?? {}
      const fits = device && familyOf(device) === familyOf(d.device)
      return { ...d, ...(fits ? { device } : {}), ...(body ? { body } : {}) }
    }),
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
  const made = filmWith(film, doc)
  return {
    job: { film: made, slots, starts },
    media,
    ...(empty ? { missing: `needs a ${shapeIn(empty)} recording or screenshot` } : {}),
    issues: usesAppleStyle(made)
      ? [
          {
            level: 'warning',
            rule: 'apple-style',
            message:
              'Apple’s marketing guidelines object to 3D imitations of its products. Check them before publishing a film with an Apple-style device.',
          },
        ]
      : [],
    files: FORMAT_IDS.filter((f) => !doc.skip.includes(f)).map((format) => ({
      format,
      // Each size and speed has its own file, so one never replaces another.
      name: `${film.id}-${format}${doc.resolution === '4k' ? '-4k' : ''}${doc.fps === 60 ? '-60fps' : ''}.mp4`,
    })),
  }
}
export const usesAppleStyle = (film: Film) => film.devices.some((d) => DEVICES[d.device].of === 'apple')

/**
 * Every film with what this product lacks for it; those that lack nothing come first. The user's own choices do not
 * count, so that editing never moves a film in the list.
 */
export const listFilms = (product: Product) =>
  films
    .map((film) => ({ film, missing: planFilm(product, film, { ...product.cinematics, slots: {} }).missing }))
    .sort((a, b) => Number(!!a.missing) - Number(!!b.missing))
/** The film the user chose, or the first one this product can fill. */
export const filmOf = (product: Product): Film =>
  films.find((f) => f.id === product.cinematics.filmId) ?? listFilms(product)[0]!.film
