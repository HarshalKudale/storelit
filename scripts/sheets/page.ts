// Draws every frame of one template with the same plan() and renderScene() as the app.

import { fontReady } from '../../apps/web/src/worker/fonts.ts'
import { emptyDocument, plan } from '../../packages/core/src/index.ts'
import { encodePng } from '../../packages/export/src/png.ts'
import { kitById, validateFile } from '../../packages/kits/src/index.ts'
import { renderScene, sceneryLoader } from '../../packages/render/src/index.ts'
import { loadModels } from '../../packages/render/src/models.ts'
import { solidDrawer } from '../../packages/render/src/solid.ts'
import type { KitDocument, Product } from '../../packages/schema/src/index.ts'
import { fontId, templates } from '../../packages/templates/src/index.ts'

const solid = solidDrawer()
await loadModels(async (id) => (await fetch(`/packages/render/models/${id}.glb`)).arrayBuffer())
const scenery = sceneryLoader(async (file) => (await fetch(`/packages/render/sets/${file}`)).blob())
const images = new Map<string, Promise<ImageBitmap>>()
async function make(url: string) {
  const [scheme, colour, w, h] = url.split(':')
  if (scheme === 'fit') {
    // Another shape of phone or window: the same page, cut short or carried on in its last row's colours.
    const from = await createImageBitmap(await (await fetch(colour!)).blob())
    const canvas = new OffscreenCanvas(Number(w), Number(h))
    const ctx = canvas.getContext('2d')!
    const height = (from.height * canvas.width) / from.width
    ctx.drawImage(from, 0, from.height - 1, from.width, 1, 0, 0, canvas.width, canvas.height)
    ctx.drawImage(from, 0, 0, canvas.width, height)
    return createImageBitmap(canvas)
  }
  if (scheme !== 'flat') return createImageBitmap(await (await fetch(url)).blob())
  const canvas = new OffscreenCanvas(Number(w), Number(h))
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = colour!
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  return canvas.transferToImageBitmap()
}
const load = (url: string) => {
  const found = images.get(url) ?? make(url)
  images.set(url, found)
  return found
}

export interface SheetInput {
  kit: string
  template: string
  product: Product
  texts: Record<string, string>
  /** Theme values that replace the template's. */
  colours: Record<string, string>
  /** Asset hash to address. */
  urls: Record<string, string>
  /** Width of a portrait frame; landscape frames are twice as wide. */
  size: number
  /** Artifact ids to draw; all when empty. */
  only: string[]
  /** Also writes every picture as a PNG at full size and holds it to the store's limit. */
  bytes?: boolean
  /** Device frames switched off. */
  bare?: boolean
}

async function draw(input: SheetInput) {
  const kit = kitById(input.kit)!
  const template = templates.find((t) => t.kit === input.kit && t.id === input.template)!
  const doc: KitDocument = {
    ...emptyDocument(template.id),
    texts: input.texts,
    devices: !input.bare,
    theme: { [template.id]: input.colours },
  }
  const sheet = document.getElementById('sheet')!
  sheet.replaceChildren()
  const problems: string[] = []
  const sizes: Record<string, number> = {}
  for (const { artifact, scenes } of plan(input.product, kit, template, doc).artifacts) {
    if (input.only.length && !input.only.includes(artifact.id)) continue
    const row = document.createElement('div')
    row.className = 'row'
    sheet.append(row)
    for (const { job, frames } of scenes) {
      const screens: Record<string, ImageBitmap> = {}
      for (const [layer, hash] of Object.entries(job.screens)) screens[layer] = await load(input.urls[hash]!)
      const logo = job.logo ? await load(input.urls[job.logo]!) : undefined
      await fontReady(fontId(job.theme.font))
      const wide = job.frame.width > job.frame.height
      const width = artifact.role === 'icon' ? Math.min(128, job.frame.width) : wide ? input.size * 2 : input.size
      const art: Record<string, ImageBitmap> = {}
      for (const [layer, hash] of Object.entries(job.art ?? {})) art[layer] = await load(input.urls[hash]!)
      const { canvas, report } = renderScene(job, { screens, logo, art, scenery: await scenery(job, 1) }, 1, { solid })
      const note = (m: string) => problems.push(`${job.key}: ${m}`)
      for (const e of report.errors) note(`error: ${e}`)
      for (const w of report.warnings) note(`warning: ${w}`)
      let bytes = 0
      if (input.bytes && job.scene.span === 1) {
        const { width: w, height: h } = canvas
        const { data } = canvas.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, w, h)
        bytes = (await encodePng(data, w, h, artifact.alpha)).length
        if (artifact.maxBytes) sizes[artifact.id] = Math.max(sizes[artifact.id] ?? 0, bytes / artifact.maxBytes)
      }
      for (const f of frames) {
        if (!f.file) note(`not exported: ${f.missing ?? 'over the limit'}`)
        const text = report.text[f.index]!
        for (const i of validateFile(artifact, {
          isPng: true,
          ...artifact.size,
          alpha: artifact.alpha,
          bytes,
          padding: artifact.iconPadding,
          hasText: text.has,
          hasDevice: report.hasDevice,
          textFraction: text.fraction,
        }))
          if (i.level !== 'reminder') note(`${i.level}: ${i.message}`)
        const c = document.createElement('canvas')
        const ratio = 2
        c.width = width * ratio
        c.height = Math.round((c.width * job.frame.height) / job.frame.width)
        c.style.width = `${width}px`
        const ctx = c.getContext('2d')!
        ctx.imageSmoothingQuality = 'high'
        ctx.drawImage(canvas, f.index * job.frame.width, 0, job.frame.width, job.frame.height, 0, 0, c.width, c.height)
        row.append(c)
      }
    }
  }
  for (const [id, part] of Object.entries(sizes))
    problems.push(`${id}: at most ${Math.round(part * 100)}% of the size allowed`)
  return problems
}

