/** Changes to a project written as plain data, for the command line. Every name in one is checked against what exists. */
import {
  allFilms,
  bothBy,
  CINEMATICS,
  canLean,
  type Film,
  FilmSchema,
  FORMAT_IDS,
  framesOf,
  isMoved,
  LookId,
  looksOf,
  Moved,
  NOT_MOVED,
  scenes,
  secondsOf,
  slotBy,
} from '@storelit/films'
import { type Artifact, type Kit, kitById, kits, MOCKUPS, productTypes } from '@storelit/kits'
import {
  type Asset,
  anglesOf,
  contrast,
  DEVICE_IDS,
  DEVICE_NAMES,
  DEVICES,
  type DeviceId,
  deviceNamed,
  emptyOn,
  Fit,
  Fold,
  foldingOf,
  foldOf,
  hexToRgb,
  hingeOf,
  isCapture,
  isFolding,
  type KitDocument,
  LayerEdit,
  LISTED,
  NO_EDIT,
  type Product,
  publicId,
  SCREENS,
  type Shape,
  type Side,
  shapeOf,
  sideAt,
} from '@storelit/schema'
import {
  Design,
  type Layer,
  type Scene,
  type Template,
  TemplateSchema,
  Theme,
  templateFrom,
  templatesFor,
} from '@storelit/templates'
import { FONT_IDS } from '@storelit/templates/fonts'
import { z } from 'zod'
import {
  type At,
  addressOf,
  devicesIn,
  hasOwn,
  hingesIn,
  inside,
  isChangedAt,
  laidOut,
  layoutFor,
  type Made,
  type Own,
  opensIn,
  outside,
  SETS,
  type StageId,
  titleOf,
  twinOf,
  whereIs,
  withAngles,
  withChosen,
} from './address'
import { pieceSlot } from './art'
import { withAssetAt, withDevice, withFit, withLogo, withoutAsset, withScreenKind } from './assets'
import {
  choicesFor,
  filmOnOther,
  hasScreen,
  mockupOnOther,
  type Placed,
  placedIn,
  placesOf,
  poseFor,
  sourceOf,
  withDevices,
} from './choose'
import {
  capturesToPick,
  deviceIn,
  devicesFor,
  mayBeOn,
  neededOn,
  type ScreenLayer,
  type Standing3d,
  unfitOn,
} from './devices'
import { colourOf, editedLayer } from './edit'
import {
  choicesAt,
  type FilmChanges,
  filmDocument,
  filmOf,
  type Hinge,
  inFilm,
  type PlannedFilm,
  placeOfSlot,
  planFilm,
  screensOf,
  textsOf,
  withFilmDocument,
} from './film'
import {
  emptyDocument,
  layerBy,
  type Plan,
  type PlannedScene,
  placeKey,
  placeOfLayer,
  plan,
  shapeOfAsset,
  templateOf,
  templatesOf,
  withScreen,
} from './index'
import { describeKeys, describeLimits, type Fitted, heldInWords, KeysChange, SeenChange, withMoves } from './moves'
import { describeScenes, nameOfSlot, withScreens } from './perscene'
import { changedQuality, kindOf, PRESET_IDS, qualityInWords, RESOLUTION_IDS, SAMPLES, SPEEDS } from './quality'
import { known, only, problemsOf, stop } from './refuse'
import { isClose, slotIn } from './story'
import { LEANS, type Looked, sceneOf, studioDocument, turnsOf, withStudioDocument } from './studio'
import { withCaption, withWords } from './words'

const Color = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Give a colour as #rrggbb.')
/** A file name, null for left empty on purpose, or "auto". */
const Choice = z.string().nullable()

const names = (ids: readonly DeviceId[]) => [...new Set(ids.map(publicId))].join(', ')
/**
 * A device by any name it has. It stays the name that was given, since a change may be read twice, and `asked` says
 * which device that is. Agents are told the names of today only.
 */
const Device = z
  .enum(DEVICE_NAMES, { error: () => `Invalid option. The devices are ${names(LISTED)}.` })
  .meta({ enum: [...new Set(LISTED.map(publicId))] })
/** The same everywhere else. The tools that an agent reads list the names once, in `captures`. */
const NamedDevice = Device.meta({ enum: undefined, description: 'A device, named as in captures' })
/** The device that a name stands for on a kind of screen: both screens of a folding phone have one name. */
const asked = (name: string, shape?: Shape) => deviceNamed(name, shape === 'inner')!
/** The same for a capture, whose shape says which screen it came from. */
export function deviceFor(name: string, { width, height }: Pick<Asset, 'width' | 'height'>): DeviceId | undefined {
  const [shut, open] = [deviceNamed(name), deviceNamed(name, true)]
  return shut && open && emptyOn(open, width / height) < emptyOn(shut, width / height) ? open : shut
}
/** Kind of screen to the device that shows it, everywhere in a kit or film. `cover` and `inner` are those of foldables. */
const Devices = z.partialRecord(z.enum(SCREENS), NamedDevice, {
  // A record and not an object, so that the tools an agent reads describe a device once and not for each kind.
  error: (e) => {
    // Zod's types do not say that a record can refuse a name, which it does.
    const { keys } = e as { keys?: string[] }
    return keys && `There is no ${keys.map((k) => `"${k}"`).join(' or ')} here. There are: ${SCREENS.join(', ')}.`
  },
})

const KitChange = only({
  template: z.string().optional(),
  /** Colours, font and so on, for the chosen template. */
  theme: z.record(z.string(), z.union([z.string(), z.number()])).optional(),
  /** One device for every picture of its kind. `layers` can still set others. */
  use: Devices.optional(),
  /** How far every folding phone is open, in degrees, where its screen is on at that angle. */
  fold: Fold.optional(),
  /** false shows only the screenshots, each where it is on its device. Not for mockups, which are about the device. */
  devices: z.boolean().optional(),
  /** Words of this kit alone. null goes back to the words of the capture. */
  words: z.record(z.string(), z.string().nullable()).optional(),
  /** `artifact/scene/layer` to a file name. */
  screens: z.record(z.string(), Choice).optional(),
  /** `artifact/scene/layer` to what changes. null undoes every change to that layer. */
  layers: z.record(z.string(), z.record(z.string(), z.unknown()).nullable()).optional(),
  /** Frame ids that are not exported. Replaces the list. */
  off: z.array(z.string()).optional(),
})
/** What can change in a film and in a studio scene alike. */
const Staged = {
  look: LookId.optional(),
  theme: only({
    ground: Color.optional(),
    ink: Color.optional(),
    accent: Color.optional(),
    alt: Color.optional(),
  }).optional(),
  formats: z.array(z.enum(FORMAT_IDS)).min(1).optional(),
  use: Devices.optional(),
  fold: Fold.optional(),
  /** Slot to a file name. In a film also `scene.device` for one scene, and `device` for all of them. */
  screens: z.record(z.string(), Choice).optional(),
  /** The same to the second its recording starts at. */
  starts: z.record(z.string(), z.number().nonnegative()).optional(),
  devices: z
    .record(z.string(), only({ device: NamedDevice.optional(), body: Color.optional(), fold: Fold.optional() }))
    .optional(),
}
/** How it is exported. A preset stands for all of it, and what is named beside one changes only that. */
const Exported = {
  quality: z.enum([...PRESET_IDS, 'custom', 'traced']).optional(),
  resolution: z.enum(RESOLUTION_IDS).optional(),
  samples: z.number().int().min(SAMPLES.least).max(SAMPLES.most).optional(),
}
/** For a mockup in real light. */
const SceneChange = only({
  template: z.string().optional(),
  ...Staged,
  ...Exported,
  /** `moved` replaces what was set before, and null puts the device back where the scene has it. */
  devices: z
    .record(
      z.string(),
      only({
        device: NamedDevice.optional(),
        body: Color.optional(),
        fold: Fold.optional(),
        moved: only(Moved.shape).nullable().optional(),
      }),
    )
    .optional(),
})
/** Both in one, as only the product and the name tell which it is. `changeKits` then reads it as that one. */
const InKit = z.looseObject({
  ...SceneChange.shape,
  ...KitChange.shape,
  /** true or false in a kit, and by name in a mockup in real light. */
  devices: z.union([z.boolean(), z.record(z.string(), z.record(z.string(), z.unknown()))]).optional(),
})
const FilmChange = only({
  film: z.string().optional(),
  ...Staged,
  ...Exported,
  fps: z.literal(SPEEDS).optional(),
  /** Words of this film alone, by `title.` or `line.` and the shot. null goes back to those of the project, "" says nothing. */
  words: z.record(z.string(), z.string().nullable()).optional(),
  font: z.enum(FONT_IDS).optional(),
  /** Shot to the point of its capture that is tapped, 0 to 1 from its upper left corner. null takes it out. */
  taps: z.record(z.string(), z.tuple([z.number().min(0).max(1), z.number().min(0).max(1)]).nullable()).optional(),
})
export const Change = only({
  name: z.string().trim().min(1).optional(),
  tagline: z.string().optional(),
  types: z.array(z.string()).optional(),
  brand: only({ primary: Color.optional(), accent: Color.optional() }).optional(),
  /** File name of the logo. */
  logo: z.string().optional(),
  /** File names taken out of the project. The files stay in its folder. */
  remove: z.array(z.string()).optional(),
  /** File names that come first, in this order. The Nth screenshot fills the Nth place. */
  order: z.array(z.string()).optional(),
  /** File name to the words about it, which every kit shows until it has its own. */
  captures: z
    .record(
      z.string(),
      only({
        headline: z.string().nullable().optional(),
        subline: z.string().nullable().optional(),
        /** The kind of screen it came from, where the size was taken for another. null goes by the size again. */
        screen: z.enum(SCREENS).nullable().optional(),
        /** The device it is for, which mockups and films show it on first. null goes by the size again. */
        device: Device.nullable().optional(),
        /** How it lies on a screen of another shape: all of it, or trimmed to fill it. null lets the shape decide. */
        fit: Fit.nullable().optional(),
      }),
    )
    .optional(),
  /** By kit. A mockup in real light takes what a film does. */
  kits: z.record(z.string(), InKit).optional(),
  cinematics: FilmChange.optional(),
})
export type Change = z.infer<typeof Change>
export const knownKit = (id: string): Kit =>
  kitById(id) ??
  stop(`There is no kit "${id}". There are: ${[...kits.map((k) => k.id), MOCKUPS.id, CINEMATICS].join(', ')}.`)

