/** Pure rules that turn a product, a kit and a template into the pictures to draw. */
import { sideOf, slotBy } from '@storelit/films'
import { type Artifact, type Issue, type Kit, MOCKUPS, validateCount } from '@storelit/kits'
import {
  type Asset,
  DEVICES,
  type DeviceId,
  deviceBy,
  type Fit,
  foldingCapture,
  foldingOf,
  hingeOf,
  isFolding,
  isSquareInner,
  type KitDocument,
  type LayerEdit,
  NO_EDIT,
  type Product,
  plainWords,
  type Shape,
  type Side,
  shapeOf,
  sideAt,
  stands,
} from '@storelit/schema'
import { type Scene, type Template, type Theme, templatesFor } from '@storelit/templates'
import { folderOf, stemOf } from './address'
import { artFor } from './art'
import {
  alikeIn3d,
  appleNote,
  areLent,
  belonging,
  capturesOn,
  deviceIn,
  handheldFor,
  mayBeOn,
  misfits,
  neededOn,
  otherSystems,
  type ScreenLayer,
  type Standing3d,
  shownOn,
  withItsDevice,
} from './devices'
import { editedScene } from './edit'
import { type Hinge, hingeWith } from './film'
import { type Enlarged, enlargedOn, softNotes } from './soft'
import { slotAbout, wordsAbout } from './words'

export * from './address'
export * from './art'
export * from './assets'
export * from './change'
export * from './choose'
export * from './devices'
export * from './drop'
export * from './edit'
export * from './film'
export * from './keys'
export * from './merge'
export * from './moves'
export * from './pace'
export * from './quality'
export * from './refuse'
export * from './rows'
export * from './scenes'
export * from './soft'
export * from './state'
export * from './story'
export * from './studio'
export * from './timeline'
export * from './words'

export interface SceneJob {
  /** artifact id / scene id */
  key: string
  scene: Scene
  theme: Theme
  frame: { width: number; height: number }
  /** Text key to words. */
  texts: Record<string, string>
  /** Screen layer id to asset hash. */
  screens: Record<string, string>
  /** Screen layer id to how its capture lies there, where someone said so. */
  fits?: Record<string, Fit>
  /** The product's own material, by layer. */
  art?: Record<string, string>
  /** Of pieces that lie over their place on a screen: where that is on the capture, by layer. */
  lifted?: Record<string, [number, number, number, number]>
  logo?: string
  /** Folding phones that open and close here, by layer, with the half whose size their place was made for. */
  swings?: Record<string, DeviceId>
  /** Layers the user hid. */
  hidden: string[]
  /** Only the screenshots, each where it is on its device. */
  bare?: boolean
  /** Transparent margin around the artwork (icons). */
  inset: number
  /** Icons with no ground of their own keep the logo's transparency. */
  transparent: boolean
}
export interface Frame {
  id: string
  number: number
  index: number
  enabled: boolean
  /** Why this frame cannot be exported yet. */
  missing?: string
  /** Exports, but with an empty space where words belong. */
  unfinished?: string
  /** Set when the frame will be exported. */
  file?: string
}
export interface PlannedScene {
  job: SceneJob
  frames: Frame[]
  /** Text key to the id of the capture it is about, which may carry the words for it. */
  captions: Record<string, string>
  /** What its `art` layers ask for, and the hash of what is there. A layer without is left out of the job. */
  art: Record<string, string | undefined>
  /** How far each folding phone of a mockup is open, and how far it can go. By layer. */
  hinges?: Record<string, Hinge>
  /** What is on the screen of each that is off. */
  behind?: Record<string, Asset | undefined>
  /** Something in it is of another device than the one that shows it. */
  lent: boolean
}
export interface PlannedArtifact {
  artifact: Artifact
  /** None when the kit leaves this kind of picture out, because no screenshot fits it. */
  scenes: PlannedScene[]
}
export interface Plan {
  artifacts: PlannedArtifact[]
  issues: (Issue & { artifactId: string })[]
  notes: { file: string; text: string }[]
  /** Where its files go, below `exports`: a mockup's by its device, any other kit's all together. */
  folder: string
}

