import type { PlannedFilm } from '@storelit/core'
import type { Product } from '@storelit/schema'
import { type Remote, wrap } from 'comlink'
import { api } from '../api'
import type { FilmApi } from './film.worker'

/** Something that draws films by itself, with the files that it was given for that. */
export interface Studio {
  draw: Remote<FilmApi>
  /** Makes sure it holds everything that plays in a film. */
  supply(product: Product, planned: PlannedFilm): Promise<void>
}

/** `keeps` says which files stay. Recordings take a lot of memory, so the others go when something new is asked for. */
function studio(keeps: (product: Product, planned: PlannedFilm) => Iterable<string>): Studio & { close(): void } {
  const worker = new Worker(new URL('./film.worker.ts', import.meta.url), { type: 'module' })
  const draw = wrap<FilmApi>(worker)
  const sent = new Map<string, Promise<void>>()
  const leaving = new Map<string, Promise<void>>()
  return {
    draw,
    async supply(product, planned) {
      const kept = new Set(keeps(product, planned))
      for (const [hash, there] of sent)
        if (!kept.has(hash)) {
          sent.delete(hash)
          leaving.set(
            hash,
            there.then(() => draw.drop(hash)).catch(() => {}),
          )
        }
      await Promise.all(
        [...Object.values(planned.media), planned.logo].map((asset) => {
          if (!asset) return undefined
          const known = sent.get(asset.hash)
          if (known) return known
          const done = (leaving.get(asset.hash) ?? Promise.resolve())
            .then(() => api.asset(product.id, asset))
            .then((blob) => draw.add(asset.hash, blob))
            .catch((e) => {
              sent.delete(asset.hash)
              throw new Error(`${asset.name}: ${e instanceof Error ? e.message : e}`)
            })
          sent.set(asset.hash, done)
          return done
        }),
      )
    },
    close: () => worker.terminate(),
  }
}

/** Apart from the kits' worker, so that writing a film never holds up anything else. Started when first needed. */
let onShow: Studio | undefined
/** Draws what is on the screen. It keeps what belongs to the project that is open. */
export const shown = () => (onShow ??= studio((product) => product.assets.map((a) => a.hash)))
export const filmWorker = () => shown().draw
export const supplyFilm = (product: Product, planned: PlannedFilm) => shown().supply(product, planned)

/**
 * One more, for an export that goes on while someone works. It has its own files and its own scene on the graphics card,
 * so neither takes away what the other still needs. It keeps the files of one film only.
 */
export const apart = () => studio((_, { media, logo }) => [...Object.values(media), logo].flatMap((a) => a?.hash ?? []))

let stage: boolean | undefined
/** Whether scenes and films can be drawn here at all. */
export const canStage = () => (stage ??= !!new OffscreenCanvas(1, 1).getContext('webgl2'))

let able: Promise<boolean> | undefined
/** Whether light can be traced here. Asked once. */
export const canTrace = () => (able ??= filmWorker().canTrace())