export function assetNamed(product: Product, name: string): Asset {
  const byId = product.assets.find((a) => a.id === name)
  if (byId) return byId
  const named = product.assets.filter((a) => a.name === name)
  if (named.length > 1)
    stop(
      `${named.length} files are called "${name}". Use an id: ${named.map((a) => `${a.id} (${a.width}×${a.height})`).join(', ')}.`,
    )
  return named[0] ?? known('file', name, product.assets, (a) => a.name)
}

interface Found {
  artifact: Artifact
  scene: Scene
  layer: Layer
}
const layersOf = (kit: Kit, template: Template): Map<string, Found> =>
  new Map(
    kit.artifacts.flatMap((artifact) =>
      (template.artifacts[artifact.id] ?? []).flatMap((scene) =>
        scene.layers.map((layer) => [`${artifact.id}/${scene.id}/${layer.id}`, { artifact, scene, layer }] as const),
      ),
    ),
  )
/** Refuses a device that would look wrong in a kit's pictures. */
function belongs(kit: Kit, device: DeviceId, at: string) {
  const all = devicesFor(kit)
  if (!all.includes(device))
    stop(`${at}: "${publicId(device)}" does not belong in ${kit.name} pictures. Use ${names(all)}.`)
}

type What = 'mockup' | 'film' | 'kit'
/** A name for each kind of screen, as in "where a phone stands". */
const STANDS: Record<Shape, string> = {
  phone: 'a phone',
  tablet: 'a tablet',
  desktop: 'a computer',
  cover: 'a shut foldable',
  inner: 'an open foldable',
}
/** Where to go with a device that has no place here: what is made for its screen. */
function madeFor(what: What, shape: Shape): string {
  if (what === 'kit') return ''
  const all = what === 'film' ? allFilms : [...scenes, ...templatesFor(MOCKUPS.id)]
  return ` The ${what}s for ${STANDS[shape]}: ${all
    .filter((m) => placesOf(m).some((ids) => ids.some((id) => shapeOf(id) === shape)))
    .map((m) => m.id)
    .join(', ')}.`
}
const kindOfPlace = (kit: Kit): What => (kit.id === MOCKUPS.id ? 'mockup' : 'kit')
const called = (id: DeviceId) =>
  `"${publicId(id)}"${foldingOf(id) ? ` (${foldingOf(id)!.isOpen ? 'inner' : 'outer'} screen)` : ''}`
/** Refuses a capture that the screen it is asked on does not take. */
export function suitsDevice(asset: Asset, place: Standing3d, at: string) {
  if (mayBeOn(asset, place)) return
  const device = place.chosen ?? place.own
  stop(
    `${at}: "${asset.name}" ${unfitOn(asset, device)}. Bring one of about that shape, or say in "captures" that it is for ${called(device)}.`,
  )
}
/** Refuses a device that a place was not made for. */
function suitsPlace(own: Shape, device: DeviceId, fits: readonly DeviceId[], at: string, what: What) {
  if (fits.includes(device)) return
  const other = shapeOf(device) === own ? '' : madeFor(what, shapeOf(device))
  stop(`${at}: "${publicId(device)}" cannot stand where ${STANDS[own]} does. These can: ${names(fits)}.${other}`)
}
/** Refuses a choice of a foldable for something that has none. */
const noneOf = (at: string, id: string, shape: Shape, what: What) =>
  stop(`${at}: ${id} has no place for ${STANDS[shape]}.${madeFor(what, shape)}`)

/** Whether a folding phone of a kit may be open that far. In a store's picture each half is there with its own screen on. */
const isOnAt = (device: DeviceId, fold: number) => {
  const angles = anglesOf(device)
  return !!angles && fold >= angles[0] && fold <= angles[1]
}
/** Refuses an angle that a device cannot have: only a folding phone has one, and in a kit each half keeps its screen on. */
function foldable(device: DeviceId, fold: number, at: string, what: What = 'kit') {
  const angles = anglesOf(device)
  if (!angles)
    return stop(`${at}: "${publicId(device)}" does not fold. These do: ${names(DEVICE_IDS.filter(anglesOf))}.`)
  if (what !== 'kit' || isOnAt(device, fold)) return
  const [here, other] = foldingOf(device)!.isOpen ? ['inner', 'outer'] : ['outer', 'inner']
  stop(
    `${at}: "${publicId(device)}" has its ${here} screen on from ${angles[0]} to ${angles[1]} degrees. For ${fold} take what is made for its ${other} screen.`,
  )
}

/** The screen of a folding phone that a capture is from. */
export function screenFor(product: Product, asset: Asset | undefined): Side | undefined {
  const shape = asset && shapeOfAsset(product, asset)
  return shape === 'cover' || shape === 'inner' ? shape : undefined
}
/** The folding phone that a change puts on a screen of its kind. */
const chosenFolding = (use: z.infer<typeof Devices> = {}) =>
  Object.entries(use)
    .map(([kind, name]) => name && asked(name, kind as Shape))
    .find((id): id is DeviceId => !!id && !!anglesOf(id))