export const emptyDocument = (templateId: string): KitDocument => ({
  templateId,
  theme: {},
  disabled: [],
  slots: {},
  texts: {},
  devices: true,
  layers: {},
  order: {},
})

export const themeFor = (template: Template, doc: KitDocument) =>
  ({ ...template.theme, ...doc.theme[template.id] }) as Theme

/**
 * Where the user's choice for one device is kept. Every device has its own, so changing one never changes another;
 * a picture split over two frames is one device. The first scene to show slot N keeps the plain key, so its choice
 * follows the Nth headline to other templates. A later scene showing the same screenshot adds its own id.
 */
export function slotKey(artifact: Artifact, scenes: readonly Scene[], sceneId: string, slot: string) {
  const home = scenes.find((s) => s.layers.some((l) => l.type === 'screen' && l.slot === slot))
  const key = `${artifact.id}:${slot}`
  return !home || home.id === sceneId ? key : `${key}@${sceneId}`
}
/** The key for one device of a template. In a mockup the choice stays with the preset: elsewhere the slot may be another device. */
export function placeKey(template: Template, artifact: Artifact, sceneId: string, slot: string) {
  if (artifact.role === 'mockup') return `${artifact.id}:${slot}@${homeOf(template, slot)}`
  return slotKey(artifact, template.artifacts[artifact.id] ?? [], sceneId, slot)
}
/** The layout that keeps what is in a slot. A folding phone has one capture for each screen, in both of its layouts. */
function homeOf(template: Pick<Template, 'id' | 'otherScreen' | 'artifacts'>, slot: string) {
  const side = sideOf(slot)
  const isOwn = Object.values(template.artifacts).some((scenes) =>
    scenes.some((s) => s.layers.some((l) => l.type === 'screen' && sideOf(l.slot) === side)),
  )
  return !side || isOwn ? template.id : (template.otherScreen ?? template.id)
}
/** The document with a mockup's chosen screenshots also given to the preset saved from it. */
export function withPlacesOf(
  doc: KitDocument,
  from: Pick<Template, 'id' | 'otherScreen' | 'artifacts'>,
  to: string,
): KitDocument {
  const copies = Object.entries(doc.slots).flatMap(([key, id]) => {
    const [place = '', home] = key.split('@')
    const slot = place.split(':')[1] ?? ''
    return (home === from.id || home === from.otherScreen) && homeOf(from, slot) === home
      ? [[`${place}@${to}`, id] as const]
      : []
  })
  return { ...doc, slots: { ...doc.slots, ...Object.fromEntries(copies) } }
}
/** Keys an older project may hold for a device that has the plain key: one choice for several artifacts. */
const sharedKeys = (artifact: Artifact, slot: string) => [`${artifact.group ?? artifact.id}:${slot}`, slot]
const chosenKey = (slots: KitDocument['slots'], artifact: Artifact, slot: string, key: string) =>
  [key, ...(/@/.test(key) ? [] : sharedKeys(artifact, slot))].find((k) => k in slots)

/** The document with another screenshot in one device. null leaves it empty, undefined fills it automatically. */
export function withScreen(
  kit: Kit,
  doc: KitDocument,
  artifact: Artifact,
  slot: string,
  key: string,
  assetId: string | null | undefined,
): KitDocument {
  const slots = { ...doc.slots }
  if (assetId !== undefined) return { ...doc, slots: { ...slots, [key]: assetId } }
  const from = chosenKey(slots, artifact, slot, key)
  if (from && from !== key)
    // An older shared choice goes away here, so whatever else used it gets a copy first.
    for (const other of kit.artifacts) {
      const own = `${other.id}:${slot}`
      const theirs = chosenKey(slots, other, slot, own)
      if (other.id !== artifact.id && theirs) slots[own] = slots[theirs]!
    }
  delete slots[key]
  if (!/@/.test(key)) for (const k of sharedKeys(artifact, slot)) delete slots[k]
  return { ...doc, slots }
}

