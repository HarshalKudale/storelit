/** Draws and writes films. The interface, scripts and later the command line all come through here. */

import { type Faults, type Fitted, heldInWords, type Looked, type Said } from '@storelit/core'
import { encodePng } from '@storelit/export'
import { openRecording, type Recording, writeFilm } from '@storelit/export/video'
import {
  beginsAt,
  eased,
  type Film,
  FORMATS,
  type FormatId,
  FPS,
  framesOf,
  isWorded,
  PICTURES,
  restingShot,
  shotAt,
  sidesIn,
  slotBy,
  startsOf,
} from '@storelit/films'
import { type DeviceId, deviceBy, type Fit, foldingOf, SIDES, type Side, screenOf, sideAt } from '@storelit/schema'
import { blankPicture, DROP } from './blank'
import { clashesOf, outliner } from './clash'
import { createExaminer, type Examiner, faultsOf, type Spot } from './faults'
import type { Point } from './geometry'
import { createLimits } from './limits'
import type { Mark, Marks } from './marks'
import { type ScreenPicture, type Screens, screenOn } from './sets'
import { type Large, largest, slotOn } from './soft'
import { createStage } from './stage'
import { Stopped } from './stopped'
import type { Tracer, TracerOptions } from './trace'
import { overlay } from './words'

/** What can be on a screen. */
export type Media = { image: ImageBitmap } | { recording: Recording }
export const openMedia = async (file: Blob): Promise<Media> =>
  file.type.startsWith('video/') ? { recording: await openRecording(file) } : { image: await createImageBitmap(file) }

export interface FilmJob {
  film: Film
  /** The film before anyone moved anything in it, where someone did. What does not fit goes back towards it. */
  base?: Film
  /** Slot to the key of its media. */
  slots: Record<string, string>
  /** Slot to how its media lies on a screen of another shape, where someone said so. */
  fits?: Record<string, Fit>
  /** Slot to the second its recording starts at. */
  starts?: Record<string, number>
  /** What its shots say, by their id. */
  say?: Record<string, Said>
  /** Key of the logo. */
  logo?: string
  /** A folding phone that a hand opens or shuts. What is on both of its screens is given, and they fade as in a film. */
  held?: string
}
const sizeOf = (m: Media) => ('image' in m ? m.image : m.recording)
/** Shape of a screen that has nothing on it. */
const EMPTY = { phone: 0.45, tablet: 0.75, desktop: 1.6 }
const emptyOf = ({ slot, device }: { slot: string; device: DeviceId }) =>
  foldingOf(device) ? screenOf(device) : EMPTY[slot.split('.')[0] as keyof typeof EMPTY]

/** Seconds that the mark of a tap is seen. */
const TAP = 0.8
/** A finger's mark: a dot that is pressed, and a ring that runs out from it. */
function touched(ctx: OffscreenCanvasRenderingContext2D, x: number, y: number, unit: number, part: number) {
  const dot = (r: number, color: string) => {
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fill()
  }
  const fade = 1 - eased('in', part)
  dot(unit * 0.075 * (part < 0.25 ? 1.5 - part * 2 : 1), `rgba(20,20,24,${0.42 * fade})`)
  dot(unit * 0.06 * (part < 0.25 ? 1.5 - part * 2 : 1), `rgba(255,255,255,${0.85 * fade})`)
  ctx.strokeStyle = `rgba(255,255,255,${0.9 * fade})`
  ctx.lineWidth = unit * 0.012
  ctx.beginPath()
  ctx.arc(x, y, unit * (0.06 + 0.13 * eased('out', part)), 0, Math.PI * 2)
  ctx.stroke()
}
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
  /** For the editor: a screen without a capture asks for one. Files never do. */
  placeholders?: boolean
  /** Asked while light is traced, with the part of it that was followed, 0 to 1. True ends the drawing with `Stopped`. */
  stop?: (part: number) => boolean
}
export { type Mark, type Marks, type Spot, Stopped }

