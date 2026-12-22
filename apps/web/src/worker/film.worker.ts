import type { FormatId } from '@assetkit/films'
import { type FilmJob, filmDrawer, type Media, makeFilm, makeStill, openMedia } from '@assetkit/render/film'
import { expose, transfer } from 'comlink'

const media = new Map<string, Media>()
const drawer = filmDrawer((hash) => media.get(hash))
/** One drawing at a time: all of them share a canvas. */
let last: Promise<unknown> = Promise.resolve()
function inTurn<T>(work: () => Promise<T>): Promise<T> {
  const next = last.then(work)
  last = next.catch(() => {})
  return next
}

const api = {
  async add(hash: string, file: Blob) {
    if (!media.has(hash)) media.set(hash, await openMedia(file))
  },
  /** Lets go of what is no longer part of the product. */
  drop: (hash: string) =>
    inTurn(async () => {
      const old = media.get(hash)
      media.delete(hash)
      if (old) 'image' in old ? old.image.close() : old.recording.close()
    }),
  /** For the screen: a quarter of the work of an exported frame, with slightly plainer edges. */
  frame: (job: FilmJob, time: number, width: number, height: number) =>
    inTurn(async () => {
      const drawn = await drawer.draw(job, time, { width, height, fine: 1 })
      const bitmap = await createImageBitmap(drawn, {
        resizeWidth: width,
        resizeHeight: height,
        resizeQuality: 'high',
      })
      return transfer(bitmap, [bitmap])
    }),
  still: (job: FilmJob, format: FormatId, time: number) =>
    inTurn(async () => {
      const bytes = await makeStill(drawer, job, format, time)
      return transfer(bytes, [bytes.buffer])
    }),
  /** An MP4, or null when `step` stopped it. */
  make: (job: FilmJob, format: FormatId, step: (part: number) => Promise<boolean>) =>
    inTurn(async () => {
      const bytes = await makeFilm(drawer, job, format, (done, all) => (done % 5 ? true : step(done / all)))
      return bytes && transfer(bytes, [bytes.buffer])
    }),
}
export type FilmApi = typeof api
expose(api)