function changeKit(
  product: Product,
  kit: Kit,
  change: z.infer<typeof KitChange>,
  mine: readonly Template[],
): KitDocument {
  const all = templatesOf(product, kit, mine)
  const template = change.template
    ? known(`${kit.id} template`, change.template, all, (t) => t.id)
    : (templateOf(product, kit, mine) ?? stop(`${kit.name} has no templates.`))
  let doc: KitDocument = { ...(product.documents[kit.id] ?? emptyDocument(template.id)), templateId: template.id }
  const layers = layersOf(kit, template)
  const find = (key: string) => {
    const found = layers.get(key)
    if (found) return found
    const near = [...layers.keys()].filter((k) => k.split('/')[0] === key.split('/')[0])
    return stop(
      `${template.id} has no layer "${key}". There are: ${(near.length ? near : [...layers.keys()]).join(', ')}.`,
    )
  }

  if (change.theme) {
    for (const key of Object.keys(change.theme)) known('theme value', key, Object.keys(template.theme), (k) => k)
    const own = { ...doc.theme[template.id], ...change.theme }
    const read = Theme.safeParse({ ...template.theme, ...own })
    if (!read.success) stop(`theme: ${problemsOf(read.error)}`)
    doc = { ...doc, theme: { ...doc.theme, [template.id]: own } }
  }
  if (change.devices !== undefined) {
    if (kit.id === MOCKUPS.id) stop('A mockup is a picture of a device, so its devices stay. "devices" is for kits.')
    doc = { ...doc, devices: change.devices }
  }
  if (change.words) {
    const keys = [...new Set([...layers.values()].flatMap(({ layer }) => (layer.type === 'text' ? [layer.text] : [])))]
    for (const key of Object.keys(change.words)) {
      if (key === 'name' || key === 'tagline') stop(`"${key}" belongs to the whole project. Set it beside "kits".`)
      known(
        `text in ${template.id}`,
        key,
        keys.filter((k) => k !== 'name' && k !== 'tagline'),
        (k) => k,
      )
    }
    for (const [key, words] of Object.entries(change.words)) doc = withWords(doc, key, words)
  }
  /** With the captures asked for. Which screen one is on goes by the device that is there. */
  const showing = (own: KitDocument, last = false) => {
    let next = own
    for (const [key, name] of Object.entries(change.screens ?? {})) {
      const { artifact, scene, layer } = find(key)
      const placed = editedLayer(layer, own.layers[template.id]?.[key], artifact)
      if (placed.type !== 'screen') return stop(`"${key}" is not a screen.`)
      const asset = name === null || name === 'auto' ? undefined : assetNamed(product, name)
      const now = artifact.role === 'mockup' ? layerBy(placed, screenFor(product, asset)) : placed
      // Its device may only be chosen further on.
      if (last && asset && artifact.role === 'mockup')
        suitsDevice(asset, placeOfLayer(now, own.layers[template.id]?.[key]), key)
      const id = name === null ? null : asset?.id
      next = withScreen(kit, next, artifact, now.slot, placeKey(template, artifact, scene.id, now.slot), id)
    }
    return next
  }
  for (const [kind, name] of Object.entries(change.use ?? {})) {
    if (!name) continue
    const [shape, what] = [kind as Shape, kindOfPlace(kit)]
    const device = asked(name, shape)
    const places = placedIn(product, kit, template, showing(doc)).filter((p) => p.kind === shape)
    const at = `use.${shape}`
    if (shapeOf(device) === shape) belongs(kit, device, at)
    else suitsPlace(shape, device, devicesFor(kit, shape), at, what)
    if (!places.length && isFolding(shape)) noneOf(at, template.id, shape, what)
    const fits = (p: Placed) => choicesFor(kit, p).includes(device)
    if (places.length && !places.some(fits)) suitsPlace(shape, device, choicesFor(kit, places[0]!), at, what)
    doc = withDevices(product, kit, template, showing(doc), kind as Shape, { device }, fits)
  }
  if (change.fold !== undefined) {
    const { fold } = change
    const folding = placedIn(product, kit, template, showing(doc)).filter((p) => foldingOf(p.device))
    if (!folding.length)
      stop(`fold: no picture of ${template.id} shows a folding phone.${madeFor(kindOfPlace(kit), sideAt(fold))}`)
    const chosen = chosenFolding(change.use)
    if (kit.id !== MOCKUPS.id && (chosen ?? !folding.some((x) => isOnAt(x.device, fold))))
      foldable(chosen ?? folding[0]!.device, fold, 'fold')
    doc = withDevices(product, kit, template, doc, undefined, { fold })
  }
  /** The layers as they are drawn now: with a phone's capture on it, a launch kit's window is a phone. */
  const drawn = new Map<string, Layer>(
    plan(product, kit, template, showing(doc)).artifacts.flatMap((a) =>
      a.scenes.flatMap(({ job }) => job.scene.layers.map((l) => [`${job.key}/${l.id}`, l] as const)),
    ),
  )
  if (change.layers) {
    const edits = { ...doc.layers[template.id] }
    let places: Placed[] | undefined
    for (const [key, edit] of Object.entries(change.layers)) {
      const { artifact, layer } = find(key)
      if (edit === null) {
        delete edits[key]
        continue
      }
      for (const name of Object.keys(edit)) known('layer value', name, Object.keys(LayerEdit.shape), (k) => k)
      if (edit.color !== undefined && colourOf(layer) === undefined)
        stop(`"${key}" has no colour of its own to change. Texts, shapes, things and the plate of a logo do.`)
      if (
        (edit.stretchX !== undefined || edit.stretchY !== undefined) &&
        layer.type !== 'text' &&
        layer.type !== 'shape'
      )
        stop(`"${key}" keeps its shape. Use "scale".`)
      // Checked together with the earlier changes: on its own, every value left out would become its default.
      const read = LayerEdit.safeParse({ ...NO_EDIT, ...edits[key], ...edit, ...deviceOfLayer(edit, layer, key) })
      if (!read.success) return stop(`${key}: ${problemsOf(read.error)}`)
      if (edit.device || edit.pose) {
        if (layer.type !== 'screen' && !(layer.type === 'logo' && !edit.device)) stop(`"${key}" cannot be a device.`)
        if (layer.type === 'screen' && artifact.forbid.includes('device'))
          stop(`${kit.name} does not allow devices in "${artifact.id}".`)
      }
      if (edit.device !== undefined) {
        const device = read.data.device as DeviceId
        belongs(kit, device, key)
        places ??= placedIn(product, kit, template, showing(doc))
        const own = places.find((p) => p.key === key)
        // What a project from before this rule has there already may be said again.
        if (own && edits[key]?.device !== device) {
          const shape = shapeOf(own.own)
          suitsPlace(shape, device, choicesFor(kit, { ...own, kind: shape }), key, kindOfPlace(kit))
        }
      }
      const now = drawn.get(key)
      if (edit.fold !== undefined) {
        if (now?.type !== 'screen') return stop(`"${key}" is no device, so it does not fold.`)
        foldable(read.data.device ?? deviceIn(now), read.data.fold!, key, kindOfPlace(kit))
      }
      if (edit.device && read.data.pose === undefined && now?.type === 'screen') {
        read.data.pose = poseFor(now, read.data.device as DeviceId)
      }
      edits[key] = read.data
    }
    doc = { ...doc, layers: { ...doc.layers, [template.id]: edits } }
  }
  doc = showing(doc, true)
  if (change.off) {
    const frames = [...layers.values()].flatMap(({ artifact, scene }) =>
      Array.from({ length: scene.span }, (_, i) => `${artifact.id}/${scene.id}#${i}`),
    )
    for (const id of change.off) known('frame', id, [...new Set(frames)], (f) => f)
    doc = { ...doc, disabled: change.off }
  }
  return doc
}

/** Of a change, only the devices it chooses: they say whose changes the rest goes to. */
interface Choosing {
  use?: z.infer<typeof Devices> | undefined
  layers?: Record<string, Record<string, unknown> | null> | undefined
  /** In a kit it is no list of devices, but whether there are any. */
  devices?: Record<string, { device?: string | undefined }> | boolean | undefined
}
function choosing({ use, layers, devices }: Choosing): Choosing | undefined {
  const only = (all: Choosing['layers'] | Choosing['devices']) => {
    const chosen = Object.entries(typeof all === 'object' ? all : {}).flatMap(([id, v]) =>
      v?.device ? [[id, { device: v.device as string }] as const] : [],
    )
    return chosen.length ? Object.fromEntries(chosen) : undefined
  }
  const [on, by] = [only(layers), only(devices)]
  return use || on || by ? { use, layers: on, devices: by } : undefined
}
/** Every angle that a change asks for. */
interface Opening {
  fold?: number | undefined
  use?: z.infer<typeof Devices> | undefined
  layers?: Record<string, Record<string, unknown> | null> | undefined
  devices?: Record<string, { fold?: number | undefined }> | boolean | undefined
}
/** How far each folding phone is open once a change is made, by the key of its changes. Undefined where it says nothing of it. */
function anglesAfter(there: Product, kit: StageId, made: Made, { fold, layers, devices }: Opening) {
  const asked = Object.fromEntries(
    [...Object.entries(layers ?? {}), ...Object.entries(typeof devices === 'object' ? devices : {})].flatMap(
      ([key, v]) => (typeof v?.fold === 'number' ? [[key, v.fold] as const] : []),
    ),
  )
  if (fold === undefined && !Object.keys(asked).length) return undefined
  return Object.fromEntries(
    Object.entries(hingesIn(there, { kit, made })).map(([key, { now }]) => [key, asked[key] ?? fold ?? now]),
  )
}
/**
 * The layout that a change of angles leads to, and the product with its phones that far open. The one for open phones is
 * there as soon as any phone has its inner screen on. Both hold every angle, so that each phone keeps its own.
 */
