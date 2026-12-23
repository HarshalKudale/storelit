/**
 * What lies over a film's 3D picture: words that move, the logo, and the sheet of colour between two scenes. It is laid
 * out on a picture whose shorter side is 1080, whatever size is drawn, so a preview breaks its lines as the export does.
 * Only arithmetic: the same time always gives the same picture.
 */
import type { Said } from '@storelit/core'
import {
  type Area,
  colourIn,
  eased,
  type Film,
  groundOf,
  type Shot,
  startsOf,
  type Words,
  wordsFor,
} from '@storelit/films'
import { clearest, contrast, hexToRgb, mix, type Rgb, rgbToHex } from '@storelit/schema'
import { FONTS, type FontId } from '@storelit/templates/fonts'
import { fontFamily, hasGround } from './scene'
import { fitText } from './text'

type Ctx = OffscreenCanvasRenderingContext2D
const SHORT = 1080
const BODY = `"${fontFamily('inter')}", "Inter Variable", sans-serif`
/** Seconds a word takes to come, and from one word to the next. */
const COMES = 0.55
const NEXT = 0.07
/** Seconds in which everything goes. */
const GOES = 0.22
/** The smaller words next to the large ones, and the smallest that can be read on a phone. */
const SMALL = { of: 0.42, least: 0.034, most: 0.046 }

export interface Line {
  /** Its words, each with where it starts. */
  words: { text: string; x: number }[]
  /** Middle of the line. */
  y: number
}
export interface Block {
  font: string
  spacing: string
  size: number
  step: number
  lines: Line[]
}
export interface Layout {
  logo?: Area
  title?: Block
  line?: Block
  /** Everything together, in the units it is laid out in. */
  box: Area
}

/** Width and height of the picture that words are laid out on. */
export const sheetOf = (aspect: number) =>
  aspect >= 1 ? { width: SHORT * aspect, height: SHORT } : { width: SHORT, height: SHORT / aspect }

const softer = (t: number) => 1 - (1 - Math.min(1, Math.max(0, t))) ** 4

/** Sets text as large as asked, or as small as it must be: nothing is ever cut off. */
function set(
  ctx: Ctx,
  text: string,
  id: FontId,
  weight: number,
  room: { w: number; h: number },
  size: number,
  lines: number,
) {
  const face = FONTS[id]
  const heavy = Math.min(face.weights[1], Math.max(face.weights[0], weight))
  const leading = weight >= 600 ? 1.08 : 1.34
  const use = (px: number) => {
    ctx.font = `${heavy} ${px}px "${fontFamily(id)}", ${BODY}`
    ctx.letterSpacing = weight >= 600 ? `${px * face.spacing}px` : '0px'
  }
  const measure = (t: string, px: number) => {
    use(px)
    return ctx.measureText(t).width
  }
  const max = size * face.size
  const fit = (most: number, least: number, count: number) =>
    fitText(
      text,
      { width: room.w, height: room.h },
      { max: most, min: least, lines: count, lineHeight: leading },
      measure,
    )
  // First in few lines, then in as many as there is room for.
  const fitted = fit(max, max * 0.72, lines) ?? fit(max * 0.8, 1, 99)
  if (!fitted) return undefined
  use(fitted.size)
  const widths = fitted.lines.map((l) => ctx.measureText(l).width)
  return {
    font: ctx.font,
    spacing: ctx.letterSpacing,
    size: fitted.size,
    step: fitted.size * leading,
    rows: fitted.lines,
    widths,
    width: Math.max(0, ...widths),
    height: fitted.lines.length * fitted.size * leading,
  }
}

