/**
 * Where a picture or film is made: `mockups` or `cinematics`, then a device, then a preset. The editor's path, the
 * commands, the tools and the export folders all say it the same way, as in `mockups/samsung-fold/under-leaves`.
 *
 * What someone changes in a preset is kept for each device. A project from before that has one set of changes for all of
 * them, which goes on counting for every device that has none of its own. Everything else in the core knows one set for
 * each preset, so `inside` gives it the product with the set of one device in that place, and `outside` puts it back.
 */
import { allFilms, CINEMATICS, type Film, NOT_MOVED, STUDIO, scenes } from '@storelit/films'
import { MOCKUPS } from '@storelit/kits'
import {
  DEVICE_IDS,
  type DeviceId,
  deviceNamed,
  foldingOf,
  isHidden,
  type KitDocument,
  LayerEdit,
  LISTED,
  NO_EDIT,
  type Product,
  publicId,
  shapeOf,
  shutOf,
  sideAt,
} from '@storelit/schema'
import { type Template, templatesFor } from '@storelit/templates'
import { hasScreen, isFor, onOther, otherOf, placesOf } from './choose'
import { alikeIn3d, capturesOf, deviceIn, isFrom } from './devices'
import { choicesAt, filmDocument, type Hinge, inFilm, planFilm, TIMELINE } from './film'
import { emptyDocument, plan } from './index'
import { same } from './merge'
import { pairOf } from './scenes'
import { studioDocument } from './studio'

/** What the user added to ours, for every project. */
export interface Own {
  templates: readonly Template[]
  films: readonly Film[]
  scenes: readonly Film[]
}
export const STAGES: readonly StageId[] = ['mockups', CINEMATICS]
export type StageId = 'mockups' | 'cinematics'
/** In place of a device: presets that show several kinds of it. */
export const SETS = 'sets'
export type Made = Film | Template
export interface At {
  kit: StageId
  /** One of a list: a folding phone is there shut. */
  device: DeviceId | typeof SETS
  made: Made
}

const isFilm = (made: Made): made is Film => 'shots' in made
const slug = (name: string) =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
/** A preset's name in an address. What follows a comma tells the devices apart, which the address does already. */
export const slugOf = (made: Pick<Made, 'id' | 'name'>) => (isMine(made) ? made.id : slug(titleOf(made)))
/** Its name where the device is known. */
export const titleOf = (made: Pick<Made, 'id' | 'name'>) => (isMine(made) ? made.name : made.name.split(',')[0]!)
const isMine = ({ id }: Pick<Made, 'id'>) => id.startsWith('my-')
/** Whether it is the layout for the open one of a pair that has one for each screen of a foldable. */
const isOpenOne = (made: Made) => !!made.otherScreen && hasScreen(made, 'inner')
/** What the names of its files begin with. Both layouts of a pair can be exported, one beside the other. */
export const stemOf = (made: Made) => `${slugOf(made)}${isOpenOne(made) ? '-open' : ''}`

/** The devices that can be everywhere in a preset. None where it shows several kinds of them. */
export function devicesOf(made: Made): DeviceId[] {
  const places = placesOf(made)
  return DEVICE_IDS.filter(
    (id) => shutOf(id) === id && places.every((ids) => ids.includes(id) || ids.includes(otherOf(id))),
  )
}
/** Every preset of one kind, ours first. A pair for both screens of a foldable is there once, as the shut one. */
export const presetsOf = (kit: StageId, mine: Partial<Own> = {}): Made[] =>
  (kit === CINEMATICS
    ? [...allFilms, ...(mine.films ?? [])]
    : [
        ...scenes,
        ...(mine.scenes ?? []),
        ...templatesFor(MOCKUPS.id),
        ...templatesFor(MOCKUPS.id, mine.templates ?? []),
      ]
  ).filter((m) => !isOpenOne(m))
/** Those for one device, or with several devices in one picture: made so, or because a project has it so. */
export const presetsAt = (kit: StageId, device: At['device'], mine?: Partial<Own>, product?: Product): Made[] =>
  presetsOf(kit, mine).filter((m) => {
    if (device !== SETS) return devicesOf(m).includes(device)
    return !devicesOf(m).length || (!!product && whereIs(product, kit, m).device === SETS)
  })
