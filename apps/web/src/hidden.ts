/** The page nobody sees. It draws and exports for the command line with the same code as the editor. */
import '@fontsource-variable/inter'
import {
  type Faults,
  type Fitted,
  type Looked,
  type Plan,
  type PlannedFilm,
  type PlannedScene,
  type Progress,
  softIn,
  wholeTime,
} from '@storelit/core'
import { encodePng } from '@storelit/export'
import { FORMATS, type FormatId, PICTURES } from '@storelit/films'
import type { Product } from '@storelit/schema'
import { api, call } from './api'
import { type Box, cutOut } from './cut'
import { brandColours, inspect } from './ingest'
import { svgRemark } from './svg'
import { exportFilm, exportStill, timeOf, tryPicture } from './ui/exportFilm'
import { exportKit } from './ui/exportKit'
import { renderer, supply } from './worker/client'
import { canStage, canTrace, filmWorker, supplyFilm } from './worker/film'

export interface SheetRow {
  label: string
  /** Height of its pictures. */
  height: number
  scenes?: PlannedScene[]
  film?: { planned: PlannedFilm; format: FormatId; times: number[] }
  /** Realistic mockups, in the light they are exported with. */
  scenes3d?: { planned: PlannedFilm; format: FormatId; note: string }[]
  /** Paths of light for each pixel of those. */
  samples?: number
}
export type Task =
  | { do: 'able' }
  | { do: 'inspect'; file: string; name: string; mime: string; logo: boolean }
  | { do: 'cut'; file: string; mime: string; box: Box; round?: number }
  | { do: 'kit'; product: Product; folder: string; kit: string; plan: Plan }
  | { do: 'film'; product: Product; folder: string; planned: PlannedFilm; still?: { format: FormatId; frame: number } }
  | {
      do: 'trial'
      product: Product
      planned: PlannedFilm
      name: string
      format: FormatId
      time: number
      most: number
    }
  /** What is wrong with a realistic mockup, and how far each device can go. */
  | { do: 'look'; product: Product; planned: PlannedFilm; formats: FormatId[] }
  /** A film as it is drawn, with what goes less far than someone asked for. */
  | { do: 'fit'; product: Product; planned: PlannedFilm }
  | { do: 'faults'; product: Product; planned: PlannedFilm; formats: FormatId[] }
  | { do: 'sheet'; product: Product; name: string; rows: SheetRow[]; most: number }

const post = (path: string, body: unknown) => call(`agent/${path}`, { method: 'POST', body: JSON.stringify(body) })
let told = 0
const step = (progress: Progress) => {
  // Often enough to see that it moves.
  if (performance.now() - told < 500) return
  told = performance.now()
  void post('step', progress).catch(() => {})
}

async function able() {
  const codec = { codec: 'avc1.640028', width: 1920, height: 1080, bitrate: 1e7 }
  return {
    webgl: canStage(),
    trace: await canTrace(),
    h264: 'VideoEncoder' in self && !!(await VideoEncoder.isConfigSupported(codec)).supported,
  }
}

const GAP = 16
const TITLE = 30
/** Longest side of a picture that an agent sees as it is. Larger ones are made smaller on the way to it. */
const VIEW = 1568
/** Size and JPEG quality, from the best to the lightest. Words stay readable longest when quality goes first. */
const LIGHTER = [
  [1, 0.9],
  [1, 0.8],
  [1, 0.65],
  [0.85, 0.6],
  [0.7, 0.55],
  [0.55, 0.5],
  [0.4, 0.45],
  [0.25, 0.4],
] as const
async function inBase64(file: Blob) {
  const url = await new Promise<string>((done, fail) => {
    const reader = new FileReader()
    reader.onload = () => done(reader.result as string)
    reader.onerror = () => fail(reader.error)
    reader.readAsDataURL(file)
  })
  return url.slice(url.indexOf(',') + 1)
}
/**
 * A sheet as pictures an agent can look at, cut between rows, each as JPEG in base64, together at most `most` characters
 * long. They are only looked at: files are always written by our own PNG writer.
 */
async function viewsOf(sheet: OffscreenCanvas, rows: { y: number; height: number }[], most: number): Promise<string[]> {
  const scale = Math.min(1, VIEW / sheet.width)
  const parts: { y: number; height: number }[] = []
  for (const { y, height } of rows) {
    const last = parts.at(-1)
    if (last && (y + height - last.y) * scale <= VIEW) last.height = y + height - last.y
    else parts.push({ y, height })
  }
  let files: Blob[] = []
  for (const [size, quality] of LIGHTER) {
    files = await Promise.all(
      parts.map(({ y, height }) => {
        const view = new OffscreenCanvas(
          Math.round(sheet.width * scale * size),
          Math.max(1, Math.round(height * scale * size)),
        )
        const ctx = view.getContext('2d', { alpha: false })!
        ctx.imageSmoothingQuality = 'high'
        ctx.drawImage(sheet, 0, y, sheet.width, height, 0, 0, view.width, view.height)
        return view.convertToBlob({ type: 'image/jpeg', quality })
      }),
    )
    if (files.reduce((n, f) => n + Math.ceil(f.size / 3) * 4, 0) <= most) break
  }
  return Promise.all(files.map(inBase64))
}

