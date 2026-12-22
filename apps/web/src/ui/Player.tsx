import type { PlannedFilm } from '@assetkit/core'
import { FORMATS, type FormatId, FPS, framesOf } from '@assetkit/films'
import { useEffect, useRef, useState } from 'react'
import { useStore } from '../store'
import { filmWorker, supplyFilm } from '../worker/film'

/** Plays a film as it will be exported. The clock runs here; the worker only draws the moments it is asked for. */
export function Player({
  planned,
  format,
  held,
  run,
  onMove,
  frame,
  setFrame,
  traced,
}: {
  planned: PlannedFilm
  /** Follows light once it stands still, as the export will. */
  traced: boolean
  format: FormatId
  held: boolean
  run: number
  /** Hears whether it plays. */
  onMove(moving: boolean): void
  frame: number
  setFrame(frame: number): void
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const { film } = planned.job
  const frames = framesOf(film)
  const [playing, setPlaying] = useState(false)
  const moving = playing && !held
  const at = Math.min(frame, frames - 1)
  useEffect(() => onMove(moving), [moving, onMove])

  // Choosing a film plays it from the start.
  useEffect(() => {
    setFrame(0)
    setPlaying(run > 0 && !matchMedia('(prefers-reduced-motion: reduce)').matches)
  }, [run, setFrame])

  const first = useRef(0)
  first.current = at
  useEffect(() => {
    if (!moving) return
    const from = performance.now() - (first.current / FPS) * 1000
    let next = requestAnimationFrame(function tick(now) {
      setFrame(Math.max(0, Math.floor(((now - from) / 1000) * FPS)) % frames)
      next = requestAnimationFrame(tick)
    })
    return () => cancelAnimationFrame(next)
  }, [moving, frames, setFrame])

  // One picture at a time, always of the latest wish, so that a slow machine skips pictures and does not fall behind.
  const { width, height } = FORMATS[format]
  const scale = moving ? 0.5 : 1
  const wish = useRef({ planned, at, width: 0, height: 0, traced })
  wish.current = { planned, at, width: width * scale, height: height * scale, traced: traced && !moving }
  const drawing = useRef(false)
  const shown = useRef('')
  const [refining, setRefining] = useState(false)
  useEffect(() => {
    if (drawing.current || held) return
    drawing.current = true
    void (async () => {
      for (;;) {
        const w = wish.current
        const signature = JSON.stringify([w.planned.job, w.at, w.width, w.height, w.traced])
        if (signature === shown.current) break
        shown.current = signature
        const show = (bitmap: ImageBitmap) => {
          const c = canvas.current
          if (!c) return bitmap.close()
          c.width = bitmap.width
          c.height = bitmap.height
          c.getContext('bitmaprenderer')!.transferFromImageBitmap(bitmap)
          c.dataset.frame = String(w.at)
        }
        try {
          await supplyFilm(useStore.getState().product!, w.planned)
          show(await filmWorker().frame(w.planned.job, w.at / FPS, w.width, w.height))
          if (!w.traced) continue
          // Only for a moment that stays: a slider on the move asks for the next one before this is over.
          await new Promise((r) => setTimeout(r, 250))
          const now = wish.current
          if (JSON.stringify([now.planned.job, now.at, now.width, now.height, now.traced]) !== signature) continue
          setRefining(true)
          show(await filmWorker().frame(w.planned.job, w.at / FPS, w.width, w.height, 'traced'))
        } catch (e) {
          setPlaying(false)
          useStore.getState().fail(e)
        }
        setRefining(false)
      }
      drawing.current = false
    })()
  })

  return (
    <div className="flex min-h-0 min-w-0 grow flex-col bg-back">
      <div className="flex min-h-0 grow items-center justify-center p-6">
        <canvas
          ref={canvas}
          width={width}
          height={height}
          data-testid="film"
          aria-label={`${film.name}, ${FORMATS[format].name}`}
          className="h-full w-full object-contain"
        />
      </div>
      <div className="flex h-11 shrink-0 items-center gap-3 border-t border-edge bg-panel px-3 text-xs">
        <button type="button" className="btn w-16" disabled={held} onClick={() => setPlaying(!playing)}>
          {playing ? 'Pause' : 'Play'}
        </button>
        <input
          type="range"
          aria-label="Time"
          className="grow accent-[#b4b4b4]"
          min={0}
          max={frames - 1}
          value={at}
          disabled={held}
          onChange={(e) => {
            setPlaying(false)
            setFrame(Number(e.target.value))
          }}
        />
        <span className="w-20 text-dim">{refining ? 'Lighting…' : ''}</span>
        <span className="w-24 text-right tabular-nums text-dim">
          {(at / FPS).toFixed(1)} / {(frames / FPS).toFixed(1)} s
        </span>
      </div>
    </div>
  )
}
