/**
 * Mockups in real light: scenes that stand still. A scene is a film of one shot, so what a user changes in one is kept
 * beside the changes to films, by the scene's id. Only which one is chosen, and which sizes are off, stands with the
 * kits. For people and agents they are mockups like the simple ones, on one list.
 */
import {
  bothBy,
  bothMoved,
  canLean,
  type Film,
  FORMAT_IDS,
  type FormatId,
  isMoved,
  type Moved,
  NOT_MOVED,
  PICTURES,
  STUDIO,
  scenes,
} from '@storelit/films'
import { MOCKUPS } from '@storelit/kits'
import { type KitDocument, LayerEdit, type Product } from '@storelit/schema'
import type { StageId } from './address'
import { byReady, type FilmChanges, inFilm, onScreen, type PlannedFilm, planFilm } from './film'
import { emptyDocument } from './index'
import { qualityOf, withQuality } from './quality'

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
    return `${who} ${f.on ? `stays on "${f.on}"` : 'goes 3 each way at most, and not into a wall'}, so it was moved less far: "right" ${f.right}, "near" ${f.near}.`
  if (f.is === 'away') return `${at}${who} shows its back or its edge. Its screen is turned away.`
  if (f.is === 'outside') return `${at}${who} is outside the picture.`
  if (f.is === 'hidden') return `${at}something hides ${percent(f.part)} of the screen of ${who}.`
  if (f.is === 'turned') return `${at}${who} is turned ${f.degrees}° away, so its screen is hard to read.`
  if (f.is === 'cut') return `${at}${percent(f.part)} of the screen of ${who} is outside the picture.`
  if (f.is === 'stuck') return `${who} stands partly inside "${f.other}". Move one of them.`
  return `${who} hangs ${f.gap.toFixed(2)} above what is under it. Lower its "y".`
}
/** What a person is told, who sees the picture and has the controls: every fault once, with the sizes it is in. */
export function toldToPeople(
  found: readonly Fault[],
  sizes: readonly FormatId[],
  called = (id: string) => id.replace(/-/g, ' '),
): string[] {
  const said = new Map<string, FormatId[]>()
  for (const f of found) {
    if (f.is === 'held') continue
    const name = 'device' in f ? called(f.device) : ''
    const who = `${name.charAt(0).toUpperCase()}${name.slice(1)}`
    const words = {
      small: () => 'The screens are very small.',
      away: () => `${who}: its screen is turned away.`,
      outside: () => `${who}: outside the picture.`,
      hidden: () => `${who}: something is in front of its screen.`,
      turned: () => `${who}: turned so far that its screen is hard to read.`,
      cut: () => `${who}: a part of its screen is outside the picture.`,
      stuck: () => `${who}: stands partly inside “${'other' in f ? called(f.other) : ''}”.`,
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

/** How far a device of a realistic mockup can be turned about, so that some of its screen is still seen. */
export const turnsOf = (scene: Film, { place }: Pick<Film['devices'][number], 'place'>): readonly [number, number] => {
  const from = scene.shots[0]!.from.yaw
  return place.pitch < 45 ? [from - 80, from + 80] : [-180, 180]
}
export const LEANS = [0, 60] as const

/** Numbers as they are kept, without the noise that sums of tenths have. */
const tidy = (n: number) => Math.round(n * 1e4) / 1e4 || 0
const within = (n: number, [from, to]: readonly [number, number]) => Math.min(to, Math.max(from, n))
/** How a device of a scene stands as people read it. Angles are its own and the scene's together. */
export interface Stand {
  turn: number
  /** From the one end to the other, wide enough for where it is now. */
  turns: readonly [number, number]
  /** Missing where it stands flat or lies. */
  lean?: number
  leans: readonly [number, number]
  /** In units of ten centimetres from where the scene has it. */
  right: number
  near: number
}
const wide = (now: number, [from, to]: readonly [number, number]) => [Math.min(from, now), Math.max(to, now)] as const
/** `spot` is where it really stands, where that is known: what it stands on may have stopped it. */
export function standOf(
  scene: Film,
  own: Film['devices'][number],
  asked: Moved,
  spot?: Pick<Moved, 'right' | 'near'>,
): Stand {
  const [yaw, pitch] = [tidy(own.place.yaw + asked.turn), tidy(own.place.pitch + asked.lean)]
  return {
    turn: yaw,
    turns: wide(yaw, turnsOf(scene, own)),
    ...(canLean(own) ? { lean: pitch } : {}),
    leans: wide(pitch, LEANS),
    right: tidy((spot ?? asked).right),
    near: tidy((spot ?? asked).near),
  }
}
/** What of a device's place someone changes: one of its angles, as people read it, or where it is on the floor. */
export type Standing = { turn: number } | { lean: number } | Pick<Moved, 'right' | 'near'>
/**
 * How far a device is moved in all once a part of that is changed, within its limits. A turn may push it back onto what
 * it stands on: turning back brings it to where it was, as that is not forgotten until it is moved itself.
 */
export function movedOn(scene: Film, own: Film['devices'][number], asked: Moved, to: Standing): Moved {
  const { turns, leans } = standOf(scene, own, asked)
  return {
    ...asked,
    ...('turn' in to ? { turn: tidy(within(to.turn, turns) - own.place.yaw) } : {}),
    ...('lean' in to ? { lean: canLean(own) ? tidy(within(to.lean, leans) - own.place.pitch) : 0 } : {}),
    ...('right' in to ? to : {}),
  }
}
/** The changes with a device moved that far in all. Kept is only what is further than the scene itself has it. */
export function withMoved(doc: FilmChanges, scene: Film, own: Film['devices'][number], all: Moved): FilmChanges {
  const base = own.moved ?? NOT_MOVED
  const further = bothMoved(all, { right: -base.right, near: -base.near, turn: -base.turn, lean: -base.lean })
  return { ...doc, moved: { ...doc.moved, [inFilm(scene, own.id)]: further } }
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
  export: qualityOf(product, 'mockup'),
})
/**
 * Whether anything was changed about a device, apart from its hinge: where it stands, what it shows and where that
 * starts. `layouts` are the scene and, on a foldable, the one for its other screen, as each keeps its own.
 */
export const isOwn = (doc: FilmChanges, layouts: readonly Film[], id: string) =>
  keysOf(layouts, id).some(
    ({ device, slot }) => isMoved(doc.moved?.[device]) || slot in doc.slots || !!doc.starts[slot]?.at,
  )
/**
 * The document without any of that, and with the hinge at the angle of the scene, or at `fold`: where another phone keeps
 * the picture in the layout that this one does not come in.
 */
export function asItCame(doc: FilmChanges, layouts: readonly Film[], id: string, fold?: number): FilmChanges {
  const next = {
    ...doc,
    devices: { ...doc.devices },
    moved: { ...doc.moved },
    slots: { ...doc.slots },
    starts: { ...doc.starts },
  }
  for (const { device, slot } of keysOf(layouts, id)) {
    const { fold: _, ...own } = next.devices[device] ?? {}
    const rest = fold === undefined ? own : { ...own, fold }
    if (Object.keys(rest).length) next.devices[device] = rest
    else delete next.devices[device]
    delete next.moved[device]
    delete next.slots[slot]
    delete next.starts[slot]
  }
  return next
}
/** The document without an angle for any hinge, for when all of them are as they come. */
export function withoutAngles(doc: FilmChanges, layouts: readonly Film[]): FilmChanges {
  const devices = { ...doc.devices }
  for (const film of layouts)
    for (const { id } of film.devices) {
      const { fold: _, ...rest } = devices[inFilm(film, id)] ?? {}
      if (Object.keys(rest).length) devices[inFilm(film, id)] = rest
      else delete devices[inFilm(film, id)]
    }
  return { ...doc, devices }
}
const keysOf = (layouts: readonly Film[], id: string) =>
  layouts.flatMap((film) =>
    film.devices
      .filter((d) => d.id === id)
      .flatMap((d) => bothBy(d.slot).map((slot) => ({ device: inFilm(film, id), slot: onScreen(film, slot) }))),
  )
/** The product with such a document kept, and its scene as the mockup on show. Films stay as they are. */
export function withStudioDocument(before: Product, doc: FilmChanges): Product {
  const product = doc.export ? withQuality(before, 'mockup', doc.export) : before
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

/** Every scene, ours and the user's own, with what this product lacks for it; those that it is ready for come first. */
export const listScenes = (product: Product, mine: readonly Film[] = []) =>
  [...scenes, ...mine]
    .map((film) => {
      const { missing, lent } = planFilm(product, film, { ...studioDocument(product), slots: {} })
      return { film, missing, lent }
    })
    .sort(byReady)
/** The canvases that an export of mockups leaves out. Flat ones are planned like a kit, which keeps that by picture. */
export const skippedIn = (product: Product, kit: StageId, isFlat = false): FormatId[] =>
  FORMAT_IDS.filter((f) =>
    kit === 'cinematics'
      ? product.cinematics.skip.includes(f)
      : isFlat
        ? product.documents[MOCKUPS.id]?.disabled.some((id) => id.startsWith(`${f}/`))
        : product.documents[STUDIO]?.disabled.includes(f),
  )
/** The product with other ones left out. For mockups that is one choice, in whatever light they stand. */
export function withSkipped(product: Product, kit: StageId, skip: readonly FormatId[]): Product {
  if (kit === 'cinematics') return { ...product, cinematics: { ...product.cinematics, skip: [...skip] } }
  const { [STUDIO]: lit, [MOCKUPS.id]: flat, ...others } = product.documents
  const empty = emptyDocument((flat ?? lit)?.templateId ?? '')
  return {
    ...product,
    documents: {
      ...others,
      [STUDIO]: { ...(lit ?? empty), disabled: [...skip] },
      [MOCKUPS.id]: { ...(flat ?? empty), disabled: skip.map((f) => `${f}/main#0`) },
    },
  }
}
/** The scene that is the mockup on show. None when that is a simple one. */
export function sceneOf(product: Product, mine: readonly Film[] = []): Film | undefined {
  // Scenes used to have a place of their own, with its own choice.
  const chosen = product.documents[MOCKUPS.id] ?? product.documents[STUDIO]
  return [...scenes, ...mine].find((f) => f.id === chosen?.templateId)
}
