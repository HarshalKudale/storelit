/**
 * Shows a capture whole on a screen of another shape. Nothing is cut off or stretched: what is left over goes on in the
 * colours of the capture's own edge, as its page would on a longer screen. Where the edge is busy, as in a photograph,
 * that would only be stripes, so it is one quiet colour there.
 */
import type { Rect } from './geometry'

type Ctx = OffscreenCanvasRenderingContext2D
interface Picture {
  width: number
  height: number
  paint(ctx: Ctx, x: number, y: number, w: number, h: number): void
}
/** Shapes closer than this are the same one, rounded differently. */
const SAME = 0.006
/** How much neighbours along an edge may differ, on average and of 255, before it is busy. */
const BUSY = 6

/** Where the capture goes on a screen: all of the screen where the shapes agree. */
export function wholeOn(width: number, height: number, on: Rect): Rect {
  const part = width / height / (on.w / on.h)
  if (Math.abs(part - 1) < SAME) return on
  const w = part > 1 ? on.w : on.w * part
  const h = part > 1 ? on.h / part : on.h
  return { x: on.x + (on.w - w) / 2, y: on.y + (on.h - h) / 2, w, h }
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

/** Fills all of `on`. `steady` is for recordings: their edges change all the time, so what is left over stays dark. */
export function paintPicture(ctx: Ctx, picture: Picture, on: Rect, steady = false) {
  const at = wholeOn(picture.width, picture.height, on)
  if (at === on) return picture.paint(ctx, on.x, on.y, on.w, on.h)
  if (steady) {
    ctx.fillStyle = '#0b0c0e'
    ctx.fillRect(on.x, on.y, on.w, on.h)
    return picture.paint(ctx, at.x, at.y, at.w, at.h)
  }
  const upright = at.h < on.h - 0.01
  // The outermost lines, small: an edge is looked at, not copied.
  const n = 96
  const [w, h] = upright
    ? [n, Math.max(8, Math.round((n * at.h) / at.w))]
    : [Math.max(8, Math.round((n * at.w) / at.h)), n]
  const small = new OffscreenCanvas(w, h)
  const s = small.getContext('2d', { willReadFrequently: true })!
  s.imageSmoothingQuality = 'high'
  picture.paint(s, 0, 0, w, h)
  ctx.save()
  for (const end of [0, 1]) {
    const [x, y] = upright ? [0, end * (h - 1)] : [end * (w - 1), 0]
    const [lw, lh] = upright ? [w, 1] : [1, h]
    // One pixel over the seam, or the ground shows through it.
    const room = upright
      ? { x: on.x, y: end ? at.y + at.h - 1 : on.y, w: on.w, h: (on.h - at.h) / 2 + 1 }
      : { x: end ? at.x + at.w - 1 : on.x, y: on.y, w: (on.w - at.w) / 2 + 1, h: on.h }
    const one = calm(s.getImageData(x, y, lw, lh).data)
    if (one) {
      ctx.fillStyle = one
      ctx.fillRect(room.x, room.y, room.w, room.h)
    } else {
      ctx.imageSmoothingEnabled = true
      ctx.drawImage(small, x, y, lw, lh, room.x, room.y, room.w, room.h)
    }
  }
  ctx.restore()
  picture.paint(ctx, at.x, at.y, at.w, at.h)
}
export const paintWhole = (ctx: Ctx, image: ImageBitmap, on: Rect) =>
  paintPicture(
    ctx,
    { width: image.width, height: image.height, paint: (c, x, y, w, h) => c.drawImage(image, x, y, w, h) },
    on,
  )
