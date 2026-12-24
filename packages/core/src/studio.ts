/**
 * Mockups in real light: scenes that stand still. A scene is a film of one shot, so what a user changes in one is kept
 * beside the changes to films, by the scene's id. Only which one is chosen, and which sizes are off, stands with the
 * kits. For people and agents they are mockups like the simple ones, on one list.
 */
import { type Film, type FormatId, isMoved, PICTURES, STUDIO, scenes } from '@storelit/films'
import { MOCKUPS } from '@storelit/kits'
import { type KitDocument, LayerEdit, type Product } from '@storelit/schema'
import { type FilmChanges, inFilm, type PlannedFilm, planFilm } from './film'
import { emptyDocument } from './index'

/** How a device is seen in a picture, measured on the set by the page that draws it. */
export interface Seen {
  format: FormatId
  device: string
  /** Part of its screen that lies within the picture, 0 to 1. */
  inside: number
  /** Part of that which something else hides. */
  hidden: number
  /** Part of the picture that its screen takes up. */
  size: number
  /** Degrees that its screen is turned away from the camera. */
  turned: number
}
export interface Faults {
  seen: Seen[]
  /** In words, the ones worth changing something for. */
  problems: string[]
}
/** Something wrong with a scene, in one size or, without `format`, in all. Lengths are in units of ten centimetres. */
export type Fault = { format?: FormatId } & (
  | { is: 'small'; part: number }
  | { is: 'away'; device: string }
  | { is: 'outside'; device: string }
  | { is: 'hidden'; device: string; part: number }
  | { is: 'cut'; device: string; part: number }
  | { is: 'turned'; device: string; degrees: number }
  | { is: 'stuck'; device: string; other: string }
  | { is: 'floats'; device: string; gap: number }
  /** It could not go as far as it was moved. */
  | { is: 'held'; device: string; on?: string; right: number; near: number }
)
/** Where a device stands now, and how far it can go each way until what it stands on ends or something is in its way. */
export interface Room {
  right: number
  near: number
  /** From the furthest left to the furthest right, and from the back to the front. */
  across: readonly [number, number]
  along: readonly [number, number]
}
export interface Looked {
  found: Fault[]
  /** By device. */
  room: Record<string, Room>
}
const percent = (n: number) => `${Math.round(n * 100)}%`
/** A fault as an agent hears it, with the value to change. */
export function toldToAgent(f: Fault): string {
  const at = f.format ? `${f.format}: ` : ''
  if (f.is === 'small') return `${at}the screens take up only ${percent(f.part)} of the picture. Raise "fill".`
  const who = `"${f.device}"`
  if (f.is === 'held')
    return `${who} stays on ${f.on ? `"${f.on}"` : 'its surface'}, so it was moved less far: "right" ${f.right}, "near" ${f.near}.`
  if (f.is === 'away') return `${at}${who} shows its back or its edge. Its screen is turned away.`
  if (f.is === 'outside') return `${at}${who} is outside the picture.`
  if (f.is === 'hidden') return `${at}something hides ${percent(f.part)} of the screen of ${who}.`
  if (f.is === 'turned') return `${at}${who} is turned ${f.degrees}° away, so its screen is hard to read.`
  if (f.is === 'cut') return `${at}${percent(f.part)} of the screen of ${who} is outside the picture.`
  if (f.is === 'stuck') return `${who} stands partly inside "${f.other}". Move one of them.`
  return `${who} hangs ${f.gap.toFixed(2)} above what is under it. Lower its "y".`
}
/** What a person is told, who sees the picture and has the controls: every fault once, with the sizes it is in. */
export function toldToPeople(found: readonly Fault[], sizes: readonly FormatId[]): string[] {
  const said = new Map<string, FormatId[]>()
  for (const f of found) {
    if (f.is === 'held') continue
    // What is cut off or turned away takes up little of the picture, but that is not what is wrong with it.
    if (f.is === 'small' && found.some((o) => o.is !== 'small' && o.format === f.format)) continue
    const name = 'device' in f ? f.device.replace(/-/g, ' ') : ''
    const who = `${name.charAt(0).toUpperCase()}${name.slice(1)}`
    const words = {
      small: () => 'The screens are very small.',
      away: () => `${who}: its screen is turned away.`,
      outside: () => `${who}: outside the picture.`,
      hidden: () => `${who}: something is in front of its screen.`,
      turned: () => `${who}: turned so far that its screen is hard to read.`,
      cut: () => `${who}: a part of its screen is outside the picture.`,
      stuck: () => `${who}: stands partly inside “${'other' in f ? f.other.replace(/-/g, ' ') : ''}”.`,
      floats: () => `${who}: hangs above what is under it.`,
    }[f.is]()
    said.set(words, [...(said.get(words) ?? []), ...(f.format ? [f.format] : [])])
  }
  return [...said].map(([words, where]) =>
    where.length && where.length < sizes.length
      ? `${words} (${where.map((id) => PICTURES[id].name).join(', ')})`
      : words,
  )
}

