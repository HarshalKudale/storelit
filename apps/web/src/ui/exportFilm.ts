import type { PlannedFilm } from '@assetkit/core'
import { type FormatId, FPS } from '@assetkit/films'
import type { Light } from '@assetkit/render/film'
import type { Product } from '@assetkit/schema'
import { proxy } from 'comlink'
import { api } from '../api'
import { useStore } from '../store'
import { canTrace, filmWorker, supplyFilm } from '../worker/film'
import type { Exported } from './exportKit'

/** The light a film is exported with here. */
export const lightOf = async (product: Product, { job }: PlannedFilm): Promise<Light> =>
  product.cinematics.quality === 'traced' && job.film.stage.look !== 'flat' && (await canTrace()) ? 'traced' : 'quick'

/** Writes every chosen format beside the films exported before. `step` hears the part done, 0 to 1, and stops it by returning false. */
export async function exportFilm(
  product: Product,
  planned: PlannedFilm,
  step: (part: number) => boolean,
): Promise<Exported | null> {
  const result: Exported = {
    folder: `${useStore.getState().folder}/exports/cinematics`,
    files: [],
    issues: planned.issues.map((i) => ({ ...i, where: planned.job.film.name })),
  }
  if (planned.missing) {
    result.issues.push({
      level: 'warning',
      rule: 'missing',
      message: `Not exported: ${planned.missing}.`,
      where: planned.job.film.name,
    })
    return result
  }
  await supplyFilm(product, planned)
  const { files, job } = planned
  const light = await lightOf(product, planned)
  for (const [i, { format, name }] of files.entries()) {
    const bytes = await filmWorker().make(
      job,
      format,
      { light, times: product.cinematics.resolution === '4k' ? 2 : 1, fps: product.cinematics.fps },
      proxy(async (part: number) => step((i + part) / files.length)),
    )
    // Stopped: what was written before stays, and is named.
    if (!bytes) return result.files.length ? result : null
    await api.writeExport(product.id, 'cinematics', name, new Blob([bytes], { type: 'video/mp4' }))
    result.files.push(name)
  }
  return result
}

/** The moment on show as a picture, for a page or a post. Each moment has its own file. */
export async function exportStill(
  product: Product,
  planned: PlannedFilm,
  format: FormatId,
  frame: number,
): Promise<Exported> {
  await supplyFilm(product, planned)
  const { film } = planned.job
  const name = `${film.id}-${format}-${String(frame).padStart(3, '0')}.png`
  const bytes = await filmWorker().still(planned.job, format, frame / FPS, await lightOf(product, planned))
  await api.writeExport(product.id, 'cinematics', name, new Blob([bytes], { type: 'image/png' }))
  return {
    folder: `${useStore.getState().folder}/exports/cinematics`,
    files: [name],
    issues: planned.issues.map((i) => ({ ...i, where: film.name })),
  }
}