export function allowedOn(kit: Kit, product: Pick<Product, 'types'>, asset: Asset) {
  if (asset.kind !== 'screenshot') return false
  // A launch site takes screenshots of anything.
  if (kit.productTypes.includes('any')) return true
  if (!kit.screenshots) return !asset.platform
  if (asset.platform) return asset.platform === kit.screenshots
  // Untagged screenshots are only unambiguous when the product ships one mobile platform.
  return !(product.types.includes('android') && product.types.includes('ios'))
}

const orientationOf = ({ width, height }: { width: number; height: number }) =>
  width > height * 1.05 ? 'landscape' : height > width * 1.05 ? 'portrait' : 'square'

/**
 * What fills slots on its own, in the order added, so a new file never moves earlier ones.
 * Screenshots facing the artifact's way come first. Others follow, unless the product also has a
 * phone app, whose captures would otherwise fill desktop frames.
 */
export function candidates(kit: Kit, product: Product, artifact: Artifact) {
  const [lo, hi] = artifact.screenAspect ?? [0, Number.POSITIVE_INFINITY]
  const fits = product.assets.filter((a) => {
    if (!allowedOn(kit, product, a) || a.width / a.height < lo || a.width / a.height > hi) return false
    const shape = shapeOfAsset(product, a)
    // A sideways tablet has the proportions of a browser window, which no tablet picture may show. A folding phone's
    // screens have those of a tablet, and belong only in their own section of a store.
    return shape === artifact.screen || !(artifact.whenCaptured || (kit.screenshots && isFolding(shape)))
  })
  const wanted = orientationOf(artifact.size)
  if (artifact.screenAspect === undefined && wanted === 'square') return fits
  const same = fits.filter((a) => a.orientation === wanted)
  // Launch sites take any capture, and `suited` gives each the device it came from.
  if (kit.productTypes.includes('any')) return [...same, ...fits.filter((a) => a.orientation !== wanted)]
  const mobile = product.types.includes('android') || product.types.includes('ios')
  return mobile && !kit.screenshots ? same : [...same, ...fits.filter((a) => a.orientation !== wanted)]
}

/** The asset in a slot: the user's choice, else the Nth screenshot that suits slot N. Never a repeat. */
export function assetForSlot(
  kit: Kit,
  product: Product,
  artifact: Artifact,
  doc: KitDocument,
  slot: string,
  key = `${artifact.id}:${slot}`,
): Asset | undefined {
  const from = chosenKey(doc.slots, artifact, slot, key)
  const chosen = from === undefined ? undefined : doc.slots[from]
  if (chosen !== undefined) {
    const asset = product.assets.find((a) => a.id === chosen)
    // A chosen file is still held to the platform rule.
    return asset && (asset.kind !== 'screenshot' || allowedOn(kit, product, asset)) ? asset : undefined
  }
  const n = Number(/(\d+)$/.exec(slot)?.[1] ?? 1)
  return candidates(kit, product, artifact)[n - 1]
}

/** The kind of screen a capture came from, judged by its proportions and what the product runs on. */
export function shapeOfAsset(product: Pick<Product, 'types'>, asset: Asset): Shape {
  if (asset.device) return shapeOf(asset.device)
  if (asset.screen) return asset.screen
  const long = Math.max(asset.width, asset.height) / Math.min(asset.width, asset.height)
  const mobile = (t: string) => t === 'android' || t === 'ios'
  // An extension's popup and a narrow window are upright too, but no phone ever showed them.
  const onDesk = (t: string) => t === 'desktop' || t === 'chrome-extension' || t === 'firefox-addon'
  if (!asset.platform && product.types.length > 0 && product.types.every(onDesk)) return 'desktop'
  const android = asset.platform ? asset.platform === 'android' : product.types.includes('android')
  const only = asset.platform || (product.types.length > 0 && product.types.every(mobile))
  const folding =
    foldingCapture(asset.width, asset.height) ??
    (android && only && isSquareInner(asset.width, asset.height) ? 'inner' : undefined)
  if (folding) return folding
  // Tablets reach 16:10, phones start at 16:9.
  const handheld = long < 1.7 ? 'tablet' : 'phone'
  if (asset.height > asset.width || asset.platform) return handheld
  if (product.types.length > 0 && product.types.every(mobile)) return handheld
  // A browser without its bars is wide too, so only a product with an app has phones on their side.
  if (long > 1.9 && product.types.some(mobile)) return 'phone'
  return 'desktop'
}
/**
 * Of the captures that fit a folding phone, those of its own platform where there are any: the screens of the two are not
 * alike, so one's captures leave bars on the other.
 */
