import type { Probe } from '@storelit/core'
import type { FormatId } from '@storelit/films'
import {
  type FilmJob,
  type FrameSize,
  filmDrawer,
  type Light,
  type Media,
  makeFilm,
  makeFrame,
  makePicture,
  makeStill,
  openMedia,
  type Spot,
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
/** Goes up when an export, or a picture on the way to one, is to end. Apart, as previews come and go beside it. */
let halts = 0
/** Milliseconds between two words about how far a film is, and between two looks at it. */
const TOLD = 250
const SHOWN = 1000
/** What something is exported with. */
export interface Making {
  width: number
  height: number
  light: Light
  samples: number
}
async function bitmapOf(from: typeof drawer, job: FilmJob, time: number, size: FrameSize) {
  const { width, height } = size
  await lettersOf(job)
  const drawn = await from.draw(job, time, { fine: 1, placeholders: true, ...size })
  return createImageBitmap(drawn, { resizeWidth: width, resizeHeight: height, resizeQuality: 'high' })
}
async function preview(...what: Parameters<typeof bitmapOf>) {
  const bitmap = await bitmapOf(...what)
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
  /**
   * A realistic mockup to work on, or a moment of a film: with it comes where its devices are in it, and where to take
   * hold of them.
   */
  staged: (job: FilmJob, width: number, height: number, time = 0) =>
    inTurn(async () => {
      const bitmap = await bitmapOf(drawer, job, time, { width, height })
      return transfer({ bitmap, marks: drawer.marks() }, [bitmap])
    }),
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
  /** Where a device comes to stand that is moved to some place. Not in turn either, as a hand waits for it. */
  go: async (job: FilmJob, device: string, to: Spot, slide: boolean) => {
    await modelsReady()
    return drawer.go(job, device, to, slide)
  },
  /** A film as it is drawn, and what had to go back for that. Nor is this, for the same reason. */
  fit: async (job: FilmJob) => {
    await modelsReady()
    return drawer.fit(job)
  },
  /** One movement of a film on its way to where a hand wants it, as far as it gets. */
  reach: async (from: FilmJob, to: FilmJob, what: string, slide: boolean) => {
    await modelsReady()
    return drawer.reach(from, to, what, slide)
  },
  faults: (job: FilmJob, formats: FormatId[]) => inTurn(async () => drawer.faults(job, formats)),
  /** How large its captures are, once nothing waits to be drawn. */
  large: (job: FilmJob, sizes: { width: number; height: number }[]) =>
    inTurn(async () => drawer.large(job, sizes), true),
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
  still: (job: FilmJob, format: FormatId, time: number, { light, samples }: Pick<Making, 'light' | 'samples'>) =>
    inTurn(async () => {
      await lettersOf(job)
      const bytes = await makeStill(drawer, job, format, time, { light, samples })
      return transfer(bytes, [bytes.buffer])
    }),
  /** Ends what is being exported, also in the middle of a picture. */
  halt() {
    halts++
  },
  /** One picture as a PNG, exactly as an export will have it, and the seconds it took. Null when `halt` came first. */
  trial: (job: FilmJob, time: number, { width, height, light, samples }: Making) => {
    const mine = halts
    const stop = () => halts !== mine
    return inTurn(async () => {
      await lettersOf(job)
      try {
        // The first one holds the loading too, which an export has once and not with every picture.
        await drawer.draw(job, time, { width, height, light, samples: 1, stop })
        let seconds = 0
        const watched: typeof drawer = {
          ...drawer,
          // Only the drawing counts. Writing it as a PNG is no part of a film.
          async draw(...what) {
            const began = performance.now()
            const drawn = await drawer.draw(...what)
            seconds = (performance.now() - began) / 1000
            return drawn
          },
        }
        const bytes = await (job.film.kit
          ? makePicture(watched, job, { width, height }, { light, samples, stop })
          : makeFrame(watched, job, time, { width, height }, { light, samples, stop }))
        return transfer({ bytes, seconds }, [bytes.buffer])
      } catch (e) {
        if (e instanceof Stopped) return null
        throw e
      }
    })
  },
  /**
   * Seconds that some pictures of an export take, for each pass, made as the export makes them. Once a pass has gone on
   * for `most` seconds it leaves the rest out. Null when `halt` came first.
   */
  timing: (
    job: FilmJob,
    { format, width, height, frames, passes }: Probe,
    { light, fps }: Pick<Making, 'light'> & { fps: number },
    most: number,
  ) => {
    const mine = halts
    const stop = () => halts !== mine
    return inTurn(async () => {
      await lettersOf(job)
      const all: number[][] = []
      try {
        // Loading and getting ready are no part of any picture.
        await drawer.draw(job, frames[0]! / fps, { width, height, light, samples: 1, stop })
        for (const samples of passes) {
          const took: number[] = []
          const began = performance.now()
          let since = began
          const goesOn = () => {
            const now = performance.now()
            took.push((now - since) / 1000)
            since = now
            return !stop() && now - began < most * 1000
          }
          if (job.film.kit)
            for (const _ of frames) {
              await makePicture(drawer, job, { width, height }, { light, samples, stop })
              if (!goesOn()) break
            }
          else await makeFilm(drawer, job, format, goesOn, { width, light, samples, fps, stop, only: frames })
          if (stop()) return null
          all.push(took)
        }
        return all
      } catch (e) {
        if (e instanceof Stopped) return null
        throw e
      }
    })
  },
  /** A realistic mockup as a PNG, or null when `halt` came first. `step` hears how much of its light was followed. */
  finished: (job: FilmJob, { width, height, light, samples }: Making, step: (part: number) => void) => {
    const mine = halts
    let told = performance.now()
    const stop = (part: number) => {
      if (performance.now() - told > TOLD) {
        told = performance.now()
        step(part)
      }
      return halts !== mine
    }
    return inTurn(async () => {
      try {
        const bytes = await makePicture(drawer, job, { width, height }, { light, samples, stop })
        return transfer(bytes, [bytes.buffer])
      } catch (e) {
        if (e instanceof Stopped) return null
        throw e
      }
    })
  },
  /**
   * An MP4, or null when `halt` came first. `step` hears how many frames are done, the last one perhaps in part, and
   * now and then sees one, if `shown` says how wide.
   */
  make: (
    job: FilmJob,
    format: FormatId,
    { width, light, samples, fps, shown }: Omit<Making, 'height'> & { fps: number; shown?: number },
    step: (done: number, frame?: ImageBitmap) => void,
  ) => {
    const mine = halts
    return inTurn(async () => {
      await lettersOf(job)
      let [told, seen] = [0, 0]
      let small: OffscreenCanvas | undefined
      const bytes = await makeFilm(
        drawer,
        job,
        format,
        async (done, all, frame) => {
          const now = performance.now()
          if (shown && (now - seen > SHOWN || done === all)) {
            seen = told = now
            // On a canvas of its own. Taken from the film's by itself, it would make every later frame a quarter slower.
            small ??= new OffscreenCanvas(shown, Math.round((shown * frame.height) / frame.width))
            const over = small.getContext('2d')!
            over.imageSmoothingQuality = 'medium'
            over.drawImage(frame, 0, 0, small.width, small.height)
            const bitmap = small.transferToImageBitmap()
            step(done, transfer(bitmap, [bitmap]))
          } else if (light === 'traced' || now - told > TOLD || done === all) {
            // Quick frames would spend more time telling than drawing.
            told = now
            step(done)
          }
          return halts === mine
        },
        {
          width,
          light,
          samples,
          fps,
          stop(done) {
            if (performance.now() - told > TOLD) {
              told = performance.now()
              step(done)
            }
            return halts !== mine
          },
        },
      )
      return bytes && transfer(bytes, [bytes.buffer])
    })
  },
}
export type FilmApi = typeof api
expose(api)