/** The other layout of a pair. */
export function twinOf(made: Made): Made | undefined {
  return isFilm(made) ? onOther(made, [...allFilms, ...scenes]) : onOther(made, templatesFor(MOCKUPS.id))
}

export const deviceAt = (device: At['device']) => (device === SETS ? SETS : publicId(device))
export const addressOf = ({ kit, device, made }: At) => `${kit}/${deviceAt(device)}/${slugOf(made)}`
/** The folder of a picture's or film's files, by the devices that are in it. */
export function folderOf(kit: StageId, devices: readonly DeviceId[]) {
  const all = new Set(devices.map(publicId))
  return `${kit}/${all.size === 1 ? [...all][0] : SETS}`
}

const stop = (message: string): never => {
  throw new Error(message)
}
export const isAddress = (text: string) => STAGES.some((kit) => text.startsWith(`${kit}/`))
/** What an address says: all of it, or only a device. Every name that is wrong is answered with the right ones. */
export function readAddress(
  text: string,
  mine: Partial<Own> = {},
  product?: Product,
): { kit: StageId; device?: At['device']; made?: Made } {
  const [first = '', second, third, ...more] = text.replace(/\/$/, '').split('/')
  const kit = STAGES.find((id) => id === first) as StageId | undefined
  if (!kit || more.length)
    return stop(`"${text}" is no address. One is ${STAGES.join(' or ')}, a device and a preset, as in ${EXAMPLE}.`)
  if (second === undefined) return { kit }
  const names = [...LISTED.map(publicId), SETS]
  const named = second === SETS ? SETS : deviceNamed(second)
  if (!named) return stop(`There is no device "${second}". There are: ${names.join(', ')}.`)
  const device = named === SETS ? SETS : shutOf(named)
  if (third === undefined) return { kit, device }
  const all = presetsAt(kit, device, mine, product)
  // An id also tells the two layouts of a pair apart.
  const made =
    all.find((m) => slugOf(m) === third) ??
    all.find((m) => m.id === third) ??
    all.flatMap((m) => twinOf(m) ?? []).find((m) => m.id === third)
  if (made) return { kit, device, made }
  const elsewhere = presetsOf(kit, mine).find((m) => slugOf(m) === third || m.id === third)
  const where = elsewhere && (devicesOf(elsewhere).filter((id) => !isHidden(id)) as At['device'][])
  return stop(
    `There is no preset "${third}" for ${kit}/${deviceAt(device)}. There are: ${all.map(slugOf).join(', ') || 'none'}.${
      elsewhere ? ` It is at ${addressOf({ kit, device: where?.[0] ?? SETS, made: elsewhere })}.` : ''
    }`,
  )
}
const EXAMPLE = `${MOCKUPS.id}/samsung-fold/under-leaves`

/** Where the changes to a preset are kept: records whose keys are its id, or a name, `@` and its id. */
const STAGED = ['theme', 'looks', 'devices', 'slots', 'starts'] as const
const KEPT = {
  cinematics: ['theme', 'texts', 'layers'],
  studio: ['layers'],
  mockups: ['theme', 'layers', 'order', 'slots'],
} as const satisfies Record<string, readonly (keyof KitDocument)[]>
/** The keyframes of films, which stand in a document of their own. */
const KEYS = 'film.keys'
const placeOf = (made: Made): keyof typeof KEPT => (isFilm(made) ? (made.kit ?? CINEMATICS) : 'mockups')

type Bag = Record<string, unknown>
/** What is kept about one preset: by record, then by the part of the key before its id. */
type Set_ = Record<string, Bag>
const isOf = (key: string, id: string) => key === id || key.endsWith(`@${id}`)
const taken = (all: Bag, id: string): Bag =>
  Object.fromEntries(Object.entries(all).flatMap(([k, v]) => (isOf(k, id) ? [[k.slice(0, -id.length), v]] : [])))
