/**
 * Where a picture or film is made: `mockups` or `cinematics`, then a device, then a preset. The editor's path, the
 * commands, the tools and the export folders all say it the same way, as in `mockups/samsung-fold/under-leaves`.
 *
 * What someone changes in a preset is kept for each device. A project from before that has one set of changes for all of
 * them, which goes on counting for every device that has none of its own. Everything else in the core knows one set for
 * each preset, so `inside` gives it the product with the set of one device in that place, and `outside` puts it back.
 */
import { allFilms, CINEMATICS, type Film, STUDIO, scenes } from '@storelit/films'
import { MOCKUPS } from '@storelit/kits'
import {
  DEVICE_IDS,
  type DeviceId,
  deviceNamed,
  foldingOf,
  isHidden,
  type KitDocument,
  type LayerEdit,
  LISTED,
  NO_EDIT,
  type Product,
  publicId,
  shutOf,
} from '@storelit/schema'
import { type Template, templatesFor } from '@storelit/templates'
import { hasScreen, isFor, onOther, otherOf, placesOf } from './choose'
import { alikeIn3d, deviceIn } from './devices'
import { choicesAt, filmDocument, inFilm, planFilm } from './film'
import { emptyDocument, plan } from './index'
import { same } from './merge'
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
  }
}
/** The product with such changes under an id. An empty set takes away what was there. */
function withSet(product: Product, made: Made, id: string, set: Set_): Product {
  const place = placeOf(made)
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
    const set = setOf(product, made, hasOwn(product, device, made) ? scope(device, made.id) : made.id)
    next = withSet(next, made, made.id, withDeviceIn(made, withoutDevice(made, set), device))
  }
  return next
}
/**
 * The product once what was changed `inside` is kept: for this device alone, and only where it differs from what counts
 * for all. Which preset the project has chosen stays, and so does what the others have. `saved` is one that was made
 * from it there, and is on show instead.
 */
export function outside(product: Product, at: At, changed: Product, saved?: Made): Product {
  const { device } = at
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
    const [now, before] = [withoutDevice(made, setOf(changed, made, made.id)), withoutDevice(made, shared)]
    next = withSet(next, made, made.id, shared)
    const own = same(now, before) ? {} : isEmpty(now) ? MARK(made) : now
    next = withSet(next, made, scope(device, made.id), own)
  }
  return next
}
/** Changes to nothing are a set too, where there are some that count for all. */
const MARK = (made: Made): Set_ => ({ [isFilm(made) ? 'film.theme' : 'theme']: { '': {} } })

/** From this angle on, a folding phone has its inner screen on. */
export const OPENS = 90
/**
 * The layout of a pair that is on show on a foldable: the one for the angle it was given last, or else the one that has
 * a capture. Any other preset is itself.
 */
export function laidOut(product: Product, at: At): At {
  const both = layoutsOf(at)
  if (!both || at.device === SETS) return at
  const angle = angleOf(product, at.device, both.shut)
  return angle === undefined ? comesAs(product, at) : { ...at, made: angle < OPENS ? both.shut : both.open }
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
  if (!twin || device === SETS || !foldingOf(device)) return undefined
  return isOpenOne(made) ? { shut: twin, open: made } : { shut: made, open: twin }
}
/** How far a foldable was opened in a preset. Kept with the shut layout, whose screen could be on at any such angle. */
function angleOf(product: Product, device: DeviceId, shut: Made): number | undefined {
  const set = setOf(product, shut, scope(device, shut.id))
  const all = isFilm(shut) ? set['film.devices'] : (set.layers?.[''] as Bag | undefined)
  return Object.values(all ?? {}).flatMap((v) => (v as { fold?: number }).fold ?? [])[0]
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
