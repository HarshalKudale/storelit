/** Pure rules that turn a product, a kit and a template into the pictures to draw. */
import { type Artifact, type Issue, type Kit, validateCount } from '@assetkit/kits'
import type { Asset, KitDocument, Product } from '@assetkit/schema'
import type { Scene, Template, Theme } from '@assetkit/templates'
import { editedScene } from './edit'

export * from './edit'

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
}
export interface PlannedArtifact {
  artifact: Artifact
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
/** Keys an older project may hold for a device that has the plain key: one choice for several artifacts. */
const sharedKeys = (artifact: Artifact, slot: string) => [`${artifact.group ?? artifact.id}:${slot}`, slot]
const chosenKey = (slots: KitDocument['slots'], artifact: Artifact, slot: string, key: string) =>
  [key, ...(key.includes('@') ? [] : sharedKeys(artifact, slot))].find((k) => k in slots)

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
  if (!key.includes('@')) for (const k of sharedKeys(artifact, slot)) delete slots[k]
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
  const fits = product.assets.filter(
    (a) => allowedOn(kit, product, a) && a.width / a.height >= lo && a.width / a.height <= hi,
  )
  const wanted = orientationOf(artifact.size)
  if (artifact.screenAspect === undefined && wanted === 'square') return fits
  const same = fits.filter((a) => a.orientation === wanted)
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

export function plan(product: Product, kit: Kit, template: Template, doc: KitDocument): Plan {
  const theme = themeFor(template, doc)
  const logo = product.assets.find((a) => a.id === product.brand.logoAssetId)
  const issues: Plan['issues'] = []
  const notes: Plan['notes'] = []

  const artifacts = kit.artifacts.map((artifact): PlannedArtifact => {
    let exported = 0
    let ready = 0
    const max = artifact.count.max ?? Number.POSITIVE_INFINITY
    let number = 0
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
        inset: artifact.iconPadding ?? 0,
        transparent: artifact.role === 'icon' && !scene.ground,
      }
      let missing: string | undefined
      for (const layer of scene.layers) {
        if (hidden.includes(layer.id)) continue
        if (layer.type === 'text') {
          job.texts[layer.text] =
            layer.text === 'name'
              ? product.name
              : layer.text === 'tagline'
                ? product.tagline
                : (doc.texts[layer.text] ?? '')
        } else if (layer.type === 'screen') {
          const asset = assetForSlot(
            kit,
            product,
            artifact,
            doc,
            layer.slot,
            slotKey(artifact, originals, scene.id, layer.slot),
          )
          if (asset) job.screens[layer.id] = asset.hash
          else missing = 'needs a screenshot'
        } else if (layer.type === 'logo') {
          if (logo) job.logo = logo.hash
          else missing = 'needs a logo'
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
            f.file = artifact.file.replace('{n}', String(exported).padStart(2, '0'))
          }
        }
      }
      return { job, frames }
    })
    for (const issue of validateCount(artifact, ready)) issues.push({ ...issue, artifactId: artifact.id })
    if (artifact.textPolicy === 'avoid' && artifact.role === 'screenshot') {
      const words = Object.keys(doc.texts)
        .filter((k) => k.startsWith('head.'))
        .sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))
        .slice(0, exported)
        .map((k, i) => `${i + 1}. ${[doc.texts[k], doc.texts[k.replace('head', 'sub')]].filter(Boolean).join('\n   ')}`)
      if (words.length)
        notes.push({
          file: 'listing.txt',
          text: `${product.name}\n${product.tagline}\n\nText for the listing description, in screenshot order:\n\n${words.join('\n')}\n`,
        })
    }
    return { artifact, scenes }
  })
  return { artifacts, issues, notes }
}
