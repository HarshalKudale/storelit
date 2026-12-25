/**
 * Choosing a device: what there is to choose from in a place, and one device for all pictures of a kind. A place takes
 * only devices like the one it was made for.
 */
import type { Film } from '@storelit/films'
import { type Artifact, type Kit, MOCKUPS } from '@storelit/kits'
import {
  anglesOf,
  type DeviceId,
  foldingOf,
  foldOf,
  type KitDocument,
  type LayerEdit,
  NO_EDIT,
  type Product,
  type Shape,
  shapeOf,
  shutOf,
  stands,
} from '@storelit/schema'
import type { Template } from '@storelit/templates'
import { alikeIn3d, deviceIn, devicesFor, type ScreenLayer } from './devices'
import { choicesAt, type FilmChanges, inFilm, planFilm } from './film'
import { type Plan, plan } from './index'

/** Devices for people to choose from. A folding phone is there once, shut: its screen is a choice of its own. */
export const listedOnce = (ids: readonly DeviceId[]) =>
  // Where only the inner screen will do, the open ones stand for themselves.
  ids.filter((id) => !foldingOf(id)?.isOpen || !ids.includes(foldingOf(id)!.shut))

/** The devices that a film or a mockup was made for. */
const castOf = (made: Film | Template): DeviceId[] =>
  'shots' in made
    ? made.devices.map((d) => d.device)
    : Object.values(made.artifacts).flatMap((scenes) =>
        scenes.flatMap((s) =>
          s.layers.flatMap((l) => (l.type === 'screen' && l.frame !== 'plain' ? [deviceIn(l)] : [])),
        ),
      )
/** For each place in a film or a mockup, every device that can be there. */
export const placesOf = (made: Film | Template): DeviceId[][] =>
  'shots' in made ? made.devices.map(choicesAt) : castOf(made).map(alikeIn3d)
/** Whether a film or a mockup is for a device. A foldable's screens each have their own. */
export const isFor = (made: Film | Template, device: DeviceId) => placesOf(made).some((ids) => ids.includes(device))
/** The same for a device on a list for people, where a foldable stands for both of its screens. */
export const isForEither = (made: Film | Template, device: DeviceId) =>
  isFor(made, device) || isFor(made, otherOf(device))
/** What is for one device: first where nothing else is needed, then where it stands among others. Otherwise as they were. */
export function madeForDevice<T>(list: readonly T[], of: (t: T) => Film | Template, device: DeviceId): T[] {
  const own = list.filter((t) => isForEither(of(t), device))
  const alone = (t: T) => placesOf(of(t)).every((ids) => ids.includes(device) || ids.includes(otherOf(device)))
  return [...own.filter(alone), ...own.filter((t) => !alone(t))]
}
/** Changes to a film with a device wherever it can be. Nothing is written where it is there by itself. */
export function filmOnDevice(product: Product, film: Film, doc: FilmChanges, device: DeviceId): FilmChanges {
  const id = isFor(film, device) ? device : otherOf(device)
  const now = planFilm(product, film, doc).job.film.devices
  // An open one may be there shut, or the other way round.
  const isThere = (place: string) => shutOf(now.find((n) => n.id === place)!.device) === shutOf(id)
  const next = film.devices.filter((d) => choicesAt(d).includes(id) && !isThere(d.id))
  if (!next.length) return doc
  const devices = { ...doc.devices }
  for (const { id: place } of next) {
    // How far one phone was open says nothing about the next.
    const { fold: _, ...was } = devices[inFilm(film, place)] ?? {}
    devices[inFilm(film, place)] = { ...was, device: id }
  }
  return { ...doc, devices }
}
/** The same for a simple mockup. */
export function mockupOnDevice(product: Product, kit: Kit, template: Template, doc: KitDocument, device: DeviceId) {
  const id = isFor(template, device) ? device : otherOf(device)
  return withDevices(
    product,
    kit,
    template,
    doc,
    undefined,
    { device: id },
    (p) => shutOf(p.device) !== shutOf(id) && canBe(kit, p, id),
  )
}
/** What else can be in a place: in a mockup devices of the same size, in a store's picture all of its kind. */
export const choicesFor = (kit: Kit, { own, kind }: Pick<Placed, 'own' | 'kind'>): DeviceId[] =>
  kit.id === MOCKUPS.id ? alikeIn3d(own) : devicesFor(kit, kind)
