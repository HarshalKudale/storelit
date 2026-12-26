import type { SceneJob } from '@storelit/core'
import {
  contrast,
  type DeviceId,
  deviceOfFrame,
  foldingOf,
  hexToRgb,
  isTurned,
  isWindow,
  luminance,
  type Rgb,
  recordOf,
  screenOf,
  stripOf,
} from '@storelit/schema'
import { type Layer, SCENERY, type Scenery, type Theme } from '@storelit/templates'
import { FONTS, type FontId, fontId } from '@storelit/templates/fonts'
import { DROP, paintBlank } from './blank'
import { faceOf, frontOf } from './devices'
import { contain, cover, type Rect } from './geometry'
import { marked, onLine } from './marked'
import { developPhoto, type Photo, photoOf, type SetLayer, type ThingLayer } from './scenery'
import type { DrawSolid, Solid } from './solid'
import { fitText } from './text'
import { paintPicture, pictureOf, placeOn, wholeOn } from './whole'

/** The name a bundled font is loaded under, so a copy installed on the computer is never used instead. */
export const fontFamily = (id: FontId) => `${FONTS[id].name} Kit`
const BODY = `"${fontFamily('inter')}"`

export interface LayerBox extends Rect {
  id: string
  type: Layer['type']
  rotation: number
  /** Turned in space, so `ink` is where it is seen. */
  posed?: boolean
  /** Where the words or the solid really are, measured from the middle of the box. */
  ink?: Rect
  /** How the words are set, for typing over them. Lengths are pixels of the drawn picture. */
  words?: { font: FontId; weight: number; size: number; spacing: string; leading: number; color: string }
}
export interface SceneReport {
  layers: LayerBox[]
  hasDevice: boolean
  /** Per frame: whether it has words, and how much of it they cover. */
  text: { has: boolean; fraction: number }[]
  errors: string[]
  warnings: string[]
}
export interface SceneImages {
  screens: Record<string, ImageBitmap>
  logo?: ImageBitmap
  /** The product's own material, by layer. */
  art?: Record<string, ImageBitmap>
  /** Photographs, as `sceneryLoader` hands them out. */
  scenery?: Record<string, Photo>
}
type Ctx = OffscreenCanvasRenderingContext2D

const INK = '#141416'
export const NO_SOLIDS = '3D is not available in this browser, so this is drawn flat.'

function colour(theme: Theme, name: string) {
  return name === 'ground'
    ? theme.ground
    : name === 'ink'
      ? theme.ink
      : name === 'accent'
        ? theme.accent
        : name === 'alt'
          ? theme.alt
          : name
}

/** The paint for a shape: one colour, or a gradient across its box. */
function paintFor(ctx: Ctx, theme: Theme, layer: Extract<Layer, { type: 'shape' }>, r: Rect) {
  const from = colour(theme, layer.color)
  if (!layer.to) return from
  const cx = r.x + r.w / 2
  const cy = r.y + r.h / 2
  const a = (layer.angle * Math.PI) / 180
  // Half the box as seen along the gradient's direction, so both ends reach the corners.
  const reach = (Math.abs(Math.cos(a)) * r.w + Math.abs(Math.sin(a)) * r.h) / 2
  const g = ctx.createLinearGradient(
    cx - Math.cos(a) * reach,
    cy - Math.sin(a) * reach,
    cx + Math.cos(a) * reach,
    cy + Math.sin(a) * reach,
  )
  g.addColorStop(0, from)
  g.addColorStop(1, colour(theme, layer.to))
  return g
}

function drawShape(ctx: Ctx, theme: Theme, layer: Extract<Layer, { type: 'shape' }>, r: Rect, W: number) {
  const outline = new Path2D()
  if (layer.shape === 'ellipse') outline.ellipse(0, 0, r.w / 2, r.h / 2, 0, 0, Math.PI * 2)
  else if (layer.shape === 'path')
    outline.addPath(new Path2D(layer.d ?? ''), new DOMMatrix([r.w / 100, 0, 0, r.h / 100, r.x, r.y]))
  else outline.roundRect(r.x, r.y, r.w, r.h, layer.radius * Math.min(r.w, r.h))
  ctx.globalAlpha = layer.opacity
  if (layer.soft) {
    // Only the shadow of the shape is seen: the shape itself is drawn far outside. Unlike filters, every browser has this.
    const away = 4 * (ctx.canvas.width + ctx.canvas.height + r.w + r.h)
    ctx.shadowColor = colour(theme, layer.color)
    ctx.shadowBlur = layer.soft * W
    ctx.shadowOffsetX = away
    ctx.setTransform(new DOMMatrix().translate(-away, 0).multiply(ctx.getTransform()))
    ctx.fillStyle = '#000'
    ctx.fill(outline)
    return
  }
  const paint = paintFor(ctx, theme, layer, r)
  ctx.fillStyle = paint
  ctx.strokeStyle = paint
  if (layer.pattern) {
    // Its lines and dots end at the box; only round boxes would show stairs, and none has a pattern.
    ctx.clip(outline)
    const gap = layer.gap * W
    ctx.beginPath()
    if (layer.pattern === 'dots') {
      for (let y = r.y + gap / 2; y < r.y + r.h; y += gap)
        for (let x = r.x + gap / 2; x < r.x + r.w; x += gap) {
          ctx.moveTo(x, y)
          ctx.arc(x, y, gap * 0.11, 0, Math.PI * 2)
        }
      ctx.fill()
      return
    }
    for (let y = r.y + gap / 2; y < r.y + r.h; y += gap) {
      ctx.moveTo(r.x, y)
      ctx.lineTo(r.x + r.w, y)
    }
    for (let x = r.x + gap / 2; x < r.x + r.w; x += gap) {
      ctx.moveTo(x, r.y)
      ctx.lineTo(x, r.y + r.h)
    }
    ctx.lineWidth = (layer.stroke ?? 0.0015) * W
    ctx.stroke()
  } else if (layer.stroke) {
    ctx.lineWidth = layer.stroke * W
    ctx.lineJoin = 'round'
    ctx.stroke(outline)
  } else {
    const m = ctx.getTransform()
    // Thin lines keep their exact weight.
    const thin = Math.min(r.w, r.h) < 8
    if (layer.shape !== 'rect' || layer.radius || thin || m.b || m.c) return ctx.fill(outline)
    // Whole pixels, or two boxes that meet would show the ground between them.
    const [x0, x1] = [r.x, r.x + r.w].map((v) => Math.round(v + m.e) - m.e) as [number, number]
    const [y0, y1] = [r.y, r.y + r.h].map((v) => Math.round(v + m.f) - m.f) as [number, number]
    ctx.fillRect(x0, y0, x1 - x0, y1 - y0)
  }
}