export function ofPlatform(fits: Asset[], device: DeviceId): Asset[] {
  if (!isFolding(shapeOf(device))) return fits
  const platform = DEVICES[device].of === 'apple' ? 'ios' : 'android'
  // One that names its device is there because it is for this one.
  return fits.some((a) => a.platform === platform) ? fits.filter((a) => a.device || a.platform === platform) : fits
}
/** A device of a simple mockup, by its layer as it is drawn. */
export function placeOfLayer(layer: ScreenLayer, edit?: Pick<LayerEdit, 'device'>): Standing3d {
  const own = deviceIn(layer)
  // Which half of a folding phone it is goes by the angle, and not by the choice.
  const chosen = edit?.device && deviceBy(edit.device, sideOf(layer.slot) ?? 'cover')
  return { own, choices: alikeIn3d(own), chosen: chosen === own || edit?.device === own ? own : undefined }
}
/** A folding phone of a mockup by one of its screens: the one that is on at its angle, where not told. */
export function layerBy(layer: ScreenLayer, side?: Side): ScreenLayer {
  const device = deviceIn(layer)
  const rest = layer.frame === 'plain' ? undefined : hingeOf(device, layer.fold)
  if (rest === undefined) return layer
  const by = side ?? sideAt(rest)
  return { ...layer, device: deviceBy(device, by), slot: slotBy(layer.slot, by) }
}
/**
 * What fills a mockup's device on its own: the Nth capture for that device. Starts again when they run out, since a
 * mockup may show one screen on several devices.
 */
function forDevice(product: Product, layer: ScreenLayer, edit?: LayerEdit): Asset | undefined {
  const fits = capturesOn(
    product,
    product.assets.filter((a) => a.kind === 'screenshot'),
    placeOfLayer(layer, edit),
  )
  const n = Number(/(\d+)$/.exec(layer.slot)?.[1] ?? 1)
  return fits[(n - 1) % fits.length]
}

/** The asset on one device of a scene, chosen or automatic. `key` is its `placeKey`. */
export function assetForLayer(
  kit: Kit,
  product: Product,
  artifact: Artifact,
  doc: KitDocument,
  layer: ScreenLayer,
  key: string,
  edit?: LayerEdit,
) {
  if (artifact.role === 'mockup') {
    const chosen = doc.slots[key] && product.assets.find((a) => a.id === doc.slots[key])
    // One that this screen does not take waits for a device that does.
    if (!(key in doc.slots) || (chosen && !mayBeOn(chosen, placeOfLayer(layer, edit))))
      return forDevice(product, layer, edit)
  }
  return assetForSlot(kit, product, artifact, doc, layer.slot, key)
}

/**
 * A launch site's templates are drawn for wide screens. A phone's or tablet's capture gets a phone or tablet there,
 * in the same place and at the same angle. A device or an angle the user chose is left as it is.
 */
