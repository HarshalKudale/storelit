/**
 * How a capture lies on a screen: this decides it for flat pictures, 3D, films and recordings alike. It is never stretched.
 * Where its shape is nearly that of the screen it fills it, and a little is trimmed off two of its edges. Otherwise it is
 * shown whole, and what is left over goes on in the colours of its own edge, as its page would on a longer screen. Where
 * the edge is busy, as in a photograph, that would only be stripes, so it is one quiet colour there.
 */
import type { Fit } from '@storelit/schema'
import type { Rect } from './geometry'

type Ctx = OffscreenCanvasRenderingContext2D
export interface Picture {
  width: number
  height: number
  /** Draws all of it into a rectangle. */
  paint(ctx: Ctx, x: number, y: number, w: number, h: number): void
  /** A frame of a recording. Its edges change all the time, so what is left over beside it stays dark. */
  moves?: boolean | undefined
  /** How it is to lie on a screen of another shape, where someone said so. */
  fit?: Fit | undefined
  /** The one before it, which it slides over: `part` of the way, 0 to 1. */
  past?: { picture: Picture; part: number } | undefined
  /** The mark of a finger on it, `part` of the way through. 0, 0 is the upper left corner of the capture. */
  tap?: { at: readonly [number, number]; part: number; paint: Mark } | undefined
}
type Mark = (ctx: Ctx, x: number, y: number, unit: number, part: number) => void
/** Up to this part of a capture may be trimmed, half of it off each of two edges. */
export const TRIMS = 0.05
/** Shapes closer than this are the same one, rounded differently. */
const SAME = 0.006
/** How much neighbours along an edge may differ, on average and of 255, before it is busy. */
const BUSY = 6

/**
 * The part of a screen that a capture gets. `strip` is the part of the height that lies beside the camera of a Mac, which
 * only a capture of the whole screen covers.
 */
const roomOn = (width: number, height: number, on: Rect, strip: number): Rect =>
  strip && Math.abs(width / height / (on.w / on.h) - 1) >= SAME
    ? { ...on, y: on.y + on.h * strip, h: on.h * (1 - strip) }
    : on
/** In its own shape in the middle of the room, inside it or all over it. */
function scaledTo(width: number, height: number, room: Rect, fills: boolean): Rect {
  const [across, down] = [room.w / width, room.h / height]
  // Not even by the last digit of a number, or pixels would fall between pixels for nothing.
  if (Math.abs(across / down - 1) < 1e-9) return room
  const by = fills ? Math.max(across, down) : Math.min(across, down)
  const [w, h] = [width * by, height * by]
  return { x: room.x + (room.w - w) / 2, y: room.y + (room.h - h) / 2, w, h }
}

/** Where a capture goes that is shown whole. Without a device there is no screen to fill, so there it always is. */
export const wholeOn = (width: number, height: number, on: Rect, strip = 0): Rect =>
  scaledTo(width, height, roomOn(width, height, on, strip), false)

/** Where a capture goes on a device, and the part of that which is seen. Without `fit` its shape decides. */
export function placeOn(width: number, height: number, on: Rect, strip = 0, fit?: Fit): { at: Rect; seen: Rect } {
  const room = roomOn(width, height, on, strip)
  const part = width / height / (room.w / room.h)
  const fills = fit ? fit === 'fill' : 1 - Math.min(part, 1 / part) <= TRIMS
  const at = scaledTo(width, height, room, fills)
  return { at, seen: fills ? room : at }
}

/** The size of a canvas in the shape of a screen on which a capture keeps its own pixels, made smaller by `limit`. */
export function canvasFor({ width, height, fit }: Picture, aspect: number, strip: number, limit = 1): [number, number] {
  const { at } = placeOn(width, height, { x: 0, y: 0, w: aspect, h: 1 }, strip, fit)
  const by = (width / at.w) * limit
  return [Math.round(aspect * by), Math.round(by)]
}

/** What an edge goes on in: itself, or one colour. `line` is one pixel thick. */
function calm(line: Uint8ClampedArray): string | undefined {
  const n = line.length / 4
  let change = 0
  const sum = [0, 0, 0]
  for (let i = 0; i < n; i++)
    for (let c = 0; c < 3; c++) {
      sum[c]! += line[i * 4 + c]!
      if (i) change += Math.abs(line[i * 4 + c]! - line[i * 4 - 4 + c]!) / 3
    }
  if (change / Math.max(1, n - 1) < BUSY) return undefined
  // Darker than the edge, so that it is seen to be no part of the capture.
  return `rgb(${sum.map((v) => Math.round((v / n) * 0.35)).join(' ')})`
}

/** So much of a capture is its edge. The clock and the battery of a phone begin only a little further in. */
const EDGE = 0.003
/**
 * The outermost line of what is seen of a capture, small, as an edge is looked at and not copied. By itself, or what is
 * next to it would run into it.
 */