function opened(there: Product, kit: StageId, from: Made, change: Opening): { product: Product; made: Made } {
  const twin = twinOf(from)
  const angles = twin && anglesAfter(there, kit, from, change)
  if (!twin || !angles || !Object.keys(angles).length) return { product: there, made: from }
  const made = layoutAfter(there, from, angles)
  const along = made === from ? there : alongTo(there, from, made)
  return { product: withAngles(withAngles(along, from, angles), twin, angles), made }
}
/** The one for open phones also stays for as long as a keyframe opens one. */
const layoutAfter = (there: Product, from: Made, angles: Record<string, number>) =>
  opensIn(there, from) ? (hasScreen(from, 'inner') ? from : twinOf(from)!) : layoutFor(from, angles)
/** The product in the layout that its angles ask for, once keyframes were changed. Every phone rests as it did. */
export function relaid(there: Product, kit: StageId, from: Made): { product: Product; made: Made } {
  const twin = isScene(from) && !from.kit ? twinOf(from) : undefined
  if (!twin) return { product: there, made: from }
  const angles = Object.fromEntries(
    Object.entries(hingesIn(there, { kit, made: from })).map(([id, hinge]) => [id, hinge.now]),
  )
  const made = layoutAfter(there, from, angles)
  if (made === from) return { product: there, made }
  return { product: withAngles(withAngles(alongTo(there, from, made), from, angles), twin, angles), made }
}
/** Refuses an angle past the one where a screen comes on that has no capture, while the other one does. */
function reachable(there: Product, kit: StageId, made: Made, change: Opening, named = (key: string) => key) {
  if (!anglesAfter(there, kit, made, change)) return
  const { layers, devices, fold } = change
  const all = { ...layers, ...(typeof devices === 'object' ? devices : {}) }
  for (const [key, { now, least, most, lacks }] of Object.entries(hingesIn(there, { kit, made })))
    if (lacks && (now < least || now > most) && (all[key]?.fold !== undefined || fold !== undefined))
      stop(
        `${named(key)}: It goes from ${least} to ${most} degrees, as its ${least ? 'outer' : 'inner'} screen has nothing to show. It ${neededOn(lacks)}.`,
      )
}
/** The kinds of folding screens as the layout has them that is on show after a change. */
function useIn<C extends Opening>(change: C, from: Made, made: Made): C {
  const { cover, inner, ...use } = change.use ?? {}
  if (from === made || !(cover ?? inner)) return change
  return { ...change, use: { ...use, [hasScreen(made, 'inner') ? 'inner' : 'cover']: cover ?? inner } }
}
/**
 * Makes a change that names no device where its device keeps its own, and otherwise with those that count for all. Of a
 * preset with two layouts, the one for its angles is on show afterwards.
 */
function changeInForce<C extends Choosing & Opening>(
  product: Product,
  kit: StageId,
  made: Made,
  change: C,
  make: (product: Product, made: Made, change: C) => Product,
): Product {
  const first = choosing(change)
  const chosen = first ? make(product, made, first as C) : product
  const at = whereIs(chosen, kit, made)
  const into = (there: Product) => {
    const to = opened(there, kit, made, change)
    const next = make(to.product, to.made, useIn(change, made, to.made))
    reachable(next, kit, to.made, change)
    return { next, made: to.made }
  }
  if (at.device === SETS || !hasOwn(chosen, at.device, made)) return into(product).next
  const { next, made: now } = into(inside(chosen, at))
  const there = { ...at, made: now }
  return withChosen(outside(chosen, there, next), there)
}

function changeFilm(product: Product, change: z.infer<typeof FilmChange>, mine: readonly Film[]): Product {
  const film = change.film ? known('film', change.film, [...allFilms, ...mine], (f) => f.id) : filmOf(product, mine)
  return changeInForce(product, CINEMATICS, film, change, (p, made, c) => changedFilm(p, made as Film, c, mine))
}
function changedFilm(product: Product, film: Film, change: z.infer<typeof FilmChange>, mine: readonly Film[]): Product {
  const doc = changeStaged(product, film, filmDocument(product), change)
  const texts = textsOf(film)
  if (!texts.length && (change.words || change.font || change.taps)) {
    const told = [...allFilms, ...mine].filter((f) => textsOf(f).length).map((f) => f.id)
    stop(`"${film.id}" is a film without words. These have some: ${told.join(', ')}.`)
  }
  const without = <T>(all: Record<string, T> = {}, key: string) =>
    Object.fromEntries(Object.entries(all).filter(([k]) => k !== inFilm(film, key)))
  for (const [key, words] of Object.entries(change.words ?? {})) {
    known(`text in ${film.id}`, key, texts, (t) => t)
    doc.words = { ...without(doc.words, key), ...(words === null ? {} : { [inFilm(film, key)]: words }) }
  }
  if (change.font) doc.fonts = { ...doc.fonts, [film.id]: change.font }
  const seen = film.shots.filter((s) => s.words?.title === 'headline' && slotIn(film, s))
  for (const [id, at] of Object.entries(change.taps ?? {})) {
    const shot = known(`shot about a capture in ${film.id}`, id, seen, (s) => s.id)
    if (at && isClose(shot)) {
      const whole = seen.filter((s) => !isClose(s)).map((s) => s.id)
      stop(`"${id}" goes close to the screen, so a tap could be outside the picture. Use ${whole.join(', ')}.`)
    }
    doc.points = { ...without(doc.points, id), ...(at ? { [inFilm(film, id)]: { x: at[0], y: at[1] } } : {}) }
  }
  return withFilmDocument(product, doc)
}
/** The device that a change puts on a layer, as projects hold it. */
function deviceOfLayer(edit: Record<string, unknown>, layer: Layer, key: string): { device?: DeviceId } {
  if (edit.device === undefined) return {}
  const shape = layer.type === 'screen' ? shapeOf(deviceIn(layer)) : undefined
  const device = typeof edit.device === 'string' ? deviceNamed(edit.device, shape === 'inner') : undefined
  return { device: device ?? stop(`${key}: device: Invalid option. The devices are ${names(LISTED)}.`) }
}
/** Every mockup by name: in real light, or simple. */
export const mockupNamed = (product: Product, id: string, mine: Partial<Own> = {}): Film | Template =>
  known(
    'mockup',
    id,
    [...scenes, ...(mine.scenes ?? []), ...templatesOf(product, MOCKUPS, mine.templates ?? [])],
    (m) => m.id,
  )
export const isScene = (mockup: Film | Template): mockup is Film => 'shots' in mockup

