/** Pure rules that turn a product, a kit and a template into the pictures to draw. */
import { type Artifact, type Issue, type Kit, MOCKUPS, validateCount } from '@storelit/kits'
import {
  type Asset,
  DEVICES,
  type DeviceId,
  foldingCapture,
  isFolding,
  isSquareInner,
  type KitDocument,
  type LayerEdit,
  type Product,
  type Shape,
  shapeOf,
  stands,
} from '@storelit/schema'
import { type Scene, type Template, type Theme, templatesFor } from '@storelit/templates'
import {
  appleNote,
  belonging,
  deviceIn,
  handheldFor,
  misfits,
  neededFor,
  otherScreen,
  type ScreenLayer,
  shownOn,
  showsOn,
} from './devices'
import { editedScene } from './edit'
import { slotAbout, wordsAbout } from './words'

export * from './assets'
export * from './change'
export * from './choose'
export * from './devices'
export * from './drop'
export * from './edit'
export * from './film'
export * from './merge'
export * from './state'
export * from './story'
export * from './studio'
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
  logo?: string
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
  if (artifact.role === 'mockup') return `${artifact.id}:${slot}@${template.id}`
  return slotKey(artifact, template.artifacts[artifact.id] ?? [], sceneId, slot)
}
/**
 * One place can have several kinds of screens on it in turn: both of a folding phone, or a tablet where a phone was.
 * Each keeps a capture of its own, so going back to the device before finds what was on it.
 */
export const keyOn = (key: string, other: Shape | undefined) => (other ? key.replace(/(?=@|$)/, `~${other}`) : key)
/** Where the capture on a layer is kept, for the device that the layer is now. */
export const placeOf = (template: Template, artifact: Artifact, sceneId: string, layer: ScreenLayer) =>
  keyOn(placeKey(template, artifact, sceneId, layer.slot), otherScreen(artifact, layer))
/** The document with a mockup's chosen screenshots also given to the preset saved from it. */
export function withPlacesOf(doc: KitDocument, from: string, to: string): KitDocument {
  const copies = Object.entries(doc.slots)
    .filter(([key]) => key.endsWith(`@${from}`))
    .map(([key, id]) => [key.slice(0, -from.length) + to, id])
  return { ...doc, slots: { ...doc.slots, ...Object.fromEntries(copies) } }
}
/** Keys an older project may hold for a device that has the plain key: one choice for several artifacts. */
const sharedKeys = (artifact: Artifact, slot: string) => [`${artifact.group ?? artifact.id}:${slot}`, slot]
const chosenKey = (slots: KitDocument['slots'], artifact: Artifact, slot: string, key: string) =>
  [key, ...(/[@~]/.test(key) ? [] : sharedKeys(artifact, slot))].find((k) => k in slots)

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
  if (!/[@~]/.test(key)) for (const k of sharedKeys(artifact, slot)) delete slots[k]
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
 * What fills a mockup's device on its own: the Nth capture from that kind of screen. Starts again when they run out,
 * since a mockup may show one screen on several devices.
 */
function forDevice(product: Product, layer: ScreenLayer): Asset | undefined {
  const shape = shapeOf(deviceIn(layer))
  const fits = product.assets.filter((a) => a.kind === 'screenshot' && shapeOfAsset(product, a) === shape)
  const n = Number(/(\d+)$/.exec(layer.slot)?.[1] ?? 1)
  return fits[(n - 1) % fits.length]
}

/** Captures that a device can show, from the kind of screen that suits it best. */
export function capturesFor(
  product: Product,
  device: DeviceId,
  may: (a: Asset) => boolean,
  shapes = showsOn(shapeOf(device)),
) {
  for (const shape of shapes) {
    const fits = product.assets.filter((a) => may(a) && shapeOfAsset(product, a) === shape)
    // An app for both looks different on each, so one device keeps to its own platform where it can.
    const other = DEVICES[device].of === 'apple' ? 'android' : 'ios'
    const own = isFolding(shapeOf(device)) ? fits.filter((a) => a.platform !== other) : fits
    if (fits.length) return own.length ? own : fits
  }
  return []
}
/** What fills another kind of screen than the picture is of: captures from such a screen, else what was there before. */
function forOther(kit: Kit, product: Product, artifact: Artifact, doc: KitDocument, layer: ScreenLayer, key: string) {
  const mockup = artifact.role === 'mockup'
  const device = deviceIn(layer)
  const may = (a: Asset) => (mockup ? a.kind === 'screenshot' : allowedOn(kit, product, a))
  const shapes = showsOn(shapeOf(device)).filter((s) => s !== 'phone' || !isFolding(shapeOf(device)))
  const fits = capturesFor(product, device, may, shapes)
  const n = Number(/(\d+)$/.exec(layer.slot)?.[1] ?? 1)
  const own = mockup ? fits[(n - 1) % fits.length] : fits[n - 1]
  if (own) return own
  const before = key.replace(/~[a-z]+/, '')
  if (mockup && !(before in doc.slots)) return forDevice(product, { ...layer, frame: 'phone', device: 'phone' })
  return assetForSlot(kit, product, artifact, doc, layer.slot, before)
}

