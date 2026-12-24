/** How far an export is and how long it still takes. Only arithmetic: whoever asks brings the times. */
import { drawnFrames, type FormatId } from '@storelit/films'
import type { PlannedFilm } from './film'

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

/** What a picture that is used again counts beside one that is drawn, in how far an export is. */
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

/** Work that a traced picture takes beside its samples, such as taking the noise out, as if it were so many more. */
const BESIDE = 8
/** One traced picture that was timed. */
export interface Trial {
  /** Its pixels. */
  size: number
  samples: number
  seconds: number
}
/** Seconds that a whole export with traced light takes, going by one picture of it. The settings may be others by now. */
export function wholeTime(planned: PlannedFilm, { size, samples, seconds }: Trial): number {
  const each = (seconds / size / (samples + BESIDE)) * (planned.quality.samples + BESIDE)
  return stepsOf(planned).reduce((n, s) => n + (s.drawn ? s.size * each : 0), 0)
}

/** Seconds as people say them. */
export function lasting(seconds: number): string {
  if (seconds < 10) return 'a few seconds'
  if (seconds < 90) return `${Math.ceil(seconds / 5) * 5} s`
  const minutes = Math.round(seconds / 60)
  if (minutes < 60) return `${minutes} min`
  return `${Math.floor(minutes / 60)} h${minutes % 60 ? ` ${minutes % 60} min` : ''}`
}
