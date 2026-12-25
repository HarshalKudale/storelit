/** How far an export is and how long it still takes. Only arithmetic: whoever asks brings the times. */
import { drawnFrames, type FormatId, framesOf } from '@storelit/films'
import type { PlannedFilm } from './film'
import { sizeOf } from './quality'

/** One picture of an export. */
export interface Step {
  /** Its pixels. */
  size: number
  /** false where the picture below the words is used again. That takes next to no time beside following light. */
  drawn: boolean
}
/** Every picture that an export makes, file by file. */
export function stepsOf({ job, files, quality, kind }: PlannedFilm): Step[] {
  const drawn = kind === 'mockup' ? [true] : drawnFrames(job.film, quality.fps)
  return files.flatMap(({ width, height }) => drawn.map((d) => ({ size: width * height, drawn: d })))
}

/**
 * What a picture that is used again counts beside one that is drawn, in how far an export is. In seconds it is also
 * what one takes that was not timed.
 */
const AGAIN = 0.02
/** Part of an export that its first picture must be before its time says anything: it holds the loading as well. */
const TELLING = 0.05

export interface Pace {
  /** So many pictures are done after so many seconds, the last of them perhaps in part. */
  tell(done: number, seconds: number): void
  /** Part of the whole that is done, 0 to 1. */
  part(): number
  /** Seconds to go, once enough was timed to say. */
  left(): number | undefined
}
export function paceOf(steps: readonly Step[]): Pace {
  const weigh = (some: readonly Step[]) => {
    const sizes = (drawn: boolean) => some.reduce((n, s) => n + (s.drawn === drawn ? s.size : 0), 0)
    return { drawn: sizes(true), again: sizes(false) }
  }
  const all = weigh(steps)
  const whole = all.drawn + all.again * AGAIN || 1
  /** Seconds and size of what was timed. The first picture that is drawn stands apart. */
  const [first, drawn, again] = [0, 0, 0].map(() => ({ seconds: 0, size: 0 })) as [Timed, Timed, Timed]
  let [counted, at, now, since] = [0, 0, 0, 0]

  /** The picture at work, by how much of it is done. */
  const begun = () => {
    const step = steps[counted]
    return step?.drawn ? step.size * (now - counted) : 0
  }
  const behind = () => {
    const { drawn: d, again: a } = weigh(steps.slice(0, counted))
    return { drawn: d + begun(), again: a }
  }
  return {
    tell(done, seconds) {
      const full = Math.min(steps.length, Math.floor(done + 1e-9))
      if (full > counted) {
        const { drawn: d, again: a } = weigh(steps.slice(counted, full))
        // Several at once count as drawn ones if any was.
        const into = !d ? again : first.size ? drawn : first
        into.seconds += seconds - at
        into.size += d || a
        counted = full
        at = seconds
      }
      now = Math.max(done, counted)
      since = seconds - at
    },
    part() {
      const { drawn: d, again: a } = behind()
      return Math.min(1, (d + a * AGAIN) / whole)
    },
    left() {
      const done = behind()
      const rate = ({ seconds, size }: Timed) => (size ? seconds / size : undefined)
      const early = first.size ? first : { seconds: since, size: begun() }
      const each = rate(drawn) ?? (early.size >= all.drawn * TELLING ? rate(early) : undefined)
      const [d, a] = [all.drawn - done.drawn, all.again - done.again]
      if (d > 0 && each === undefined) return undefined
      return Math.max(0, d * (each ?? 0) + a * (rate(again) ?? 0))
    },
  }
}
interface Timed {
  seconds: number
  size: number
}

/** How far an export is, for whoever waits. */
export interface Progress {
  /** The file at work, counted from 1, and how many there will be. */
  file: number
  files: number
  format: FormatId
  /** Pictures that are done, of all files together. */
  frame: number
  frames: number
  /** 0 to 1. */
  part: number
  /** Seconds gone, and to go once that can be said. */
  gone: number
  left?: number
}
/** Follows an export of a planned film or mockup. */
export function follow(planned: PlannedFilm) {
  const steps = stepsOf(planned)
  const pace = paceOf(steps)
  const each = steps.length / planned.files.length
  /** `done` pictures of the file with this index, after so many seconds. */
  return (index: number, done: number, seconds: number): Progress => {
    pace.tell(index * each + done, seconds)
    const left = pace.left()
    return {
      file: index + 1,
      files: planned.files.length,
      format: planned.files[index]!.format,
      frame: Math.floor(index * each + done + 1e-9),
      frames: steps.length,
      part: pace.part(),
      gone: seconds,
      ...(left === undefined ? {} : { left }),
    }
  }
}

/** Part of an export after which its own pictures say more about the rest than what was found out before it. */
const SURE = 0.2
/**
 * Seconds to go, where the time of the whole was found out before. The first pictures hold the loading, so they count
 * little until some more are done.
 */
export function leftOf({ part, left }: { part: number; left?: number | undefined }, whole?: number) {
  if (whole === undefined) return left
  const before = whole * (1 - part)
  if (left === undefined) return before
  const own = Math.min(1, part / SURE)
  return before * (1 - own) + left * own
}

