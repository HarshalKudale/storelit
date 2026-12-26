import { follow, type PlannedFilm, type Progress, probeOf, type Rate, rateOf, softIn, stemOf } from '@storelit/core'
import { type FormatId, FPS } from '@storelit/films'
import type { Light } from '@storelit/render/film'
import type { Product } from '@storelit/schema'
import { proxy } from 'comlink'
import { api } from '../api'
import { canTrace, type Studio, shown } from '../worker/film'
import type { Exported } from './exportKit'

/** The light it is exported with here. */
export const lightOf = async ({ quality }: PlannedFilm): Promise<Light> =>
  quality.light === 'traced' && (await canTrace()) ? 'traced' : 'quick'

/** What whoever waits for an export wants to know of it, and how they end it. */
export interface Waiting {
  step?(progress: Progress): void
  /** Sees a frame of a film now and then, this wide. Closes it after use. */
  see?: { width: number; frame(bitmap: ImageBitmap): void }
  signal?: AbortSignal
}

/** Writes a film or a realistic mockup in every chosen size, beside those exported before. Null when it was stopped before the first was done. */
export async function exportFilm(
  product: Product,
  planned: PlannedFilm,
  folder: string,
  { step, see, signal }: Waiting = {},
  { draw, supply }: Studio = shown(),
): Promise<Exported | null> {
  const { job, files, kind, quality } = planned
  const where = job.film.name
  const result: Exported = {
    folder: `${folder}/exports/${planned.folder}`,
    files: [],
    issues: planned.issues.map((i) => ({ ...i, where })),
  }
  if (planned.missing) {
    result.issues.push({ level: 'warning', rule: 'missing', message: `Not exported: ${planned.missing}.`, where })
    return result
  }
  await supply(product, planned)
  result.issues.push(...softIn(planned, await draw.large(job, files)).map((i) => ({ ...i, where })))
  const light = await lightOf(planned)
  const { samples, fps } = quality
  const at = follow(planned)
  const began = performance.now()
  const halt = () => void draw.halt()
  let file = 0
  signal?.addEventListener('abort', halt)
  try {
    for (const [i, { format, name, width, height }] of files.entries()) {
      file = i
      // The last word about a file may come after the first about the next.
      const tell = (done: number) => file === i && step?.(at(i, done, (performance.now() - began) / 1000))
      if (!signal?.aborted) tell(0)
      const bytes = signal?.aborted
        ? null
        : kind === 'mockup'
          ? await draw.finished(job, { width, height, light, samples }, proxy(tell))
          : await draw.make(
              job,
              format,
              { width, light, samples, fps, shown: see?.width },
              proxy((done: number, frame?: ImageBitmap) => {
                if (frame) see?.frame(frame)
                tell(done)
              }),
            )
      // Stopped: what was written before stays, and is named.
      if (!bytes) return result.files.length ? result : null
      if (kind === 'mockup') tell(1)
      const type = kind === 'mockup' ? 'image/png' : 'video/mp4'
      await api.writeExport(product.id, planned.folder, name, new Blob([bytes], { type }))
      result.files.push(name)
    }
    return result
  } finally {
    signal?.removeEventListener('abort', halt)
  }
}

/**
 * One picture exactly as an export will have it, and the seconds it took. Null when it was stopped: `halt` ends what is
 * being drawn, and `isOver` says so to what has not begun yet.
 */
export async function tryPicture(
  product: Product,
  planned: PlannedFilm,
  format: FormatId,
  time: number,
  isOver: () => boolean = () => false,
): Promise<{ file: Blob; seconds: number; light: Light } | null> {
  const { draw, supply } = shown()
  await supply(product, planned)
  const { width, height } = planned.files.find((f) => f.format === format) ?? planned.files[0]!
  const light = await lightOf(planned)
  if (isOver()) return null
  const made = await draw.trial(planned.job, time, { width, height, light, samples: planned.quality.samples })
  return made && { file: new Blob([made.bytes], { type: 'image/png' }), seconds: made.seconds, light }
}

/** Seconds that are spent on each pass of finding out how long an export takes. */
const TIMING = 3
/** What pictures of an export take here, by timing a few of them. Undefined when it was stopped, as `tryPicture` is. */
export async function timeOf(
  product: Product,
  planned: PlannedFilm,
  { draw, supply }: Studio = shown(),
  isOver: () => boolean = () => false,
): Promise<Rate | undefined> {
  const light = await lightOf(planned)
  const as = light === planned.quality.light ? planned : { ...planned, quality: { ...planned.quality, light } }
  const probe = probeOf(as)
  if (!probe || planned.missing) return undefined
  await supply(product, planned)
  if (isOver()) return undefined
  const took = await draw.timing(planned.job, probe, { light, fps: planned.quality.fps }, TIMING)
  return took ? rateOf(as, probe, took) : undefined
}

/** The moment on show as a picture, for a page or a post. Each moment has its own file. */
export async function exportStill(
  product: Product,
  planned: PlannedFilm,
  format: FormatId,
  frame: number,
  folder: string,
): Promise<Exported> {
  const { draw, supply } = shown()
  await supply(product, planned)
  const { film } = planned.job
  const name = `${stemOf(film)}-${format}-${String(frame).padStart(3, '0')}.png`
  const { samples } = planned.quality
  const bytes = await draw.still(planned.job, format, frame / FPS, { light: await lightOf(planned), samples })
  await api.writeExport(product.id, planned.folder, name, new Blob([bytes], { type: 'image/png' }))
  return {
    folder: `${folder}/exports/${planned.folder}`,
    files: [name],
    issues: planned.issues.map((i) => ({ ...i, where: film.name })),
  }
}
