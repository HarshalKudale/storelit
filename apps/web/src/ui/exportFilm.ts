import { follow, type PlannedFilm, type Progress } from '@storelit/core'
import { type FormatId, FPS } from '@storelit/films'
import { MOCKUPS } from '@storelit/kits'
import type { Light } from '@storelit/render/film'
import type { Product } from '@storelit/schema'
import { proxy } from 'comlink'
import { api } from '../api'
import { canTrace, filmWorker, supplyFilm } from '../worker/film'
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
): Promise<Exported | null> {
  const { job, files, kind, quality } = planned
  const kit = kind === 'mockup' ? MOCKUPS.id : 'cinematics'
  const where = job.film.name
  const result: Exported = {
    folder: `${folder}/exports/${kit}`,
    files: [],
    issues: planned.issues.map((i) => ({ ...i, where })),
  }
  if (planned.missing) {
    result.issues.push({ level: 'warning', rule: 'missing', message: `Not exported: ${planned.missing}.`, where })
    return result
  }
  await supplyFilm(product, planned)
  const light = await lightOf(planned)
  const { samples, fps } = quality
  const at = follow(planned)
  const began = performance.now()
  const halt = () => void filmWorker().halt()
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
          ? await filmWorker().finished(job, { width, height, light, samples }, proxy(tell))
          : await filmWorker().make(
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
      await api.writeExport(product.id, kit, name, new Blob([bytes], { type }))
      result.files.push(name)
    }
    return result
  } finally {
    signal?.removeEventListener('abort', halt)
  }
}

/** One picture exactly as an export will have it, and the seconds it took. Null when it was stopped. */
export async function tryPicture(
  product: Product,
  planned: PlannedFilm,
  format: FormatId,
  time: number,
): Promise<{ file: Blob; seconds: number; light: Light } | null> {
  await supplyFilm(product, planned)
  const { width, height } = planned.files.find((f) => f.format === format) ?? planned.files[0]!
  const light = await lightOf(planned)
  const made = await filmWorker().trial(planned.job, time, { width, height, light, samples: planned.quality.samples })
  return made && { file: new Blob([made.bytes], { type: 'image/png' }), seconds: made.seconds, light }
}

/** The moment on show as a picture, for a page or a post. Each moment has its own file. */
export async function exportStill(
  product: Product,
  planned: PlannedFilm,
  format: FormatId,
  frame: number,
  folder: string,
): Promise<Exported> {
  await supplyFilm(product, planned)
  const { film } = planned.job
  const name = `${film.id}-${format}-${String(frame).padStart(3, '0')}.png`
  const { samples } = planned.quality
  const bytes = await filmWorker().still(planned.job, format, frame / FPS, { light: await lightOf(planned), samples })
  await api.writeExport(product.id, 'cinematics', name, new Blob([bytes], { type: 'image/png' }))
  return {
    folder: `${folder}/exports/cinematics`,
    files: [name],
    issues: planned.issues.map((i) => ({ ...i, where: film.name })),
  }
}