/** Pictures of one moment that are timed one after another, and how many of the first are left out: they jump there. */
const [RUN, JUMP] = [7, 2]
/** Where in a film, in the order in which they are timed. The first run only gets everything going. */
const PLACES = [0.5, 0.1, 0.9, 0.3, 0.7]
/** Paths of light in the two passes: what they differ by is what one costs. */
const PASSES = [8, 24] as const

/** Some pictures of an export, to find out by them how long all of it takes. */
export interface Probe {
  format: FormatId
  width: number
  height: number
  /** Frames of a film by number. For a mockup one for each time that it is drawn. */
  frames: number[]
  /** Each is timed once with every one of these numbers of samples. */
  passes: number[]
}
/** Tells apart what takes a different time for each pixel. */
export const probeKey = ({ job, quality: { light, resolution, fps } }: PlannedFilm) =>
  JSON.stringify([job, light, light === 'quick' && resolution, fps])

export function probeOf({ job: { film }, files, quality, kind }: PlannedFilm): Probe | undefined {
  // The largest one says most.
  const [file] = [...files].sort((a, b) => b.width * b.height - a.width * a.height)
  if (!file) return undefined
  const { format } = file
  const last = framesOf(film, quality.fps) - 1
  if (quality.light === 'quick') {
    // Of a mockup most of the time goes into the file, which goes by its pixels.
    if (kind === 'mockup')
      return { format, ...sizeOf(kind, format, '1080p'), frames: [0, 0], passes: [quality.samples] }
    const size = { format, width: file.width, height: file.height }
    const runs = PLACES.map((part) => Math.max(0, Math.min(last - RUN + 1, Math.round(part * last))))
    return {
      ...size,
      frames: runs.flatMap((from) => Array.from({ length: Math.min(RUN, last + 1) }, (_, i) => from + i)),
      passes: [quality.samples],
    }
  }
  // Light takes as long for each pixel in any size, so a small picture will do. Half the size of a mockup, as it has fewer.
  const size = { format, ...sizeOf(kind, format, kind === 'mockup' ? '1080p' : '720p') }
  return { ...size, frames: kind === 'mockup' ? [0, 0] : PLACES.map((p) => Math.round(p * last)), passes: [...PASSES] }
}

/** Seconds for a million pixels: of a picture that is drawn, of each sample in it, and of one that is used again. */
export interface Rate {
  drawn: number
  sample: number
  again: number
}
const mean = (all: readonly number[]) => all.reduce((n, x) => n + x, 0) / all.length
/** `took` has the seconds of each picture for each pass. The last ones may be missing where a computer is slow. */
export function rateOf(
  { job: { film }, quality, kind }: PlannedFilm,
  { width, height, frames, passes }: Probe,
  took: readonly (readonly number[])[],
): Rate | undefined {
  const size = (width * height) / 1e6
  const [few, more] = took
  if (!few?.length) return undefined
  if (passes.length > 1) {
    // The same moments in both, as some are much more work than others.
    const n = Math.min(few.length, more?.length ?? 0)
    if (!n) return undefined
    const [a, b] = [mean(few.slice(0, n)), mean(more!.slice(0, n))]
    const sample = Math.max(0, (b - a) / (passes[1]! - passes[0]!))
    return { drawn: Math.max(0, a - sample * passes[0]!) / size, sample: sample / size, again: AGAIN / size }
  }
  if (kind === 'mockup') return { drawn: mean(few.slice(few.length > 1 ? 1 : 0)) / size, sample: 0, again: 0 }
  const isDrawn = drawnFrames(film, quality.fps)
  const all = few.map((seconds, i) => ({ seconds, i, drawn: isDrawn[frames[i]!] }))
  const settled = all.filter(({ i }) => i >= RUN && i % RUN >= JUMP)
  const some = settled.length ? settled : all.slice(-Math.ceil(all.length / 2))
  const of = (drawn: boolean) => some.filter((s) => s.drawn === drawn).map((s) => s.seconds)
  const [d, a] = [of(true), of(false)]
  return { drawn: mean(d.length ? d : a) / size, sample: 0, again: (a.length ? mean(a) : AGAIN) / size }
}
/** Seconds of a whole export at that rate, in whatever size, canvases and number of samples. */
export function wholeTime(planned: PlannedFilm, { drawn, sample, again }: Rate): number {
  const each = drawn + sample * (planned.quality.light === 'traced' ? planned.quality.samples : 0)
  return stepsOf(planned).reduce((n, s) => n + (s.size / 1e6) * (s.drawn ? each : again), 0)
}

/** Seconds as people say them, no more than a tenth away from what they are. */
export function lasting(seconds: number): string {
  const to = (step: number) => Math.round(seconds / step) * step
  const near = seconds < 28 ? to(1) : seconds < 58 ? to(5) : seconds < 145 ? to(10) : seconds < 585 ? to(30) : to(60)
  const [h, min, s] = [Math.floor(near / 3600), Math.floor((near % 3600) / 60), near % 60]
  return [h && `${h} h`, min && `${min} min`, (s || !near) && `${s} s`].filter(Boolean).join(' ')
}
/** The same for a time that was worked out. A few seconds are not worth a number. */
export const roughly = (seconds: number) => (seconds < 10 ? 'less than 10 s' : `about ${lasting(seconds)}`)