/** `tracing` fetches what traced light needs. Without it every film is drawn the quick way. */
export function filmDrawer(media: (key: string) => Media | undefined, tracing?: () => Promise<TracerOptions>) {
  let stage: ReturnType<typeof createStage> | undefined
  let tracer: Tracer | undefined
  let examiner: Examiner | undefined
  let limits: ReturnType<typeof createLimits> | undefined
  /** Films as they were made to fit, the last ones used at the end. */
  const fitted = new Map<string, Fitted>()
  let sheet: OffscreenCanvas | undefined
  /** The picture with everything that lies over it, and the one below where that rests. */
  let over: OffscreenCanvas | undefined
  let resting: { key: string; canvas: OffscreenCanvas } | undefined
  /** The moment that was drawn last shows words and no device. */
  let bare = false
  /** One device's capture at a moment. In a film with words it may slide in over the one before, and show a tap. */
  function moving(
    { film }: FilmJob,
    device: string,
    time: number,
    now: ScreenPicture,
    last?: ScreenPicture,
  ): ScreenPicture {
    const { shot, index } = shotAt(film, time)
    const since = time - startsOf(film)[index]!
    const { enter, tap } = shot
    const part = enter?.by === 'push' && index ? eased('inOut', since / enter.seconds) : 1
    const touch =
      tap && device === film.devices.find((d) => !shot.hide.includes(d.id))?.id ? since - shot.seconds * 0.5 : 0
    const past = part < 1 && last ? { picture: last, part } : undefined
    const mark = tap && touch > 0 && touch < TAP ? { at: tap, part: touch / TAP, paint: touched } : undefined
    if (!past && !mark) return now
    return {
      ...now,
      stamp: `${last?.stamp}>${now.stamp}@${part.toFixed(4)}+${touch.toFixed(3)}`,
      past,
      tap: mark,
    }
  }
  /** The 3D picture. The canvas is reused by the next call. */
  async function picture(job: FilmJob, time: number, size: FrameSize): Promise<OffscreenCanvas> {
    const { film, slots, fits = {}, starts = {} } = job
    const { shot, index } = shotAt(film, time)
    const screens: Screens = {}
    const aspects: Record<string, number> = {}
    const close: (() => void)[] = []
    const find = (slot: string) => {
      const key = slots[slot]
      const found = key === undefined ? undefined : media(key)
      if (key === undefined || !found) return undefined
      return { key, found, fit: fits[slot], start: (starts[slot] ?? 0) - beginsAt(film, slot) }
    }
    const shownBy = async ({
      found,
      key,
      fit,
      start,
    }: NonNullable<ReturnType<typeof find>>): Promise<ScreenPicture> => {
      if ('image' in found) {
        const { image } = found
        return {
          paint: (ctx, x, y, w, h) => ctx.drawImage(image, x, y, w, h),
          width: image.width,
          height: image.height,
          stamp: `${key}/${fit}`,
          fit,
        }
      }
      // Recordings run on with the film, through cuts, and rest on their last picture.
      const frame = await found.recording.at(start + time)
      close.push(() => frame.close())
      return {
        // Turns recordings that were filmed on their side, which the bare frame does not.
        paint: (ctx, x, y, w, h) => frame.draw(ctx, x, y, w, h),
        width: found.recording.width,
        height: found.recording.height,
        stamp: `${key}/${fit}@${frame.timestamp}`,
        moves: true,
        fit,
      }
    }
    try {
      for (const spec of film.devices) {
        const { id, slot, device } = spec
        // The device is held as its own capture needs, and stays so when a shot shows another.
        const own = find(slot)
        const { width, height } = own ? sizeOf(own.found) : { width: emptyOf(spec), height: 1 }
        aspects[id] = width / height
        if (shot.hide.includes(id)) continue
        const past = shot.enter?.by === 'push' ? film.shots[index - 1] : undefined
        // A folding phone that opens or closes on camera shows both of its screens, one after the other.
        const seen = sidesIn(shot, spec)
        const isHeld = seen && job.held === id && SIDES.every((side) => find(slotBy(slot, side)))
        const sides: readonly (Side | undefined)[] = isHeld ? SIDES : (seen ?? [undefined])
        for (const side of sides) {
          const by = (slot: string) => (side ? slotBy(slot, side) : slot)
          const its = slotOn(shot, spec, side, (s) => !!find(s))
          const on = its === undefined ? undefined : find(its)
          const place = screenOn(id, side)
          if (!on) {
            if (!size.placeholders) continue
            const words = film.kit ? DROP.screenshot : DROP.capture
            const shape = side && deviceBy(device, side) !== device ? undefined : aspects[id]
            const blank = blankPicture(screenOf(side ? deviceBy(device, side) : device, shape), words)
            screens[place] = {
              paint: (ctx, x, y, w, h) => ctx.drawImage(blank, x, y, w, h),
              width: blank.width,
              height: blank.height,
              stamp: words,
            }
            continue
          }
          const now = await shownBy(on)
          const before = past && !past.hide.includes(id) ? find(by(past.slots[id] ?? slot)) : undefined
          screens[place] = isWorded(film)
            ? moving(job, id, time, now, before && before.key !== on.key ? await shownBy(before) : undefined)
            : now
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
          const canvas = stage.draw(film, aspects, time, size, screens, job.held)
          if (!stage.lost()) return canvas
        }
        stage.dispose()
        stage = undefined
        if (tries === 2) throw new Error('The graphics card stopped drawing. Reload the page and try again.')
      }
    } finally {
      for (const c of close) c()
    }
  }
  const ratioOf = (format: FormatId) => PICTURES[format].width / PICTURES[format].height
  function aspectsOf({ film, slots }: FilmJob) {
    const aspects: Record<string, number> = {}
    for (const { id, slot, device } of film.devices) {
      const found = slots[slot] === undefined ? undefined : media(slots[slot])
      const size = found && sizeOf(found)
      aspects[id] = size ? size.width / size.height : emptyOf({ slot, device })
    }
    return aspects
  }
  /** A film as it is drawn: what someone moved goes no further than there is room. */
  function fit(job: FilmJob): Fitted {
    const { film, base } = job
    if (!base) return { film, held: [], stuck: [] }
    const aspects = aspectsOf(job)
    const key = JSON.stringify([film, base, aspects])
    const known = fitted.get(key)
    limits ??= createLimits()
    const now = known ?? limits.settle({ film, base }, aspects)
    fitted.delete(key)
    fitted.set(key, now)
    if (fitted.size > 6) fitted.delete(fitted.keys().next().value!)
    return now
  }
  const inPlace = (job: FilmJob): FilmJob => (job.base ? { ...job, film: fit(job).film } : job)
  return {
    /** The film as it is drawn, and what had to go back for that. */
    fit,
    /**
     * One movement on its way from how it is to how someone wants it, as far as it gets. With `slide` it goes on along
     * what is in the way. A film that is laid out for another screen by that is not on the way: there it is made to fit.
     */
    reach(from: FilmJob, to: FilmJob, what: string, slide: boolean): Film {
      const base = to.base ?? from.base
      const [now, next] = [fit(from).film, to.film]
      const isAlike = now.id === next.id && now.devices.every((d, i) => d.fold === next.devices[i]?.fold)
      if (!base || !isAlike) return fit(to).film
      limits ??= createLimits()
      return limits.reach(now, next, base, aspectsOf(to), what, slide)
    },
    /** Where every screen's device is in a picture of this width / height, the nearest first. See `outliner`. */
    outlines(job: FilmJob, time: number, ratio: number): { device: string; slot: string; outline: Point[] }[] {
      const { film } = inPlace(job)
      const { shot } = shotAt(film, time)
      const devices = outliner(film, aspectsOf(job))
      try {
        return devices
          .at(ratio, time, shot.hide)
          .sort((a, b) => a.far - b.far)
          .map(({ device, fold, outline }) => {
            const slot = shot.slots[device] ?? film.devices.find((d) => d.id === device)!.slot
            // Of a folding phone the screen that is on at that moment.
            return { device, slot: fold === undefined ? slot : slotBy(slot, sideAt(fold)), outline }
          })
      } finally {
        devices.clear()
      }
    },
    /** What is wrong with a studio picture in these shapes, or where words of a film meet a device. */
    faults(job: FilmJob, formats: readonly FormatId[]): Faults {
      const { film, held } = fit(job)
      const aspects = aspectsOf(job)
      if (!film.kit)
        return {
          seen: [],
          problems: [
            ...heldInWords(
              film.shots.map((s) => s.id),
              held,
            ),
            // Only films with words have something to come into.
            ...(isWorded(film) ? clashesOf(film, aspects, formats) : []).map(
              ({ format, shot, device, at }) =>
                `${format}: "${device}" comes into the words of shot "${shot}" at ${at.toFixed(1)} s. Move one of them, or let the words come later.`,
            ),
          ],
        }
      return faultsOf(
        film,
        aspects,
        formats.map((format) => ({ format, ratio: ratioOf(format) })),
      )
    },
    /** How large what is in each slot is, at its largest, in pictures of these sizes. */
    large(job: FilmJob, sizes: readonly { width: number; height: number }[]): Large[] {
      const shown = (slot: string) => {
        const found = job.slots[slot] === undefined ? undefined : media(job.slots[slot])
        if (!found) return undefined
        const { width, height } = sizeOf(found)
        return { width, height, fit: job.fits?.[slot] }
      }
      return largest(fit(job).film, aspectsOf(job), shown, sizes)
    },
    /** The faults of a studio scene for the editor, which asks after every change. */
    look(job: FilmJob, formats: readonly FormatId[]): Looked {
      examiner ??= createExaminer()
      const aspects = aspectsOf(job)
      const sizes = formats.map((format) => ({ format, ratio: ratioOf(format) }))
      return {
        room: examiner.room(job.film, aspects),
        found: sizes.length ? examiner.look(job.film, aspects, sizes).found : [],
      }
    },
    /** Where a device of a studio scene comes to stand that is moved to some place. See `createExaminer`. */
    go(job: FilmJob, device: string, to: Spot, slide: boolean): Spot {
      examiner ??= createExaminer()
      return examiner.go(job.film, aspectsOf(job), device, to, slide)
    },
    /** Where the devices are in the picture that was drawn last in quick light, and where to take hold of them. */
    marks: () => (bare ? { yaw: 0, pitch: 0, devices: [] } : stage?.marks()),
    /** The canvas is reused by the next call. */
    async draw(wanted: FilmJob, time: number, size: FrameSize): Promise<OffscreenCanvas> {
      const job = inPlace(wanted)
      const { film, say = {}, logo } = job
      bare = !!restingShot(film, time)
      if (!isWorded(film)) return picture(job, time, size)
      const { shot } = shotAt(film, time)
      // Letters have smooth edges by themselves, so they are drawn in the size asked for, on the finer picture made smaller.
      const { width: w, height: h, light, samples, placeholders } = size
      const set = shot.sky ? { ...film, stage: { ...film.stage, sky: shot.sky } } : film
      let below: OffscreenCanvas
      if (restingShot(film, time)) {
        // Only the words move, so what is behind them is drawn once.
        const key = JSON.stringify([set.theme, set.stage, set.props, shot.from, w, h, light, samples, placeholders])
        if (resting?.key !== key) {
          const drawn = await picture({ ...job, film: set }, time, size)
          const canvas = new OffscreenCanvas(w, h)
          const under = canvas.getContext('2d', { alpha: false })!
          under.imageSmoothingQuality = 'high'
          under.drawImage(drawn, 0, 0, w, h)
          resting = { key, canvas }
        }
        below = resting.canvas
      } else below = await picture({ ...job, film: set }, time, size)
      if (over?.width !== w || over.height !== h) over = new OffscreenCanvas(w, h)
      const ctx = over.getContext('2d', { willReadFrequently: true })!
      ctx.imageSmoothingQuality = 'high'
      ctx.drawImage(below, 0, 0, w, h)
      const mark = logo === undefined ? undefined : media(logo)
      overlay(ctx, film, say, mark && 'image' in mark ? mark.image : undefined, time)
      return over
    },
    dispose() {
      stage?.dispose()
      stage = undefined
      tracer?.dispose()
      tracer = undefined
      examiner?.clear()
      examiner = undefined
      limits?.clear()
      limits = undefined
    },
  }
}
export type FilmDrawer = ReturnType<typeof filmDrawer>

