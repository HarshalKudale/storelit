/** Draws and writes films. The interface, scripts and later the command line all come through here. */
import { encodePng } from '@storelit/export'
import { openRecording, type Recording, writeFilm } from '@storelit/export/video'
import { type Film, FORMATS, type FormatId, FPS, framesOf, PICTURES, shotAt } from '@storelit/films'
import { faultsOf } from './faults'
import type { ScreenPicture } from './sets'
import { createStage } from './stage'
import type { Tracer, TracerOptions } from './trace'

/** What can be on a screen. */
export type Media = { image: ImageBitmap } | { recording: Recording }
export const openMedia = async (file: Blob): Promise<Media> =>
  file.type.startsWith('video/') ? { recording: await openRecording(file) } : { image: await createImageBitmap(file) }

export interface FilmJob {
  film: Film
  /** Slot to the key of its media. */
  slots: Record<string, string>
  /** Slot to the second its recording starts at. */
  starts?: Record<string, number>
}
const sizeOf = (m: Media) => ('image' in m ? m.image : m.recording)
/** Shape of a screen that has nothing on it. */
const EMPTY = { phone: 0.45, tablet: 0.75, desktop: 1.6 }

/** `traced` follows real light: about a second a frame, and only with WebGPU. `quick` is for the screen. */
export type Light = 'quick' | 'traced'
export interface FrameSize {
  width: number
  height: number
  /** Pixels drawn for each one asked for, along one side. Traced light has smooth edges without. */
  fine?: number
  light?: Light
  /** Paths of light followed for each pixel, where not the usual number. */
  samples?: number
  /** Asked while light is traced. True ends the drawing with `Stopped`. */
  stop?: () => boolean
}
export { Stopped } from './stopped'

/** `tracing` fetches what traced light needs. Without it every film is drawn the quick way. */
export function filmDrawer(media: (key: string) => Media | undefined, tracing?: () => Promise<TracerOptions>) {
  let stage: ReturnType<typeof createStage> | undefined
  let tracer: Tracer | undefined
  let sheet: OffscreenCanvas | undefined
  return {
    /** What is wrong with a studio picture in these shapes. */
    faults({ film, slots }: FilmJob, formats: readonly FormatId[]) {
      const aspects: Record<string, number> = {}
      for (const { id, slot } of film.devices) {
        const found = slots[slot] === undefined ? undefined : media(slots[slot])
        const size = found && sizeOf(found)
        aspects[id] = size ? size.width / size.height : EMPTY[slot.split('.')[0] as keyof typeof EMPTY]
      }
      return faultsOf(
        film,
        aspects,
        formats.map((format) => ({ format, ratio: PICTURES[format].width / PICTURES[format].height })),
      )
    },
    /** The canvas is reused by the next call. */
    async draw({ film, slots, starts = {} }: FilmJob, time: number, size: FrameSize) {
      const { shot } = shotAt(film, time)
      const screens: Record<string, ScreenPicture> = {}
      const aspects: Record<string, number> = {}
      const close: (() => void)[] = []
      const find = (slot: string) => {
        const key = slots[slot]
        const found = key === undefined ? undefined : media(key)
        return key !== undefined && found ? { key, found, start: starts[slot] ?? 0 } : undefined
      }
      try {
        for (const { id, slot } of film.devices) {
          // The device is held as its own capture needs, and stays so when a shot shows another.
          const own = find(slot)
          const { width, height } = own
            ? sizeOf(own.found)
            : { width: EMPTY[slot.split('.')[0] as keyof typeof EMPTY], height: 1 }
          aspects[id] = width / height
          const on = find(shot.slots[id] ?? slot) ?? own
          if (!on || shot.hide.includes(id)) continue
          const { found, key, start } = on
          if ('image' in found) {
            const { image } = found
            screens[id] = {
              paint: (ctx, x, y, w, h) => ctx.drawImage(image, x, y, w, h),
              width: image.width,
              height: image.height,
              stamp: key,
            }
            continue
          }
          // Recordings run on with the film, through cuts, and rest on their last picture.
          const frame = await found.recording.at(start + time)
          close.push(() => frame.close())
          screens[id] = {
            // Turns recordings that were filmed on their side, which the bare frame does not.
            paint: (ctx, x, y, w, h) => frame.draw(ctx, x, y, w, h),
            width: found.recording.width,
            height: found.recording.height,
            stamp: `${key}@${frame.timestamp}`,
            moves: true,
          }
        }
        // Flat colours have no light to follow.
        if (size.light === 'traced' && film.stage.look !== 'flat') {
          if (!tracing) throw new Error('Traced light is not set up here.')
          for (let tries = 0; ; tries++) {
            const own: Tracer = tracer ?? (await import('./trace').then(async (m) => m.createTracer(await tracing())))
            tracer = own
            try {
              const picture = await own.draw(film, aspects, time, size, screens)
              if (sheet?.width !== picture.width || sheet.height !== picture.height)
                sheet = new OffscreenCanvas(picture.width, picture.height)
              sheet.getContext('2d', { willReadFrequently: true })!.putImageData(picture, 0, 0)
              return sheet
            } catch (e) {
              if (!own.lost() || tries === 2) throw e
              own.dispose()
              tracer = undefined
            }
          }
        }
        // A card may drop everything it holds, after sleep for example. A new stage draws the same picture.
        for (let tries = 0; ; tries++) {
          stage ??= createStage()
          if (!stage.lost()) {
            const canvas = stage.draw(film, aspects, time, size, screens)
            if (!stage.lost()) return canvas
          }
          stage.dispose()
          stage = undefined
          if (tries === 2) throw new Error('The graphics card stopped drawing. Reload the page and try again.')
        }
      } finally {
        for (const c of close) c()
      }
    },
    dispose() {
      stage?.dispose()
      stage = undefined
      tracer?.dispose()
      tracer = undefined
    },
  }
}
export type FilmDrawer = ReturnType<typeof filmDrawer>