/** A capture whose red and green say how far across and down each point is. Blue marks what belongs to it. */
function ruler(width: number, height: number, blue: number) {
  const canvas = new OffscreenCanvas(width, height)
  const ctx = canvas.getContext('2d')!
  const data = ctx.createImageData(width, height)
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++)
      data.data.set([(x / (width - 1)) * 255, (y / (height - 1)) * 255, blue, 255], (y * width + x) * 4)
  ctx.putImageData(data, 0, 0)
  return canvas.transferToImageBitmap()
}
const rulers = new Map<string, ImageBitmap>()
const rulerFor = (w: number, h: number, blue: number) => {
  // Smaller, but in the capture's own shape.
  const by = Math.min(1, 1280 / Math.max(w, h))
  const [width, height] = [Math.round(w * by), Math.round(h * by)]
  const key = `${width}/${height}/${blue}`
  const found = rulers.get(key) ?? ruler(width, height, blue)
  rulers.set(key, found)
  return found
}

/** How far the screenshots of each picture move when device frames are switched off, in pixels of the file. */
async function still(input: SheetInput) {
  const kit = kitById(input.kit)!
  const template = templates.find((t) => t.kit === input.kit && t.id === input.template)!
  const moved: { key: string; points: number; mean: number; lost: number }[] = []
  // Shadows of what lies in front differ on purpose, and would be read as a place.
  const doc: KitDocument = {
    ...emptyDocument(template.id),
    texts: input.texts,
    theme: { [template.id]: { ...input.colours, shadow: 0 } },
  }
  const scale = 0.35
  for (const { artifact, scenes } of plan(input.product, kit, template, doc).artifacts) {
    if (input.only.length && !input.only.includes(artifact.id)) continue
    for (const { job } of scenes) {
      const framed = job.scene.layers.filter(
        (l) => l.type === 'screen' && l.frame !== 'plain' && job.screens[l.id] && !job.hidden.includes(l.id),
      )
      if (!framed.length) continue
      await fontReady(fontId(job.theme.font))
      const logo = job.logo ? await load(input.urls[job.logo]!) : undefined
      const pixels = (blue: number, bare: boolean) => {
        const screens = Object.fromEntries(
          Object.entries(job.screens).map(([layer, hash]) => {
            const asset = input.product.assets.find((a) => a.hash === hash)!
            return [layer, rulerFor(asset.width, asset.height, blue)]
          }),
        )
        const { canvas } = renderScene({ ...job, bare }, { screens, logo }, scale, { solid })
        const ctx = canvas.getContext('2d', { willReadFrequently: true })!
        return { width: canvas.width, data: ctx.getImageData(0, 0, canvas.width, canvas.height).data }
      }
      const [on, onBlue, off, offBlue] = [pixels(0, false), pixels(255, false), pixels(0, true), pixels(255, true)]
      const ours = (a: Uint8ClampedArray, b: Uint8ClampedArray, i: number) => b[i + 2]! - a[i + 2]! > 252
      let points = 0
      let across = 0
      let down = 0
      let lost = 0
      const row = on.width * 4
      const seen = (i: number) => i >= 0 && i < on.data.length && ours(on.data, onBlue.data, i)
      for (let i = 0; i < on.data.length; i += 4) {
        if (!ours(on.data, onBlue.data, i)) continue
        // Beside a capture of another shape, and beside a Mac's camera, its outermost line goes on, a little blurred. That is no part of it.
        if ([on.data[i]!, on.data[i + 1]!].some((v) => v < 4 || v > 251)) continue
        points++
        const dx = off.data[i]! - on.data[i]!
        const dy = off.data[i + 1]! - on.data[i + 1]!
        // Something else is there now: what is behind it, or another screenshot seen past a rounder corner.
        // Up to three steps of colour are rounding, in the ruler and in smoothing the picture.
        if (!ours(off.data, offBlue.data, i) || Math.max(Math.abs(dx), Math.abs(dy)) > 3) {
          // At its edge a point is mixed with what is behind. Further in, the screenshot has lost something.
          if ([i - 8, i + 8, i - row * 2, i + row * 2].every(seen)) lost++
          continue
        }
        across += dx
        down += dy
      }
      // One step of colour is 1/255 of the capture. No screenshot is drawn larger than the longer side of its picture.
      const size = Math.max(job.frame.width, job.frame.height) / 255
      const mean = points ? (Math.max(Math.abs(across), Math.abs(down)) / points) * size : Number.NaN
      moved.push({ key: job.key, points, mean, lost: points ? lost / points : 1 })
    }
  }
  return moved
}

Object.assign(window, { draw, still, list: templates.map((t) => ({ kit: t.kit, id: t.id })) })
