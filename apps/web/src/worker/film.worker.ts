import { FORMATS, type FormatId } from '@assetkit/films'
import { type FilmJob, filmDrawer, type Light, type Media, makeFilm, makeStill, openMedia } from '@assetkit/render/film'
import weights from '@assetkit/render/weights/rt_hdr_alb_nrm.tza?url'
import { expose, transfer } from 'comlink'

const media = new Map<string, Media>()
const drawer = filmDrawer(
  (hash) => media.get(hash),
  async () => {
    const found = await fetch(weights)
    if (!found.ok) throw new Error('A part of assetkit is missing: the noise remover. Install it again.')
    return { weights: await found.arrayBuffer() }
  },
)
/** One drawing at a time: all of them share a canvas. */
let last: Promise<unknown> = Promise.resolve()
function inTurn<T>(work: () => Promise<T>): Promise<T> {
  const next = last.then(work)
  last = next.catch(() => {})
  return next
}

const api = {
  /** Whether this browser and graphics card can follow light. */
  async canTrace() {
    const adapter = await navigator.gpu?.requestAdapter({ powerPreference: 'high-performance' }).catch(() => null)
    // A software one would take minutes a frame.
    return !!adapter && !adapter.info.isFallbackAdapter
  },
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
  frame: (job: FilmJob, time: number, width: number, height: number, light: Light = 'quick') =>
    inTurn(async () => {
      const drawn = await drawer.draw(job, time, { width, height, fine: 1, light })
      const bitmap = await createImageBitmap(drawn, {
        resizeWidth: width,
        resizeHeight: height,
        resizeQuality: 'high',
      })
      return transfer(bitmap, [bitmap])
    }),
  still: (job: FilmJob, format: FormatId, time: number, light: Light) =>
    inTurn(async () => {
      const bytes = await makeStill(drawer, job, format, time, light)
      return transfer(bytes, [bytes.buffer])
    }),
  /** An MP4, or null when `step` stopped it. */
  make: (
    job: FilmJob,
    format: FormatId,
    { light, times, fps }: { light: Light; times: number; fps: number },
    step: (part: number) => Promise<boolean>,
  ) =>
    inTurn(async () => {
      const bytes = await makeFilm(
        drawer,
        job,
        format,
        // Quick frames would spend more time asking than drawing.
        (done, all) => (light === 'quick' && done % 5 ? true : step(done / all)),
        { light, fps, width: FORMATS[format].width * times },
      )
      return bytes && transfer(bytes, [bytes.buffer])
    }),
}
export type FilmApi = typeof api
expose(api)
