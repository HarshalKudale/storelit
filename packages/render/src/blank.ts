/** What a screen without a capture shows while it is looked at. Exported files never have it. */
import type { Rect } from './geometry'
import { fontFamily } from './scene'
import { fitText } from './text'

type Ctx = OffscreenCanvasRenderingContext2D

export const DROP = {
  screenshot: 'Drop a screenshot here',
  capture: 'Drop a recording or screenshot here',
  logo: 'Drop your logo here',
}
const GROUND = '#d8dae1'
const LINE = '#8b8f9c'
const INK = '#4a4c55'

/**
 * Fills a box with a dashed frame, a picture sign and words, as large as they fit. In a small one the words go. Inter must
 * be loaded in the calling thread.
 */
export function paintBlank(ctx: Ctx, { x, y, w, h }: Rect, words: string) {
  const unit = Math.min(w, h)
  ctx.save()
  ctx.fillStyle = GROUND
  ctx.fillRect(x, y, w, h)

  // Away from round corners, a camera at the top and the bar at the bottom.
  const edge = unit * 0.1
  const line = Math.max(1, unit * 0.009)
  const frame = { x: x + edge, y: y + edge, w: w - edge * 2, h: h - edge * 2 }
  ctx.strokeStyle = LINE
  ctx.lineWidth = line
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.setLineDash([unit * 0.035, unit * 0.035])
  ctx.beginPath()
  ctx.roundRect(frame.x, frame.y, frame.w, frame.h, unit * 0.07)
  ctx.stroke()
  ctx.setLineDash([])

  const font = (size: number) => `600 ${size}px "${fontFamily('inter')}", sans-serif`
  const largest = unit * 0.085
  const said =
    largest < 6
      ? null
      : fitText(
          words,
          { width: frame.w * 0.8, height: frame.h * 0.4 },
          { max: largest, min: largest * 0.6, lines: 4, lineHeight: 1.3 },
          (text, size) => {
            ctx.font = font(size)
            return ctx.measureText(text).width
          },
        )

  // A picture with a sun and hills, and an arrow that leads into it.
  const sign = unit * (said ? 0.24 : 0.36)
  const gap = said ? said.size * 1.3 : 0
  const under = said ? said.lines.length * said.size * 1.3 : 0
  const top = y + (h - sign - gap - under) / 2
  const [cx, s] = [x + w / 2, sign / 24]
  const at = (px: number, py: number) => [cx + (px - 12) * s, top + py * s] as const
  ctx.strokeStyle = INK
  ctx.lineWidth = Math.max(1, s * 1.7)
  ctx.beginPath()
  ctx.moveTo(...at(15, 3.5))
  ctx.lineTo(...at(5.5, 3.5))
  ctx.arcTo(...at(2.5, 3.5), ...at(2.5, 6.5), 3 * s)
  ctx.lineTo(...at(2.5, 18.5))
  ctx.arcTo(...at(2.5, 21.5), ...at(5.5, 21.5), 3 * s)
  ctx.lineTo(...at(17.5, 21.5))
  ctx.arcTo(...at(20.5, 21.5), ...at(20.5, 18.5), 3 * s)
  ctx.lineTo(...at(20.5, 12))
  ctx.moveTo(...at(2.5, 17.5))
  ctx.lineTo(...at(8, 12))
  ctx.lineTo(...at(17, 21.2))
  ctx.moveTo(...at(13, 17.2))
  ctx.lineTo(...at(15.5, 14.7))
  ctx.lineTo(...at(20.3, 19.3))
  ctx.moveTo(...at(19, 1.5))
  ctx.lineTo(...at(19, 8.5))
  ctx.moveTo(...at(16.2, 5.9))
  ctx.lineTo(...at(19, 8.7))
  ctx.lineTo(...at(21.8, 5.9))
  ctx.stroke()

  if (said) {
    ctx.fillStyle = INK
    ctx.font = font(said.size)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    said.lines.forEach((text, i) => {
      ctx.fillText(text, cx, top + sign + gap + (i + 0.5) * said.size * 1.3)
    })
  }
  ctx.restore()
}

const made = new Map<string, OffscreenCanvas>()
/** The same as a picture of its own, for the screen of a solid device. */
export function blankPicture(aspect: number, words: string): OffscreenCanvas {
  const key = `${aspect.toFixed(3)} ${words}`
  const known = made.get(key)
  if (known) return known
  const long = 1400
  const [w, h] = aspect > 1 ? [long, Math.round(long / aspect)] : [Math.round(long * aspect), long]
  const canvas = new OffscreenCanvas(w, h)
  // Kept in ordinary memory, see `textureOf` in `solid.ts`.
  paintBlank(canvas.getContext('2d', { willReadFrequently: true })!, { x: 0, y: 0, w, h }, words)
  // Few shapes are ever seen, unless a layer is being stretched.
  if (made.size >= 16) made.clear()
  made.set(key, canvas)
  return canvas
}