function changeKits(
  product: Product,
  id: string,
  given: z.infer<typeof InKit>,
  mine: Partial<Own>,
  /** It is the product `inside` an address already. */
  there = false,
): Product {
  const kit = knownKit(id)
  const { template } = given
  const read = <T extends z.ZodType>(schema: T): z.output<T> => {
    const found = schema.safeParse(given)
    return found.success ? found.data : stop(problemsOf(found.error, there ? [] : ['kits', id]))
  }
  const mockup = kit.id === MOCKUPS.id && template ? mockupNamed(product, template, mine) : undefined
  const scene = mockup ? (isScene(mockup) ? mockup : undefined) : kit.id === MOCKUPS.id && sceneOf(product, mine.scenes)
  if (scene) {
    const change = read(SceneChange)
    const make = (p: Product, made: Made, c: typeof change) =>
      withStudioDocument(p, changeStaged(p, made as Film, studioDocument(p), c))
    return there ? make(product, scene, change) : changeInForce(product, 'mockups', scene, change, make)
  }
  const change = read(KitChange)
  const make = (p: Product, c: typeof change, name = template) => ({
    ...p,
    documents: { ...p.documents, [id]: changeKit(p, kit, { ...c, template: name }, mine.templates ?? []) },
  })
  const simple = kit.id === MOCKUPS.id && (mockup ?? templateOf(product, kit, mine.templates))
  return simple && !there
    ? changeInForce(product, 'mockups', simple, change, (p, made, c) => make(p, c, made.id))
    : make(product, change)
}
function changeStaged(
  product: Product,
  film: Film,
  was: FilmChanges,
  change: Omit<z.infer<typeof SceneChange>, 'template'> & Pick<z.infer<typeof FilmChange>, 'fps'>,
): FilmChanges {
  const doc: FilmChanges = { ...was, filmId: film.id }
  if (change.look) {
    known(`look for ${film.id}`, change.look, looksOf(film), (l) => l)
    doc.looks = { ...doc.looks, [film.id]: change.look }
  }
  if (change.formats) doc.skip = FORMAT_IDS.filter((f) => !change.formats?.includes(f))
  const { quality, resolution, samples, fps } = change
  if (samples !== undefined && planFilm(product, film, doc).job.film.stage.look === 'flat')
    stop(`"${film.id}" stands in plain colours, which have no light to follow. Leave "samples" out.`)
  if ([quality, resolution, samples, fps].some((v) => v !== undefined))
    doc.export = changedQuality(kindOf(film), doc.export!, { quality, resolution, samples, fps })
  // Colours that follow the brand are left out, so that they go on following it.
  const base = film.story?.colours ? {} : film.theme
  if (change.theme) doc.theme = { ...doc.theme, [film.id]: { ...base, ...doc.theme[film.id], ...change.theme } }
  const what = film.kit ? 'mockup' : 'film'
  type Edit = Omit<NonNullable<typeof change.devices>[string], 'device'> & { device?: DeviceId }
  const devices: Record<string, Edit> = Object.fromEntries(
    Object.entries(change.devices ?? {}).map(([id, { device: name, ...edit }]) => {
      const own = film.devices.find((d) => d.id === id)
      return [id, { ...edit, ...(name ? { device: asked(name, own && shapeOf(own.device)) } : {}) }]
    }),
  )
  for (const [kind, name] of Object.entries(change.use ?? {})) {
    if (!name) continue
    const [shape, at] = [kind as Shape, `use.${kind}`]
    const device = asked(name, shape)
    // A tablet in a film made with a phone, where one was tried: by the kind it takes the place of, or by its own.
    const own = film.devices.filter((d) => shapeOf(d.device) === shape)
    const places = own.length ? own : film.devices.filter((d) => choicesAt(d).includes(device))
    if (shapeOf(device) !== shape && !places.some((d) => choicesAt(d).includes(device)))
      suitsPlace(
        shape,
        device,
        DEVICE_IDS.filter((d) => shapeOf(d) === shape),
        at,
        what,
      )
    if (isFolding(shape) && !hasScreen(film, shape)) noneOf(at, film.id, shape, what)
    for (const d of places) devices[d.id] = { device, ...devices[d.id] }
  }
  if (change.fold !== undefined) {
    const { fold } = change
    const now = planFilm(product, film, doc).job.film.devices.map((d) => ({
      id: d.id,
      device: devices[d.id]?.device ?? d.device,
    }))
    const folding = now.filter((d) => anglesOf(d.device))
    if (!folding.length) stop(`fold: ${film.id} shows no folding phone.${madeFor(what, sideAt(fold))}`)
    for (const { id } of folding) devices[id] = { fold, ...devices[id] }
  }
  for (const [id, { moved, ...edit }] of Object.entries(devices)) {
    const own = known(`device in ${film.id}`, id, film.devices, (d) => d.id)
    if (moved?.lean && !canLean(own)) stop(`"${id}" stands flat in ${film.id}, so it cannot lean. Use "turn".`)
    if (moved !== undefined) doc.moved = { ...doc.moved, [inFilm(film, id)]: moved ?? NOT_MOVED }
    if (edit.device) suitsPlace(shapeOf(own.device), edit.device, choicesAt(own), id, what)
    if (edit.fold !== undefined)
      foldable(
        edit.device ?? planFilm(product, film, doc).job.film.devices.find((d) => d.id === id)!.device,
        edit.fold,
        id,
        what,
      )
    if (Object.keys(edit).length)
      doc.devices = { ...doc.devices, [inFilm(film, id)]: { ...doc.devices[inFilm(film, id)], ...edit } }
  }
  return withScreens(product, film, doc, change)
}
/** The product with a change made, or an error that names what is wrong and what would be right. */
export function applyChange(product: Product, input: unknown, mine: Partial<Own> = {}): Product {
  const read = Change.safeParse(input)
  if (!read.success) return stop(problemsOf(read.error))
  const { name, tagline, types, brand, logo, remove, order, captures, kits: inKits, cinematics } = read.data
  for (const t of types ?? []) known('product type', t, productTypes, (p) => p.id)
  let next: Product = {
    ...product,
    ...(name === undefined ? {} : { name }),
    ...(tagline === undefined ? {} : { tagline }),
    ...(types ? { types } : {}),
    brand: { ...product.brand, ...brand },
  }
  for (const file of remove ?? []) next = withoutAsset(next, assetNamed(next, file).id)
  // The first one named ends up first.
  for (const file of [...(order ?? [])].reverse()) next = withAssetAt(next, assetNamed(next, file).id, 0)
  if (logo) next = withLogo(next, assetNamed(next, logo).id)
  for (const [file, said] of Object.entries(captures ?? {})) {
    const asset = assetNamed(next, file)
    if (said.screen !== undefined) next = withScreenKind(next, asset.id, said.screen ?? undefined)
    if (said.device !== undefined)
      next = withDevice(next, asset.id, said.device === null ? undefined : deviceFor(said.device, asset))
    if (said.fit !== undefined) next = withFit(next, asset.id, said.fit ?? undefined)
    if (said.headline === undefined && said.subline === undefined) continue
    if (asset.kind !== 'screenshot') stop(`"${file}" is a ${asset.kind}. Only screenshots have a headline.`)
    for (const field of ['headline', 'subline'] as const)
      if (said[field] !== undefined) next = withCaption(next, asset.id, field, said[field] ?? '')
  }
  for (const [id, change] of Object.entries(inKits ?? {})) next = changeKits(next, id, change, mine)
  if (cinematics) next = changeFilm(next, cinematics, mine.films ?? [])
  return next
}

/** Of a device in a preset at an address. Angles are where it stands, lengths how far from where the preset has it. */
const DeviceAt = only({
  screen: Choice.optional(),
  /** Second its recording starts at. */
  start: z.number().nonnegative().optional(),
  fold: Fold.optional(),
  body: Color.optional(),
  /** Degrees. */
  turn: z.number().optional(),
  lean: z.number().optional(),
  /** Centimetres. */
  right: z.number().optional(),
  near: z.number().optional(),
  /** As in a change without an address: replaces all four, in degrees and tenths of a metre from the preset. */
  moved: only(Moved.shape).nullable().optional(),
})
type DeviceAt = z.infer<typeof DeviceAt>
/** What the address says already, and what cannot be changed yet, with the reason. */
const NOT_AT: Record<string, string> = {
  use: 'The address says the device. For another one, change the preset at its address.',
  device: 'The address says the device. For another one, change the preset at its address.',
  devices: 'Name the device itself, as in {"phone": {"turn": -12}}.',
  film: 'The address says the film.',
  template: 'The address says the preset.',
}
/** What only a film has at its address. */
const IN_FILM: Record<string, string> = {
  keys: 'Only films have keyframes. A device of a mockup is moved by its name, as in {"phone": {"turn": -12}}.',
  seen: 'Only films have scenes, in which a device is there or not.',
}
const MOVES = ['turn', 'lean', 'right', 'near'] as const
/** Further than this a device shows nothing of its screen, or falls over. */
const within = (at: string, asked: number | undefined, [least, most]: readonly [number, number]) => {
  if (asked !== undefined && (asked < least || asked > most))
    stop(`${at} goes from ${Math.round(least)} to ${Math.round(most)} degrees here, not ${asked}.`)
}
const cm = (units: number) => Math.round(units * 1e3) / 100

/** The devices of a preset by the names that a change gives them. */
export const placesIn = (made: Made): string[] =>
  isScene(made) ? made.devices.map((d) => d.id) : [...new Set(devicesIn(made).map(({ layer }) => layer.id))]

