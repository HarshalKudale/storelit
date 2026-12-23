import type { PlannedFilm } from '@storelit/core'
import type { Product } from '@storelit/schema'
import { wrap } from 'comlink'
import { api } from '../api'
import type { FilmApi } from './film.worker'

/** Apart from the kits' worker, so that writing a film never holds up anything else. Started when first needed. */
let started: ReturnType<typeof wrap<FilmApi>> | undefined
export const filmWorker = () =>
  (started ??= wrap<FilmApi>(new Worker(new URL('./film.worker.ts', import.meta.url), { type: 'module' })))

let stage: boolean | undefined
/** Whether scenes and films can be drawn here at all. */
export const canStage = () => (stage ??= !!new OffscreenCanvas(1, 1).getContext('webgl2'))

let able: Promise<boolean> | undefined
/** Whether light can be traced here. Asked once. */
export const canTrace = () => (able ??= filmWorker().canTrace())

const sent = new Map<string, Promise<void>>()
const leaving = new Map<string, Promise<void>>()
/** Makes sure the worker holds everything that plays in a film. */
export async function supplyFilm(product: Product, { media, logo }: PlannedFilm) {
  // Recordings take a lot of memory, so those of another product or taken out of this one go.
  const kept = new Set(product.assets.map((a) => a.hash))
  for (const [hash, there] of sent)
    if (!kept.has(hash)) {
      sent.delete(hash)
      leaving.set(
        hash,
        there.then(() => filmWorker().drop(hash)).catch(() => {}),
      )
    }
  await Promise.all(
    [...Object.values(media), logo].map((asset) => {
      if (!asset) return undefined
      const known = sent.get(asset.hash)
      if (known) return known
      const done = (leaving.get(asset.hash) ?? Promise.resolve())
        .then(() => api.asset(product.id, asset))
        .then((blob) => filmWorker().add(asset.hash, blob))
        .catch((e) => {
          sent.delete(asset.hash)
          throw new Error(`${asset.name}: ${e instanceof Error ? e.message : e}`)
        })
      sent.set(asset.hash, done)
      return done
    }),
  )
}