function suited(product: Product, layer: ScreenLayer, asset: Asset, edit?: LayerEdit): ScreenLayer {
  const shape = shapeOfAsset(product, asset)
  if (edit?.device || layer.frame === 'plain' || shape === 'desktop' || shapeOf(deviceIn(layer)) !== 'desktop')
    return layer
  const as: ScreenLayer = { ...layer, frame: 'phone', device: handheldFor(product, asset, shape) }
  // null is a choice too: made flat.
  if (edit?.pose !== undefined) return as
  // Laptops are seen from above, which would lay a phone on its back.
  const pitch = stands(deviceIn(layer)) ? 0 : (layer.pose?.pitch ?? 0)
  return { ...as, pose: { yaw: layer.pose?.yaw ?? 0, spin: layer.pose?.spin ?? 0, pitch } }
}

/**
 * What the captures in a kit's pictures say, for a store that wants no words on them. A slot seen on an earlier picture
 * only keeps the new one company, whatever is in it, so it is not told about again.
 */
function wordsBeside(product: Product, doc: KitDocument, scenes: PlannedScene[]): string[] {
  const told: string[] = []
  const seen = new Set<string>()
  for (const { job, frames } of scenes) {
    if (!frames.some((f) => f.file)) continue
    const screens = job.scene.layers.filter((l): l is ScreenLayer => l.type === 'screen' && !!job.screens[l.id])
    for (const { id, slot } of screens.sort((a, b) => a.slot.localeCompare(b.slot, 'en', { numeric: true }))) {
      const about = product.assets.find((a) => a.hash === job.screens[id])
      if (seen.has(slot) || seen.has(job.screens[id]!)) continue
      seen.add(slot).add(job.screens[id]!)
      const said = ['head.', 'sub.'].map((kind) => wordsAbout(doc, slot.replace('screen.', kind), about))
      if (said.some((w) => w.trim())) told.push(plainWords(said.filter((w) => w.trim()).join('\n   ')))
    }
  }
  return told
}