/** Where everything stands once it has come. */
export function layOut(
  ctx: Ctx,
  film: Film,
  words: Words,
  said: Said,
  logo: { width: number; height: number } | undefined,
  aspect: number,
): Layout {
  const { width: W, height: H } = sheetOf(aspect)
  const { at, align, valign, size } = wordsFor(words, aspect)
  const room = { x: at.x * W, y: at.y * H, w: at.w * W, h: at.h * H }
  const { font = 'inter', weight = 700, upper = false } = film.type ?? {}
  const big = size * SHORT
  const mark = said.logo && logo ? Math.min(big * 2.1, room.h * 0.42, room.w * 0.6) : 0
  const markW = mark && logo ? Math.min(room.w, (mark * logo.width) / logo.height) : 0
  const markGap = mark && (said.title || said.line) ? mark * 0.26 : 0
  let left = room.h - mark - markGap
  const small = Math.min(SMALL.most, Math.max(SMALL.least, size * SMALL.of)) * SHORT
  // The line below gets its place first: it is short, and the large words can give way.
  const under = said.line
    ? set(ctx, said.line, 'inter', 500, { w: Math.min(room.w, small * 21), h: left * (said.title ? 0.4 : 1) }, small, 3)
    : undefined
  const gap = under && said.title ? big * 0.3 : 0
  left -= under ? under.height + gap : 0
  const title = said.title
    ? set(ctx, upper ? said.title.toLocaleUpperCase('en') : said.title, font, weight, { w: room.w, h: left }, big, 3)
    : undefined
  const height = mark + markGap + (title?.height ?? 0) + (under ? under.height + gap : 0)
  const top = room.y + (valign === 'top' ? 0 : valign === 'bottom' ? room.h - height : (room.h - height) / 2)
  const start = (w: number) => (align === 'left' ? room.x : room.x + (room.w - w) / 2)
  const block = (t: NonNullable<ReturnType<typeof set>>, y: number): Block => {
    ctx.font = t.font
    ctx.letterSpacing = t.spacing
    return {
      font: t.font,
      spacing: t.spacing,
      size: t.size,
      step: t.step,
      lines: t.rows.map((row, i) => {
        const x = start(t.widths[i]!)
        const parts = row.split(' ')
        return {
          y: y + t.step * (i + 0.5),
          words: parts.map((text, n) => ({
            text,
            x: x + (n ? ctx.measureText(`${parts.slice(0, n).join(' ')} `).width : 0),
          })),
        }
      }),
    }
  }
  const widest = Math.max(markW, title?.width ?? 0, under?.width ?? 0)
  return {
    ...(mark ? { logo: { x: start(markW), y: top, w: markW, h: mark } } : {}),
    ...(title ? { title: block(title, top + mark + markGap) } : {}),
    ...(under ? { line: block(under, top + height - under.height) } : {}),
    box: { x: start(widest), y: top, w: widest, h: height },
  }
}

/** Words coming and going. `t` is seconds since they began to come, `out` how far they have gone, 0 to 1. */
function write(ctx: Ctx, block: Block, color: string, come: Words['come'], t: number, out: number, W: number) {
  ctx.font = block.font
  ctx.letterSpacing = block.spacing
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'left'
  ctx.fillStyle = color
  let n = 0
  for (const { words, y } of block.lines) {
    ctx.save()
    // A word rises from behind the edge of its line. Room for the tails of g and the dots of Ä.
    ctx.beginPath()
    ctx.rect(-W, y - block.step * 0.62, W * 3, block.step * 1.28)
    if (come === 'rise') ctx.clip()
    for (const { text, x } of words) {
      const own = t - n++ * NEXT
      if (own <= 0) continue
      const e = come === 'rise' ? softer(own / COMES) : softer(own / 0.26)
      ctx.globalAlpha = (come === 'rise' ? Math.min(1, own / 0.18) : e) * (1 - out)
      if (come === 'rise') ctx.fillText(text, x, y + (1 - e) * block.step * 1.15 - out * block.step * 0.35)
      else {
        const k = 1.22 - 0.22 * e
        const middle = x + ctx.measureText(text).width / 2
        ctx.setTransform(ctx.getTransform().translate(middle, y).scale(k).translate(-middle, -y))
        ctx.fillText(text, x, y)
        ctx.setTransform(
          ctx
            .getTransform()
            .translate(middle, y)
            .scale(1 / k)
            .translate(-middle, -y),
        )
      }
    }
    ctx.restore()
  }
  return n
}

