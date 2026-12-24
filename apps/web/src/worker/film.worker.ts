import { FORMATS, type FormatId } from '@storelit/films'
import {
  type FilmJob,
  type FrameSize,
  filmDrawer,
  type Light,
  type Media,
  makeFilm,
  makePicture,
  makeStill,
  openMedia,
  Stopped,
} from '@storelit/render/film'
import weights from '@storelit/render/weights/rt_hdr_alb_nrm.tza?url'
import { fontId } from '@storelit/templates/fonts'
import { expose, transfer } from 'comlink'
import { fontReady } from './fonts'
import { modelsReady } from './models'

const media = new Map<string, Media>()
/** For the small pictures in the list. Apart, so that they never take the film on show off its stage. */
const cards = filmDrawer((hash) => media.get(hash))
const drawer = filmDrawer(
  (hash) => media.get(hash),
  async () => {
    const found = await fetch(weights)
    if (!found.ok) throw new Error('A part of Storelit is missing: the noise remover. Install it again.')
    return { weights: await found.arrayBuffer() }
  },
)
/** One drawing at a time, since they share a graphics card. What is `later` waits until nothing else does. */
const first: (() => Promise<void>)[] = []
const second: (() => Promise<void>)[] = []
let working = false
function inTurn<T>(work: () => Promise<T>, later = false): Promise<T> {
  return new Promise<T>((done, fail) => {
    ;(later ? second : first).push(() => modelsReady().then(work).then(done, fail))
    if (working) return
    working = true
    void (async () => {
      for (let next = first.shift() ?? second.shift(); next; next = first.shift() ?? second.shift()) {
        await next()
        // Lets newer wishes in.
        await new Promise((r) => setTimeout(r))
      }
      working = false
    })()
  })
}
/** A film with words needs its letters first, or they would be drawn in others without a word. */
const lettersOf = async ({ film, say, slots }: FilmJob) => {
  // So does a screen that asks for a capture in words.
  if (say || film.devices.some((d) => !slots[d.slot])) await fontReady(fontId(film.type?.font ?? 'inter'))
}
/** Goes up when a traced preview is no longer wanted. */
let wishes = 0
async function preview(from: typeof drawer, job: FilmJob, time: number, size: FrameSize) {
  const { width, height } = size
  await lettersOf(job)
  const drawn = await from.draw(job, time, { fine: 1, placeholders: true, ...size })
  const bitmap = await createImageBitmap(drawn, { resizeWidth: width, resizeHeight: height, resizeQuality: 'high' })
  return transfer(bitmap, [bitmap])
}

const api = {
  /** Whether this browser and graphics card can follow light. */
  async canTrace() {
    let adapter: GPUAdapter | null = null
    // A browser that has just started says no until its graphics are up.
    for (let tries = 0; navigator.gpu && !adapter && tries < 8; tries++) {
      if (tries) await new Promise((done) => setTimeout(done, 400))
      adapter = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' }).catch(() => null)
    }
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
  frame: (job: FilmJob, time: number, width: number, height: number) =>
    inTurn(() => preview(drawer, job, time, { width, height })),
  /** The same for the list of films, once nothing else is asked for. */
  card: (job: FilmJob, time: number, width: number, height: number) =>
    inTurn(() => preview(cards, job, time, { width, height }), true),
  /** A realistic mockup for a sheet, in the light it is exported with. */
  picture: (job: FilmJob, width: number, height: number, light: Light, samples: number) =>
    inTurn(() => preview(drawer, job, 0, { width, height, light, samples })),
  /** Not in turn: it draws nothing, and whoever drags a file over the picture does not wait for its light. */
  outlines: async (job: FilmJob, time: number, ratio: number) => {
    // The file may be dropped before anything was drawn.
    await modelsReady()
    return drawer.outlines(job, time, ratio)
  },
  faults: (job: FilmJob, formats: FormatId[]) => inTurn(async () => drawer.faults(job, formats)),
  /** What is wrong with a realistic mockup, and how far its devices can be moved. */
  look: (job: FilmJob, formats: FormatId[]) => inTurn(async () => drawer.look(job, formats)),
  /** With traced light, or null when `stop` came first. */
  traced: (job: FilmJob, time: number, width: number, height: number) => {
    const mine = ++wishes
    const stop = () => wishes !== mine
    return inTurn(() =>
      preview(drawer, job, time, { width, height, light: 'traced', stop }).catch((e) => {
        if (e instanceof Stopped) return null
        throw e
      }),
    )
  },
  stop() {
    wishes++
  },
  still: (job: FilmJob, format: FormatId, time: number, light: Light) =>
    inTurn(async () => {
      await lettersOf(job)
      const bytes = await makeStill(drawer, job, format, time, light)
      return transfer(bytes, [bytes.buffer])
    }),
  /** A realistic mockup in full size, as a PNG. */
  finished: (job: FilmJob, format: FormatId, light: Light) =>
    inTurn(async () => {
      const bytes = await makePicture(drawer, job, format, light)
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
      await lettersOf(job)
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