/** The asset on one device of a scene, chosen or automatic. `key` is its `placeOf`. */
export function assetForLayer(
  kit: Kit,
  product: Product,
  artifact: Artifact,
  doc: KitDocument,
  layer: ScreenLayer,
  key: string,
) {
  if (!(key in doc.slots)) {
    if (otherScreen(artifact, layer)) return forOther(kit, product, artifact, doc, layer, key)
    if (artifact.role === 'mockup') return forDevice(product, layer)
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
      if (said.some((w) => w.trim())) told.push(said.filter((w) => w.trim()).join('\n   '))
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
    /** Devices of another kind than the store asks for here. */
    const others = new Set<DeviceId>()
    const originals = template.artifacts[artifact.id] ?? []
    const scenes = originals.map((original): PlannedScene => {
      const { scene, hidden } = editedScene(artifact, original, template.id, doc)
      const job: SceneJob = {
        key: `${artifact.id}/${scene.id}`,
        scene,
        theme,
        frame: artifact.size,
        texts: {},
        screens: {},
        hidden,
        ...(!doc.devices && artifact.role !== 'mockup' ? { bare: true } : {}),
        inset: artifact.iconPadding ?? 0,
        transparent: artifact.role === 'icon' && !scene.ground,
      }
      let missing: string | undefined
      const captions: PlannedScene['captions'] = {}
      const captures = new Map<string, Asset>()
      for (const layer of scene.layers) {
        if (layer.type !== 'screen') continue
        const key = placeOf(template, artifact, scene.id, layer)
        const asset = assetForLayer(kit, product, artifact, doc, layer, key)
        if (asset) captures.set(layer.slot, asset)
      }
      for (const layer of scene.layers) {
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
          const edit = doc.layers[template.id]?.[`${job.key}/${layer.id}`]
          const launch = kit.productTypes.includes('any') && artifact.role !== 'mockup'
          const as = belonging(kit, product, launch && asset ? suited(product, layer, asset, edit) : layer, asset, edit)
          if (kit.screenshots && artifact.screen && otherScreen(artifact, as)) others.add(deviceIn(as))
          if (as !== layer) job.scene = { ...job.scene, layers: job.scene.layers.map((l) => (l === layer ? as : l)) }
          if (asset) {
            job.screens[layer.id] = asset.hash
            if (as.type === 'screen' && as.frame !== 'plain' && (as.pose || as.frame === 'phone') && !job.bare)
              on.push({ asset, device: deviceIn(as) })
          } else missing = artifact.role === 'mockup' ? neededFor(shapeOf(deviceIn(layer))) : 'needs a screenshot'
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
            f.file = artifact.file.replace('{n}', String(exported).padStart(2, '0')).replace('{template}', template.id)
          }
        }
      }
      return { job, frames, captions }
    })
    for (const issue of [...validateCount(artifact, ready), ...misfits(on)])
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
  return { artifacts, issues, notes }
}

/** A kit's templates in the order they are offered: ours, then the user's own. */
export function templatesOf(product: Product, kit: Kit, mine: readonly Template[] = []): Template[] {
  const supplied = templatesFor(kit.id)
  if (kit.id !== MOCKUPS.id) return [...supplied, ...templatesFor(kit.id, mine)]
  // Mockups this product has the captures for come first. Judged as they come, so that editing one never moves it.
  const gaps = (t: Template) =>
    plan(product, kit, t, emptyDocument(t.id)).artifacts[0]!.scenes.filter((s) => s.frames[0]!.missing).length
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
 * beside the others.
 */
export function withAsset(
  product: Product,
  asset: Asset,
  /** What may be replaced. Files dropped together never replace each other. */
  known: readonly Asset[] = product.assets,
): { product: Product; replaced: boolean } {
  if (product.assets.some((a) => a.hash === asset.hash && a.platform === asset.platform))
    return { product, replaced: false }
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
    product: { ...product, assets: product.assets.map((a) => (a.id === id ? { ...asset, id } : a)) },
    replaced: true,
  }
}