/** Where the see-through margins of a picture end, from its alpha values row by row. All of it where nothing is to be seen. */
export function boundsOf(alpha: ArrayLike<number>, width: number, height: number) {
  let [left, top, right, bottom] = [width, height, -1, -1]
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      if (alpha[y * width + x]! < 16) continue
      left = Math.min(left, x)
      right = Math.max(right, x)
      top = Math.min(top, y)
      bottom = y
    }
  return right < 0 ? { x: 0, y: 0, w: width, h: height } : { x: left, y: top, w: right - left + 1, h: bottom - top + 1 }
}
type Mark = OffscreenCanvas
const trimmed = new WeakMap<ImageBitmap, Mark>()
/** A logo without the empty margins many files have: icons for shops and tiles are half empty, and would look small. */
export function trim(image: ImageBitmap): Mark {
  const known = trimmed.get(image)
  if (known) return known
  const { width, height } = image
  const whole = new OffscreenCanvas(width, height)
  const ctx = whole.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(image, 0, 0)
  const { data } = ctx.getImageData(0, 0, width, height)
  const { x, y, w, h } = boundsOf(
    Uint8Array.from({ length: width * height }, (_, i) => data[i * 4 + 3]!),
    width,
    height,
  )
  const mark = new OffscreenCanvas(w, h)
  mark.getContext('2d')!.drawImage(image, -x, -y)
  trimmed.set(image, mark)
  return mark
}

/** The colours of a logo where it is not see-through, a few hundred of them, and those along its edge. */
function coloursOf(image: Mark) {
  const n = 24
  const ctx = new OffscreenCanvas(n, n).getContext('2d', { willReadFrequently: true })!
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(image, 0, 0, n, n)
  const { data } = ctx.getImageData(0, 0, n, n)
  const [all, edge]: [Rgb[], Rgb[]] = [[], []]
  for (let i = 0; i < n * n; i++) {
    const [r, g, b, a] = data.subarray(i * 4, i * 4 + 4)
    if (a! < 128) continue
    all.push([r!, g!, b!])
    if ([i % n, Math.floor(i / n)].some((at) => at < 2 || at > n - 3)) edge.push([r!, g!, b!])
  }
  return { all, edge }
}
/** How much of a logo cannot be told from what is behind it: neither by its brightness nor by its colour. */
export function lostOn(colours: readonly Rgb[], ground: string) {
  const behind = hexToRgb(ground)
  const lost = colours.filter((c) => contrast(c, behind) < 1.5 && Math.hypot(...c.map((v, i) => v - behind[i]!)) < 110)
  return lost.length / (colours.length || 1)
}
/**
 * What to lay behind a logo, so that all of it is seen. Nothing where it is seen anyway. One that fills its square has an
 * `edge`: where all of that goes over into the ground, the logo stands on the ground as if it were its own.
 */
export function plateFor(colours: readonly Rgb[], ground: string, edge?: readonly Rgb[]): string | undefined {
  const lost = lostOn(colours, ground)
  const open = edge ? lostOn(edge, ground) : lost
  if (open < 0.08 || (edge && open > 0.92)) return undefined
  const best = ['#ffffff', '#16161a', '#e4e4e7'].reduce((a, b) => (lostOn(colours, b) < lostOn(colours, a) ? b : a))
  return lostOn(colours, best) < lost ? best : undefined
}
/** A plate is a square like an app's icon, unless the logo is a long one. */
export function plateRound({ x, y, w, h }: Area): Area {
  const side = Math.max(w, h)
  if (side > Math.min(w, h) * 1.7) return { x, y, w, h }
  return { x: x - (side - w) / 2, y: y - (side - h) / 2, w: side, h: side }
}
const marks = new WeakMap<Mark, { ground: boolean } & ReturnType<typeof coloursOf>>()

