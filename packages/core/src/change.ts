/** Changes to a project written as plain data, for the command line. Every name in one is checked against what exists. */
import {
  allFilms,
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
} from '@storelit/films'
import { type Artifact, type Kit, kitById, kits, MOCKUPS, productTypes } from '@storelit/kits'
import {
  type Asset,
  anglesOf,
  DEVICE_IDS,
  type DeviceId,
  Fold,
  foldingOf,
  foldOf,
  isFolding,
  type KitDocument,
  LayerEdit,
  NO_EDIT,
  type Product,
  SCREENS,
  type Shape,
  shapeOf,
} from '@storelit/schema'
import { type Layer, type Scene, type Template, TemplateSchema, Theme, templatesFor } from '@storelit/templates'
import { FONT_IDS } from '@storelit/templates/fonts'
import { z } from 'zod'
import { withAssetAt, withDevice, withLogo, withoutAsset, withScreenKind } from './assets'
import { choicesFor, hasScreen, type Placed, placedIn, placesOf, poseFor, sourceOf, withDevices } from './choose'
import { deviceIn, devicesFor, mayBeOn, type Standing3d } from './devices'
import { editedLayer } from './edit'
import {
  choicesAt,
  type FilmChanges,
  filmDocument,
  filmOf,
  inFilm,
  isVideo,
  type PlannedFilm,
  placeOfSlot,
  planFilm,
  slotsOf,
  textsOf,
  withFilmDocument,
} from './film'
import { emptyDocument, type Plan, placeKey, placeOfLayer, plan, templateOf, templatesOf, withScreen } from './index'
import { changedQuality, kindOf, PRESET_IDS, qualityInWords, RESOLUTION_IDS, SAMPLES, SPEEDS } from './quality'
import { isClose, slotIn } from './story'
import { sceneOf, studioDocument, withStudioDocument } from './studio'
import { withCaption, withWords } from './words'

const Color = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Give a colour as #rrggbb.')
/** A file name, null for left empty on purpose, or "auto". */
const Choice = z.string().nullable()

/** An object with only these keys. A wrong one is answered with the right ones. */
export const only = <T extends z.ZodRawShape>(shape: T) =>
  z.strictObject(shape, {
    error: (e) =>
      e.code === 'unrecognized_keys'
        ? `There is no ${e.keys.map((k) => `"${k}"`).join(' or ')} here. There are: ${Object.keys(shape).join(', ')}.`
        : undefined,
  })
const Device = z.enum(DEVICE_IDS)
/** Kind of screen to the device that shows it, everywhere in a kit or film. `cover` and `inner` are those of foldables. */
const Devices = z.partialRecord(z.enum(SCREENS), Device, {
  // A record and not an object, so that the tools an agent reads list the devices once and not for each kind.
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
  /** Slot to a file name. */
  screens: z.record(z.string(), Choice).optional(),
  /** Slot to the second its recording starts at. */
  starts: z.record(z.string(), z.number().nonnegative()).optional(),
  devices: z
    .record(z.string(), only({ device: Device.optional(), body: Color.optional(), fold: Fold.optional() }))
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
        device: Device.optional(),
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
  /** Shot to the point of its screen that is tapped, 0 to 1 from its upper left corner. null takes it out. */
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
        /** The device it is for, the only one that mockups and films show it on. null goes by the size again. */
        device: Device.nullable().optional(),
      }),
    )
    .optional(),
  /** By kit. A mockup in real light takes what a film does. */
  kits: z.record(z.string(), InKit).optional(),
  cinematics: FilmChange.optional(),
})
export type Change = z.infer<typeof Change>
/** What went wrong in reading data, a line for each. */
export const problemsOf = (e: z.ZodError, at: string[] = []) =>
  e.issues
    .map(({ path, message }) => (at.length + path.length ? `${[...at, ...path].join('.')}: ${message}` : message))
    .join('\n')

const stop = (message: string): never => {
  throw new Error(message)
}
/** The thing called `id`, or an error that says what there is. */
export function known<T>(what: string, id: string, all: readonly T[], idOf: (t: T) => string): T {
  return (
    all.find((t) => idOf(t) === id) ??
    stop(`There is no ${what} "${id}". There are: ${all.map(idOf).join(', ') || 'none'}.`)
  )
}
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
  if (!all.includes(device)) stop(`${at}: "${device}" does not belong in ${kit.name} pictures. Use ${all.join(', ')}.`)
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
/** Refuses a capture that is for another device than the one it is asked on. */
function suitsDevice(product: Product, asset: Asset, place: Standing3d, at: string) {
  if (mayBeOn(product, asset, place)) return
  stop(
    `${at}: "${asset.name}" is for "${asset.device}", not for "${place.chosen ?? place.own}". Bring one of that device, or say in "captures" which device it is for.`,
  )
}
/** Refuses a device that a place was not made for. */
function suitsPlace(own: Shape, device: DeviceId, fits: readonly DeviceId[], at: string, what: What) {
  if (fits.includes(device)) return
  const other = shapeOf(device) === own ? '' : madeFor(what, shapeOf(device))
  stop(`${at}: "${device}" cannot stand where ${STANDS[own]} does. These can: ${fits.join(', ')}.${other}`)
}
/** Refuses a choice of a foldable for something that has none. */
const noneOf = (at: string, id: string, shape: Shape, what: What) =>
  stop(`${at}: ${id} has no place for ${STANDS[shape]}.${madeFor(what, shape)}`)