/** The product with a preset changed on the device of its address, and nowhere else. */
export function applyChangeAt(product: Product, asked: At, input: unknown, mine: Partial<Own> = {}): Product {
  if (typeof input !== 'object' || !input || Array.isArray(input)) return stop('A change is an object.')
  const { keys, seen, ...others } = input as Record<string, unknown>
  const { kit } = asked
  const at = laidOut(product, asked)
  const names = placesIn(at.made)
  const devices: Record<string, DeviceAt> = {}
  const rest: Record<string, unknown> = {}
  const isInFilm = isScene(at.made) && !at.made.kit
  if (!isInFilm) for (const key of Object.keys(input)) if (IN_FILM[key]) stop(`${key}: ${IN_FILM[key]}`)
  for (const [key, value] of Object.entries(others)) {
    if (names.includes(key)) {
      if (value && typeof value === 'object')
        for (const [part, reason] of Object.entries(NOT_AT)) if (part in value) stop(`${key}.${part}: ${reason}`)
      if (value && typeof (value as DeviceAt).screen === 'object' && (value as DeviceAt).screen !== null)
        stop(
          isScene(at.made) && !at.made.kit
            ? `${key}.screen: Give a file name, null or "auto". For one scene there is "screens", as in {"screens": {"${at.made.shots[0]!.id}.${key}": "a.png"}}.`
            : `${key}.screen: Give a file name, null or "auto".`,
        )
      const read = DeviceAt.safeParse(value)
      devices[key] = read.success ? read.data : stop(problemsOf(read.error, [key]))
    } else if (NOT_AT[key]) stop(`${key}: ${NOT_AT[key]}`)
    else rest[key] = value
  }
  const schema = isScene(at.made) ? (at.made.kit ? SceneChange : FilmChange) : KitChange
  const parts = Object.keys(schema.shape).filter((k) => !NOT_AT[k])
  for (const key of Object.keys(rest))
    if (!parts.includes(key))
      stop(
        `There is no "${key}" at ${addressOf(at)}. There are: ${[...names, ...parts, ...(isInFilm ? Object.keys(IN_FILM) : [])].join(', ')}.`,
      )

  // The angles pick the screens that are on, and with them the layout.
  const angles: Opening = {
    ...(typeof rest.fold === 'number' ? { fold: rest.fold } : {}),
    ...(rest.layers && typeof rest.layers === 'object' ? { layers: rest.layers as Opening['layers'] } : {}),
    devices: isScene(at.made)
      ? devices
      : Object.fromEntries(devicesIn(at.made).map(({ key, layer }) => [key, devices[layer.id] ?? {}])),
  }
  let { product: there, made } = opened(inside(product, at), kit, at.made, angles)
  const to = { ...at, made }
  const change = isScene(made) ? stagedAt(there, made, kit, devices, rest) : simpleAt(there, made, devices, rest)
  there = isScene(made)
    ? made.kit
      ? changeKits(there, kit, { template: made.id, ...change }, mine, true)
      : changedFilm(there, made, readAs(FilmChange, change), mine.films ?? [])
    : changeKits(there, kit, { template: made.id, ...change }, mine, true)
  reachable(there, kit, made, angles, (key) => key.split('/').at(-1)!)
  if (keys === undefined && seen === undefined) return outside(product, to, there)
  const moves = readAs(only({ keys: KeysChange.optional(), seen: SeenChange.optional() }), { keys, seen })
  there = withFilmDocument(there, withMoves(there, made as Film, filmDocument(there), moves))
  const laid = relaid(there, kit, made)
  return outside(product, { ...at, made: laid.made }, laid.product)
}
const readAs = <T extends z.ZodType>(schema: T, given: unknown): z.output<T> => {
  const found = schema.safeParse(given)
  return found.success ? found.data : stop(problemsOf(found.error))
}
/** Colours, light and words go along to the other layout, as nobody asked for two. */
function alongTo(product: Product, from: Made, to: Made): Product {
  if (!isScene(from) || !isScene(to)) {
    const doc = product.documents[MOCKUPS.id] ?? emptyDocument(to.id)
    const next = mockupOnOther(doc, from as Template, to as Template)
    return { ...product, documents: { ...product.documents, [MOCKUPS.id]: next } }
  }
  return from.kit
    ? withStudioDocument(product, filmOnOther(studioDocument(product), from, to))
    : withFilmDocument(product, filmOnOther(filmDocument(product), from, to))
}
/** A change at an address as one without: for a film or a realistic mockup. */
function stagedAt(
  product: Product,
  film: Film,
  kit: StageId,
  given: Record<string, DeviceAt>,
  rest: Record<string, unknown>,
) {
  const doc = kit === CINEMATICS ? filmDocument(product) : studioDocument(product)
  const { hinges } = planFilm(product, film, doc)
  const [devices, screens, starts]: Record<string, Record<string, unknown>>[] = [{}, {}, {}]
  for (const [id, { screen, start, fold, body, moved, ...move }] of Object.entries(given)) {
    const d = film.devices.find((x) => x.id === id)!
    const asks = MOVES.filter((m) => move[m] !== undefined)
    if (asks.length && moved !== undefined) stop(`${id}: "moved" replaces ${asks.join(' and ')}. Use one of them.`)
    if ((asks.length || moved !== undefined) && !film.kit)
      stop(
        `${id}.${asks[0] ?? 'moved'}: In a film a device moves along the scenes. Say where it is in one of them, as in {"keys": {"${film.shots[0]!.id}.end": {"${id}": {"${asks[0] ?? 'turn'}": 20}}}}.`,
      )
    within(`${id}.turn`, move.turn, turnsOf(film, d))
    if (canLean(d)) within(`${id}.lean`, move.lean, LEANS)
    const own = d.moved ?? NOT_MOVED
    const was = doc.moved?.[inFilm(film, id)] ?? NOT_MOVED
    const to = {
      turn: move.turn === undefined ? was.turn : move.turn - d.place.yaw - own.turn,
      lean: move.lean === undefined ? was.lean : move.lean - d.place.pitch - own.lean,
      right: move.right === undefined ? was.right : move.right / 10 - own.right,
      near: move.near === undefined ? was.near : move.near / 10 - own.near,
    }
    const edit = {
      ...(fold === undefined ? {} : { fold }),
      ...(body ? { body } : {}),
      ...(moved !== undefined ? { moved } : asks.length ? { moved: to } : {}),
    }
    if (Object.keys(edit).length) devices![id] = edit
    // In a film without words that is every scene it is seen in.
    if (!film.kit && !film.story) {
      if (screen !== undefined) (screens as Record<string, unknown>)[id] = screen
      if (start !== undefined) (starts as Record<string, unknown>)[id] = start
      continue
    }
    // A capture goes on the screen that it is from, and everything else on the one that is on.
    const asset = typeof screen === 'string' && screen !== 'auto' ? assetNamed(product, screen) : undefined
    const now = fold ?? hinges[id]?.now
    const slot = now === undefined ? d.slot : slotBy(d.slot, screenFor(product, asset) ?? sideAt(now))
    if (screen !== undefined) (screens as Record<string, unknown>)[slot] = screen
    if (start !== undefined) (starts as Record<string, unknown>)[slot] = start
  }
  const join = (key: string, all: object) =>
    Object.keys(all).length ? { [key]: { ...all, ...(rest[key] as object | undefined) } } : {}
  return { ...rest, ...join('devices', devices!), ...join('screens', screens!), ...join('starts', starts!) }
}
/** The same for a simple mockup: a device there is one layer in each size. */
function simpleAt(
  product: Product,
  template: Template,
  given: Record<string, DeviceAt>,
  rest: Record<string, unknown>,
) {
  const doc = product.documents[MOCKUPS.id] ?? emptyDocument(template.id)
  const layers: Record<string, Record<string, unknown>> = {}
  const screens: Record<string, string | null> = {}
  for (const [id, { screen, fold, turn, lean, ...none }] of Object.entries(given)) {
    const wrong = Object.keys(none)[0]
    if (wrong)
      stop(
        `${id}.${wrong}: In a simple mockup a device has screen, fold, turn and lean. "layers" moves it, by "dx" and "dy".`,
      )
    within(`${id}.turn`, turn, FACING)
    within(`${id}.lean`, lean, TIPPED)
    for (const { key, layer } of devicesIn(template)) {
      if (layer.id !== id) continue
      if (screen !== undefined) screens[key] = screen
      const pose = doc.layers[template.id]?.[key]?.pose ?? layer.pose ?? { yaw: 0, pitch: 0, spin: 0 }
      const edit = {
        ...(fold === undefined ? {} : { fold }),
        ...(turn === undefined && lean === undefined
          ? {}
          : { pose: { ...pose, yaw: turn ?? pose.yaw, pitch: lean ?? pose.pitch } }),
      }
      if (Object.keys(edit).length) layers[key] = edit
    }
  }
  const join = (key: string, all: object) =>
    Object.keys(all).length ? { [key]: { ...all, ...(rest[key] as object | undefined) } } : {}
  return { ...rest, ...join('layers', layers), ...join('screens', screens) }
}

