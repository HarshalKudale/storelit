/** Choosing a device: what there is to choose from, and one device for all pictures of a kind. */
import type { Artifact, Kit } from '@storelit/kits'
import {
  anglesOf,
  type DeviceId,
  foldingOf,
  foldOf,
  isFolding,
  type KitDocument,
  kindOf,
  type LayerEdit,
  NO_EDIT,
  type Product,
  type Shape,
  screenOf,
  shapeOf,
  stands,
} from '@storelit/schema'
import type { Template } from '@storelit/templates'
import { deviceIn, type ScreenLayer } from './devices'
import { type Plan, plan } from './index'

/** A folding phone stands here once, shut. Its screen is a choice of its own. */
export interface DeviceGroup {
  name: 'Phones' | 'Foldables' | 'Tablets' | 'Computers'
  ids: DeviceId[]
}
export function groupsOf(ids: readonly DeviceId[]): DeviceGroup[] {
  const kind = (id: DeviceId): DeviceGroup['name'] =>
    foldingOf(id) ? 'Foldables' : kindOf(id) === 'phone' ? 'Phones' : kindOf(id) === 'tablet' ? 'Tablets' : 'Computers'
  const listed = ids.filter((id) => !foldingOf(id)?.isOpen)
  return (['Phones', 'Foldables', 'Tablets', 'Computers'] as const).flatMap((name) => {
    const own = listed.filter((id) => kind(id) === name) as DeviceId[]
    return own.length ? [{ name, ids: own }] : []
  })
}

/** The kind of picture a device stands in: what the store asks for there, or else what the device is. */
export const pictureKind = (artifact: Pick<Artifact, 'screen'>, device: DeviceId): Shape =>
  artifact.screen ?? kindOf(device)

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
  kind: Shape
}
/** Every device in a kit's pictures as they are drawn, except where a store allows none. */
export const placedIn = (planned: Plan): Placed[] =>
  planned.artifacts.flatMap(({ artifact, scenes }) =>
    artifact.forbid.includes('device')
      ? []
      : scenes.flatMap(({ job }) =>
          job.scene.layers.flatMap((layer) => {
            if (layer.type !== 'screen' || layer.frame === 'plain') return []
            const device = deviceIn(layer)
            return [{ key: `${job.key}/${layer.id}`, artifact, layer, device, kind: pictureKind(artifact, device) }]
          }),
        ),
  )

/** How much larger another device must be drawn in the same box to look as big as the one it replaces. */
export function swapScale(box: { w: number; h?: number }, from: DeviceId, to: DeviceId) {
  const size = (id: DeviceId) => {
    const aspect = screenOf(id)
    if (box.h === undefined) return Math.sqrt(aspect)
    const ratio = aspect / (box.w / box.h)
    return Math.sqrt(Math.max(ratio, 1 / ratio))
  }
  return size(to) / size(from)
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
): KitDocument {
  const edits = { ...doc.layers[template.id] }
  const own =
    to.device === null
      ? new Map(
          placedIn(plan(product, kit, template, { ...doc, layers: { ...doc.layers, [template.id]: {} } })).map((p) => [
            p.key,
            p.device,
          ]),
        )
      : undefined
  for (const { key, artifact, layer, device: now, kind: its } of placedIn(plan(product, kit, template, doc))) {
    if (kind && its !== kind) continue
    const { fold: before, ...was }: LayerEdit = { ...NO_EDIT, ...edits[key] }
    const device = to.device === null ? (own?.get(key) ?? now) : (to.device ?? now)
    // In a mockup the device is the picture, so an opened phone takes up as much room as the one before.
    const bends = isFolding(shapeOf(now)) || isFolding(shapeOf(device))
    if (artifact.role === 'mockup' && bends && device !== now) {
      const { width, height } = artifact.size
      was.scale *= swapScale({ w: layer.w * width, ...(layer.h ? { h: layer.h * height } : {}) }, now, device)
    }
    if (to.device === null) {
      if (!edits[key]) continue
      const { device: _, ...rest } = was
      edits[key] = rest
      continue
    }
    const next: LayerEdit = { ...was, ...(before !== undefined && device === now ? { fold: before } : {}) }
    if (to.device) {
      next.device = to.device
      if (!next.pose) next.pose = poseFor(layer, to.device)
    }
    const angles = anglesOf(device)
    if (to.fold !== undefined) {
      // In a kit with pictures of both screens, each keeps to the angles at which its own is on.
      if (angles && to.fold >= angles[0] && to.fold <= angles[1]) next.fold = to.fold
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
