import { type Color, type Layout, layoutTraits, type Node } from '@assetkit/templates'
import { contrast, hexToRgb, lightness, mix, type Rgb, rgbToHex, withLightness } from './color'
import { contain, coverSource, type Rect, toRect } from './geometry'
import { fitText } from './text'

export * from './color'
export * from './geometry'
export * from './text'

export const FONT_FAMILY = 'Inter Kit'

export interface Content {
  text: { headline?: string; subline?: string; name?: string; tagline?: string }
  images: { screenshot?: ImageBitmap; logo?: ImageBitmap }
  brand: { primary: string; accent: string }
  focus: { x: number; y: number }
}
export interface RenderOptions {
  width: number
  height: number
  scale: number
  timeMs: 0
  /** Transparent margin in output pixels (icons). */
  inset?: number
}
export interface RenderReport {
  hasText: boolean
  hasDevice: boolean
  hasScene3d: boolean
  textFraction: number
  errors: string[]
  warnings: string[]
}
export interface Rendered {
  bitmap: ImageBitmap
  report: RenderReport
}

type Ctx = OffscreenCanvasRenderingContext2D
interface State {
  ctx: Ctx
  canvas: Rect
  content: Content
  report: RenderReport
  textArea: number
}

function colorRgb(c: Color, brand: Content['brand']): Rgb {
  if (c === 'primary') return hexToRgb(brand.primary)
  if (c === 'accent') return hexToRgb(brand.accent)
  if (c === 'primaryShade') return shade(hexToRgb(brand.primary))
  if (c === 'accentShade') return shade(hexToRgb(brand.accent))
  if (c === 'white') return [255, 255, 255]
  if (c === 'ink') return [14, 12, 22]
  if (c === 'deep') return mix(shade(hexToRgb(brand.primary)), [8, 6, 16], 0.78)
  return hexToRgb(c)
}
/** The brand colour, darkened only as far as needed for white text to stay readable over it. */
function shade(c: Rgb): Rgb {
  let out = c
  // Lowering HSL lightness keeps pale colours rich; mixing with black turns them to mud.
  for (let l = lightness(c); contrast(out, [255, 255, 255]) < 5.5; l -= 0.02) out = withLightness(c, l)
  return out
}
const css = (c: Color, brand: Content['brand']) => rgbToHex(colorRgb(c, brand))

function roundRect(ctx: Ctx, r: Rect, radius: number) {
  ctx.beginPath()
  ctx.roundRect(r.x, r.y, r.w, r.h, radius)
}

function drawImageNode(s: State, node: Extract<Node, { type: 'image' }>, parent: Rect) {
  const { ctx } = s
  const image = s.content.images[node.bind]
  if (!image) {
    s.report.errors.push(node.bind === 'logo' ? 'No logo has been added.' : 'No screenshot for this image.')
    return
  }
  const box = toRect(node.box, parent)
  // A window frame only makes sense around a landscape capture, not a popup or a phone screen.
  const framed = node.frame === 'window' && image.width >= image.height
  const bar = framed ? Math.round(s.canvas.w * 0.028) : 0
  let outer: Rect
  if (node.fit === 'contain') {
    const inner = contain(image.width, image.height, { ...box, h: box.h - bar }, node.align, node.valign)
    outer = { ...inner, h: inner.h + bar }
  } else outer = box
  const body: Rect = { x: outer.x, y: outer.y + bar, w: outer.w, h: outer.h - bar }
  const radius = node.radius * Math.min(outer.w, outer.h)

  if (node.shadow) {
    ctx.save()
    ctx.shadowColor = 'rgba(0,0,0,0.42)'
    ctx.shadowBlur = s.canvas.w * 0.035
    ctx.shadowOffsetY = s.canvas.w * 0.012
    // Draw the shadow from the image's own shape, so transparent logos do not get a box behind them.
    if (node.bind === 'logo') {
      // Round the corners first, so an opaque logo casts a rounded shadow.
      const rounded = new OffscreenCanvas(Math.max(1, Math.round(outer.w)), Math.max(1, Math.round(outer.h)))
      const r = rounded.getContext('2d')!
      r.imageSmoothingQuality = 'high'
      r.roundRect(0, 0, rounded.width, rounded.height, radius)
      r.clip()
      r.drawImage(image, 0, 0, rounded.width, rounded.height)
      ctx.drawImage(rounded, outer.x, outer.y, outer.w, outer.h)
    } else {
      ctx.fillStyle = '#111'
      roundRect(ctx, outer, radius)
      ctx.fill()
    }
    ctx.restore()
  }
  // A shadowed logo is already on the canvas.
  if (node.bind === 'logo' && node.shadow) return
  ctx.save()
  roundRect(ctx, outer, radius)
  ctx.clip()
  if (framed) {
    ctx.fillStyle = '#e9e7f0'
    ctx.fillRect(outer.x, outer.y, outer.w, bar)
    ctx.fillStyle = '#c4c0d2'
    for (let i = 0; i < 3; i++) {
      ctx.beginPath()
      ctx.arc(outer.x + bar * (0.6 + i * 0.5), outer.y + bar / 2, bar * 0.16, 0, Math.PI * 2)
      ctx.fill()
    }
  }
  const src =
    node.fit === 'cover'
      ? coverSource(image.width, image.height, body, s.content.focus)
      : { x: 0, y: 0, w: image.width, h: image.height }
  ctx.drawImage(image, src.x, src.y, src.w, src.h, body.x, body.y, body.w, body.h)
  ctx.restore()
}