/** A value that can be changed: what it is now, and the furthest it can go each way. */
interface Range {
  now: number
  least: number
  most: number
}
const range = (now: number, [least, most]: readonly [number, number]): Range => ({
  now: Math.round(now * 100) / 100,
  least: Math.round(Math.min(least, now) * 100) / 100,
  most: Math.round(Math.max(most, now) * 100) / 100,
})
/** How far a device of a simple mockup can be turned, and leaned. */
const FACING = [-80, 80] as const
const TIPPED = [-90, 90] as const
/**
 * A preset on the device of its address, for an agent: what can be changed there, each value as `applyChangeAt` takes
 * it, with its limits. `room` is how far devices can go, measured by the page that draws them, and `fitted` the film as
 * that page draws it. How far a film's keyframes can go is told of one scene, as there are many.
 */
export function describeAt(
  product: Product,
  asked: At,
  {
    room,
    fitted,
    scene,
  }: { room?: Looked['room'] | undefined; fitted?: Fitted | undefined; scene?: string | undefined } = {},
) {
  const at = laidOut(product, asked)
  const { kit, device, made } = at
  const there = inside(product, at)
  const captures = there.assets.filter(isCapture)
  const fits = (place: Standing3d) => capturesToPick(there, captures, place).map((a) => a.name)
  const head = {
    address: addressOf(asked),
    name: titleOf(made),
    device: device === SETS ? SETS : DEVICES[device].name,
    ...(twinOf(made) ? { layout: `for ${hasScreen(made, 'inner') ? 'open' : 'shut'} phones` } : {}),
    changed: isChangedAt(product, at),
  }
  const folds = (hinge: Hinge | undefined, on: Asset | undefined, off: Asset | undefined) => {
    if (!hinge) return {}
    const { now, least, most, lacks } = hinge
    const [outer, inner] = sideAt(now) === 'cover' ? [on, off] : [off, on]
    return {
      captures: { outer: outer?.name ?? null, inner: inner?.name ?? null },
      fold: { ...range(now, [least, most]), ...(lacks ? { needs: neededOn(lacks) } : {}) },
    }
  }
  if (!isScene(made)) {
    const doc = there.documents[MOCKUPS.id] ?? emptyDocument(made.id)
    const planned = plan(there, MOCKUPS, made, doc)
    const first = new Map<string, { key: string; layer: ScreenLayer; hash: string | undefined; in: PlannedScene }>()
    for (const { scenes: all } of planned.artifacts)
      for (const scene of all)
        for (const layer of scene.job.scene.layers)
          if (layer.type === 'screen' && layer.frame !== 'plain' && !first.has(layer.id)) {
            const { key, screens } = scene.job
            first.set(layer.id, { key: `${key}/${layer.id}`, layer, hash: screens[layer.id], in: scene })
          }
    return {
      ...head,
      kind: 'simple',
      problem:
        planned.artifacts.flatMap((a) => a.scenes.flatMap((s) => s.frames)).find((f) => f.missing)?.missing ?? null,
      devices: Object.fromEntries(
        [...first].map(([id, { key, layer, hash, in: scene }]) => {
          const on = there.assets.find((a) => a.hash === hash)
          const edit = doc.layers[made.id]?.[key]
          return [
            id,
            {
              is: publicId(deviceIn(layer)),
              screen: on?.name ?? null,
              fits: [
                ...new Set(
                  [layer, layerBy(layer, 'cover'), layerBy(layer, 'inner')].flatMap((l) => fits(placeOfLayer(l, edit))),
                ),
              ],
              turn: range(layer.pose?.yaw ?? 0, FACING),
              lean: range(layer.pose?.pitch ?? 0, TIPPED),
              ...folds(scene.hinges?.[id], on, scene.behind?.[id]),
            },
          ]
        }),
      ),
      theme: { ...made.theme, ...doc.theme[made.id] },
      layers: devicesIn(made).map(({ key }) => key),
      files: planned.artifacts.flatMap((a) =>
        a.scenes.flatMap((s) =>
          s.frames.flatMap((f) => (f.file ? [`${f.file} (${a.artifact.size.width}×${a.artifact.size.height})`] : [])),
        ),
      ),
      folder: `exports/${planned.folder}`,
    }
  }
  const doc = kit === CINEMATICS ? filmDocument(there) : studioDocument(there)
  const planned = planFilm(there, made, doc)
  const {
    devices: _,
    screens,
    fold: __,
    id: ___,
    look,
    // Told for each device, in the units that a change at an address takes.
    moved: ____,
    ...said
  } = made.kit ? describeScene(planned) : { ...describeFilm(planned), moved: {} }
  const inFilms = Object.fromEntries(screensOf(made).map((slot) => [slot, fits(placeOfSlot(made, doc, slot))]))
  return {
    ...head,
    kind: made.kit ? 'realistic' : textsOf(made).length ? 'promo film' : 'film without words',
    ...said,
    look: { now: look, can: looksOf(made) },
    theme: planned.job.film.theme,
    devices: Object.fromEntries(
      planned.job.film.devices.map((d) => {
        const own = made.devices.find((x) => x.id === d.id)!
        const moved = d.moved ?? NOT_MOVED
        const its = room?.[d.id]
        return [
          d.id,
          {
            is: publicId(d.device),
            screen: planned.media[d.slot]?.name ?? null,
            ...(d.body ? { body: d.body } : {}),
            ...(made.kit
              ? {
                  turn: range(d.place.yaw + moved.turn, turnsOf(made, own)),
                  ...(canLean(own) ? { lean: range(d.place.pitch + moved.lean, LEANS) } : {}),
                  ...(its
                    ? {
                        right: range(cm(its.right), [cm(its.across[0]), cm(its.across[1])]),
                        near: range(cm(its.near), [cm(its.along[0]), cm(its.along[1])]),
                      }
                    : { right: { now: cm(moved.right) }, near: { now: cm(moved.near) } }),
                }
              : {}),
            ...folds(planned.hinges[d.id], planned.media[d.slot], planned.behind[otherSlot(d.slot)]),
          },
        ]
      }),
    ),
    screens,
    ...(made.kit
      ? {}
      : {
          scenes: describeScenes(made, doc, planned),
          keys: describeKeys(there, made, doc, planned, fitted?.film),
          ...(scene ? { limits: describeLimits(there, made, doc, planned, scene) } : {}),
          ...(fitted?.held.length ? { held: heldInWords(planned.places, fitted.held) } : {}),
        }),
    fits: inFilms,
    folder: `exports/${planned.folder}`,
  }
}

/** How far a folding phone is open, where one is shown. */
const foldIn = (device: DeviceId | undefined, asked: number | undefined, opens = true) => {
  const fold = device && (opens ? hingeOf : foldOf)(device, asked)
  return fold === undefined ? {} : { fold }
}
const otherSlot = (slot: string) => bothBy(slot).find((s) => s !== slot) ?? slot
/** What a planned kit will write, with the names a change uses for every word and screen. */
export function describePlan(product: Product, planned: Plan) {
  const nameOf = (hash: string | undefined) => product.assets.find((a) => a.hash === hash)?.name ?? null
  return planned.artifacts.map(({ artifact, scenes }) => ({
    id: artifact.id,
    label: artifact.label,
    size: `${artifact.size.width}×${artifact.size.height}`,
    required: artifact.required,
    ...(scenes.length
      ? {}
      : {
          needs: planned.issues.some((i) => i.rule === 'no-scenes' && i.artifactId === artifact.id)
            ? 'a template that has them'
            : `a screenshot from ${sourceOf(artifact)}`,
        }),
    pictures: scenes.map(({ job, frames, art }) => ({
      frames: frames.map((f) => ({
        id: f.id,
        file: f.file ?? null,
        ...(f.enabled ? {} : { off: true }),
        ...(f.missing ? { problem: f.missing } : f.unfinished ? { problem: f.unfinished } : {}),
      })),
      words: job.texts,
      screens: Object.fromEntries(
        job.scene.layers.flatMap((l) =>
          l.type === 'screen' && !job.hidden.includes(l.id)
            ? [
                [
                  `${job.key}/${l.id}`,
                  {
                    shows: nameOf(job.screens[l.id]),
                    // Beside another one it may show what a picture of its own shows too.
                    ...(l.optional ? { optional: true } : {}),
                    device: job.bare || l.frame === 'plain' ? null : l.pose ? publicId(deviceIn(l)) : `flat ${l.frame}`,
                    ...foldIn(job.bare || l.frame === 'plain' || !l.pose ? undefined : l.device, l.fold, !!job.swings),
                  },
                ],
              ]
            : [],
        ),
      ),
      // What the product has no file for is not drawn.
      art: Object.fromEntries(Object.entries(art).map(([name, hash]) => [name, nameOf(hash)])),
      layers: job.scene.layers.map((l) => `${job.key}/${l.id}`),
    })),
  }))
}
/** By device, for the folding phones of a film. */
const foldsOf = ({ job }: PlannedFilm) => {
  const folds = job.film.devices.flatMap((d) => Object.values(foldIn(d.device, d.fold)).map((fold) => [d.id, fold]))
  return folds.length ? { fold: Object.fromEntries(folds) as Record<string, number> } : {}
}
const framesIn = ({ kind, job, quality }: PlannedFilm) =>
  kind === 'film' ? `, ${framesOf(job.film, quality.fps)} frames` : ''