function rounded(ctx: Ctx, r: Rect, radius: number) {
  ctx.beginPath()
  ctx.roundRect(r.x, r.y, r.w, r.h, Math.max(0, Math.min(radius, r.w / 2, r.h / 2)))
}

/**
 * Something painted and cut to an outline, on a canvas of its own, to be laid at `x`, `y` in pixels. Not `clip()`:
 * Chrome does not smooth clipped edges on a canvas that is read back, which leaves stairs on every round corner.
 */
function masked(ctx: Ctx, around: Rect, paint: (c: Ctx) => void, outline: (c: Ctx) => void) {
  const m = ctx.getTransform()
  const corners = [0, 1, 2, 3].map((i) =>
    m.transformPoint({ x: around.x + (i & 1) * around.w, y: around.y + (i >> 1) * around.h }),
  )
  // Beyond the picture only what may still cast a shadow into it.
  const spare = around.w * 0.15
  const span = (all: number[], end: number) => {
    const from = Math.floor(Math.max(-spare, Math.min(...all) - 1))
    return [from, Math.max(1, Math.ceil(Math.min(end + spare, Math.max(...all) + 1)) - from)] as const
  }
  const [x, w] = span(
    corners.map((c) => c.x),
    ctx.canvas.width,
  )
  const [y, h] = span(
    corners.map((c) => c.y),
    ctx.canvas.height,
  )
  const canvas = new OffscreenCanvas(w, h)
  const c = canvas.getContext('2d', { willReadFrequently: true })!
  c.imageSmoothingQuality = 'high'
  c.setTransform(new DOMMatrix().translate(-x, -y).multiply(m))
  c.save()
  paint(c)
  c.restore()
  c.globalCompositeOperation = 'destination-in'
  c.fillStyle = '#000'
  outline(c)
  c.globalCompositeOperation = 'destination-over'
  return { canvas, c, x, y }
}
/** Lays a cut-out on the picture, pixel on pixel. */
function lay(ctx: Ctx, { canvas, x, y }: { canvas: OffscreenCanvas; x: number; y: number }) {
  ctx.save()
  ctx.resetTransform()
  ctx.drawImage(canvas, x, y)
  ctx.restore()
}

/** A see-through colour laid on another, as one solid colour. */
function over(top: string, under: string) {
  const a = top.length > 7 ? Number.parseInt(top.slice(7), 16) / 255 : 1
  const below = hexToRgb(under)
  const mixed = hexToRgb(top.slice(0, 7)).map((v, i) => Math.round(v * a + below[i]! * (1 - a)))
  return `#${mixed.map((v) => v.toString(16).padStart(2, '0')).join('')}`
}

type ScreenLayer = Extract<Layer, { type: 'screen' }>
type Size = Pick<ImageBitmap, 'width' | 'height'>
/** The solid thing a screenshot is on, or undefined where it is drawn flat. */
export const deviceOf = (layer: Layer): DeviceId | undefined =>
  layer.type === 'screen' && layer.pose && layer.frame !== 'plain'
    ? (layer.device ?? deviceOfFrame(layer.frame))
    : undefined

/** What a layer's edges are drawn after, or undefined for a capture without a frame. */
const frameOf = (layer: ScreenLayer): DeviceId | undefined =>
  deviceOf(layer) ?? (layer.frame === 'plain' ? undefined : deviceOfFrame(layer.frame))
/** The layer from the front, one unit wide: a device with its edges, or the capture alone. */
function shapeOn(layer: ScreenLayer, image?: Size) {
  const as = frameOf(layer)
  const aspect = image && image.width / image.height
  return as ? faceOf(as, aspect) : { h: 1 / (aspect ?? 1), bezel: 0, bar: 0, chin: 0 }
}

/** Narrower than this and a capture is no page in a window but a popup or a panel. */
const NARROW = 1.2

/**
 * Where a layer goes on a frame, before it is turned. A folding phone with its other screen on than its place was `made`
 * for keeps its middle and its real size.
 */