const canBe = (kit: Kit, place: Placed, device: DeviceId) => choicesFor(kit, place).includes(device)
/** Whether a film or a mockup has a place for such a screen. */
export const hasScreen = (made: Film | Template, shape: Shape) => castOf(made).some((id) => shapeOf(id) === shape)
/** The same film or mockup for the other screen of its folding phones. */
export const onOther = <T extends { id: string; otherScreen?: string | undefined }>(made: T, all: readonly T[]) =>
  made.otherScreen ? all.find((m) => m.id === made.otherScreen) : undefined
/**
 * A list for people, where a film or mockup for both screens of a foldable is one thing: the one that is chosen, or else
 * the first that lacks nothing.
 */
export function onePerPair<T>(
  list: readonly T[],
  of: (t: T) => { id: string; otherScreen?: string | undefined },
  chosen: string | undefined,
  lacks: (t: T) => boolean,
): T[] {
  const rank = (t: T) => (of(t).id === chosen ? 0 : lacks(t) ? 2 : 1)
  return list.filter((t, i) => {
    const j = list.findIndex((o) => of(o).id === of(t).otherScreen)
    return j < 0 || rank(t) < rank(list[j]!) || (rank(t) === rank(list[j]!) && i < j)
  })
}
/** The same phone with its other screen on, or the device itself. */
export const otherOf = (id: DeviceId) => {
  const folding = foldingOf(id)
  return folding ? (folding.isOpen ? folding.shut : folding.open) : id
}
/** With what one has under a name under another too, or with nothing there. */
function copied<T>(all: Record<string, T>, from: string, to: string): Record<string, T> {
  const { [to]: _, ...rest } = all
  return from in all ? { ...rest, [to]: all[from] as T } : rest
}
/** Going over to the film for the other screen. Colours, light, words and phones go along; captures and angles are each screen's own. */
export function filmOnOther(doc: FilmChanges, from: Film, to: Film): FilmChanges {
  const [names, devices] = [new Set<string>(), { ...doc.devices }]
  for (const film of [from, to])
    for (const key of Object.keys(doc.words ?? {}))
      if (key.endsWith(inFilm(film, ''))) names.add(key.slice(0, -inFilm(film, '').length))
  for (const { id } of to.devices) {
    const { device, body } = doc.devices[inFilm(from, id)] ?? {}
    const now = { ...(device ? { device: otherOf(device) } : {}), ...(body ? { body } : {}) }
    if (device || body) devices[inFilm(to, id)] = now
    else delete devices[inFilm(to, id)]
  }
  let words = doc.words
  for (const name of names) words = copied(words!, inFilm(from, name), inFilm(to, name))
  return {
    ...doc,
    filmId: to.id,
    theme: copied(doc.theme, from.id, to.id),
    looks: copied(doc.looks, from.id, to.id),
    devices,
    ...(doc.fonts ? { fonts: copied(doc.fonts, from.id, to.id) } : {}),
    ...(words ? { words } : {}),
  }
}
/** The same for a simple mockup. */
export function mockupOnOther(doc: KitDocument, from: Template, to: Template): KitDocument {
  const [was, kept] = [doc.layers[from.id] ?? {}, doc.layers[to.id] ?? {}]
  const layers = Object.fromEntries(
    [...new Set([...Object.keys(was), ...Object.keys(kept)])].flatMap((key): [string, LayerEdit][] => {
      const { device: _, fold: __, ...own } = kept[key] ?? NO_EDIT
      const device = was[key]?.device
      if (device) return [[key, { ...own, device: otherOf(device) }]]
      return kept[key] ? [[key, own]] : []
    }),
  )
  return {
    ...doc,
    templateId: to.id,
    theme: copied(doc.theme, from.id, to.id),
    layers: Object.keys(layers).length ? { ...doc.layers, [to.id]: layers } : doc.layers,
  }
}

const SOURCES = {
  phone: 'a phone',
  tablet: 'a tablet',
  cover: 'the outer screen of a folding phone',
  inner: 'the inner screen of a folding phone',
}
/** Whose captures bring pictures that most products do not need. */
export const sourceOf = (artifact: Pick<Artifact, 'screen'>) => SOURCES[artifact.screen ?? 'tablet']