export const describeFilm = (planned: PlannedFilm) => ({
  id: planned.job.film.id,
  look: planned.job.film.stage.look,
  problem: planned.missing ?? null,
  screens: Object.fromEntries(Object.entries(planned.media).map(([slot, a]) => [nameOfSlot(slot), a?.name ?? null])),
  devices: Object.fromEntries(planned.job.film.devices.map((d) => [d.id, publicId(d.device)])),
  ...foldsOf(planned),
  shots: planned.job.film.shots.map((s) => `${s.id} ${s.seconds} s`),
  ...(planned.job.say
    ? {
        seconds: Math.round(secondsOf(planned.job.film) * 10) / 10,
        /** As `words` of a change names them. */
        words: Object.fromEntries(
          Object.entries(planned.job.say).flatMap(([id, { title, line }]) => [
            ...(title ? [[`title.${id}`, title]] : []),
            ...(line ? [[`line.${id}`, line]] : []),
          ]),
        ) as Record<string, string>,
        font: planned.job.film.type?.font,
        logo: planned.logo?.name ?? null,
        theme: planned.job.film.theme,
        notes: planned.issues.map((i) => i.message),
      }
    : {}),
  export: `${planned.quality.id}: ${qualityInWords(planned.kind, planned.quality)}`,
  files: planned.files.map((f) => `${f.name} (${f.width}×${f.height}${framesIn(planned)})`),
})
export const describeScene = (planned: PlannedFilm) => {
  const { shots: _, ...rest } = describeFilm(planned)
  const moved = planned.job.film.devices.flatMap((d) => (isMoved(d.moved) ? [[d.id, d.moved] as const] : []))
  return {
    ...rest,
    ...(moved.length ? { moved: Object.fromEntries(moved) } : {}),
    theme: planned.job.film.theme,
  }
}

function ownId(id: string, most: number) {
  if (!id.startsWith('my-') || id === 'my-')
    stop(`Its id must start with "my-", which keeps it apart from ours. Now it is "${id}".`)
  if (id.length > most) stop(`Its id may have ${most} characters. "${id}" has ${id.length}.`)
}
/** A film or studio scene written by hand or by an agent. Its id is part of the names of its files, which have a limit. */
export function readFilm(input: unknown): Film {
  const read = FilmSchema.safeParse(input)
  if (!read.success) return stop(problemsOf(read.error))
  ownId(read.data.id, 60)
  return read.data
}
/** A short text of a template says for which kit it is and has its pictures. A design has neither, as it is for all of them. */
export const isDesign = (input: unknown): input is object =>
  typeof input === 'object' && !!input && !('kit' in input) && !('artifacts' in input) && !('shots' in input)

/** A design and the templates it gives, one for every kit, with what is worth a look before anything is drawn. */
export function readDesign(input: unknown): { design: Design; templates: Template[]; notes: string[] } {
  const read = Design.safeParse(input)
  if (!read.success) return stop(problemsOf(read.error))
  const design = read.data
  ownId(design.id, 80)
  // Shapes are only read with the layers they become.
  const templates = kits.map((kit) => {
    try {
      return readTemplate(templateFrom(design, kit))
    } catch (e) {
      return stop(`For ${kit.id}: ${e instanceof z.ZodError ? problemsOf(e) : e instanceof Error ? e.message : e}`)
    }
  })
  const { theme } = design
  const hex = (c: string) => (c.startsWith('#') ? c : theme[c as 'ground' | 'ink' | 'accent' | 'alt'])
  const under = [...new Set([...design.grounds, ...(usesCard(design) ? [design.card.color] : [])])]
  const notes = under.flatMap((c) => {
    const on = (words: string) => contrast(hexToRgb(words), hexToRgb(hex(c)))
    const best = Math.max(on(theme.ink), on(theme.ground))
    return best < 4.5
      ? [
          `Words on ${c} are hard to read: "ink" and "ground" both have a contrast below 4.5 with it (${best.toFixed(1)}).`,
        ]
      : []
  })
  return { design, templates, notes }
}
const usesCard = (d: Design) => [...d.tall, ...d.wide].some((s) => s === 'card' || s === 'tiles')

/** A template written by hand or by an agent, read and held to its kit's rules. */
export function readTemplate(input: unknown): Template {
  const read = TemplateSchema.safeParse(input)
  if (!read.success) return stop(problemsOf(read.error))
  const template = read.data
  const kit = knownKit(template.kit)
  ownId(template.id, 80)
  for (const id of Object.keys(template.artifacts)) known(`picture in ${kit.id}`, id, kit.artifacts, (a) => a.id)
  for (const artifact of kit.artifacts) {
    const scenes = template.artifacts[artifact.id]
    // One saved before the kit had these pictures is still good for the others.
    if (!scenes?.length && artifact.whenCaptured) continue
    if (!scenes?.length) return stop(`It has no scenes for "${artifact.id}" (${artifact.label}).`)
    const ids = scenes.map((s) => s.id)
    if (new Set(ids).size < ids.length) stop(`${artifact.id}: two scenes have the same id.`)
    for (const scene of scenes) {
      const at = `${artifact.id}/${scene.id}`
      if (!/^[a-z0-9_.-]+$/i.test(scene.id)) stop(`${at}: a scene id has letters, digits, "-", "_" and "." only.`)
      const layers = scene.layers.map((l) => l.id)
      const twice = layers.find((id, i) => layers.indexOf(id) !== i)
      if (twice) stop(`${at}: two layers are called "${twice}".`)
      const screens = scene.layers.filter((l) => l.type === 'screen')
      for (const l of scene.layers) {
        if (l.type === 'art') {
          const slot = pieceSlot(l.art)
          if (slot && !screens.some((s) => s.slot === slot))
            stop(`${at}/${l.id}: "${l.art}" is cut from the capture in "${slot}", which no screen of this scene shows.`)
          if (l.on !== undefined && !screens.some((s) => s.id === l.on))
            stop(
              `${at}/${l.id}: "on" is the id of a screen of this scene. ${screens.length ? `There are: ${screens.map((s) => s.id).join(', ')}` : 'It has none'}.`,
            )
          if (l.on !== undefined && !slot)
            stop(`${at}/${l.id}: only a piece of a capture, as in "piece.1", can be "on" a screen.`)
        }
        if (l.type !== 'screen') continue
        if (artifact.forbid.includes('device') && (l.frame !== 'plain' || l.pose || l.device))
          stop(`${at}/${l.id}: ${kit.name} does not allow devices here. Use "frame": "plain".`)
        if (!l.device) continue
        belongs(kit, l.device, `${at}/${l.id}`)
        // A phone's picture may show a tablet in a template from before devices had categories, but never a foldable.
        const shape = shapeOf(l.device)
        if (artifact.screen && shape !== artifact.screen && [shape, artifact.screen].some(isFolding))
          suitsPlace(artifact.screen, l.device, devicesFor(kit, artifact.screen), `${at}/${l.id}`, 'kit')
      }
    }
  }
  return template
}