const pngOf = (drawn: OffscreenCanvas) => {
  const { width, height } = drawn
  const { data } = drawn.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, width, height)
  return encodePng(data, width, height, false)
}
/** What a picture is drawn with, where it is not the usual. */
type Drawn = Pick<FrameSize, 'light' | 'samples' | 'stop'>

/** One moment as a PNG, twice the size of the film. */
export async function makeStill(drawer: FilmDrawer, job: FilmJob, format: FormatId, time: number, options: Drawn = {}) {
  const [width, height] = [FORMATS[format].width * 2, FORMATS[format].height * 2]
  return pngOf(await drawer.draw(job, time, { ...options, width, height, fine: 1 }))
}

/** A studio picture as a PNG. */
export async function makePicture(
  drawer: FilmDrawer,
  job: FilmJob,
  { width, height }: { width: number; height: number },
  options: Drawn = {},
) {
  return pngOf(await drawer.draw(job, 0, { ...options, width, height, fine: 1 }))
}

/** One frame of a film as a PNG, drawn as `makeFilm` draws it. */
export async function makeFrame(
  drawer: FilmDrawer,
  job: FilmJob,
  time: number,
  { width, height }: { width: number; height: number },
  options: Drawn = {},
) {
  const drawn = await drawer.draw(job, time, { ...options, width, height })
  if (drawn.width === width) return pngOf(drawn)
  const canvas = new OffscreenCanvas(width, height)
  smaller(canvas).drawImage(drawn, 0, 0, width, height)
  return pngOf(canvas)
}
function smaller(canvas: OffscreenCanvas) {
  const ctx = canvas.getContext('2d', { alpha: false, willReadFrequently: true })!
  ctx.imageSmoothingQuality = 'high'
  return ctx
}