const given = (all: Bag, id: string, set: Bag): Bag => ({
  ...Object.fromEntries(Object.entries(all).filter(([k]) => !isOf(k, id))),
  ...Object.fromEntries(Object.entries(set).map(([k, v]) => [`${k}${id}`, v])),
})
/** The changes to a preset as they stand under an id. */
function setOf(product: Product, made: Made, id: string): Set_ {
  const place = placeOf(made)
  const kept = product.documents[place]
  return {
    ...(isFilm(made)
      ? Object.fromEntries(STAGED.map((r) => [`film.${r}`, taken(product.cinematics[r] as Bag, id)]))
      : {}),
    ...Object.fromEntries(KEPT[place].map((r) => [r, taken((kept?.[r] ?? {}) as Bag, id)])),
    ...(place === CINEMATICS ? { [KEYS]: taken((product.documents[TIMELINE]?.theme ?? {}) as Bag, id) } : {}),
  }
}
/** The product with such changes under an id. An empty set takes away what was there. */
function withSet(before: Product, made: Made, id: string, set: Set_): Product {
  const place = placeOf(made)
  const product = place === CINEMATICS ? withKeysOf(before, id, set[KEYS] ?? {}) : before
  const records = KEPT[place]
  const kept = product.documents[place]
  const cinematics = isFilm(made)
    ? {
        ...product.cinematics,
        ...Object.fromEntries(STAGED.map((r) => [r, given(product.cinematics[r] as Bag, id, set[`film.${r}`] ?? {})])),
      }
    : product.cinematics
  if (!kept && records.every((r) => !Object.keys(set[r] ?? {}).length)) return { ...product, cinematics }
  const doc = kept ?? emptyDocument(place === MOCKUPS.id ? chosenIn(product) : '')
  const now = Object.fromEntries(records.map((r) => [r, given(doc[r] as Bag, id, set[r] ?? {})]))
  return { ...product, cinematics, documents: { ...product.documents, [place]: { ...doc, ...now } as KitDocument } }
}
function withKeysOf(product: Product, id: string, set: Bag): Product {
  const kept = product.documents[TIMELINE]
  if (!kept && !Object.keys(set).length) return product
  const theme = given((kept?.theme ?? {}) as Bag, id, set)
  return {
    ...product,
    documents: { ...product.documents, [TIMELINE]: { ...emptyDocument(''), ...kept, theme } as KitDocument },
  }
}
const isEmpty = (set: Set_) => Object.values(set).every((all) => !Object.keys(all).length)

/** Every layer of a simple mockup that is a device, by the key of its changes. */
export const devicesIn = (template: Template) =>
  Object.entries(template.artifacts).flatMap(([artifact, all]) =>
    all.flatMap((scene) =>
      scene.layers.flatMap((layer) =>
        layer.type === 'screen' && layer.frame !== 'plain'
          ? [{ key: `${artifact}/${scene.id}/${layer.id}`, layer }]
          : [],
      ),
    ),
  )
/** The changes without the device that was chosen, and without what choosing one wrote beside it. */
function withoutDevice(made: Made, set: Set_): Set_ {
  const next = { ...set }
  if (isFilm(made)) {
    next['film.devices'] = Object.fromEntries(
      Object.entries(set['film.devices'] ?? {}).flatMap(([k, v]) => {
        const { device: _, ...rest } = v as Bag
        return Object.keys(rest).length ? [[k, rest]] : []
      }),
    )
  } else if (set.layers?.['']) {
    const poses = new Map(devicesIn(made).map(({ key, layer }) => [key, layer.pose]))
    const edits = Object.entries(set.layers[''] as Record<string, LayerEdit>).flatMap(([key, edit]) => {
      const { device: _, ...rest } = edit
      if (same(rest.pose, poses.get(key))) delete rest.pose
      return same(rest, NO_EDIT) ? [] : [[key, rest]]
    })
    next.layers = edits.length ? { '': Object.fromEntries(edits) } : {}
  }
  // A record of nothing says as much as none.
  return Object.fromEntries(
    Object.entries(next).map(([r, all]) => [
      r,
      Object.fromEntries(Object.entries(all).filter(([, v]) => !same(v, {}) && v !== undefined)),
    ]),
  )
}
/** The changes with a device wherever it can be. */
function withDeviceIn(made: Made, set: Set_, device: DeviceId): Set_ {
  const id = isFor(made, device) ? device : otherOf(device)
  if (isFilm(made)) {
    const devices = { ...set['film.devices'] }
    for (const d of made.devices)
      if (choicesAt(d).includes(id)) devices[`${d.id}@`] = { ...(devices[`${d.id}@`] as Bag), device: id }
    return { ...set, 'film.devices': devices }
  }
  const edits = { ...(set.layers?.[''] as Record<string, LayerEdit>) }
  for (const { key, layer } of devicesIn(made))
    if (alikeIn3d(deviceIn(layer)).includes(id)) edits[key] = { ...NO_EDIT, ...edits[key], device: id }
  return { ...set, layers: { '': edits } }
}

