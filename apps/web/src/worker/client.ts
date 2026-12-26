import type { SceneJob } from '@storelit/core'
import type { Product } from '@storelit/schema'
import { wrap } from 'comlink'
import { api } from '../api'
import type { RenderApi } from './render.worker'

export const renderer = wrap<RenderApi>(new Worker(new URL('./render.worker.ts', import.meta.url), { type: 'module' }))

const sent = new Map<string, Promise<void>>()

/** Makes sure the worker holds every file a job draws. */
export async function supply(product: Product, jobs: SceneJob[]) {
  const needed = new Set(
    jobs.flatMap((j) => [...Object.values(j.screens), ...Object.values(j.art ?? {}), ...(j.logo ? [j.logo] : [])]),
  )
  await Promise.all(
    [...needed].map((hash) => {
      let done = sent.get(hash)
      if (!done) {
        const asset = product.assets.find((a) => a.hash === hash)!
        done = api.asset(product.id, asset).then((blob) => renderer.addImage(hash, blob))
        done.catch(() => sent.delete(hash))
        sent.set(hash, done)
      }
      return done
    }),
  )
}
