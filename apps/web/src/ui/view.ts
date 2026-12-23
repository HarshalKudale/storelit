/** Arithmetic of the canvas: pan and zoom, where every slide lies, and what dragging a handle means. No DOM. */
import type { PlannedArtifact, PlannedScene } from '@storelit/core'
import type { Artifact } from '@storelit/kits'
import { type DeviceId, type LayerEdit, type Pose, shapeOf, USUAL } from '@storelit/schema'
import type { Layer } from '@storelit/templates'

export interface Point {
  x: number
  y: number
}
export interface Box extends Point {
  w: number
  h: number
}
/** Screen position = canvas position × z + (x, y). */
export interface View extends Point {
  z: number
}

export const MIN_ZOOM = 0.1
export const MAX_ZOOM = 12
const clampZoom = (z: number) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z))

export const toCanvas = (v: View, p: Point): Point => ({ x: (p.x - v.x) / v.z, y: (p.y - v.y) / v.z })
/** Zooms so that what is under `at` stays under it. */
export function zoomAt(v: View, at: Point, factor: number): View {
  const z = clampZoom(v.z * factor)
  const p = toCanvas(v, at)
  return { z, x: at.x - p.x * z, y: at.y - p.y * z }
}
/** Shows a whole box in the middle; `top` starts at its top and fills the width instead. */
export function fit(box: Box, size: { w: number; h: number }, pad: number, how: 'all' | 'top' = 'all'): View {
  const across = (size.w - pad * 2) / box.w
  const z = clampZoom(how === 'top' ? Math.min(across, 1.5) : Math.min(across, (size.h - pad * 2) / box.h))
  return {
    z,
    x: (size.w - box.w * z) / 2 - box.x * z,
    y: how === 'top' ? pad - box.y * z : (size.h - box.h * z) / 2 - box.y * z,
  }
}

export interface Item extends Box {
  key: string
  artifact: Artifact
  scene: PlannedScene
  /** Width of one frame; `w` covers all frames of a split picture. */
  frame: number
}
export interface Group {
  artifact: Artifact
  scenes: PlannedScene[]
  y: number
}
const GAP = 22
const LABEL = 26
const CAPTION = 20
/** Width of one frame on the canvas at 100%. */
export const shown = (a: Artifact) => {
  const wide = a.size.width > a.size.height
  if (a.role === 'mockup') return wide ? 640 : 380
  return a.role === 'icon' ? 96 : wide ? 380 : 180
}

/** Every artifact below the last, its slides in rows. */
export function arrange(artifacts: PlannedArtifact[]) {
  const items: Item[] = []
  const groups: Group[] = []
  let y = 0
  let width = 1
  for (const { artifact, scenes } of artifacts) {
    groups.push({ artifact, scenes, y })
    y += LABEL
    const frame = shown(artifact)
    const h = (frame * artifact.size.height) / artifact.size.width
    const limit = 4 * (180 + GAP)
    let x = 0
    for (const scene of scenes) {
      const w = frame * scene.job.scene.span
      if (x > 0 && x + w > limit) {
        x = 0
        y += h + CAPTION + GAP
      }
      items.push({ key: scene.job.key, artifact, scene, frame, x, y, w, h })
      x += w + GAP
      width = Math.max(width, x - GAP)
    }
    y += h + CAPTION + GAP * 1.6
  }
  return { items, groups, bounds: { x: 0, y: 0, w: width, h: Math.max(1, y - GAP * 1.6) } }
}
export const touches = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
export const holds = (b: Box, p: Point) => p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h

export const turn = (p: Point, degrees: number): Point => {
  const a = (degrees * Math.PI) / 180
  return { x: p.x * Math.cos(a) - p.y * Math.sin(a), y: p.x * Math.sin(a) + p.y * Math.cos(a) }
}
/** Whether a point lies in a box that is turned about its middle. */
export function within(b: Box, rotation: number, p: Point) {
  const c = middle(b)
  const at = turn({ x: p.x - c.x, y: p.y - c.y }, -rotation)
  return Math.abs(at.x) <= b.w / 2 && Math.abs(at.y) <= b.h / 2
}
export const middle = (b: Box): Point => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 })

/** Which corner or side is held: -1, 0 or 1 across and down. */
export type Handle = readonly [-1 | 0 | 1, -1 | 0 | 1]
/** Corners keep the shape. Sides stretch, which only words and shapes can take. */
export const handlesFor = (layer: Layer): Handle[] => [
  [-1, -1],
  [1, -1],
  [1, 1],
  [-1, 1],
  ...(layer.type === 'text' || layer.type === 'shape'
    ? ([
        [0, -1],
        [1, 0],
        [0, 1],
        [-1, 0],
      ] as const)
    : []),
]