export function boxOf(layer: Layer, image: Size | undefined, frame: Rect, made?: DeviceId): Rect {
  const now = layer.type === 'screen' ? frameOf(layer) : undefined
  if (made && now && made !== now && foldingOf(now) && layer.type === 'screen') {
    const aspect = image && image.width / image.height
    const own = screenOf(made)
    const held = aspect !== undefined && isTurned(now, aspect) ? 1 / own : own
    const was = boxOf({ ...layer, device: made }, { width: held, height: 1 }, frame)
    const [from, to] = [frontOf(made, held), frontOf(now, aspect)]
    const [w, h] = [(was.w * to.w) / from.w, (was.h * to.h) / from.h]
    return { x: was.x + (was.w - w) / 2, y: was.y + (was.h - h) / 2, w, h }
  }
  const w = layer.w * frame.w
  const x = frame.x + layer.x * frame.w
  const y = frame.y + layer.y * frame.h
  if (layer.type === 'thing') {
    const { width, height } = SCENERY[layer.thing] as Scenery
    return { x, y, w, h: (w * height) / width }
  }
  if (layer.type === 'art') {
    const whole = image ? image.height / image.width : 1
    // Without a height a piece has its own shape. With one it is made to fit inside the box, as a logo is.
    if (layer.h === undefined) return { x, y, w, h: w * whole }
    const box = { x, y, w, h: layer.h * frame.h }
    return layer.plate || layer.fill || layer.repeat ? box : contain(1, whole, box, 'center', 'center')
  }
  if (layer.type !== 'screen') {
    const h = layer.h !== undefined ? layer.h * frame.h : layer.type === 'logo' ? w : frame.h * (1 - layer.y)
    return { x, y, w, h }
  }
  const face = shapeOn(layer, image)
  // A place without a capture: a device is as it always is, and a window or a bare picture fills what was planned.
  const free = !image && (layer.frame === 'plain' || isWindow(frameOf(layer)!))
  // A screen with a fixed box shows the whole device or capture inside it, whatever its shape.
  if (layer.h !== undefined) {
    const box = { x, y, w, h: layer.h * frame.h }
    return free && !deviceOf(layer)
      ? box
      : contain(1, face.h, box, 'center', layer.anchor === 'bottom' ? 'end' : 'center')
  }
  // A popup in place of a window is as tall as the window was. As wide, it would run off the picture.
  const narrow = layer.frame === 'window' && !!image && 1 / face.h < NARROW
  const h = free || narrow ? w / (frame.w < frame.h ? 0.47 : 1.6) : w * face.h
  const box = { x, y: layer.anchor === 'bottom' ? y - h : y, w, h }
  return narrow ? contain(1, face.h, box, 'center', 'center') : box
}

/** How much of its plate a logo takes up, along each side. */
const ON_PLATE = 0.76

/** Whether a logo is an app icon already: it fills its square, up to rounded corners. A plate would only frame it twice. */
export function hasGround(image: ImageBitmap | OffscreenCanvas) {
  if (Math.abs(image.width / image.height - 1) > 0.1) return false
  const n = 16
  const ctx = new OffscreenCanvas(n, n).getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(image, 0, 0, n, n)
  const { data } = ctx.getImageData(0, 0, n, n)
  const solid = (x: number, y: number) => data[(y * n + x) * 4 + 3]! > 230
  const [first, near, middle] = [0, 3, 7]
  // The middle of every side, and near every corner: a cross or a star has the first, but not the second.
  return (
    [first, n - 1].every((e) => solid(e, middle) && solid(middle, e)) &&
    [near, n - 1 - near].every((x) => [near, n - 1 - near].every((y) => solid(x, y)))
  )
}

/** Paints with a shadow, or without one where the theme has none. */
function shadowed(ctx: Ctx, theme: Theme, width: number, paint: () => void) {
  if (theme.shadow <= 0) return paint()
  ctx.save()
  ctx.shadowColor = `rgba(0,0,0,${theme.shadow})`
  ctx.shadowBlur = width * 0.06
  ctx.shadowOffsetY = width * 0.025
  paint()
  ctx.restore()
}

type Cast = NonNullable<ScreenLayer['cast']>
/** Only the shadow of what `paint` draws, `by` pixels wide at its edge: the thing itself is drawn far outside. */
function shadowOnly(ctx: Ctx, colour: string, by: number, paint: (ctx: Ctx) => void) {
  const away = 4 * (ctx.canvas.width + ctx.canvas.height)
  ctx.save()
  ctx.shadowColor = colour
  ctx.shadowBlur = by
  ctx.shadowOffsetX = away
  ctx.setTransform(new DOMMatrix().translate(-away, 0).multiply(ctx.getTransform()))
  ctx.fillStyle = '#000'
  paint(ctx)
  ctx.restore()
}
/** The shadow that something standing on a floor throws along it: dark and sharp at its foot, soft and pale further away. */
function castOnFloor(ctx: Ctx, foot: Rect, cast: Cast, W: number) {
  const [dx, dy] = [cast.x * W, cast.y * W]
  const [left, right, y] = [foot.x + foot.w * 0.03, foot.x + foot.w * 0.97, foot.y + foot.h]
  // In slices, each a little further, softer and paler than the one before.
  const SLICES = 7
  for (let i = SLICES; i > 0; i--) {
    const to = (i / SLICES) ** 1.5
    shadowOnly(
      ctx,
      `rgba(0,0,0,${(cast.strength * 1.7) / SLICES})`,
      Math.max(1, cast.blur * W * (0.25 + 0.75 * to)),
      (c) => {
        c.beginPath()
        c.moveTo(left, y)
        c.lineTo(right, y)
        c.lineTo(right + dx * to, y + dy * to)
        c.lineTo(left + dx * to, y + dy * to)
        c.closePath()
        c.fill()
      },
    )
  }
  // Where it touches the ground hardly any light comes in.
  shadowOnly(ctx, `rgba(0,0,0,${Math.min(1, cast.strength * 1.3)})`, foot.w * 0.035, (c) =>
    c.fillRect(left, y - foot.w * 0.006, right - left, foot.w * 0.014),
  )
}

/**
 * Where a piece of a capture is on its screen, larger by `w` and moved, inside the picture. All in pixels. Undefined for
 * a small one whose place is outside the picture: it would lie on something it has nothing to do with.
 */
