// Draws every frame of one template with the same plan() and renderScene() as the app.

import { fontReady } from '../../apps/web/src/worker/fonts.ts'
import { emptyDocument, plan } from '../../packages/core/src/index.ts'
import { encodePng } from '../../packages/export/src/png.ts'
import { kitById, validateFile } from '../../packages/kits/src/index.ts'
import { renderScene } from '../../packages/render/src/index.ts'
import { solidDrawer } from '../../packages/render/src/solid.ts'
import type { KitDocument, Product } from '../../packages/schema/src/index.ts'
import { fontId, templates } from '../../packages/templates/src/index.ts'

const solid = solidDrawer()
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
}

async function draw(input: SheetInput) {
  const kit = kitById(input.kit)!
  const template = templates.find((t) => t.kit === input.kit && t.id === input.template)!
  const doc: KitDocument = {
    ...emptyDocument(template.id),
    texts: input.texts,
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
      const { canvas, report } = renderScene(job, { screens, logo }, 1, { solid })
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

Object.assign(window, { draw, list: templates.map((t) => ({ kit: t.kit, id: t.id })) })