/** One moment as a PNG, twice the size of the film. */
export async function makeStill(
  drawer: FilmDrawer,
  job: FilmJob,
  format: FormatId,
  time: number,
  light: Light = 'quick',
) {
  const [width, height] = [FORMATS[format].width * 2, FORMATS[format].height * 2]
  const drawn = await drawer.draw(job, time, { width, height, fine: 1, light })
  const { data } = drawn.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, width, height)
  return encodePng(data, width, height, false)
}

/** Paths of light for each pixel of a finished studio picture: what is out of focus needs more than a film does. */
const FINISHED = 128
/** A studio picture as a PNG, in its full size. */
export async function makePicture(drawer: FilmDrawer, job: FilmJob, format: FormatId, light: Light) {
  const { width, height } = PICTURES[format]
  const drawn = await drawer.draw(job, 0, { width, height, fine: 1, light, samples: FINISHED })
  const { data } = drawn.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, width, height)
  return encodePng(data, width, height, false)
}

/** Writes a whole film. `step` hears how many frames are done and stops it by returning false. */
export async function makeFilm(
  drawer: FilmDrawer,
  job: FilmJob,
  format: FormatId,
  step: (done: number, all: number) => boolean | Promise<boolean> = () => true,
  options: { width?: number; fine?: number; light?: Light; fps?: number } = {},
): Promise<Uint8Array<ArrayBuffer> | null> {
  const full = FORMATS[format]
  const width = options.width ?? full.width
  // The encoder takes even sizes only.
  const height = Math.round((width * full.height) / full.width / 2) * 2
  const canvas = new OffscreenCanvas(width, height)
  const ctx = canvas.getContext('2d', { alpha: false })!
  ctx.imageSmoothingQuality = 'high'
  const { fps = FPS } = options
  const file = await writeFilm(canvas, fps)
  const all = framesOf(job.film, fps)
  try {
    for (let i = 0; i < all; i++) {
      const drawn = await drawer.draw(job, i / fps, { width, height, fine: options.fine, light: options.light })
      ctx.drawImage(drawn, 0, 0, width, height)
      await file.add(i)
      if (!(await step(i + 1, all))) {
        await file.cancel()
        return null
      }
    }
    return await file.finish()
  } catch (e) {
    await file.cancel().catch(() => {})
    throw e
  }
}