/** How much larger another device must be drawn in the same box to look as big as the one it replaces. */
export function swapScale(box: { w: number; h?: number }, from: DeviceId, to: DeviceId) {
  const size = (id: DeviceId) => {
    const aspect = USUAL[shapeOf(id)]
    if (box.h === undefined) return Math.sqrt(aspect)
    const ratio = aspect / (box.w / box.h)
    return Math.sqrt(Math.max(ratio, 1 / ratio))
  }
  return size(to) / size(from)
}

/** Ready-made angles. Things that stand on a desk are seen from above, others can lie on their back. */
export const anglesFor = (standing: boolean): Record<string, Pose> =>
  standing
    ? {
        Front: { yaw: 0, pitch: 0, spin: 0 },
        'Turned left': { yaw: -30, pitch: -10, spin: 0 },
        'Turned right': { yaw: 30, pitch: -10, spin: 0 },
        'Slightly left': { yaw: -16, pitch: -6, spin: 0 },
        'Slightly right': { yaw: 16, pitch: -6, spin: 0 },
        'From above': { yaw: -34, pitch: -30, spin: 0 },
        'From above, right': { yaw: 34, pitch: -30, spin: 0 },
      }
    : {
        Front: { yaw: 0, pitch: 0, spin: 0 },
        'Turned left': { yaw: -32, pitch: 6, spin: 0 },
        'Turned right': { yaw: 32, pitch: 6, spin: 0 },
        'Slightly left': { yaw: -16, pitch: 4, spin: 0 },
        'Slightly right': { yaw: 16, pitch: 4, spin: 0 },
        'Tilted left': { yaw: -26, pitch: 14, spin: 10 },
        'Tilted right': { yaw: 26, pitch: 14, spin: -10 },
        Lying: { yaw: 0, pitch: 50, spin: -30 },
        'Lying, right': { yaw: 0, pitch: 50, spin: 30 },
      }
/** The angle after dragging a solid by so many pixels, as if the front were held by the finger. */
export function tilted(from: Pose, by: Point, steps: boolean): Pose {
  const settle = (v: number) => {
    const near = steps ? Math.round(v / 15) * 15 : Math.abs(v) < 2 ? 0 : Math.round(v)
    return Math.max(-75, Math.min(75, near))
  }
  return { ...from, yaw: settle(from.yaw + by.x * 0.4), pitch: settle(from.pitch - by.y * 0.4) }
}

/** The change after dragging a handle to `to`, with the opposite corner or side staying put. */
export function resized(
  layer: Layer,
  /** `box` is the layer from the front, `seen` where a solid one appears. */
  start: { edit: LayerEdit; box: Box; seen?: Box; rotation: number },
  handle: Handle,
  to: Point,
  frame: { w: number; h: number },
): Partial<LayerEdit> {
  const { edit, box, rotation } = start
  const [hx, hy] = handle
  const centre = middle(box)
  const seen = start.seen ?? box
  const off = middle(seen)
  const corner = turn({ x: (-hx * seen.w) / 2, y: (-hy * seen.h) / 2 }, rotation)
  const fixed = { x: off.x - centre.x + corner.x, y: off.y - centre.y + corner.y }
  const pull = turn({ x: to.x - centre.x - fixed.x, y: to.y - centre.y - fixed.y }, -rotation)
  const full = { x: hx * seen.w, y: hy * seen.h }
  const k = Math.max(0.05, (pull.x * full.x + pull.y * full.y) / (full.x ** 2 + full.y ** 2))
  // The middle moves away from the fixed point as the box grows.
  let mx = fixed.x * (1 - k)
  let my = fixed.y * (1 - k)
  // A screen without a height of its own already grows away from its upper or lower edge.
  if (layer.type === 'screen' && layer.h === undefined)
    my -= ((box.h * (k - 1)) / 2) * (layer.anchor === 'bottom' ? -1 : 1)
  if (Math.abs(mx) < 1e-9) mx = 0
  if (Math.abs(my) < 1e-9) my = 0
  return {
    dx: edit.dx + mx / frame.w,
    dy: edit.dy + my / frame.h,
    ...(hx && hy ? { scale: edit.scale * k } : hx ? { stretchX: edit.stretchX * k } : { stretchY: edit.stretchY * k }),
  }
}