function edgeOf(picture: Picture, at: Rect, seen: Rect, side: 'left' | 'right' | 'above' | 'below') {
  const lies = side === 'above' || side === 'below'
  const by = 96 / Math.max(seen.w, seen.h)
  const long = Math.max(8, Math.round((lies ? seen.w : seen.h) * by))
  const line = new OffscreenCanvas(lies ? long : 1, lies ? 1 : long)
  const ctx = line.getContext('2d', { willReadFrequently: true })!
  ctx.imageSmoothingQuality = 'high'
  const [kx, ky] = [(lies ? long : 1 / EDGE) / seen.w, (lies ? 1 / EDGE : long) / seen.h]
  // The last line of it rather than the first.
  const [x, y] = [side === 'right' ? 1 - seen.w * kx : 0, side === 'below' ? 1 - seen.h * ky : 0]
  picture.paint(ctx, x + (at.x - seen.x) * kx, y + (at.y - seen.y) * ky, at.w * kx, at.h * ky)
  return line
}

/** Fills what a capture leaves over of a screen. */
function paintBars(ctx: Ctx, picture: Picture, on: Rect, at: Rect, seen: Rect) {
  const [left, above] = [seen.x - on.x, seen.y - on.y]
  const [right, below] = [on.w - seen.w - left, on.h - seen.h - above]
  if (Math.max(left, right, above, below) < 0.01) return
  if (picture.moves) {
    ctx.fillStyle = '#0b0c0e'
    ctx.fillRect(on.x, on.y, on.w, on.h)
    return
  }
  ctx.save()
  ctx.imageSmoothingEnabled = true
  // One pixel over the seam, or the ground shows through it. Above and below go last, over the whole width.
  const rooms: [number, Rect, 'left' | 'right' | 'above' | 'below'][] = [
    [left, { x: on.x, y: seen.y, w: left + 1, h: seen.h }, 'left'],
    [right, { x: seen.x + seen.w - 1, y: seen.y, w: right + 1, h: seen.h }, 'right'],
    [above, { x: on.x, y: on.y, w: on.w, h: above + 1 }, 'above'],
    [below, { x: on.x, y: seen.y + seen.h - 1, w: on.w, h: below + 1 }, 'below'],
  ]
  for (const [size, room, side] of rooms) {
    if (size < 0.01) continue
    const line = edgeOf(picture, at, seen, side)
    const one = calm(line.getContext('2d')!.getImageData(0, 0, line.width, line.height).data)
    if (one) {
      ctx.fillStyle = one
      ctx.fillRect(room.x, room.y, room.w, room.h)
    } else ctx.drawImage(line, room.x, room.y, room.w, room.h)
  }
  ctx.restore()
}

/** One capture with what is left over beside it. Says where it lies. */
function paintOne(ctx: Ctx, picture: Picture, on: Rect, strip: number): { at: Rect; seen: Rect } {
  const { width, height } = picture
  const { at, seen } = placeOn(width, height, on, strip, picture.fit)
  // At its own size every pixel of it goes on one of the screen.
  const isOwn = Math.abs(at.w - width) < 1 && Math.abs(at.h - height) < 1 && Number.isInteger(on.w + on.h)
  const to = isOwn ? { x: Math.round(at.x), y: Math.round(at.y), w: width, h: height } : at
  paintBars(ctx, picture, on, at, seen)
  const trimmed = at.w > seen.w + 0.01 || at.h > seen.h + 0.01
  if (!trimmed) {
    picture.paint(ctx, to.x, to.y, to.w, to.h)
    return { at, seen }
  }
  ctx.save()
  ctx.beginPath()
  // What lies outside of the screen is cut off by whoever draws it, so its own edge stays as it is.
  ctx.rect(seen.x - 1, seen.y > on.y ? seen.y : seen.y - 1, seen.w + 2, seen.h + 2)
  ctx.clip()
  picture.paint(ctx, to.x, to.y, to.w, to.h)
  ctx.restore()
  return { at, seen }
}

/** Fills all of a screen with a capture, and with the one before it while they change places. */
export function paintPicture(ctx: Ctx, picture: Picture, on: Rect, strip = 0) {
  const { past, tap } = picture
  if (!past && !tap) {
    paintOne(ctx, picture, on, strip)
    return
  }
  ctx.save()
  ctx.beginPath()
  ctx.rect(on.x, on.y, on.w, on.h)
  ctx.clip()
  if (past) {
    // The old one gives way more slowly and darkens, as pages on a phone do.
    ctx.save()
    ctx.translate(-past.part * on.w * 0.3, 0)
    paintOne(ctx, past.picture, on, strip)
    ctx.restore()
    ctx.fillStyle = `rgba(0,0,0,${0.35 * past.part})`
    ctx.fillRect(on.x, on.y, on.w, on.h)
    ctx.translate((1 - past.part) * on.w, 0)
  }
  const { at, seen } = paintOne(ctx, picture, on, strip)
  if (tap) tap.paint(ctx, at.x + tap.at[0] * at.w, at.y + tap.at[1] * at.h, Math.min(seen.w, seen.h), tap.part)
  ctx.restore()
}
/** A picture that is there already, as one to put on a screen. */
export const pictureOf = (image: ImageBitmap | OffscreenCanvas, fit?: Fit): Picture => ({
  width: image.width,
  height: image.height,
  paint: (c, x, y, w, h) => c.drawImage(image, x, y, w, h),
  fit,
})