/**
 * What counts on a device where nothing was changed for it alone: the changes for all. A capture that was picked there for
 * another device gives way to those of this one, where it has some, unless it is as good as one of them.
 */
function sharedOn(product: Product, made: Made, device: DeviceId): Set_ {
  const set = withoutDevice(made, setOf(product, made, made.id))
  const its = [device, otherOf(device)]
  const givesWay = (id: unknown) => {
    const asset = product.assets.find((a) => a.id === id)
    const same = asset?.device && its.find((one) => shapeOf(one) === shapeOf(asset.device!))
    return !!asset && !!same && !isFrom(product, asset, same) && capturesOf(product, same).length > 0
  }
  const without = (all: Bag) => Object.fromEntries(Object.entries(all).filter(([, id]) => !givesWay(id)))
  return Object.fromEntries(Object.entries(set).map(([r, all]) => [r, /(^|\.)slots$/.test(r) ? without(all) : all]))
}
const scope = (device: DeviceId, id: string) => `${shutOf(device)}/${id}`
/** Whether a device has changes to a preset of its own. Its other layout counts for itself. */
export const hasOwn = (product: Product, device: DeviceId, made: Made) => {
  const record = isFilm(made) ? product.cinematics.theme : (product.documents[MOCKUPS.id]?.theme ?? {})
  return scope(device, made.id) in record || !isEmpty(setOf(product, made, scope(device, made.id)))
}
/** The mockup that the project has chosen, or nothing. */
const chosenIn = (product: Product) => (product.documents[MOCKUPS.id] ?? product.documents[STUDIO])?.templateId ?? ''
/** The product with a preset as the one on show. */
export function withChosen(product: Product, { kit, made }: Pick<At, 'kit' | 'made'>): Product {
  if (kit === CINEMATICS) return { ...product, cinematics: { ...product.cinematics, filmId: made.id } }
  const { documents } = product
  const on = (place: string) => ({ [place]: { ...(documents[place] ?? emptyDocument('')), templateId: made.id } })
  return { ...product, documents: { ...documents, ...on(MOCKUPS.id), ...(isFilm(made) ? on(STUDIO) : {}) } }
}

const bothOf = (made: Made) => [made, ...[twinOf(made) ?? []].flat()]
/** The product with one preset on show as it is on one device: what counts there stands where the one set for all was. */
export function inside(product: Product, at: At): Product {
  let next = withChosen(product, at)
  const { device } = at
  if (device === SETS) return next
  for (const made of bothOf(at.made)) {
    const set = hasOwn(product, device, made)
      ? withoutDevice(made, setOf(product, made, scope(device, made.id)))
      : sharedOn(product, made, device)
    next = withSet(next, made, made.id, withDeviceIn(made, set, device))
  }
  const both = layoutsOf(at)
  if (!both) return next
  // 0.1.0 let a phone in the layout for shut ones open past the angle at which its inner screen comes on.
  const [shut, open] = [foldsIn(next, both.shut), foldsIn(next, both.open)]
  const isOpen = Object.values(shut).some((fold) => sideAt(fold) === 'inner')
  return isOpen && !Object.keys(open).length ? withAngles(next, both.open, shut) : next
}
/**
 * The product once what was changed `inside` is kept: for this device alone, and only where it differs from what counts
 * for all. Which preset the project has chosen stays, and so does what the others have. `saved` is one that was made
 * from it there, and is on show instead.
 */
export function outside(product: Product, at: At, inThere: Product, saved?: Made): Product {
  const { device } = at
  const changed = placedAlike(inside(product, at), inThere, at.made)
  const { filmId } = product.cinematics
  const documents = { ...changed.documents }
  for (const place of [MOCKUPS.id, STUDIO]) {
    const doc = documents[place]
    if (!doc) continue
    const was = product.documents[place]
    documents[place] = { ...doc, templateId: was ? was.templateId : place === MOCKUPS.id ? chosenIn(product) : '' }
  }
  let next: Product = { ...changed, cinematics: { ...changed.cinematics, filmId }, documents }
  if (device === SETS) return next
  for (const made of [...bothOf(at.made), ...(saved ? [saved] : [])]) {
    const shared = setOf(product, made, made.id)
    const [now, before] = [withoutDevice(made, setOf(changed, made, made.id)), sharedOn(product, made, device)]
    next = withSet(next, made, made.id, shared)
    const own = same(now, before) ? {} : isEmpty(now) ? MARK(made) : now
    next = withSet(next, made, scope(device, made.id), own)
  }
  return next
}
/** Changes to nothing are a set too, where there are some that count for all. */
const MARK = (made: Made): Set_ => ({ [isFilm(made) ? 'film.theme' : 'theme']: { '': {} } })

