import type { SceneJob } from '@assetkit/core'
import type { Layer, Theme } from '@assetkit/templates'
import { contrast, hexToRgb, mix, type Rgb } from './color'
import { contain, coverSource, type Rect } from './geometry'
import { fitText } from './text'

export const FONT_FAMILY = 'Inter Kit'

export interface LayerBox extends Rect {
  id: string
  type: Layer['type']
  rotation: number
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
}
type Ctx = OffscreenCanvasRenderingContext2D

const INK = '#141416'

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

function rounded(ctx: Ctx, r: Rect, radius: number) {
  ctx.beginPath()
  ctx.roundRect(r.x, r.y, r.w, r.h, Math.max(0, Math.min(radius, r.w / 2, r.h / 2)))
}

function shadowed(ctx: Ctx, theme: Theme, width: number, paint: () => void) {
  if (theme.shadow <= 0) return
  ctx.save()
  ctx.shadowColor = `rgba(0,0,0,${theme.shadow})`
  ctx.shadowBlur = width * 0.06
  ctx.shadowOffsetY = width * 0.025
  paint()
  ctx.restore()
}

/**
 * Draws one scene, `span` frames wide, at any size. Preview and export share it.
 * Deterministic: no clock, no randomness. FONT_FAMILY must be loaded in the calling thread.
 */
export function renderScene(
  job: SceneJob,
  images: SceneImages,
  scale: number,
  options: { placeholders?: boolean } = {},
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

  for (const layer of scene.layers) {
    const edit = job.edits[layer.id]
    if (edit?.hidden) continue
    const s = edit?.scale ?? 1
    const rotation = layer.rotation + (edit?.rotation ?? 0)
    const image = layer.type === 'screen' ? images.screens[layer.id] : layer.type === 'logo' ? images.logo : undefined
    let w = layer.w * fw
    let h =
      layer.h !== undefined
        ? layer.h * fh
        : layer.type === 'screen'
          ? w / (image ? image.width / image.height : W < H ? 0.47 : 1.6)
          : layer.type === 'logo'
            ? w
            : fh * (1 - layer.y)
    let x = inset + layer.x * fw
    let y = inset + layer.y * fh
    // Scale about the centre, then move by the user's offset.
    x += (w * (1 - s)) / 2 + (edit?.dx ?? 0) * W
    y += (h * (1 - s)) / 2 + (edit?.dy ?? 0) * H
    w *= s
    h *= s
    let box: Rect = { x, y, w, h }
    // A screen with a fixed box shows the whole capture inside it, whatever its shape.
    if (layer.type === 'screen' && layer.h !== undefined && image)
      box = contain(image.width, image.height, box, 'center', 'center')

    ctx.save()
    ctx.translate(box.x + box.w / 2, box.y + box.h / 2)
    ctx.rotate((rotation * Math.PI) / 180)
    const local: Rect = { x: -box.w / 2, y: -box.h / 2, w: box.w, h: box.h }

    if (layer.type === 'shape') {
      ctx.globalAlpha = layer.opacity
      ctx.fillStyle = colour(theme, layer.color)
      ctx.beginPath()
      if (layer.shape === 'ellipse') ctx.ellipse(0, 0, local.w / 2, local.h / 2, 0, 0, Math.PI * 2)
      else ctx.roundRect(local.x, local.y, local.w, local.h, layer.radius * Math.min(local.w, local.h))
      ctx.fill()
    } else if (layer.type === 'screen') {
      if (layer.frame !== 'plain') report.hasDevice = true
      const radius = theme.radius * Math.min(local.w, local.h)
      const bezel = layer.frame === 'phone' ? local.w * 0.032 : 0
      const bar = layer.frame === 'window' && image && image.width >= image.height ? local.w * 0.045 : 0
      const body: Rect = {
        x: local.x + bezel,
        y: local.y + bezel + bar,
        w: local.w - bezel * 2,
        h: local.h - bezel * 2 - bar,
      }
      if (layer.shadow)
        shadowed(ctx, theme, local.w, () => {
          ctx.fillStyle = INK
          rounded(ctx, local, radius)
          ctx.fill()
        })
      ctx.save()
      rounded(ctx, local, radius)
      ctx.clip()
      ctx.fillStyle = layer.frame === 'phone' ? INK : '#e9e8ee'
      if (bezel || bar) ctx.fillRect(local.x, local.y, local.w, local.h)
      if (bar) {
        ctx.fillStyle = '#b9b7c2'
        for (let i = 0; i < 3; i++) {
          ctx.beginPath()
          ctx.arc(local.x + bar * (0.6 + i * 0.5), local.y + bar / 2, bar * 0.15, 0, Math.PI * 2)
          ctx.fill()
        }
      }
      rounded(ctx, body, radius - bezel)
      ctx.clip()
      if (image) {
        const src = coverSource(image.width, image.height, body, { x: 0.5, y: 0 })
        ctx.drawImage(image, src.x, src.y, src.w, src.h, body.x, body.y, body.w, body.h)
      } else {
        ctx.fillStyle = '#c9cad0'
        ctx.fillRect(body.x, body.y, body.w, body.h)
        if (options.placeholders) {
          ctx.fillStyle = '#4a4c55'
          ctx.font = `600 ${W * 0.055}px "${FONT_FAMILY}"`
          ctx.textAlign = 'center'
          ctx.fillText('Empty screenshot slot', 0, Math.min(0, body.y + body.h * 0.3))
        }
      }
      ctx.restore()
    } else if (layer.type === 'logo') {
      const radius = layer.radius * Math.min(local.w, local.h)
      if (image) {
        const fitted = contain(image.width, image.height, local, 'center', 'center')
        const cut = new OffscreenCanvas(Math.max(1, Math.round(fitted.w)), Math.max(1, Math.round(fitted.h)))
        const c = cut.getContext('2d')!
        c.imageSmoothingQuality = 'high'
        c.roundRect(0, 0, cut.width, cut.height, radius)
        c.clip()
        c.drawImage(image, 0, 0, cut.width, cut.height)
        const paint = () => ctx.drawImage(cut, fitted.x, fitted.y, fitted.w, fitted.h)
        if (layer.shadow && theme.shadow > 0) shadowed(ctx, theme, local.w, paint)
        else paint()
      } else if (options.placeholders) {
        ctx.fillStyle = '#c9cad0'
        rounded(ctx, local, radius)
        ctx.fill()
      }
    } else {
      drawText(ctx, job, layer, local, { W, H, box, report, placeholder: options.placeholders })
    }
    ctx.restore()
    report.layers.push({ id: layer.id, type: layer.type, rotation, ...box })
  }
  return { canvas, report }
}