export function liftedFrom(
  place: Rect,
  at: readonly number[],
  layer: Extract<Layer, { type: 'art' }>,
  frame: Rect,
  ratio: number,
): Rect | undefined {
  const [x, y, w, h] = at as [number, number, number, number]
  const middle = { x: place.x + (x + w / 2) * place.w, y: place.y + (y + h / 2) * place.h }
  // Never wider than the picture.
  const width = Math.min(layer.w * w * place.w, frame.w * 0.94)
  const height = width * ratio
  const cx = middle.x + layer.x * frame.w
  const cy = middle.y + layer.y * frame.h
  // Whole, also where its place on the screen is outside the picture. Only one put far off on purpose may run off it.
  // Where its place runs off below or above, its own margin does too, or lines of the capture would be seen again there.
  const within = (at: number, size: number, from: number, room: number, off: number) => {
    const over = at + size / 2 > from + room || at - size / 2 < from
    const edge = Math.min(room / 2, frame.w * (over ? off : 0.03) + size / 2)
    return Math.min(Math.max(at, from + edge), from + room - edge)
  }
  const to = {
    x: Math.abs(layer.x) > 0.2 ? cx : within(cx, width, frame.x, frame.w, 0.014),
    y: Math.abs(layer.y) > 0.2 ? cy : within(cy, height, frame.y, frame.h, -0.018),
  }
  if (width < frame.w * 0.5 && Math.abs(to.y - cy) > height * 0.35) return undefined
  return { x: to.x - width / 2, y: to.y - height / 2, w: width, h: height }
}

/** The area that two boxes have in common. */
const shared = (a: Rect, b: Rect) =>
  Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) *
  Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y))

/**
 * Draws one scene, `span` frames wide, at any size. Preview and export share it.
 * Deterministic: no clock, no randomness. The theme's font and Inter must be loaded in the calling thread.
 */
