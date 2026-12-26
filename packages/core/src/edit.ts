/** The user's changes to a template's layout, turned back into layout. Preview, export and saved templates share it. */
import type { Artifact, Kit } from '@storelit/kits'
import type { KitDocument, LayerEdit } from '@storelit/schema'
import { type Layer, SCENERY, type Scene, type Template, type Theme } from '@storelit/templates'
import { deviceIn, standsIn } from './devices'

/** One layer with a change applied. Offsets are fractions of the whole frame, also where an icon has a margin. */
export function editedLayer(layer: Layer, edit: LayerEdit | undefined, artifact: Artifact): Layer {
  if (!edit) return layer
  const moved = placedLayer(layer, edit, artifact)
  // Which device a launch kit has in a place goes by the capture, so that is not known here.
  const fits =
    !edit.device ||
    layer.type !== 'screen' ||
    !(artifact.screen || artifact.role === 'mockup') ||
    standsIn(deviceIn(layer), edit.device)
  const placed =
    moved.type === 'screen' && fits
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
  // A piece is held by its place on the screen: its size is a factor and it is only ever moved beside that place.
  if (layer.type === 'art' && layer.on)
    return { ...withColour(layer, edit.color), rotation, w: layer.w * edit.scale, x: layer.x + dx, y: layer.y + dy }
  if (layer.type === 'art' && layer.h === undefined) {
    const w = layer.w * edit.scale
    return { ...withColour(layer, edit.color), rotation, w, x: layer.x + (layer.w - w) / 2 + dx, y: layer.y + dy }
  }
  const free = layer.type === 'text' || layer.type === 'shape'
  const h0 = layer.h ?? heightOf(layer, width / height)
  const w = layer.w * edit.scale * (free ? edit.stretchX : 1)
  const h = h0 * edit.scale * (free ? edit.stretchY : 1)
  const box = { rotation, w, h, x: layer.x + (layer.w - w) / 2 + dx, y: layer.y + (h0 - h) / 2 + dy }
  const painted = withColour(layer, edit.color)
  return painted.type === 'text' ? { ...painted, ...box, size: painted.size * edit.scale } : { ...painted, ...box }
}
/** Height of a layer that does not say it, as a fraction of a picture that is `ratio` times as wide as high. */
function heightOf(layer: Layer, ratio: number): number {
  if (layer.type === 'logo') return layer.w * ratio
  if (layer.type !== 'thing') return 1 - layer.y
  const { wide, high } = SCENERY[layer.thing]
  return ((layer.w * high) / wide) * ratio
}

/** The one colour of a layer that a user can change, by its name or as hex. Undefined where it has none. */
export function colourOf(layer: Layer): string | undefined {
  if (layer.type === 'text' || layer.type === 'shape') return layer.color
  if (layer.type === 'logo') return layer.plate
  if (layer.type === 'art') return layer.plate ?? layer.color
  // Most of a thing is painted with the accent.
  if (layer.type === 'thing') return layer.paint?.accent ?? 'accent'
  return undefined
}
function withColour(layer: Layer, color: string | undefined): Layer {
  if (!color || colourOf(layer) === undefined) return layer
  if (layer.type === 'text' || layer.type === 'shape') return { ...layer, color }
  if (layer.type === 'logo') return { ...layer, plate: color }
  if (layer.type === 'art') return layer.plate ? { ...layer, plate: color } : { ...layer, color }
  if (layer.type === 'thing') return { ...layer, paint: { ...layer.paint, accent: color } }
  return layer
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
export function withoutChanges(doc: KitDocument, { id: own, otherScreen }: Pick<Template, 'id' | 'otherScreen'>) {
  const drop = <T>(all: Record<string, T>) =>
    Object.fromEntries(Object.entries(all).filter(([id]) => id !== own && id !== otherScreen))
  return { ...doc, theme: drop(doc.theme), layers: drop(doc.layers), order: drop(doc.order) }
}

/** A template of its own, made from one and the user's changes. Holds layout and theme, never words or files. */
export function savedTemplate(
  kit: Kit,
  template: Template,
  doc: KitDocument,
  as: { id: string; name: string },
): Template {
  // The one for the other screen is not made along with it.
  const { otherScreen: _, ...made } = template
  return {
    ...made,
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