const isOnAt = (device: DeviceId, fold: number) => {
  const angles = anglesOf(device)
  return !!angles && fold >= angles[0] && fold <= angles[1]
}
/** Refuses an angle that a device cannot have: only a folding phone has one, and its screens are on at some of them. */
function foldable(device: DeviceId, fold: number, at: string) {
  const angles = anglesOf(device)
  if (!angles) return stop(`${at}: "${device}" does not fold. These do: ${DEVICE_IDS.filter(anglesOf).join(', ')}.`)
  if (isOnAt(device, fold)) return
  const { shut, open, isOpen } = foldingOf(device)!
  stop(
    `${at}: "${device}" has its screen on from ${angles[0]} to ${angles[1]} degrees. For ${fold} use "${isOpen ? shut : open}".`,
  )
}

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
      const now = editedLayer(layer, own.layers[template.id]?.[key], artifact)
      if (now.type !== 'screen') return stop(`"${key}" is not a screen.`)
      const asset = name === null || name === 'auto' ? undefined : assetNamed(product, name)
      // Its device may only be chosen further on.
      if (last && asset && artifact.role === 'mockup')
        suitsDevice(product, asset, placeOfLayer(now, own.layers[template.id]?.[key]), key)
      const id = name === null ? null : asset?.id
      next = withScreen(kit, next, artifact, now.slot, placeKey(template, artifact, scene.id, now.slot), id)
    }
    return next
  }
  for (const [kind, device] of Object.entries(change.use ?? {})) {
    if (!device) continue
    const [shape, what] = [kind as Shape, kindOfPlace(kit)]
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
      stop(
        `fold: no picture of ${template.id} shows a folding phone.${madeFor(kindOfPlace(kit), fold < 90 ? 'cover' : 'inner')}`,
      )
    const chosen = Object.values(change.use ?? {}).find((id) => id && anglesOf(id))
    if (chosen ?? !folding.some((x) => isOnAt(x.device, fold))) foldable(chosen ?? folding[0]!.device, fold, 'fold')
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
      const plated = layer.type === 'logo' && !!layer.plate
      if (edit.color !== undefined && layer.type !== 'text' && layer.type !== 'shape' && !plated)
        stop(`"${key}" has no colour of its own to change. Texts, shapes and the plate of a logo do.`)
      if (
        (edit.stretchX !== undefined || edit.stretchY !== undefined) &&
        layer.type !== 'text' &&
        layer.type !== 'shape'
      )
        stop(`"${key}" keeps its shape. Use "scale".`)
      // Checked together with the earlier changes: on its own, every value left out would become its default.
      const read = LayerEdit.safeParse({ ...NO_EDIT, ...edits[key], ...edit })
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
        foldable(read.data.device ?? deviceIn(now), read.data.fold!, key)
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

function changeFilm(product: Product, change: z.infer<typeof FilmChange>, mine: readonly Film[]): Product {
  const film = change.film ? known('film', change.film, [...allFilms, ...mine], (f) => f.id) : filmOf(product, mine)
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
/** Every mockup by name: in real light, or simple. */
export const mockupNamed = (product: Product, id: string, mine: Partial<Own> = {}): Film | Template =>
  known(
    'mockup',
    id,
    [...scenes, ...(mine.scenes ?? []), ...templatesOf(product, MOCKUPS, mine.templates ?? [])],
    (m) => m.id,
  )
export const isScene = (mockup: Film | Template): mockup is Film => 'shots' in mockup

function changeKits(product: Product, id: string, given: z.infer<typeof InKit>, mine: Partial<Own>): Product {
  const kit = knownKit(id)
  const { template } = given
  const read = <T extends z.ZodType>(schema: T): z.output<T> => {
    const found = schema.safeParse(given)
    return found.success ? found.data : stop(problemsOf(found.error, ['kits', id]))
  }
  const mockup = kit.id === MOCKUPS.id && template ? mockupNamed(product, template, mine) : undefined
  const scene = mockup ? (isScene(mockup) ? mockup : undefined) : kit.id === MOCKUPS.id && sceneOf(product, mine.scenes)
  if (scene)
    return withStudioDocument(product, changeStaged(product, scene, studioDocument(product), read(SceneChange)))
  const doc = changeKit(product, kit, read(KitChange), mine.templates ?? [])
  return { ...product, documents: { ...product.documents, [id]: doc } }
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
  const devices = { ...change.devices }
  for (const [kind, device] of Object.entries(change.use ?? {})) {
    if (!device) continue
    const [shape, at] = [kind as Shape, `use.${kind}`]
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
    if (!folding.length) stop(`fold: ${film.id} shows no folding phone.${madeFor(what, fold < 90 ? 'cover' : 'inner')}`)
    const chosen = Object.values(change.use ?? {}).find((id) => id && anglesOf(id))
    if (chosen ?? !folding.some((x) => isOnAt(x.device, fold))) foldable(chosen ?? folding[0]!.device, fold, 'fold')
    for (const { id, device } of folding) if (isOnAt(device, fold)) devices[id] = { fold, ...devices[id] }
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
      )
    if (Object.keys(edit).length)
      doc.devices = { ...doc.devices, [inFilm(film, id)]: { ...doc.devices[inFilm(film, id)], ...edit } }
  }
  const slots = slotsOf(film)
  for (const [slot, name] of Object.entries(change.screens ?? {})) {
    known(`screen in ${film.id}`, slot, slots, (s) => s)
    const key = inFilm(film, slot)
    const { [key]: _, ...rest } = doc.slots
    const asset = name === null || name === 'auto' ? undefined : assetNamed(product, name)
    if (asset) suitsDevice(product, asset, placeOfSlot(film, doc, slot), slot)
    doc.slots = name === 'auto' ? rest : { ...rest, [key]: asset?.id ?? null }
  }
  for (const [slot, at] of Object.entries(change.starts ?? {})) {
    known(`screen in ${film.id}`, slot, slots, (s) => s)
    const asset = planFilm(product, film, doc).media[slot]
    if (!asset || !isVideo(asset)) return stop(`"${slot}" shows no recording, so it has no start.`)
    doc.starts = { ...doc.starts, [inFilm(film, slot)]: { asset: asset.id, at } }
  }
  return doc
}

/** What the user added to ours, for every project. */
export interface Own {
  templates: readonly Template[]
  films: readonly Film[]
  scenes: readonly Film[]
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
    if (said.device !== undefined) next = withDevice(next, asset.id, said.device ?? undefined)
    if (said.headline === undefined && said.subline === undefined) continue
    if (asset.kind !== 'screenshot') stop(`"${file}" is a ${asset.kind}. Only screenshots have a headline.`)
    for (const field of ['headline', 'subline'] as const)
      if (said[field] !== undefined) next = withCaption(next, asset.id, field, said[field] ?? '')
  }
  for (const [id, change] of Object.entries(inKits ?? {})) next = changeKits(next, id, change, mine)
  if (cinematics) next = changeFilm(next, cinematics, mine.films ?? [])
  return next
}