export function renderScene(
  job: SceneJob,
  images: SceneImages,
  scale: number,
  options: { placeholders?: boolean; solid?: DrawSolid } = {},
) {
  const { scene, theme } = job
  const W = Math.max(1, Math.round(job.frame.width * scale))
  const H = Math.max(1, Math.round(job.frame.height * scale))
  const canvas = new OffscreenCanvas(W * scene.span, H)
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) throw new Error('Canvas 2D is not available.')
  ctx.imageSmoothingQuality = 'high'
  const report: SceneReport = {
    layers: [],
    hasDevice: false,
    text: Array.from({ length: scene.span }, () => ({ has: false, fraction: 0 })),
    errors: [],
    warnings: [],
  }

  // Icons keep a transparent margin and ground; everything else is filled edge to edge.
  const inset = job.inset * scale
  if (!job.transparent) {
    ctx.fillStyle = colour(theme, scene.ground ?? 'ground')
    ctx.fillRect(0, 0, canvas.width, H)
  }
  const fw = W - inset * 2
  const fh = H - inset * 2
  /** Where the capture on each screen is, for what is lifted off it: around the middle of the device, before it is turned. */
  const shown = new Map<string, { on: Rect; cx: number; cy: number; rotation: number }>()
  /** Where the pieces are that were lifted already. */
  const lifts: Rect[] = []

  for (const layer of scene.layers) {
    if (job.hidden.includes(layer.id)) continue
    let { rotation } = layer
    const image =
      layer.type === 'screen'
        ? images.screens[layer.id]
        : layer.type === 'logo'
          ? images.logo
          : layer.type === 'art'
            ? images.art?.[layer.id]
            : undefined
    let box = boxOf(layer, image, { x: inset, y: inset, w: fw, h: fh }, job.swings?.[layer.id])
    const from = layer.type === 'art' && layer.on ? shown.get(layer.on) : undefined
    const at = job.lifted?.[layer.id]
    if (layer.type === 'art' && layer.on) {
      // Its screen is hidden, or it is no piece of what is on it.
      if (!from || !at || !image) continue
      const frame = Math.min(scene.span - 1, Math.max(0, Math.floor(from.cx / W)))
      const place = liftedFrom(from.on, at, layer, { x: frame * W, y: 0, w: W, h: H }, image.height / image.width)
      // One that had to move may be on another now, and two cards of which each hides the other say nothing.
      if (!place || lifts.some((l) => shared(l, place) > 0.15 * Math.min(l.w * l.h, place.w * place.h))) continue
      lifts.push(place)
      box = { ...place }
      const turn = (from.rotation * Math.PI) / 180
      const [mx, my] = [box.x + box.w / 2 - from.cx, box.y + box.h / 2 - from.cy]
      box.x += mx * Math.cos(turn) - my * Math.sin(turn) - mx
      box.y += mx * Math.sin(turn) + my * Math.cos(turn) - my
      rotation += from.rotation
    }

    let text: Pick<LayerBox, 'ink' | 'words' | 'posed'> = {}
    const cast = 'cast' in layer ? layer.cast : undefined
    if (cast?.floor && !job.transparent) castOnFloor(ctx, box, cast, W)
    /** What is painted next throws this shadow. On a floor it lies there already. */
    const shade = (usual: () => void) => {
      if (!cast) return usual()
      if (cast.floor || !cast.strength) return
      ctx.shadowColor = `rgba(0,0,0,${cast.strength})`
      ctx.shadowBlur = cast.blur * W
      ctx.shadowOffsetX = cast.x * W
      ctx.shadowOffsetY = cast.y * W
    }
    const solid = (thing: Solid, shadow: boolean) => {
      const drawn = options.solid?.({ ...thing, draft: options.placeholders })
      if (!drawn) {
        if (!report.warnings.includes(NO_SOLIDS)) report.warnings.push(NO_SOLIDS)
        return false
      }
      const { picture, source, at } = drawn
      ctx.save()
      shade(() => {
        if (!shadow || theme.shadow <= 0) return
        ctx.shadowColor = `rgba(0,0,0,${theme.shadow})`
        ctx.shadowBlur = Math.min(box.w, box.h) * 0.13
        ctx.shadowOffsetY = Math.min(box.w, box.h) * 0.075
      })
      ctx.drawImage(picture, source.x, source.y, source.w, source.h, at.x, at.y, at.w, at.h)
      ctx.restore()
      text = { posed: true, ink: at }
      return true
    }
    ctx.save()
    ctx.translate(box.x + box.w / 2, box.y + box.h / 2)
    ctx.rotate((rotation * Math.PI) / 180)
    const local: Rect = { x: -box.w / 2, y: -box.h / 2, w: box.w, h: box.h }

    if (layer.type === 'shape') {
      drawShape(ctx, theme, layer, local, W)
    } else if (layer.type === 'screen') {
      const bare = !!job.bare && layer.frame !== 'plain'
      if (layer.frame !== 'plain' && !bare) report.hasDevice = true
      const radius = theme.radius * layer.round * Math.min(local.w, local.h)
      const line = W * 0.009
      const edge = shapeOn(layer, image)
      const bezel = edge.bezel * local.w
      const bar = edge.bar * local.w
      const chin = edge.chin * local.w
      const screen: Rect = {
        x: local.x + bezel,
        y: local.y + bezel + bar,
        w: local.w - bezel * 2,
        h: local.h - bezel * 2 - bar - chin,
      }
      // Without its device a capture has nothing to fill up, so it keeps its own shape in the same place.
      const as = frameOf(layer)
      const strip = as ? stripOf(as) : 0
      const fit = bare || layer.frame === 'plain' ? 'whole' : job.fits?.[layer.id]
      const body = bare && image ? wholeOn(image.width, image.height, screen, strip) : screen
      if (image) {
        const [cx, cy] = [box.x + box.w / 2, box.y + box.h / 2]
        const on = placeOn(image.width, image.height, screen, strip, fit).at
        shown.set(layer.id, { on: { ...on, x: on.x + cx, y: on.y + cy }, cx, cy, rotation })
      }
      const device = deviceOf(layer)
      // On anything else `bar` is only how much wider the edge is above the screen than beside it.
      const titled = bar > 0 && !!as && isWindow(as)
      const tint = layer.body
        ? colour(theme, layer.body)
        : recordOf(device ?? deviceOfFrame(layer.frame === 'phone' ? 'phone' : 'window')).look.body
      const dots = !layer.body ? '#b9b7c2' : luminance(hexToRgb(tint)) > 0.3 ? '#00000040' : '#ffffff59'
      const posed =
        !!device &&
        !!layer.pose &&
        solid(
          {
            kind: device,
            w: local.w,
            h: local.h,
            pose: layer.pose,
            fold: layer.fold,
            swings: !!job.swings?.[layer.id],
            radius,
            bezel,
            bar,
            chin,
            body: tint,
            dots: over(dots, tint),
            image,
            fit,
            bare,
          },
          layer.shadow,
        )
      // What stands for the whole thing: the device, or without it the capture.
      const all = bare ? body : local
      const corner = bare ? Math.max(0, radius - bezel) : radius
      if (posed) {
        // Drawn above.
      } else if (layer.block) {
        const by = W * 0.022
        const grow = layer.outline ? line : 0
        ctx.fillStyle = colour(theme, layer.block)
        rounded(
          ctx,
          { x: all.x + by - grow, y: all.y + by - grow, w: all.w + grow * 2, h: all.h + grow * 2 },
          corner + grow,
        )
        ctx.fill()
      }
      if (!posed) {
        const flat = masked(
          ctx,
          local,
          (ctx) => {
            if (image) return paintPicture(ctx, pictureOf(image, fit), body, strip)
            if (options.placeholders) return paintBlank(ctx, body, DROP.screenshot)
            ctx.fillStyle = '#c9cad0'
            ctx.fillRect(body.x, body.y, body.w, body.h)
          },
          (c) => {
            // Under a bar the screen's upper corners are square, as the bar has the round ones.
            c.beginPath()
            const round = Math.max(0, Math.min(radius - bezel, body.w / 2, body.h / 2))
            c.roundRect(body.x, body.y, body.w, body.h, titled && !bare ? [0, 0, round, round] : round)
            c.fill()
          },
        )
        // Behind the screen from here on.
        if (titled && !bare) {
          flat.c.fillStyle = dots
          for (let i = 0; i < 3; i++) {
            flat.c.beginPath()
            flat.c.arc(local.x + bar * (0.6 + i * 0.5), local.y + bar / 2, bar * 0.15, 0, Math.PI * 2)
            flat.c.fill()
          }
        }
        if ((bezel || bar) && !bare) {
          flat.c.fillStyle = tint
          // Without an edge of its own only the bar, or its colour would show as a line down the screen's sides.
          const round = Math.max(0, Math.min(radius, local.w / 2, local.h / 2))
          flat.c.beginPath()
          if (bezel) flat.c.roundRect(local.x, local.y, local.w, local.h, round)
          else flat.c.roundRect(local.x, local.y, local.w, bar + 1, [round, round, 0, 0])
          flat.c.fill()
        }
        if (cast && !layer.block) {
          ctx.save()
          shade(() => {})
          lay(ctx, flat)
          ctx.restore()
        } else if (layer.shadow && !layer.block) shadowed(ctx, theme, local.w, () => lay(ctx, flat))
        else lay(ctx, flat)
        if (layer.outline) {
          ctx.strokeStyle = colour(theme, layer.outline)
          ctx.lineWidth = line
          const half = line / 2
          rounded(
            ctx,
            { x: all.x - half, y: all.y - half, w: all.w + line, h: all.h + line },
            corner ? corner + half : 0,
          )
          ctx.stroke()
        }
      }
    } else if (layer.type === 'logo') {
      const radius = layer.radius * Math.min(local.w, local.h)
      const plate = layer.plate && !(image && hasGround(image)) ? colour(theme, layer.plate) : undefined
      const m = plate ? (1 - ON_PLATE) / 2 : 0
      const room = {
        x: local.x + local.w * m,
        y: local.y + local.h * m,
        w: local.w * (1 - m * 2),
        h: local.h * (1 - m * 2),
      }
      if (image) {
        const fitted = contain(image.width, image.height, room, 'center', 'center')
        const whole = plate ? local : fitted
        const tile: Solid | undefined = layer.pose && {
          kind: 'tile',
          w: fitted.w,
          h: fitted.h,
          pose: layer.pose,
          radius,
          bezel: 0,
          bar: 0,
          chin: 0,
          body: layer.body ? colour(theme, layer.body) : '#ece9e2',
          dots: INK,
          image,
        }
        if (!tile || !solid(tile, layer.shadow)) {
          const cut = masked(
            ctx,
            whole,
            (c) => {
              if (plate) {
                c.fillStyle = plate
                c.fillRect(whole.x, whole.y, whole.w, whole.h)
              }
              c.drawImage(image, fitted.x, fitted.y, fitted.w, fitted.h)
            },
            (c) => {
              rounded(c, whole, radius)
              c.fill()
            },
          )
          const paint = () => lay(ctx, cut)
          if (cast) {
            ctx.save()
            shade(() => {})
            paint()
            ctx.restore()
          } else if (layer.shadow) shadowed(ctx, theme, local.w, paint)
          else paint()
        }
      } else if (options.placeholders) {
        if (plate) {
          ctx.fillStyle = plate
          rounded(ctx, local, radius)
          ctx.fill()
        }
        rounded(ctx, room, plate ? radius / 2 : radius)
        ctx.clip()
        paintBlank(ctx, room, DROP.logo)
      }
    } else if (layer.type === 'set' || layer.type === 'thing') {
      drawPhoto(ctx, theme, layer, local, images.scenery)
    } else if (layer.type === 'art' && layer.repeat) {
      if (image)
        repeated(
          ctx,
          layer.color ? tinted(image, colour(theme, layer.color)) : image,
          local,
          layer.repeat,
          layer.opacity,
          W,
        )
    } else if (layer.type === 'art') {
      if (image) {
        const radius = layer.radius * Math.min(local.w, local.h)
        const pad = layer.plate ? layer.pad * Math.min(local.w, local.h) : 0
        const room = { x: local.x + pad, y: local.y + pad, w: local.w - pad * 2, h: local.h - pad * 2 }
        const fitted = (layer.fill ? cover : contain)(image.width, image.height, room, 'center', 'center')
        const whole = layer.plate || layer.fill ? local : fitted
        const piece = masked(
          ctx,
          whole,
          (c) => {
            const picture = layer.color ? tinted(image, colour(theme, layer.color)) : image
            if (layer.plate) {
              c.fillStyle = colour(theme, layer.plate)
              c.fillRect(whole.x, whole.y, whole.w, whole.h)
            }
            c.drawImage(picture, fitted.x, fitted.y, fitted.w, fitted.h)
          },
          (c) => {
            rounded(c, whole, radius)
            c.fill()
          },
        )
        ctx.globalAlpha = layer.opacity
        const paint = () => lay(ctx, piece)
        if (cast) {
          shade(() => {})
          paint()
        } else if (layer.shadow) shadowed(ctx, theme, Math.max(local.w * 0.6, W * 0.35), paint)
        else paint()
      }
    } else {
      text = drawText(ctx, job, layer, local, { W, H, box, report, placeholder: options.placeholders })
    }
    ctx.restore()
    report.layers.push({ id: layer.id, type: layer.type, rotation, ...text, ...box })
  }
  return { canvas, report }
}