/** Pictures in rows, each with its name above, to look at before exporting. */
async function sheet(product: Product, name: string, rows: SheetRow[], most: number) {
  await document.fonts.load('600 15px "Inter Variable"')
  const drawn: { label: string; height: number; cells: { image: ImageBitmap; w: number; note: string }[] }[] = []
  for (const row of rows) {
    const cells: { image: ImageBitmap; w: number; note: string }[] = []
    for (const { job, frames } of row.scenes ?? []) {
      await supply(product, [job])
      const w = Math.round((row.height * job.frame.width) / job.frame.height)
      const { frames: images } = await renderer.preview(job, w)
      images.forEach((image, i) => {
        const f = frames[i]!
        cells.push({ image, w, note: !f.enabled ? 'off' : (f.missing ?? f.unfinished ?? '') })
      })
    }
    if (row.film) {
      const { planned, format, times } = row.film
      const w = Math.round((row.height * FORMATS[format].width) / FORMATS[format].height)
      await supplyFilm(product, planned)
      for (const t of times)
        cells.push({ image: await filmWorker().card(planned.job, t, w, row.height), w, note: `${t.toFixed(1)} s` })
    }
    for (const { planned, format, note } of row.scenes3d ?? []) {
      await supplyFilm(product, planned)
      const light = (await canTrace()) ? 'traced' : 'quick'
      const w = Math.round((row.height * PICTURES[format].width) / PICTURES[format].height)
      cells.push({ image: await filmWorker().picture(planned.job, w, row.height, light, row.samples ?? 32), w, note })
    }
    drawn.push({ label: row.label, height: row.height, cells })
  }
  const widthOf = (cells: { w: number }[]) => cells.reduce((n, c) => n + c.w + GAP, GAP)
  const canvas = new OffscreenCanvas(
    Math.max(600, ...drawn.map((r) => widthOf(r.cells))),
    drawn.reduce((n, r) => n + TITLE + r.height + GAP, GAP),
  )
  const ctx = canvas.getContext('2d', { alpha: false, willReadFrequently: true })!
  ctx.fillStyle = '#6f7177'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.font = '600 15px "Inter Variable"'
  let y = GAP
  const placed: { y: number; height: number }[] = []
  for (const { label, height, cells } of drawn) {
    placed.push({ y, height: TITLE + height + GAP })
    ctx.fillStyle = '#ffffff'
    ctx.fillText(label, GAP, y + 16)
    y += TITLE
    let x = GAP
    for (const { image, w, note } of cells) {
      ctx.drawImage(image, x, y, w, height)
      image.close()
      if (note) {
        ctx.fillStyle = '#000000c0'
        ctx.fillRect(x, y + height - 24, Math.min(w, ctx.measureText(note).width + 12), 24)
        ctx.fillStyle = '#ffffff'
        ctx.fillText(note, x + 6, y + height - 7, w - 12)
      }
      x += w + GAP
    }
    y += height + GAP
  }
  const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height)
  const png = encodePng(data, canvas.width, canvas.height, false)
  await api.writeExport(product.id, 'previews', name, new Blob([png as BlobPart], { type: 'image/png' }))
  return { views: most ? await viewsOf(canvas, placed, most) : [] }
}

/** One picture of a film or mockup exactly as an export will have it, and how many seconds all of that will take. */
async function trial({ product, planned, name, format, time, most }: Extract<Task, { do: 'trial' }>) {
  const { file, seconds, light } = (await tryPicture(product, planned, format, time))!
  await api.writeExport(product.id, 'previews', name, file)
  const rate = await timeOf(product, planned)
  const whole = rate && wholeTime(planned, rate)
  if (!most) return { seconds, whole, light, views: [] }
  const image = await createImageBitmap(file)
  const canvas = new OffscreenCanvas(image.width, image.height)
  canvas.getContext('2d', { alpha: false })!.drawImage(image, 0, 0)
  image.close()
  return { seconds, whole, light, views: await viewsOf(canvas, [{ y: 0, height: canvas.height }], most) }
}

async function work(task: Task): Promise<unknown> {
  if (task.do === 'able') return able()
  if (task.do === 'inspect') {
    const file = new Blob([await (await call(`agent/file/${task.file}`)).blob()], { type: task.mime })
    const found = await inspect(file, task.name)
    const logo = task.logo || found.kind === 'logo'
    const remark = await svgRemark(file)
    return {
      ...found,
      remark,
      ...(logo && task.mime.startsWith('image/') ? { colours: await brandColours(file) } : {}),
    }
  }
  if (task.do === 'cut') {
    const file = new Blob([await (await call(`agent/file/${task.file}`)).blob()], { type: task.mime })
    const { png, ...found } = await cutOut(file, task.box, task.round)
    return { ...found, png: await inBase64(new Blob([png as BlobPart])) }
  }
  if (task.do === 'kit') return exportKit(task.product, task.kit, task.plan, task.folder)
  if (task.do === 'sheet') return sheet(task.product, task.name, task.rows, task.most)
  if (task.do === 'faults' || task.do === 'look' || task.do === 'fit') {
    await supplyFilm(task.product, task.planned)
    if (task.do === 'fit') return filmWorker().fit(task.planned.job) satisfies Promise<Fitted>
    if (task.do === 'look') return filmWorker().look(task.planned.job, task.formats) satisfies Promise<Looked>
    const { job, files } = task.planned
    const { seen, problems } = await filmWorker().faults(job, task.formats)
    const soft = softIn(task.planned, await filmWorker().large(job, files))
    return { seen, problems: [...problems, ...soft.map((i) => i.message)] } satisfies Faults
  }
  if (task.do === 'trial') return trial(task)
  const { product, planned, folder, still } = task
  if (still) return exportStill(product, planned, still.format, still.frame, folder)
  return exportFilm(product, planned, folder, { step })
}

for (;;) {
  const task = (await (await call('agent/next')).json()) as Task
  try {
    await post('done', { result: (await work(task)) ?? null })
  } catch (e) {
    await post('done', { error: e instanceof Error ? e.message : String(e) })
  }
}