/** How far a folding phone is open, where one is shown. */
const foldIn = (device: DeviceId | undefined, asked: number | undefined) => {
  const fold = device && foldOf(device, asked)
  return fold === undefined ? {} : { fold }
}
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
    pictures: scenes.map(({ job, frames }) => ({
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
                    device:
                      job.bare || l.frame === 'plain'
                        ? null
                        : l.pose
                          ? ((l.device ?? l.frame) as DeviceId)
                          : `flat ${l.frame}`,
                    ...foldIn(job.bare || l.frame === 'plain' || !l.pose ? undefined : l.device, l.fold),
                  },
                ],
              ]
            : [],
        ),
      ),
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
  screens: Object.fromEntries(Object.entries(planned.media).map(([slot, a]) => [slot, a?.name ?? null])),
  devices: Object.fromEntries(planned.job.film.devices.map((d) => [d.id, d.device])),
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
      for (const l of scene.layers) {
        if (l.type !== 'screen') continue
        if (artifact.forbid.includes('device') && (l.frame !== 'plain' || l.pose || l.device))
          stop(`${at}/${l.id}: ${kit.name} does not allow devices here. Use "frame": "plain".`)
        if (l.device) belongs(kit, l.device, `${at}/${l.id}`)
        // A phone's picture may show a tablet in a template from before devices had categories, but never a foldable.
        const shape = shapeOf(l.device ?? 'phone')
        if (l.device && artifact.screen && shape !== artifact.screen && [shape, artifact.screen].some(isFolding))
          suitsPlace(artifact.screen, l.device, devicesFor(kit, artifact.screen), `${at}/${l.id}`, 'kit')
      }
    }
  }
  return template
}