/** A mark all over a box, every second row moved by half a step. */
function repeated(
  ctx: Ctx,
  image: ImageBitmap | OffscreenCanvas,
  box: Rect,
  { size, gap, turn }: { size: number; gap: number; turn: number },
  opacity: number,
  W: number,
) {
  const w = size * W
  const fitted = contain(image.width, image.height, { x: -w / 2, y: -w / 2, w, h: w }, 'center', 'center')
  const step = (size + gap) * W
  const [across, down] = [Math.ceil(box.w / step) + 1, Math.ceil(box.h / step) + 1]
  // From the middle outwards, so that both edges cut it alike.
  const [x0, y0] = [box.x + box.w / 2 - (across * step) / 2, box.y + box.h / 2 - (down * step) / 2]
  ctx.beginPath()
  ctx.rect(box.x, box.y, box.w, box.h)
  ctx.clip()
  ctx.globalAlpha = opacity
  for (let j = 0; j <= down; j++)
    for (let i = 0; i <= across; i++) {
      ctx.save()
      ctx.translate(x0 + (i + (j % 2 ? 0.5 : 0)) * step, y0 + j * step)
      ctx.rotate((turn * Math.PI) / 180)
      ctx.drawImage(image, fitted.x, fitted.y, fitted.w, fitted.h)
      ctx.restore()
    }
}