export function plan(product: Product, kit: Kit, template: Template, doc: KitDocument): Plan {
  const theme = themeFor(template, doc)
  const logo = product.assets.find((a) => a.id === product.brand.logoAssetId)
  const issues: Plan['issues'] = []
  const notes: Plan['notes'] = []
  const wordless = kit.artifacts.every((a) => a.role !== 'screenshot' || a.textPolicy === 'avoid')

  const artifacts = kit.artifacts.map((artifact): PlannedArtifact => {
    if (artifact.whenCaptured) {
      if (!candidates(kit, product, artifact).length) return { artifact, scenes: [] }
      if (!template.artifacts[artifact.id]?.length) {
        const message = 'This template was made without them. Choose another one for these pictures.'
        issues.push({ level: 'warning', rule: 'no-scenes', message, artifactId: artifact.id })
        return { artifact, scenes: [] }
      }
    }
    let exported = 0
    let ready = 0
    const max = artifact.count.max ?? Number.POSITIVE_INFINITY
    let number = 0
    /** How many times its own size the logo is drawn at. */
    let largest = 0
    const on: { asset: Asset; device: DeviceId }[] = []
    const large: Enlarged[] = []
    /** Devices of another kind than the store asks for here. */
    const others = new Set<DeviceId>()
    const originals = template.artifacts[artifact.id] ?? []
    const scenes = originals.map((original): PlannedScene => {
      const { scene: edited, hidden } = editedScene(artifact, original, template.id, doc)
      const swings: Record<string, DeviceId> = Object.fromEntries(
        artifact.role === 'mockup'
          ? edited.layers.flatMap((l) =>
              l.type === 'screen' && l.frame !== 'plain' && foldingOf(deviceIn(l))
                ? [[l.id, deviceIn(l)] as const]
                : [],
            )
          : [],
      )
      const folds = Object.keys(swings).length > 0
      const scene = folds
        ? { ...edited, layers: edited.layers.map((l) => (l.type === 'screen' ? layerBy(l) : l)) }
        : edited
      const [hinges, behind]: [Record<string, Hinge>, Record<string, Asset | undefined>] = [{}, {}]
      const job: SceneJob = {
        key: `${artifact.id}/${scene.id}`,
        scene,
        theme,
        frame: artifact.size,
        texts: {},
        screens: {},
        ...(folds ? { swings } : {}),
        hidden,
        ...(!doc.devices && artifact.role !== 'mockup' ? { bare: true } : {}),
        inset: artifact.iconPadding ?? 0,
        transparent: artifact.role === 'icon' && !scene.ground,
      }
      let missing: string | undefined
      let lent = false
      const captions: PlannedScene['captions'] = {}
      const editOf = (layer: ScreenLayer) => doc.layers[template.id]?.[`${job.key}/${layer.id}`]
      const captures = new Map<string, Asset>()
      const assetOn = (layer: ScreenLayer, edit = editOf(layer)) =>
        assetForLayer(kit, product, artifact, doc, layer, placeKey(template, artifact, scene.id, layer.slot), edit)
      for (const layer of scene.layers) {
        if (layer.type !== 'screen') continue
        const asset = assetOn(layer)
        if (asset) captures.set(layer.slot, asset)
      }
      // The product's own material. A place for some that it does not have is not there at all.
      const pieces = scene.layers.flatMap((l) => {
        const found = l.type === 'art' ? artFor(product, l.art, (slot) => captures.get(slot)) : undefined
        return found ? [[l, found] as const] : []
      })
      const asked = scene.layers.flatMap((l) => (l.type === 'art' ? [l] : []))
      const art = Object.fromEntries(asked.map((l) => [l.art, pieces.find(([p]) => p === l)?.[1].hash]))
      // Nor is a second screen that there is no capture for.
      const absent = (l: Scene['layers'][number]) =>
        l.type === 'art' ? !pieces.some(([p]) => p === l) : l.type === 'screen' && !!l.optional && !captures.has(l.slot)
      const without = scene.layers.filter((l) => !absent(l))
      if (without.length < scene.layers.length) job.scene = { ...job.scene, layers: without }
      if (pieces.length) {
        job.art = Object.fromEntries(pieces.map(([l, a]) => [l.id, a.hash]))
        const lifted = pieces.flatMap(([l, a]) => (l.type === 'art' && l.on && a.at ? [[l.id, a.at] as const] : []))
        if (lifted.length) job.lifted = Object.fromEntries(lifted)
      }
      for (const layer of without) {
        if (hidden.includes(layer.id)) continue
        if (layer.type === 'text') {
          const about = captures.get(slotAbout(layer.text))
          if (about) captions[layer.text] = about.id
          job.texts[layer.text] =
            layer.text === 'name'
              ? product.name
              : layer.text === 'tagline'
                ? product.tagline
                : wordsAbout(doc, layer.text, about)
        } else if (layer.type === 'screen') {
          const asset = captures.get(layer.slot)
          const edit = editOf(layer)
          const launch = kit.productTypes.includes('any') && artifact.role !== 'mockup'
          const side = swings[layer.id] && sideOf(layer.slot)
          const other = side && (side === 'cover' ? 'inner' : 'cover')
          // Which folding phone it is, a capture of its other screen says as well.
          const from = asset ?? (other ? assetOn(layerBy(layer, other)) : undefined)
          const told = from?.device && side ? { ...from, device: deviceBy(from.device, side) } : from
          const as = belonging(kit, product, launch && asset ? suited(product, layer, asset, edit) : layer, told, edit)
          if (other) {
            const off = layerBy(as, other)
            behind[layer.id] = assetOn(off, { ...NO_EDIT, device: deviceIn(off) })
            const has = { [side]: !!asset, [other]: !!behind[layer.id] } as Record<Side, boolean>
            hinges[layer.id] = hingeWith(deviceIn(as), as.fold, has)!
            swings[layer.id] = deviceBy(deviceIn(as), shapeOf(swings[layer.id]!) as Side)
          }
          if (kit.screenshots && artifact.screen && as.frame !== 'plain' && shapeOf(deviceIn(as)) !== artifact.screen)
            others.add(deviceIn(as))
          if (as !== layer) job.scene = { ...job.scene, layers: job.scene.layers.map((l) => (l === layer ? as : l)) }
          if (asset) {
            job.screens[layer.id] = asset.hash
            if (asset.fit) job.fits = { ...job.fits, [layer.id]: asset.fit }
            lent ||= areLent(product, [{ asset, device: deviceIn(as) }])
            large.push(enlargedOn(as, asset, artifact.size, deviceIn(as), swings[layer.id]))
            if (as.type === 'screen' && as.frame !== 'plain' && (as.pose || as.frame === 'phone') && !job.bare)
              on.push({ asset, device: deviceIn(as) })
          } else missing = artifact.role === 'mockup' ? neededOn(deviceIn(as)) : 'needs a screenshot'
        } else if (layer.type === 'logo') {
          if (logo) {
            job.logo = logo.hash
            const across = layer.w * (artifact.size.width - (artifact.iconPadding ?? 0) * 2)
            largest = Math.max(largest, across / logo.width)
          } else missing = 'needs a logo'
        }
      }
      const frames = Array.from({ length: scene.span }, (_, index): Frame => {
        number++
        const id = `${job.key}#${index}`
        const blank = scene.layers.some(
          (l) =>
            l.type === 'text' &&
            !l.text.startsWith('sub.') &&
            !hidden.includes(l.id) &&
            !job.texts[l.text]?.trim() &&
            Math.min(scene.span - 1, Math.max(0, Math.floor(l.x + l.w / 2))) === index,
        )
        return {
          id,
          index,
          number,
          missing,
          unfinished: blank ? 'no headline' : undefined,
          enabled: !doc.disabled.includes(id),
        }
      })
      // A spread is one picture: its frames ship together or not at all.
      if (!missing && frames.every((f) => f.enabled)) {
        ready += scene.span
        if (exported + scene.span <= max) {
          for (const f of frames) {
            exported++
            f.file = artifact.file
              .replace('{n}', String(exported).padStart(2, '0'))
              .replace('{template}', stemOf(template))
          }
        }
      }
      return { job, frames, captions, art, lent, ...(folds ? { hinges, behind } : {}) }
    })
    for (const issue of [
      ...validateCount(artifact, ready),
      ...misfits(on),
      ...softNotes(large),
      ...(artifact.role === 'mockup' ? otherSystems(on) : []),
    ])
      issues.push({ ...issue, artifactId: artifact.id })
    if (others.size)
      issues.push({
        level: 'warning',
        rule: 'other-device',
        message: `These files are for “${artifact.label}”, but show ${[...others].map((id) => `“${DEVICES[id].name}”`).join(' and ')}. Their size is right. People see them as pictures of that section’s own device, and so may a reviewer.`,
        artifactId: artifact.id,
      })
    // A little larger is not seen.
    if (logo && largest > 1.1)
      issues.push({
        level: 'warning',
        rule: 'logo-size',
        message: `The logo file is only ${logo.width} px wide and its place here is ${Math.round(largest * logo.width)} px, so it looks soft. Replace it with a larger one, or with an SVG, if you have it.`,
        artifactId: artifact.id,
      })
    // Where other screenshots carry the words, nothing is lost.
    if (artifact.role === 'screenshot' && wordless) {
      const words = wordsBeside(product, doc, scenes)
      if (words.length)
        notes.push({
          file: 'listing.txt',
          text: `${product.name}\n${product.tagline}\n\nText for the listing description, in screenshot order:\n\n${words.map((w, i) => `${i + 1}. ${w}`).join('\n')}\n`,
        })
    }
    return { artifact, scenes }
  })
  // Of one section every kind is needed, so its pictures are of no use alone.
  for (const { artifact, scenes } of artifacts) {
    if (!artifact.set || !scenes.length) continue
    const lacking = artifacts.filter((a) => a.artifact.set === artifact.set && !a.scenes.length)
    if (artifacts.find((a) => a.artifact.set === artifact.set && a.scenes.length)?.artifact !== artifact) continue
    for (const { artifact: other } of lacking)
      if (template.artifacts[other.id]?.length)
        issues.push({
          level: 'warning',
          rule: 'set',
          message: `The store takes these only together with at least ${other.count.min} of “${other.label}”, and no screenshot fits there yet. Add one of ${other.size.width} × ${other.size.height} px.`,
          artifactId: artifact.id,
        })
  }
  const shown = artifacts.flatMap((a) =>
    a.scenes
      .filter((s) => s.frames.some((f) => f.enabled))
      .map((s) => ({ on: a.artifact.id, devices: shownOn(s.job.scene.layers, s.job.hidden, s.job.bare) })),
  )
  const first = shown.find((s) => s.devices.length)
  if (first) {
    const devices = shown.flatMap((s) => s.devices)
    const said: Issue[] = kit.deviceNote
      ? [{ level: 'warning', rule: 'device-frames', message: kit.deviceNote.text }]
      : appleNote(devices, 'these pictures')
    for (const issue of said) issues.push({ ...issue, artifactId: first.on })
  }
  const devices = artifacts.flatMap((a) =>
    a.scenes.flatMap(({ job }) =>
      job.scene.layers.flatMap((l) => (l.type === 'screen' && l.frame !== 'plain' ? [deviceIn(l)] : [])),
    ),
  )
  return { artifacts, issues, notes, folder: kit.id === MOCKUPS.id ? folderOf('mockups', devices) : kit.id }
}

