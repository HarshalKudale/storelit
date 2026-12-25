import type { PlannedFilm } from '@storelit/core'
import { coverOf, FORMATS, type FormatId, FPS, framesOf } from '@storelit/films'
import { type ReactNode, type RefObject, useEffect, useRef, useState } from 'react'
import { useStore } from '../store'
import { filmWorker, supplyFilm } from '../worker/film'
import type { Seen } from './standing'
import { Lanes } from './Timeline'

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
/** Part of the full size, along one side, that is drawn while things move: usual, and where that is too slow. */
const SMALL = 0.5
const SMALLEST = 0.34
/** Milliseconds without a touch after which the handle counts as let go. */
const REST = 180

/** What is on show: a frame, and once it was drawn and stands still, where everything is in it. */
export interface OnShow {
  frame: number
  playing: boolean
  seen: Seen | undefined
}
/**
 * Plays a film as it will be exported. It shows every picture in turn and waits for each one, so on a slow machine it
 * runs slower than the film and never skips. Small while it moves, full size and then with traced light once it rests.
 */
export function Player({
  planned,
  format,
  held,
  moving,
  onBusy,
  at,
  jump,
  traced,
  mark,
  tools,
  rows,
  rail,
}: {
  planned: PlannedFilm
  /** Follows light once it stands still, as the export will. */
  traced: boolean
  format: FormatId
  held: boolean
  /** A hand moves something in it. Then it is drawn as often as it can be, and small. */
  moving: boolean
  /** Hears whether it draws, so that lesser work can wait. */
  onBusy(busy: boolean): void
  /** The picture on show. */
  at: RefObject<number>
  /** Filled with what shows another moment. */
  jump: RefObject<(second: number) => void>
  /** Lies over the picture. */
  mark(now: OnShow): ReactNode
  /** At the end of the bar with the button that plays it. */
  tools: ReactNode
  /** What lines up with the time, and the least width of that in pixels. */
  rows: ReactNode
  rail: number
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const { film } = planned.job
  const frames = framesOf(film)
  const [frame, setFrame] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [doing, setDoing] = useState('')
  /** Pictures a second, where that is less than the film's. */
  const [speed, setSpeed] = useState(0)
  /** Where everything was in the picture that was drawn last while the film stood still. */
  const [seen, setSeen] = useState<Seen & { frame: number }>()
  const move = (to: number) => {
    at.current = to
    setFrame(to)
  }

  jump.current = (second) => {
    fresh.current = false
    setPlaying(false)
    move(Math.min(frames - 1, Math.round(second * FPS)))
  }

  /** Nobody has chosen a moment yet, so it plays from the start. */
  const fresh = useRef(true)
  // A film with words begins on an empty scene. It opens where there is something to see, as on its card.
  // biome-ignore lint/correctness/useExhaustiveDependencies: only another film does
  useEffect(() => {
    fresh.current = true
    setPlaying(false)
    move(coverOf(film))
  }, [film.id])

  const wish = useRef({ planned, format, traced, moving: false, held, hand: moving })
  wish.current = { planned, format, traced, moving: playing && !held, held, hand: moving }
  const touched = useRef(0)
  const drawing = useRef(false)
  const refining = useRef('')
  const gone = useRef(false)
  /** What is on screen, and how long pictures of this film take. Outlives a run, or a resting picture would be drawn again and again. */
  const memory = useRef({ small: SMALL, shown: '', lit: '', filmId: '', took: [] as number[] })
  useEffect(() => {
    gone.current = false
    return () => {
      gone.current = true
      void filmWorker().stop()
    }
  }, [])

  /** What rests on screen, told by everything that changes it. */
  const still = () => {
    const w = wish.current
    return JSON.stringify([w.planned.job, w.format, Math.min(at.current, framesOf(w.planned.job.film) - 1)])
  }

  // Runs after every change. While one run is under way it picks changes up by itself.
  useEffect(() => {
    if (drawing.current) {
      // Nobody waits for the light on a picture that is no longer wanted.
      if (refining.current && (held || wish.current.moving || refining.current !== still())) void filmWorker().stop()
      return
    }
    if (held) return
    drawing.current = true
    const kept = memory.current
    const show = (bitmap: ImageBitmap, n: number, light: string) => {
      const c = canvas.current
      if (!c) return bitmap.close()
      c.width = bitmap.width
      c.height = bitmap.height
      c.getContext('bitmaprenderer')!.transferFromImageBitmap(bitmap)
      c.dataset.frame = String(n)
      c.dataset.light = light
    }
    void (async () => {
      onBusy(true)
      while (!gone.current && !wish.current.held) {
        const w = wish.current
        const { job } = w.planned
        const last = framesOf(job.film) - 1
        const n = Math.min(at.current, last)
        const hurried = w.moving || w.hand || performance.now() - touched.current < REST
        const { width, height } = FORMATS[w.format]
        const scale = hurried ? kept.small : 1
        const key = still()
        const began = performance.now()
        if (job.film.id !== kept.filmId) {
          kept.filmId = job.film.id
          kept.small = SMALL
          kept.took = []
          setSpeed(0)
        }
        if (w.moving || kept.shown !== `${key}@${scale}`) {
          // Said only when there is something to wait for.
          const late = setTimeout(() => setDoing('Loading…'), kept.took.length ? 500 : 120)
          try {
            await supplyFilm(useStore.getState().product!, w.planned)
            const size = [Math.round(width * scale), Math.round(height * scale)] as const
            if (w.moving) show(await filmWorker().frame(job, n / FPS, ...size), n, 'quick')
            else {
              const { bitmap, marks } = await filmWorker().staged(job, ...size, n / FPS)
              show(bitmap, n, 'quick')
              if (marks && !gone.current) setSeen({ job, format: w.format, marks, frame: n })
            }
          } catch (e) {
            setPlaying(false)
            wish.current = { ...wish.current, moving: false }
            useStore.getState().fail(e)
          }
          clearTimeout(late)
          setDoing('')
          kept.shown = `${key}@${scale}`
          kept.lit = ''
          const now = wish.current
          if (!now.moving || at.current !== n || now.planned.job.film.id !== kept.filmId) continue
          kept.took.push(performance.now() - began)
          if (kept.took.length >= 12) {
            const mean = kept.took.slice(2).reduce((a, b) => a + b, 0) / (kept.took.length - 2)
            if (mean > 40 && kept.small === SMALL) kept.small = SMALLEST
            setSpeed(mean > 1100 / FPS ? Math.max(1, Math.round(1000 / mean)) : 0)
            kept.took = kept.took.slice(-3)
          }
          const early = 1000 / FPS - (performance.now() - began)
          if (early > 1) await wait(early)
          // Touched or changed while it waited: that comes first.
          if (wish.current.moving && at.current === n) move(n >= last ? 0 : n + 1)
          continue
        }
        if (hurried) {
          await wait(16)
          continue
        }
        if (!w.traced || kept.lit === key) break
        setDoing('Adding light…')
        refining.current = key
        try {
          const bitmap = await filmWorker().traced(job, n / FPS, width, height)
          if (bitmap && !wish.current.moving && still() === key) show(bitmap, n, 'traced')
          else bitmap?.close()
          if (bitmap) kept.lit = key
        } catch (e) {
          kept.lit = key
          useStore.getState().fail(e)
        }
        refining.current = ''
        setDoing('')
      }
      drawing.current = false
      if (!gone.current) onBusy(false)
    })()
  })

  const { width, height } = FORMATS[format]
  return (
    <div className="flex min-h-0 min-w-0 grow flex-col bg-back">
      <div className="relative flex min-h-0 grow items-center justify-center p-6">
        <canvas
          ref={canvas}
          width={width}
          height={height}
          data-testid="film"
          data-stage
          aria-label={`${film.name}, ${FORMATS[format].name}`}
          className={`h-full w-full object-contain transition-opacity ${doing === 'Loading…' ? 'opacity-40' : ''}`}
        />
        {mark({
          frame: Math.min(frame, frames - 1),
          playing,
          seen: seen?.frame === Math.min(frame, frames - 1) && seen.format === format ? seen : undefined,
        })}
        <p
          role="status"
          aria-label="Preview"
          className={`absolute top-9 left-1/2 flex -translate-x-1/2 items-center gap-2 rounded-full bg-[#000000b0] px-3 py-1.5 text-xs text-white ${doing ? '' : 'hidden'}`}
        >
          <span className="size-3 animate-spin rounded-full border-2 border-white border-t-transparent" />
          {doing}
        </p>
      </div>
      <div className="flex h-11 shrink-0 items-center gap-3 border-t border-edge bg-panel px-3 text-xs">
        <button
          type="button"
          className="btn w-16"
          disabled={held}
          onClick={() => {
            if (!playing && fresh.current) move(0)
            fresh.current = false
            setPlaying(!playing)
          }}
        >
          {playing ? 'Pause' : 'Play'}
        </button>
        <span className="whitespace-nowrap tabular-nums text-dim">
          <b className="font-medium text-text">{(Math.min(frame, frames - 1) / FPS).toFixed(1)}</b> /{' '}
          {(frames / FPS).toFixed(1)} s
        </span>
        <span
          className="min-w-0 grow truncate text-dim max-md:invisible"
          title="The preview shows every picture and takes the time it needs. The exported film runs at full speed."
        >
          {playing && speed ? `Preview ${speed} fps` : ''}
        </span>
        {tools}
      </div>
      <Lanes
        frame={Math.min(frame, frames - 1)}
        frames={frames}
        held={held}
        rail={rail}
        onMove={(to) => {
          touched.current = performance.now()
          setPlaying(false)
          fresh.current = false
          move(to)
        }}
      >
        {rows}
      </Lanes>
    </div>
  )
}