/** A picture as a flat shape in one colour. */
function tinted(image: ImageBitmap, colour: string) {
  const canvas = new OffscreenCanvas(image.width, image.height)
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(image, 0, 0)
  ctx.globalCompositeOperation = 'source-in'
  ctx.fillStyle = colour
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  return canvas
}

/** A set or a thing in the theme's colours. Only what is inside the picture is worked out. */
function drawPhoto(ctx: Ctx, theme: Theme, layer: SetLayer | ThingLayer, local: Rect, all: SceneImages['scenery']) {
  const name = photoOf(layer)
  const photo = name && all?.[name]
  if (!photo) return
  const id = layer.type === 'set' ? layer.set : layer.thing
  const { width, height, wide, high } = SCENERY[id] as Scenery
  // The piece of the photograph in the box, in its pixels. Past its edge it stops, as there is nothing there.
  let seen: Rect = { x: 0, y: 0, w: width, h: height }
  if (layer.type === 'set') {
    const by = width / wide
    const h = layer.wide * by * (local.h / local.w)
    const w = layer.wide * by
    seen = {
      x: Math.min(Math.max(0, layer.from * by), Math.max(0, width - w)),
      y: Math.min(Math.max(0, height - layer.up * (height / high) - h), Math.max(0, height - h)),
      w,
      h,
    }
  }
  const m = ctx.getTransform()
  const straight = !m.b && !m.c
  // Whole pixels, and only those that are seen: a large set would take long, and most of it is outside.
  const place = straight
    ? {
        x0: Math.max(0, Math.floor(local.x + m.e)),
        y0: Math.max(0, Math.floor(local.y + m.f)),
        x1: Math.min(ctx.canvas.width, Math.ceil(local.x + local.w + m.e)),
        y1: Math.min(ctx.canvas.height, Math.ceil(local.y + local.h + m.f)),
      }
    : { x0: local.x + m.e, y0: local.y + m.f, x1: local.x + local.w + m.e, y1: local.y + local.h + m.f }
  const [w, h] = [Math.round(place.x1 - place.x0), Math.round(place.y1 - place.y0)]
  if (w < 1 || h < 1) return
  const [sx, sy] = [seen.w / local.w, seen.h / local.h]
  const left = place.x0 - (local.x + m.e)
  const part = {
    x: seen.x + (layer.flip ? local.w - left - w : left) * sx,
    y: seen.y + (place.y0 - (local.y + m.f)) * sy,
    w: w * sx,
    h: h * sy,
  }
  const picture = developPhoto(photo, layer, theme, part, w, h)
  ctx.save()
  ctx.globalAlpha = layer.opacity
  const [x, y] = [place.x0 - m.e, place.y0 - m.f]
  if (layer.flip) {
    ctx.translate(x * 2 + w, 0)
    ctx.scale(-1, 1)
  }
  ctx.drawImage(picture, x, y, w, h)
  ctx.restore()
}