/** A kit's templates in the order they are offered: ours, then the user's own. */
export function templatesOf(product: Product, kit: Kit, mine: readonly Template[] = []): Template[] {
  const supplied = templatesFor(kit.id)
  if (kit.id !== MOCKUPS.id) return [...supplied, ...templatesFor(kit.id, mine)]
  // Mockups this product has the captures for come first, then those that show the captures of another device. Judged as
  // they come, so that editing one never moves it.
  const gaps = (t: Template) => {
    const { scenes } = plan(product, kit, t, emptyDocument(t.id)).artifacts[0]!
    return scenes.reduce((n, { frames, lent }) => n + (frames[0]!.missing ? 2 : Number(lent)), 0)
  }
  const listed = supplied.map((t) => ({ t, n: gaps(t) })).sort((a, b) => a.n - b.n)
  return [...listed.map(({ t }) => t), ...templatesFor(kit.id, mine)]
}
/** The template the user chose, or the first one offered. */
export function templateOf(product: Product, kit: Kit, mine: readonly Template[] = []): Template | undefined {
  const all = templatesOf(product, kit, mine)
  return all.find((t) => t.id === product.documents[kit.id]?.templateId) ?? all[0]
}

/**
 * The product with a file added. A new version of a capture, known by its name, kind, platform and shape, takes the
 * place of the old one, so every kit, mockup and film that showed it shows the new one. Anything less certain is added
 * beside the others, for the device that `withItsDevice` finds.
 */
export function withAsset(
  product: Product,
  file: Asset,
  /** What may be replaced. Files dropped together never replace each other. */
  known: readonly Asset[] = product.assets,
  /** The device it was brought to, for a size that belongs to none. */
  to?: DeviceId,
): { product: Product; replaced: boolean } {
  if (product.assets.some((a) => a.hash === file.hash && a.platform === file.platform))
    return { product, replaced: false }
  const asset = withItsDevice(product, file, to)
  const shape = (a: Asset) => a.width / a.height
  const old = product.assets.filter(
    (a) =>
      known.some((k) => k.id === a.id) &&
      a.name === asset.name &&
      a.kind === asset.kind &&
      a.platform === asset.platform &&
      Math.abs(shape(a) / shape(asset) - 1) < 0.02,
  )
  if (old.length !== 1) return { product: { ...product, assets: [...product.assets, asset] }, replaced: false }
  const [{ id }] = old as [Asset]
  return {
    product: {
      ...product,
      assets: product.assets.map((a) => {
        if (a.id !== id) return a
        const { device: _, ...rest } = asset
        return { ...rest, id, ...(a.device ? { device: a.device } : {}), ...(a.fit ? { fit: a.fit } : {}) }
      }),
    },
    replaced: true,
  }
}