/**
 * The layout of a pair that is on show on a foldable. The one for open phones is there as soon as any phone in the picture
 * has its inner screen on. Before anyone opened or shut one, it is the one that has a capture. Any other preset is itself.
 */
export function laidOut(product: Product, at: At): At {
  const both = layoutsOf(at)
  if (!both) return at
  const { device } = at
  const { shut } = both
  const own = device !== SETS && hasOwn(product, device, shut) ? scope(device, shut.id) : shut.id
  const angles = foldsIn(product, shut, own)
  if (opensIn(product, shut, own)) return { ...at, made: both.open }
  return Object.keys(angles).length ? { ...at, made: layoutFor(shut, angles) } : comesAs(product, at)
}
/** Whether a keyframe opens a phone of a film far enough for its inner screen. The whole film then has the layout for it. */
export function opensIn(product: Product, made: Made, id: string = pairOf(made)): boolean {
  if (!isFilm(made) || made.kit) return false
  return Object.values(taken((product.documents[TIMELINE]?.theme ?? {}) as Bag, id)).some((v) => {
    const { fold } = v as { fold?: unknown }
    return typeof fold === 'number' && sideAt(fold) === 'inner'
  })
}
/** Of a preset with a layout for each screen, the one for phones that are so far open. */
export function layoutFor(made: Made, angles: Record<string, number>): Made {
  const twin = twinOf(made)
  if (!twin) return made
  const isOpen = Object.values(angles).some((fold) => sideAt(fold) === 'inner')
  return isOpen === isOpenOne(made) ? made : twin
}
/** The one that it comes in, before anybody opened or shut it. */
export function comesAs(product: Product, at: At): At {
  const both = layoutsOf(at)
  if (!both) return at
  const lacks = (made: Made) => !!missingAt(product, { ...at, made })
  return { ...at, made: lacks(both.shut) && !lacks(both.open) ? both.open : both.shut }
}
function layoutsOf({ device, made }: At) {
  const twin = twinOf(made)
  if (!twin || (device !== SETS && !foldingOf(device))) return undefined
  return isOpenOne(made) ? { shut: twin, open: made } : { shut: made, open: twin }
}
/** How far someone opened each folding phone of a preset, by the key of its changes there. Both layouts hold all of them. */
function foldsIn(product: Product, made: Made, id: string = made.id): Record<string, number> {
  const set = setOf(product, made, id)
  const all = isFilm(made) ? set['film.devices'] : (set.layers?.[''] as Bag | undefined)
  return Object.fromEntries(
    Object.entries(all ?? {}).flatMap(([key, v]) => {
      const { fold } = v as { fold?: number }
      return fold === undefined ? [] : [[key.replace(/@$/, ''), fold] as const]
    }),
  )
}
/** The product with its folding phones that far open in one layout. */
export function withAngles(product: Product, made: Made, angles: Record<string, number>): Product {
  if (isFilm(made)) {
    const devices = { ...product.cinematics.devices }
    for (const { id } of made.devices)
      if (id in angles) devices[inFilm(made, id)] = { ...devices[inFilm(made, id)], fold: angles[id]! }
    return { ...product, cinematics: { ...product.cinematics, devices } }
  }
  const doc = product.documents[MOCKUPS.id] ?? emptyDocument(made.id)
  const edits = { ...doc.layers[made.id] }
  for (const { key } of devicesIn(made))
    if (key in angles) edits[key] = { ...NO_EDIT, ...edits[key], fold: angles[key]! }
  const next = { ...doc, layers: { ...doc.layers, [made.id]: edits } }
  return { ...product, documents: { ...product.documents, [MOCKUPS.id]: next } }
}
/** How far each folding phone of a preset is open and can go, by the key of its changes. The product is one from `inside`. */
export function hingesIn(product: Product, { kit, made }: Pick<At, 'kit' | 'made'>): Record<string, Hinge> {
  if (isFilm(made))
    return planFilm(product, made, kit === CINEMATICS ? filmDocument(product) : studioDocument(product)).hinges
  const doc = product.documents[MOCKUPS.id] ?? emptyDocument(made.id)
  return Object.fromEntries(
    plan(product, MOCKUPS, made, doc).artifacts.flatMap((a) =>
      a.scenes.flatMap((s) => Object.entries(s.hinges ?? {}).map(([id, hinge]) => [`${s.job.key}/${id}`, hinge])),
    ),
  )
}

