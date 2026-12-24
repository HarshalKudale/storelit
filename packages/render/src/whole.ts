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

/**
 * Where the capture goes on a screen: all of the screen where the shapes agree. `strip` is the part of its height that
 * lies beside the camera, which only a capture of the whole screen covers.
 */
export function wholeOn(width: number, height: number, on: Rect, strip = 0): Rect {
  const part = width / height / (on.w / on.h)
  if (Math.abs(part - 1) < SAME) return on
  const room = { ...on, y: on.y + on.h * strip, h: on.h * (1 - strip) }
  const by = Math.min(room.w / width, room.h / height)
  const [w, h] = [width * by, height * by]
  const left = room.h - h
  // Right at the lower edge, or pixels would fall between pixels for nothing.
  return { x: on.x + (on.w - w) / 2, y: strip && left < room.h * SAME ? on.y + on.h - h : room.y + left / 2, w, h }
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
export function paintPicture(ctx: Ctx, picture: Picture, on: Rect, steady = false, strip = 0) {
  const at = wholeOn(picture.width, picture.height, on, strip)
  if (at === on) return picture.paint(ctx, on.x, on.y, on.w, on.h)
  if (steady) {
    ctx.fillStyle = '#0b0c0e'
    ctx.fillRect(on.x, on.y, on.w, on.h)
    return picture.paint(ctx, at.x, at.y, at.w, at.h)
  }
  const [left, above] = [at.x - on.x, at.y - on.y]
  const [right, below] = [on.w - at.w - left, on.h - at.h - above]
  // The outermost lines, small: an edge is looked at, not copied.
  const by = 96 / Math.max(at.w, at.h)
  const [w, h] = [Math.max(8, Math.round(at.w * by)), Math.max(8, Math.round(at.h * by))]
  const small = new OffscreenCanvas(w, h)
  const s = small.getContext('2d', { willReadFrequently: true })!
  s.imageSmoothingQuality = 'high'
  picture.paint(s, 0, 0, w, h)
  ctx.save()
  ctx.imageSmoothingEnabled = true
  // One pixel over the seam, or the ground shows through it. Above and below go last, over the whole width.
  const rooms: [number, Rect, Rect][] = [
    [left, { x: 0, y: 0, w: 1, h }, { x: on.x, y: at.y, w: left + 1, h: at.h }],
    [right, { x: w - 1, y: 0, w: 1, h }, { x: at.x + at.w - 1, y: at.y, w: right + 1, h: at.h }],
    [above, { x: 0, y: 0, w, h: 1 }, { x: on.x, y: on.y, w: on.w, h: above + 1 }],
    [below, { x: 0, y: h - 1, w, h: 1 }, { x: on.x, y: at.y + at.h - 1, w: on.w, h: below + 1 }],
  ]
  for (const [size, line, room] of rooms) {
    if (size < 0.01) continue
    const one = calm(s.getImageData(line.x, line.y, line.w, line.h).data)
    if (one) {
      ctx.fillStyle = one
      ctx.fillRect(room.x, room.y, room.w, room.h)
    } else ctx.drawImage(small, line.x, line.y, line.w, line.h, room.x, room.y, room.w, room.h)
  }
  ctx.restore()
  picture.paint(ctx, at.x, at.y, at.w, at.h)
}
export const paintWhole = (ctx: Ctx, image: ImageBitmap | OffscreenCanvas, on: Rect, strip = 0) =>
  paintPicture(
    ctx,
    { width: image.width, height: image.height, paint: (c, x, y, w, h) => c.drawImage(image, x, y, w, h) },
    on,
    false,
    strip,
  )