function drawText(s: State, node: Extract<Node, { type: 'text' }>, parent: Rect) {
  const { ctx } = s
  const value = s.content.text[node.bind]?.trim()
  if (!value) return
  const box = toRect(node.box, parent)
  const font = (size: number) => {
    ctx.font = `${node.weight} ${size}px "${FONT_FAMILY}"`
    ctx.letterSpacing = node.weight >= 700 ? `${-size * 0.022}px` : '0px'
  }
  const lineHeight = node.weight >= 700 ? 1.08 : 1.35
  const fitted = fitText(
    value,
    { width: box.w, height: box.h },
    { max: node.size.max * s.canvas.h, min: node.size.min * s.canvas.h, lines: node.lines, lineHeight },
    (text, size) => {
      font(size)
      return ctx.measureText(text).width
    },
  )
  if (!fitted) {
    s.report.errors.push(`The ${node.bind} is too long for this layout. Shorten it.`)
    return
  }
  font(fitted.size)
  const step = fitted.size * lineHeight
  const height = fitted.lines.length * step
  const top = box.y + (node.valign === 'top' ? 0 : node.valign === 'bottom' ? box.h - height : (box.h - height) / 2)
  const widest = Math.max(...fitted.lines.map((l) => ctx.measureText(l).width))
  const left = node.align === 'center' ? box.x + (box.w - widest) / 2 : box.x
  s.textArea += widest * height

  const color = readableColor(s, { x: left, y: top, w: widest, h: height }, node.tone === 'muted' ? 0.86 : 1)
  ctx.fillStyle = color
  ctx.textAlign = node.align
  ctx.textBaseline = 'middle'
  const x = node.align === 'center' ? box.x + box.w / 2 : box.x
  fitted.lines.forEach((line, i) => {
    ctx.fillText(line, x, top + step * (i + 0.5))
  })
}

/** White or dark ink, whichever reads better on the pixels already behind the text. */
function readableColor(s: State, area: Rect, alpha: number): string {
  const x = Math.max(0, Math.floor(area.x))
  const y = Math.max(0, Math.floor(area.y))
  const w = Math.max(1, Math.min(Math.ceil(area.w), s.canvas.w - x))
  const h = Math.max(1, Math.min(Math.ceil(area.h), s.canvas.h - y))
  const { data } = s.ctx.getImageData(x, y, w, h)
  const samples: Rgb[] = []
  const stride = Math.max(1, Math.floor(data.length / 4 / 400)) * 4
  for (let i = 0; i < data.length; i += stride) samples.push([data[i]!, data[i + 1]!, data[i + 2]!])
  const worst = (ink: Rgb) => Math.min(...samples.map((bg) => contrast(mix(bg, ink, alpha), bg)))
  const white: Rgb = [255, 255, 255]
  const dark: Rgb = [14, 12, 22]
  const [ink, ratio] = worst(white) >= worst(dark) ? [white, worst(white)] : [dark, worst(dark)]
  if (ratio < 4.5) s.report.warnings.push(`Text contrast is low (${ratio.toFixed(1)}:1). Try darker brand colours.`)
  return `rgba(${ink.join(',')},${alpha})`
}