export interface Placed {
  /** `artifact/scene/layer` */
  key: string
  artifact: Artifact
  layer: ScreenLayer
  device: DeviceId
  /** The device it was made for, which says what else can be there. */
  own: DeviceId
  /** The kind of picture: what the store asks for there, or else what stands there by itself. */
  kind: Shape
}
type Drawn = Pick<Placed, 'key' | 'artifact' | 'layer' | 'device'>
/** Every device in a kit's pictures as they are drawn, except where a store allows none. */
const drawnIn = (planned: Plan): Drawn[] =>
  planned.artifacts.flatMap(({ artifact, scenes }) =>
    artifact.forbid.includes('device')
      ? []
      : scenes.flatMap(({ job }) =>
          job.scene.layers.flatMap((layer) =>
            layer.type === 'screen' && layer.frame !== 'plain'
              ? [{ key: `${job.key}/${layer.id}`, artifact, layer, device: deviceIn(layer) }]
              : [],
          ),
        ),
  )
/** Every device in a kit's pictures, with what each place was made for: its device before anyone chose another. */
export function placedIn(
  product: Product,
  kit: Kit,
  template: Template,
  doc: KitDocument,
  planned = plan(product, kit, template, doc),
): Placed[] {
  const plain = { ...doc, layers: { ...doc.layers, [template.id]: {} } }
  const own = new Map(drawnIn(plan(product, kit, template, plain)).map((p) => [p.key, p.device]))
  return drawnIn(planned).map((p) => {
    const made = own.get(p.key) ?? p.device
    return { ...p, own: made, kind: p.artifact.screen ?? shapeOf(made) }
  })
}

/** The angle to see another device from. Lying down suits only what does not stand on a desk. */
export function poseFor(layer: ScreenLayer, device: DeviceId): NonNullable<LayerEdit['pose']> {
  // Without an angle it would be drawn flat, which is no device at all.
  const pose = layer.pose ?? { yaw: 0, pitch: 0, spin: 0 }
  return stands(layer.device ?? 'window') === stands(device) ? pose : { ...pose, pitch: 0 }
}

/**
 * The document with one device in all pictures of a kind, or with the folding phones in them open as far as asked for.
 * `device: null` goes back to those of the template.
 */
export function withDevices(
  product: Product,
  kit: Kit,
  template: Template,
  doc: KitDocument,
  kind: Shape | undefined,
  to: { device?: DeviceId | null; fold?: number },
  only: (place: Placed) => boolean = () => true,
): KitDocument {
  const edits = { ...doc.layers[template.id] }
  for (const place of placedIn(product, kit, template, doc)) {
    const { key, layer, device: now, kind: its } = place
    if ((kind && its !== kind) || !only(place)) continue
    const { fold: before, ...was }: LayerEdit = { ...NO_EDIT, ...edits[key] }
    const device = to.device ?? now
    if (to.device === null) {
      if (!edits[key]) continue
      const { device: _, ...rest } = was
      edits[key] = rest
      continue
    }
    const next: LayerEdit = {
      ...was,
      ...(before !== undefined && shutOf(device) === shutOf(now) ? { fold: before } : {}),
    }
    if (to.device) {
      next.device = to.device
      if (!next.pose) next.pose = poseFor(layer, to.device)
    }
    const angles = anglesOf(device)
    if (to.fold !== undefined) {
      // In a kit with pictures of both screens, each keeps to the angles at which its own is on. A mockup has any.
      if (angles && (kit.id === MOCKUPS.id || (to.fold >= angles[0] && to.fold <= angles[1]))) next.fold = to.fold
      else if (!to.device) continue
    }
    edits[key] = next
  }
  return { ...doc, layers: { ...doc.layers, [template.id]: edits } }
}

/** What all of a kind have in common, for a control that changes them together. */
export function inCommon(placed: readonly Placed[]) {
  const [first] = placed
  const same = <T>(of: (p: Placed) => T) => (first && placed.every((p) => of(p) === of(first)) ? of(first) : undefined)
  const device = same((p) => p.device)
  return { device, fold: device && same((p) => foldOf(p.device, p.layer.fold)), shape: device && shapeOf(device) }
}