/** Where a device of a preset stands: how far each number is from where the layout has it. */
type Spot = Record<string, number>
interface Placing {
  keys: (made: Made) => string[]
  /** The angles it has in a layout before anyone changed them. */
  base: (made: Made, key: string) => Spot
  read: (product: Product, made: Made, key: string) => Spot | undefined
  write: (product: Product, made: Made, key: string, spot: Spot | undefined) => Product
}
const IN_SCENE: Placing = {
  keys: (made) => (made as Film).devices.map((d) => d.id),
  base(made, key) {
    const { place, moved = NOT_MOVED } = (made as Film).devices.find((d) => d.id === key)!
    return { turn: place.yaw + moved.turn, lean: place.pitch + moved.lean }
  },
  read(product, made, key) {
    const edit = product.documents[STUDIO]?.layers[made.id]?.[key]
    return edit && { right: edit.dx, near: edit.dy, turn: edit.pose?.yaw ?? 0, lean: edit.pose?.pitch ?? 0 }
  },
  write(product, made, key, spot) {
    const doc = product.documents[STUDIO] ?? emptyDocument('')
    const { [key]: _, ...rest } = doc.layers[made.id] ?? {}
    const { right = 0, near = 0, turn = 0, lean = 0 } = spot ?? {}
    const pose = turn || lean ? { pose: { yaw: turn, pitch: lean, spin: 0 } } : {}
    const edit = right || near || turn || lean ? { [key]: LayerEdit.parse({ dx: right, dy: near, ...pose }) } : {}
    const layers = { ...doc.layers, [made.id]: { ...rest, ...edit } }
    return { ...product, documents: { ...product.documents, [STUDIO]: { ...doc, layers } } }
  },
}
const ANGLES = ['yaw', 'pitch', 'spin'] as const
function poseIn(made: Made, key: string) {
  const { pose } = devicesIn(made as Template).find((d) => d.key === key)!.layer
  return { yaw: pose?.yaw ?? 0, pitch: pose?.pitch ?? 0, spin: pose?.spin ?? 0 }
}
const IN_PICTURE: Placing = {
  keys: (made) => devicesIn(made as Template).map(({ key }) => key),
  base: poseIn,
  read(product, made, key) {
    const edit = product.documents[MOCKUPS.id]?.layers[made.id]?.[key]
    if (!edit) return undefined
    const base = poseIn(made, key)
    const { dx, dy, rotation, pose } = edit
    const turned = pose ? Object.fromEntries(ANGLES.map((a) => [a, pose[a] - base[a]])) : {}
    const spot = { dx, dy, rotation, scale: edit.scale - 1, yaw: 0, pitch: 0, spin: 0, ...turned }
    // Drawn flat on purpose, which has no angles.
    return pose === null ? { ...spot, flat: 1 } : spot
  },
  write(product, made, key, spot) {
    const doc = product.documents[MOCKUPS.id] ?? emptyDocument(made.id)
    const base = poseIn(made, key)
    const { pose: _, ...edit } = { ...NO_EDIT, ...doc.layers[made.id]?.[key] }
    const { dx = 0, dy = 0, rotation = 0, scale = 0, flat } = spot ?? {}
    const isTurned = ANGLES.some((a) => spot?.[a])
    const angle = (a: (typeof ANGLES)[number]) => base[a] + (spot?.[a] ?? 0)
    const pose = { yaw: angle('yaw'), pitch: angle('pitch'), spin: angle('spin') }
    const next: LayerEdit = {
      ...edit,
      dx,
      dy,
      rotation,
      scale: scale + 1,
      ...(flat ? { pose: null } : isTurned ? { pose } : {}),
    }
    const layers = { ...doc.layers, [made.id]: { ...doc.layers[made.id], [key]: next } }
    return { ...product, documents: { ...product.documents, [MOCKUPS.id]: { ...doc, layers } } }
  },
}
const tidy = (n: number) => Math.round(n * 1e4) / 1e4 || 0
/**
 * The product once what was changed about where a device stands counts in both layouts of a preset: a folding phone has
 * one position. An angle that someone set is the same number in both, though each layout turns a phone its own way until
 * then. What nobody touched this time stays as each layout has it.
 */