function drawNode(s: State, node: Node, parent: Rect) {
  const { ctx } = s
  const brand = s.content.brand
  switch (node.type) {
    case 'background': {
      const fill = node.fill
      if (fill.type === 'solid') ctx.fillStyle = css(fill.color, brand)
      else {
        const a = ((fill.angle - 90) * Math.PI) / 180
        const { w, h } = parent
        const half = (Math.abs(w * Math.cos(a)) + Math.abs(h * Math.sin(a))) / 2
        const cx = parent.x + w / 2
        const cy = parent.y + h / 2
        const g = ctx.createLinearGradient(
          cx - Math.cos(a) * half,
          cy - Math.sin(a) * half,
          cx + Math.cos(a) * half,
          cy + Math.sin(a) * half,
        )
        for (const stop of fill.stops) {
          const base = colorRgb(stop.color, brand)
          g.addColorStop(stop.at, rgbToHex(stop.with ? mix(base, colorRgb(stop.with, brand), stop.mix ?? 0.5) : base))
        }
        ctx.fillStyle = g
      }
      ctx.fillRect(parent.x, parent.y, parent.w, parent.h)
      return
    }
    case 'shape': {
      const r = toRect(node.box, parent)
      const color = css(node.fill, brand)
      ctx.save()
      ctx.globalAlpha = node.opacity
      if (node.shape === 'circle' && node.blur > 0) {
        // A radial gradient gives the same soft glow in every browser; canvas filters do not.
        const cx = r.x + r.w / 2
        const cy = r.y + r.h / 2
        const rad = Math.max(r.w, r.h) / 2
        const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, rad)
        g.addColorStop(0, color)
        g.addColorStop(1, `${color}00`)
        ctx.fillStyle = g
        ctx.fillRect(cx - rad, cy - rad, rad * 2, rad * 2)
      } else if (node.shape === 'line') {
        ctx.strokeStyle = color
        ctx.lineWidth = Math.max(1, r.h)
        ctx.beginPath()
        ctx.moveTo(r.x, r.y)
        ctx.lineTo(r.x + r.w, r.y)
        ctx.stroke()
      } else {
        ctx.fillStyle = color
        ctx.beginPath()
        if (node.shape === 'circle') ctx.ellipse(r.x + r.w / 2, r.y + r.h / 2, r.w / 2, r.h / 2, 0, 0, Math.PI * 2)
        else ctx.roundRect(r.x, r.y, r.w, r.h, node.radius * Math.min(r.w, r.h))
        ctx.fill()
      }
      ctx.restore()
      return
    }
    case 'image':
      return drawImageNode(s, node, parent)
    case 'text':
      return drawText(s, node, parent)
    case 'group': {
      const r = toRect(node.box, parent)
      ctx.save()
      if (node.clip) {
        roundRect(ctx, r, node.radius * Math.min(r.w, r.h))
        ctx.clip()
      }
      for (const child of node.children) drawNode(s, child, r)
      ctx.restore()
      return
    }
    case 'scene3d':
      s.report.errors.push('3D scenes are not part of this build yet.')
  }
}

/**
 * The one path for preview and export. Deterministic: no clock, no randomness.
 * Fonts named FONT_FAMILY must already be loaded in the calling thread.
 */
export async function render(layout: Layout, content: Content, options: RenderOptions): Promise<Rendered> {
  const width = Math.round(options.width * options.scale)
  const height = Math.round(options.height * options.scale)
  const surface = new OffscreenCanvas(width, height)
  const ctx = surface.getContext('2d', { willReadFrequently: true })
  if (!ctx) throw new Error('Canvas 2D is not available.')
  ctx.imageSmoothingQuality = 'high'
  const canvas: Rect = { x: 0, y: 0, w: width, h: height }
  const inset = (options.inset ?? 0) * options.scale
  const traits = layoutTraits(layout)
  const state: State = {
    ctx,
    canvas,
    content,
    textArea: 0,
    report: {
      hasText: false,
      hasDevice: traits.hasDevice,
      hasScene3d: traits.hasScene3d,
      textFraction: 0,
      errors: [],
      warnings: [],
    },
  }
  const root: Rect = { x: inset, y: inset, w: width - inset * 2, h: height - inset * 2 }
  for (const node of layout.nodes) drawNode(state, node, root)
  state.report.hasText = state.textArea > 0
  state.report.textFraction = state.textArea / (width * height)
  return { bitmap: surface.transferToImageBitmap(), report: state.report }
}