function drawText(
  ctx: Ctx,
  job: SceneJob,
  layer: Extract<Layer, { type: 'text' }>,
  local: Rect,
  at: { W: number; H: number; box: Rect; report: SceneReport; placeholder?: boolean },
) {
  const { theme } = job
  const real = job.texts[layer.text]?.trim()
  const words = real || (at.placeholder ? 'Your headline' : '')
  if (!words || (!real && layer.text.startsWith('sub.'))) return
  const value = layer.upper ? words.toLocaleUpperCase('en') : words
  const font = (size: number) => {
    ctx.font = `${layer.weight} ${size}px "${FONT_FAMILY}"`
    ctx.letterSpacing = layer.weight >= 700 ? `${-size * 0.022}px` : '0px'
  }
  const lineHeight = layer.weight >= 700 ? 1.08 : 1.35
  const max = layer.size * at.W * theme.textScale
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
    return
  }
  font(fitted.size)
  const step = fitted.size * lineHeight
  const height = fitted.lines.length * step
  const widest = Math.max(...fitted.lines.map((l) => ctx.measureText(l).width))
  const top =
    local.y + (layer.valign === 'top' ? 0 : layer.valign === 'bottom' ? local.h - height : (local.h - height) / 2)
  const left = layer.align === 'left' ? local.x : layer.align === 'right' ? local.x + local.w - widest : -widest / 2
  const ink = colour(theme, layer.color)
  if (layer.panel) {
    const pad = fitted.size * 0.45
    ctx.fillStyle = colour(theme, layer.panel)
    rounded(ctx, { x: left - pad, y: top - pad, w: widest + pad * 2, h: height + pad * 2 }, fitted.size * 0.25)
    ctx.fill()
  }
  if (real) checkContrast(ctx, at, { x: left, y: top, w: widest, h: height }, hexToRgb(ink))
  ctx.fillStyle = ink
  ctx.globalAlpha = real ? 1 : 0.45
  ctx.textAlign = layer.align
  ctx.textBaseline = 'middle'
  const x = layer.align === 'left' ? local.x : layer.align === 'right' ? local.x + local.w : 0
  fitted.lines.forEach((line, i) => {
    ctx.fillText(line, x, top + step * (i + 0.5))
  })
  if (!real) return
  const centre = at.box.x + at.box.w / 2 + left + widest / 2
  const frame = at.report.text[Math.min(at.report.text.length - 1, Math.max(0, Math.floor(centre / at.W)))]!
  frame.has = true
  frame.fraction += (widest * height) / (at.W * at.H)
}

/** Warns when large text would be hard to read over what is already drawn behind it. */
function checkContrast(ctx: Ctx, at: { report: SceneReport }, area: Rect, ink: Rgb) {
  const m = ctx.getTransform()
  const corners = [
    m.transformPoint({ x: area.x, y: area.y }),
    m.transformPoint({ x: area.x + area.w, y: area.y + area.h }),
  ]
  const x = Math.max(0, Math.floor(Math.min(corners[0]!.x, corners[1]!.x)))
  const y = Math.max(0, Math.floor(Math.min(corners[0]!.y, corners[1]!.y)))
  const w = Math.max(1, Math.min(ctx.canvas.width - x, Math.ceil(Math.abs(corners[1]!.x - corners[0]!.x))))
  const h = Math.max(1, Math.min(ctx.canvas.height - y, Math.ceil(Math.abs(corners[1]!.y - corners[0]!.y))))
  if (x >= ctx.canvas.width || y >= ctx.canvas.height) return
  const { data } = ctx.getImageData(x, y, w, h)
  const stride = Math.max(1, Math.floor(data.length / 4 / 300)) * 4
  let poor = 0
  let total = 0
  for (let i = 0; i < data.length; i += stride) {
    const bg: Rgb = [data[i]!, data[i + 1]!, data[i + 2]!]
    total++
    if (contrast(bg, mix(bg, ink, data[i + 3]! / 255)) < 3) poor++
  }
  if (poor / total > 0.1) at.report.warnings.push('Some text is hard to read against what is behind it.')
}