/**
 * The user's changes as a film's are: the chosen scene is its film. How far devices were moved is kept as places of
 * layers, which a version from before that can read too.
 */
export const studioDocument = (product: Product): FilmChanges => ({
  ...product.cinematics,
  moved: Object.fromEntries(
    Object.entries(product.documents[STUDIO]?.layers ?? {}).flatMap(([id, all]) =>
      Object.entries(all).map(([device, { dx, dy, pose }]) => [
        inFilm({ id }, device),
        { right: dx, near: dy, turn: pose?.yaw ?? 0, lean: pose?.pitch ?? 0 },
      ]),
    ),
  ),
  filmId: product.documents[STUDIO]?.templateId ?? '',
  skip: product.documents[STUDIO]?.disabled ?? [],
  // The settings of films, which a picture has nothing of.
  quality: 'traced',
  resolution: '1080p',
  fps: 30,
})
/** The product with such a document kept, and its scene as the mockup on show. Films stay as they are. */
export function withStudioDocument(product: Product, doc: FilmChanges): Product {
  const { theme, looks, devices, slots, starts, moved = {} } = doc
  const layers: KitDocument['layers'] = {}
  for (const [key, m] of Object.entries(moved)) {
    if (!isMoved(m)) continue
    const [device = '', id = ''] = key.split('@')
    const pose = m.turn || m.lean ? { pose: { yaw: m.turn, pitch: m.lean, spin: 0 } } : {}
    layers[id] = { ...layers[id], [device]: LayerEdit.parse({ dx: m.right, dy: m.near, ...pose }) }
  }
  return {
    ...product,
    cinematics: { ...product.cinematics, theme, looks, devices, slots, starts },
    documents: {
      ...product.documents,
      [STUDIO]: {
        ...emptyDocument(doc.filmId),
        ...product.documents[STUDIO],
        templateId: doc.filmId,
        disabled: doc.skip,
        layers,
      },
      [MOCKUPS.id]: {
        ...emptyDocument(doc.filmId),
        ...product.documents[MOCKUPS.id],
        templateId: doc.filmId,
      },
    },
  }
}

export const planScene = (product: Product, scene: Film): PlannedFilm =>
  planFilm(product, scene, studioDocument(product))

/** Every scene, ours and the user's own, with what this product lacks for it; those that lack nothing come first. */
export const listScenes = (product: Product, mine: readonly Film[] = []) =>
  [...scenes, ...mine]
    .map((film) => ({ film, missing: planFilm(product, film, { ...studioDocument(product), slots: {} }).missing }))
    .sort((a, b) => Number(!!a.missing) - Number(!!b.missing))
/** The scene that is the mockup on show. None when that is a simple one. */
export function sceneOf(product: Product, mine: readonly Film[] = []): Film | undefined {
  // Scenes used to have a place of their own, with its own choice.
  const chosen = product.documents[MOCKUPS.id] ?? product.documents[STUDIO]
  return [...scenes, ...mine].find((f) => f.id === chosen?.templateId)
}