function stamp(ctx: Ctx, image: Mark, at: Area, ground: string, t: number, out: number) {
  const known = marks.get(image) ?? { ground: hasGround(image), ...coloursOf(image) }
  marks.set(image, known)
  const e = softer(t / 0.6)
  if (e <= 0) return
  ctx.save()
  ctx.globalAlpha = Math.min(1, t / 0.2) * (1 - out)
  const [cx, cy] = [at.x + at.w / 2, at.y + at.h / 2]
  ctx.translate(cx, cy)
  ctx.scale(0.72 + 0.28 * e, 0.72 + 0.28 * e)
  ctx.translate(-cx, -cy)
  const plate = plateFor(known.all, ground, known.ground ? known.edge : undefined)
  if (known.ground || plate) {
    const { x, y, w, h } = plate ? plateRound(at) : at
    ctx.beginPath()
    ctx.roundRect(x, y, w, h, Math.min(w, h) * 0.22)
    if (plate) {
      ctx.fillStyle = plate
      ctx.fill()
    } else ctx.clip()
  }
  const m = plate ? 0.15 : 0
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(image, at.x + at.w * m, at.y + at.h * m, at.w * (1 - m * 2), at.h * (1 - m * 2))
  ctx.restore()
}

/** Colour of a shot's ground where it is flat, and of the words on it. */
export function inksOn(film: Film, shot: Shot) {
  const ground = groundOf(film, shot)
  const { ink, ground: g, alt, accent } = film.theme
  const title = clearest(ground, [ink, g, alt, accent, '#ffffff', '#16161a'])
  return { ground, title, line: rgbToHex(mix(hexToRgb(title), hexToRgb(ground), 0.16)) }
}

/** Whether anything lies over a film's pictures. A film without words is left exactly as it is drawn. */
export const isWorded = (film: Film) => film.shots.some((s) => s.words || s.enter)

/** The shot at a moment, and its words: seconds since they began to come, and how far they have gone, 0 to 1. */
export function wordsAt(film: Film, time: number) {
  const starts = startsOf(film)
  let index = film.shots.length - 1
  while (index > 0 && time < starts[index]! - 1e-6) index--
  const shot = film.shots[index]!
  const { words } = shot
  if (!words) return { shot }
  const since = time - starts[index]! - words.after
  const until = words.before === undefined ? Number.POSITIVE_INFINITY : shot.seconds - words.before
  const out = eased('in', (time - starts[index]! - until + GOES) / GOES)
  return since > 0 && out < 1 ? { shot, words: { ...words, since, out } } : { shot }
}

/** Draws what lies over the picture at a moment, onto a canvas that already holds the rest. */
export function overlay(ctx: Ctx, film: Film, say: Record<string, Said>, image: ImageBitmap | undefined, time: number) {
  const logo = image && trim(image)
  const { width, height } = ctx.canvas
  const { width: W, height: H } = sheetOf(width / height)
  const starts = startsOf(film)
  const { shot, words } = wordsAt(film, time)
  const said = say[shot.id]
  ctx.save()
  ctx.setTransform(width / W, 0, 0, height / H, 0, 0)
  if (words && said) {
    const plan = layOut(ctx, film, words, said, logo, width / height)
    const { ground, title, line } = inksOn(film, shot)
    let t = words.since
    if (plan.logo && logo) {
      stamp(ctx, logo, plan.logo, ground, t, words.out)
      t -= 0.28
    }
    const count = plan.title ? write(ctx, plan.title, title, words.come, t, words.out, W) : 0
    if (plan.line) write(ctx, plan.line, line, 'rise', t - count * NEXT - 0.12, words.out, W)
  }
  ctx.globalAlpha = 1
  for (const [i, s] of film.shots.entries()) {
    if (!i || s.enter?.by !== 'sweep') continue
    const part = (time - starts[i]!) / s.enter.seconds + 0.5
    if (part <= 0 || part >= 1) continue
    // Two sheets, one hurrying after the other. Together they cover everything at the cut.
    const lean = H * 0.12
    const sheet = (from: number, to: number, color: string) => {
      const right = eased('inOut', (part - from) / 0.5) * (W + lean)
      const left = eased('inOut', (part - to) / 0.5) * (W + lean)
      ctx.fillStyle = color
      ctx.beginPath()
      ctx.moveTo(left, 0)
      ctx.lineTo(right, 0)
      ctx.lineTo(right - lean, H)
      ctx.lineTo(left - lean, H)
      ctx.fill()
    }
    sheet(0, 0.5, colourIn(film, s.enter.color))
  }
  ctx.restore()
}