/**
 * Writes a whole film. `step` hears how many frames are done, sees the last one, and stops it by returning false.
 * `stop` is asked while light is traced: true ends the film in the middle of a frame.
 */
export async function makeFilm(
  drawer: FilmDrawer,
  job: FilmJob,
  format: FormatId,
  step: (done: number, all: number, frame: OffscreenCanvas) => boolean | Promise<boolean> = () => true,
  options: {
    width?: number
    fine?: number
    light?: Light
    samples?: number
    fps?: number
    /** Hears how many frames are done, the last one in part. */
    stop?: (done: number) => boolean
    /** Only these frames, by number. For finding out how long all of them take. */
    only?: readonly number[]
  } = {},
): Promise<Uint8Array<ArrayBuffer> | null> {
  const full = FORMATS[format]
  const width = options.width ?? full.width
  // The encoder takes even sizes only.
  const height = Math.round((width * full.height) / full.width / 2) * 2
  const canvas = new OffscreenCanvas(width, height)
  const ctx = canvas.getContext('2d', { alpha: false })!
  ctx.imageSmoothingQuality = 'high'
  const { fps = FPS, fine, light, samples, stop, only } = options
  const file = await writeFilm(canvas, fps)
  const all = only?.length ?? framesOf(job.film, fps)
  try {
    for (let i = 0; i < all; i++) {
      const inside = stop && ((part: number) => stop(i + part))
      const drawn = await drawer.draw(job, (only?.[i] ?? i) / fps, {
        width,
        height,
        fine,
        light,
        samples,
        stop: inside,
      })
      ctx.drawImage(drawn, 0, 0, width, height)
      await file.add(i)
      if (!(await step(i + 1, all, canvas))) {
        await file.cancel()
        return null
      }
    }
    return await file.finish()
  } catch (e) {
    await file.cancel().catch(() => {})
    if (e instanceof Stopped) return null
    throw e
  }
}