function drawText(
  ctx: Ctx,
  job: SceneJob,
  layer: Extract<Layer, { type: 'text' }>,
  local: Rect,
  at: { W: number; H: number; box: Rect; report: SceneReport; placeholder?: boolean },
): Pick<LayerBox, 'ink' | 'words'> {
  const { theme } = job
  const real = job.texts[layer.text]?.trim()
  const { words, spans } = marked(real || (at.placeholder ? 'Your headline' : ''))
  const value = layer.upper ? words.toLocaleUpperCase('en') : words
  const small = layer.text === 'tagline' || layer.text.startsWith('sub.')
  const id = small ? 'inter' : fontId(theme.font)
  const face = FONTS[id]
  const weight = Math.min(face.weights[1], Math.max(face.weights[0], layer.weight))
  const font = (size: number) => {
    // Inter fills in letters the font does not have.
    ctx.font = `${weight} ${size}px "${fontFamily(id)}", ${BODY}`
    // Large type needs tighter spacing, whatever its weight.
    ctx.letterSpacing = layer.weight >= 700 || layer.leading ? `${size * face.spacing}px` : '0px'
  }
  const lineHeight = layer.leading ?? (layer.weight >= 700 ? 1.08 : 1.35)
  const max = layer.size * at.W * theme.textScale * face.size
  const style = (size: number, color: string): LayerBox['words'] => {
    font(size)
    return { font: id, weight, size, spacing: ctx.letterSpacing, leading: lineHeight, color }
  }
  if (!words || (!real && layer.text.startsWith('sub.'))) return { words: style(max, colour(theme, layer.color)) }
  const fitted = fitText(
    value,
    { width: local.w, height: local.h },
    { max, min: max * 0.6, lines: layer.lines, lineHeight },
    (text, size) => {
      font(size)
      return ctx.measureText(text).width
    },
  )
  if (!fitted) {
    at.report.errors.push(`“${words.slice(0, 40)}” is too long for this layout. Shorten it.`)
    return { words: style(max * 0.6, colour(theme, layer.color)) }
  }
  font(fitted.size)
  const step = fitted.size * lineHeight
  const height = fitted.lines.length * step
  const widest = Math.max(...fitted.lines.map((l) => ctx.measureText(l).width))
  const top =
    local.y + (layer.valign === 'top' ? 0 : layer.valign === 'bottom' ? local.h - height : (local.h - height) / 2)
  const left = layer.align === 'left' ? local.x : layer.align === 'right' ? local.x + local.w - widest : -widest / 2
  let ink = colour(theme, layer.color)
  if (layer.panel) {
    const pad = fitted.size * 0.45
    ctx.fillStyle = colour(theme, layer.panel)
    rounded(ctx, { x: left - pad, y: top - pad, w: widest + pad * 2, h: height + pad * 2 }, fitted.size * 0.25)
    ctx.fill()
  }
  const x = layer.align === 'left' ? local.x : layer.align === 'right' ? local.x + local.w : 0
  const { as, color } = layer.mark ?? { as: 'color', color: 'accent' }
  const loud = colour(theme, color)
  const width = (s: string) => ctx.measureText(s).width
  /** Every run of marked words: which line it is on, and where. */
  const runs = onLine(value, fitted.lines, spans).map(({ line, from, to }) => {
    const words = fitted.lines[line]!
    const start = layer.align === 'left' ? x : layer.align === 'right' ? x - width(words) : -width(words) / 2
    const [a, b] = [width(words.slice(0, from)), width(words.slice(0, to))]
    return { line, from, to, x: start + a, w: b - a, start, y: top + step * (line + 0.5) }
  })
  let markedInk = as === 'color' ? loud : ink
  if (real) {
    // Changing the theme can put words on a colour they were not made for. Then use the clearest of ink, ground, white and black.
    const behind = coloursBehind(ctx, { x: left, y: top, w: widest, h: height })
    const poor = (c: string) => behind.filter((b) => contrast(b, hexToRgb(c)) < 3).length / behind.length
    if (poor(ink) > 0.1)
      ink = [ink, theme.ink, theme.ground, '#ffffff', INK].reduce((a, b) => (poor(b) < poor(a) ? b : a))
    if (poor(ink) > 0.1) at.report.warnings.push('Some text is hard to read against what is behind it.')
    // Marked words are large and beside others, so they may be a little fainter. In a colour nobody sees they are not marked.
    const faint = behind.filter((b) => contrast(b, hexToRgb(loud)) < 2.2).length / behind.length
    if (as === 'color' && faint > 0.1) markedInk = ink
    if (as === 'underline') markedInk = ink
  }
  ctx.globalAlpha = real ? 1 : 0.45
  if (runs.length && as !== 'color') {
    const { size } = fitted
    ctx.fillStyle = loud
    for (const r of runs) {
      if (as === 'underline') {
        // One stroke of a brush, thinner at its end.
        const y = r.y + size * 0.47
        ctx.beginPath()
        ctx.moveTo(r.x, y + size * 0.02)
        ctx.quadraticCurveTo(r.x + r.w * 0.5, y - size * 0.075, r.x + r.w, y - size * 0.01)
        ctx.quadraticCurveTo(r.x + r.w * 0.55, y + size * 0.02, r.x, y + size * 0.1)
        ctx.closePath()
        ctx.fill()
        continue
      }
      const pad = size * (as === 'box' ? 0.16 : 0.06)
      const h = as === 'box' ? Math.min(step, size * 1.12) : size * 0.46
      const y = as === 'box' ? r.y - h / 2 - size * 0.01 : r.y + size * 0.02
      rounded(ctx, { x: r.x - pad, y, w: r.w + pad * 2, h }, size * (as === 'box' ? 0.18 : 0.08))
      ctx.fill()
    }
    // On a box only the box is behind them, and a marker is behind half of each letter.
    const on = hexToRgb(loud)
    if (as === 'box' || (as === 'marker' && contrast(on, hexToRgb(ink)) < 2.5))
      markedInk = [ink, theme.ground, theme.ink, '#ffffff', INK].reduce((a, b) =>
        contrast(on, hexToRgb(b)) > contrast(on, hexToRgb(a)) * 1.3 ? b : a,
      )
  }
  ctx.textBaseline = 'middle'
  fitted.lines.forEach((words, i) => {
    const y = top + step * (i + 0.5)
    const mine = runs.filter((r) => r.line === i)
    ctx.fillStyle = ink
    if (!mine.length || markedInk === ink) {
      ctx.textAlign = layer.align
      ctx.fillText(words, x, y)
      return
    }
    ctx.textAlign = 'left'
    let at = 0
    const { start } = mine[0]!
    const put = (to: number, paint: string) => {
      ctx.fillStyle = paint
      if (to > at) ctx.fillText(words.slice(at, to), start + width(words.slice(0, at)), y)
      at = to
    }
    for (const r of mine) {
      put(r.from, ink)
      put(r.to, markedInk)
    }
    put(words.length, ink)
  })
  const set = { ink: { x: left, y: top, w: widest, h: height }, words: style(fitted.size, ink) }
  if (!real) return set
  const centre = at.box.x + at.box.w / 2 + left + widest / 2
  const frame = at.report.text[Math.min(at.report.text.length - 1, Math.max(0, Math.floor(centre / at.W)))]!
  frame.has = true
  frame.fraction += (widest * height) / (at.W * at.H)
  return set
}

/** A sample of the colours already drawn in an area. */
function coloursBehind(ctx: Ctx, area: Rect): Rgb[] {
  const m = ctx.getTransform()
  const a = m.transformPoint({ x: area.x, y: area.y })
  const b = m.transformPoint({ x: area.x + area.w, y: area.y + area.h })
  const x = Math.max(0, Math.floor(Math.min(a.x, b.x)))
  const y = Math.max(0, Math.floor(Math.min(a.y, b.y)))
  const w = Math.max(1, Math.min(ctx.canvas.width - x, Math.ceil(Math.abs(b.x - a.x))))
  const h = Math.max(1, Math.min(ctx.canvas.height - y, Math.ceil(Math.abs(b.y - a.y))))
  if (x >= ctx.canvas.width || y >= ctx.canvas.height) return []
  const { data } = ctx.getImageData(x, y, w, h)
  const stride = Math.max(1, Math.floor(data.length / 4 / 300)) * 4
  const out: Rgb[] = []
  for (let i = 0; i < data.length; i += stride) out.push([data[i]!, data[i + 1]!, data[i + 2]!])
  return out
}