function placedAlike(before: Product, after: Product, made: Made): Product {
  const twin = twinOf(made)
  if (!twin || (isFilm(made) && !made.kit)) return after
  const { keys, read, write, base } = isFilm(made) ? IN_SCENE : IN_PICTURE
  const none = (spot: Spot | undefined) => !spot || Object.values(spot).every((n) => !n)
  let next = after
  for (const key of keys(made)) {
    const [was, now, there] = [read(before, made, key), read(after, made, key), read(after, twin, key)]
    const changed = [...new Set([...Object.keys(was ?? {}), ...Object.keys(now ?? {})])].filter(
      (part) => tidy(was?.[part] ?? 0) !== tidy(now?.[part] ?? 0),
    )
    // Where the other one was changed as well, that was on purpose.
    if (!changed.length || !same(read(before, twin, key), there)) continue
    const [here, over] = [base(made, key), base(twin, key)]
    const spot = { ...there }
    for (const part of changed) spot[part] = tidy((now?.[part] ?? 0) + (here[part] ?? 0) - (over[part] ?? 0))
    next = write(next, twin, key, none(now) ? undefined : spot)
  }
  return next
}
/** Why a preset cannot be exported on a device yet. */
export function missingAt(product: Product, at: At): string | undefined {
  const there = inside(product, at)
  if (isFilm(at.made))
    return planFilm(there, at.made, at.kit === CINEMATICS ? filmDocument(there) : studioDocument(there)).missing
  const doc = there.documents[MOCKUPS.id]!
  return plan(there, MOCKUPS, at.made, doc).artifacts.flatMap((a) => a.scenes.flatMap((s) => s.frames))[0]?.missing
}
/** Whether something was changed in a preset on a device, in any layout. A chosen device is no change. */
export function isChangedAt(product: Product, at: At): boolean {
  const { device } = at
  return bothOf(at.made).some((made) => {
    const id = device !== SETS && hasOwn(product, device, made) ? scope(device, made.id) : made.id
    return !isEmpty(withoutDevice(made, setOf(product, made, id)))
  })
}

/** The devices on show in a preset, as a project has it. */
export const devicesShown = (product: Product, kit: StageId, made: Made): DeviceId[] =>
  isFilm(made)
    ? planFilm(
        product,
        made,
        kit === CINEMATICS ? filmDocument(product) : studioDocument(product),
      ).job.film.devices.map((d) => d.device)
    : plan(product, MOCKUPS, made, product.documents[MOCKUPS.id] ?? emptyDocument(made.id)).artifacts.flatMap((a) =>
        a.scenes.flatMap((s) =>
          s.job.scene.layers.flatMap((l) => (l.type === 'screen' && l.frame !== 'plain' ? [deviceIn(l)] : [])),
        ),
      )
/** Where a preset is for whoever names no device: with the one device that is in it, or among the sets. */
export function whereIs(product: Product, kit: StageId, made: Made): At {
  const [device, ...others] = new Set(devicesShown(product, kit, made).map(shutOf))
  return { kit, made, device: device && !others.length ? device : SETS }
}
/** The product for a command that names no device: with the changes of the device that is in a preset, where it has its own. */
export function inForce(product: Product, kit: StageId, made: Made): Product {
  const at = whereIs(product, kit, made)
  return at.device !== SETS && hasOwn(product, at.device, made) ? inside(product, at) : product
}
/** The product with a change made to one preset, for a command that names no device: it goes where `inForce` reads it. */
export function changedInForce(
  product: Product,
  kit: StageId,
  made: Made,
  change: (product: Product) => Product,
): Product {
  const at = whereIs(product, kit, made)
  if (at.device === SETS || !hasOwn(product, at.device, made)) return change(product)
  return withChosen(outside(product, at, change(inside(product, at))), at)
}
/** Key of a device's changes in a preset. */
export const keyIn = (made: Made, name: string) => (isFilm(made) ? inFilm(made, name) : name)
