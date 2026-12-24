/** The user's changes to a template's layout, turned back into layout. Preview, export and saved templates share it. */
import type { Artifact, Kit } from '@storelit/kits'
import { type DeviceId, isFolding, type KitDocument, type LayerEdit, screenOf, shapeOf } from '@storelit/schema'
import type { Layer, Scene, Template, Theme } from '@storelit/templates'
import { deviceIn, type ScreenLayer, swapScale } from './devices'

/** One layer with a change applied. Offsets are fractions of the whole frame, also where an icon has a margin. */
export function editedLayer(layer: Layer, edit: LayerEdit | undefined, artifact: Artifact): Layer {
  if (!edit) return layer
  const moved = placedLayer(reshaped(layer, edit, artifact), edit, artifact)
  const placed =
    moved.type === 'screen'
      ? {
          ...moved,
          ...(edit.device ? { device: edit.device } : {}),
          ...(edit.fold === undefined ? {} : { fold: edit.fold }),
        }
      : moved
  if (edit.pose === undefined || (placed.type !== 'screen' && placed.type !== 'logo')) return placed
  const { pose: _, ...flat } = placed
  return edit.pose ? { ...flat, pose: edit.pose } : flat
}
/**
 * A folding phone in place of a mockup's own device. It is not as tall, so round the same middle it would hang above its
 * shadow. One that stands upright keeps its foot where the old one had it.
 */
function standing(layer: Layer, { device, pose, rotation }: LayerEdit, artifact: Artifact): Layer {
  if (layer.type !== 'screen' || !layer.h || !device || !isFolding(shapeOf(device))) return layer
  const [was, { pitch, spin }] = [deviceIn(layer), pose ?? layer.pose ?? { pitch: 90, spin: 0 }]
  if (Math.abs(pitch) > 20 || Math.abs(spin + layer.rotation + rotation) > 6) return layer
  const box = { w: layer.w * artifact.size.width, h: layer.h * artifact.size.height }
  const tall = (id: DeviceId) => Math.min(box.h, box.w / screenOf(id)) / artifact.size.height
  return { ...layer, y: layer.y + (tall(was) - tall(device) * swapScale(box, was, device)) / 2 }
}
/**
 * A device of quite another shape in place of a store picture's own: it goes into the room that one had, as far as it
 * was seen, and may be wider. Nothing of this is kept, so the old device comes back as it was.
 */
function reshaped(layer: Layer, edit: LayerEdit, artifact: Artifact): Layer {
  if (artifact.role === 'mockup') return standing(layer, edit, artifact)
  if (layer.type !== 'screen' || layer.h !== undefined || !edit.device || layer.frame === 'plain') return layer
  const [was, now] = [shapeOf(deviceIn(layer)), shapeOf(edit.device)]
  if (was === now || !(artifact.screen || isFolding(now))) return layer
  const { width, height } = artifact.size
  const tall = (layer.w * width) / screenOf(deviceIn(layer)) / height
  const top = (layer as ScreenLayer).anchor === 'bottom' ? layer.y - tall : layer.y
  // Where the old one ran off the picture, the new one stays clear of the edge.
  const [from, to] = [top < 0 ? 0.04 : top, top + tall > 1 ? 0.96 : top + tall]
  if (to - from < 0.1) return layer
  const alone = layer.x >= 0 && layer.x + layer.w <= 1
  const w = Math.max(layer.w, alone ? 0.9 : layer.w * 1.3)
  const middle = alone && w > layer.w ? 0.5 : layer.x + layer.w / 2
  const { anchor: _, ...rest } = layer
  return { ...rest, anchor: 'top', x: middle - w / 2, w, y: from, h: to - from }
}
function placedLayer(layer: Layer, edit: LayerEdit, artifact: Artifact): Layer {
  const inset = (artifact.iconPadding ?? 0) * 2
  const width = artifact.size.width - inset
  const height = artifact.size.height - inset
  const dx = (edit.dx * artifact.size.width) / width
  const dy = (edit.dy * artifact.size.height) / height
  const rotation = layer.rotation + edit.rotation
  if (layer.type === 'screen' && layer.h === undefined) {
    // Its height follows the capture, so it grows from the edge that `y` stands for.
    const w = layer.w * edit.scale
    return { ...layer, rotation, w, x: layer.x + (layer.w - w) / 2 + dx, y: layer.y + dy }
  }
  const free = layer.type === 'text' || layer.type === 'shape'
  const h0 = layer.h ?? (layer.type === 'logo' ? (layer.w * width) / height : 1 - layer.y)
  const w = layer.w * edit.scale * (free ? edit.stretchX : 1)
  const h = h0 * edit.scale * (free ? edit.stretchY : 1)
  const box = { rotation, w, h, x: layer.x + (layer.w - w) / 2 + dx, y: layer.y + (h0 - h) / 2 + dy }
  if (layer.type === 'text')
    return { ...layer, ...box, size: layer.size * edit.scale, color: edit.color ?? layer.color }
  if (layer.type === 'shape') return { ...layer, ...box, color: edit.color ?? layer.color }
  if (layer.type === 'logo' && layer.plate) return { ...layer, ...box, plate: edit.color ?? layer.plate }
  return { ...layer, ...box }
}

/** Layers in the user's order. One the order does not know stays on top. */
export function ordered(layers: readonly Layer[], order: readonly string[] | undefined): Layer[] {
  if (!order) return [...layers]
  const place = (l: Layer) => {
    const i = order.indexOf(l.id)
    return i < 0 ? order.length : i
  }
  return [...layers].sort((a, b) => place(a) - place(b))
}

export function editedScene(artifact: Artifact, scene: Scene, templateId: string, doc: KitDocument) {
  const key = `${artifact.id}/${scene.id}`
  const edits = doc.layers[templateId] ?? {}
  return {
    scene: {
      ...scene,
      layers: ordered(scene.layers, doc.order[templateId]?.[key]).map((l) =>
        editedLayer(l, edits[`${key}/${l.id}`], artifact),
      ),
    },
    hidden: scene.layers.filter((l) => edits[`${key}/${l.id}`]?.hidden).map((l) => l.id),
  }
}

const has = (o: object | undefined) => !!o && Object.keys(o).length > 0
export const isChanged = (doc: KitDocument, templateId: string) =>
  has(doc.theme[templateId]) || has(doc.layers[templateId]) || has(doc.order[templateId])

/** The document without its changes to one template. Words, screenshots and frames switched off stay. */
export function withoutChanges(doc: KitDocument, templateId: string): KitDocument {
  const drop = <T>(all: Record<string, T>) =>
    Object.fromEntries(Object.entries(all).filter(([id]) => id !== templateId))
  return { ...doc, theme: drop(doc.theme), layers: drop(doc.layers), order: drop(doc.order) }
}

/** A template of its own, made from one and the user's changes. Holds layout and theme, never words or files. */
export function savedTemplate(
  kit: Kit,
  template: Template,
  doc: KitDocument,
  as: { id: string; name: string },
): Template {
  return {
    ...template,
    ...as,
    kit: kit.id,
    order: 1000,
    theme: { ...template.theme, ...doc.theme[template.id] } as Theme,
    artifacts: Object.fromEntries(
      kit.artifacts.map((artifact) => [
        artifact.id,
        (template.artifacts[artifact.id] ?? []).map((s) => {
          const { scene, hidden } = editedScene(artifact, s, template.id, doc)
          return { ...scene, layers: scene.layers.filter((l) => !hidden.includes(l.id)) }
        }),
      ]),
    ),
  }
}
