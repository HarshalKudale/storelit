/** A mockup in real light: a scene that is seen, changed and exported whole. */
import { type Looked, type PlannedFilm, planScene, slotsOf, studioDocument, withStudioDocument } from '@storelit/core'
import { type Film, FORMAT_IDS, type FormatId, PICTURES } from '@storelit/films'
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react'
import { useStore } from '../store'
import { canStage, canTrace, filmWorker, supplyFilm } from '../worker/film'
import { ErrorBar } from './App'
import { useDrops } from './Drop'
import { exportScene } from './exportFilm'
import type { Exported } from './exportKit'
import { KeepFilm } from './Keep'
import { Position } from './Position'
import { ExportResult, type Place, Rail, Section, TopBar } from './parts'
import { Aimed, Captures, type Change, Settings, useScreens, useStageAim } from './Staged'
import { toAssets } from './Tray'

/** What is being drawn: the picture in quick light, or its real light, which can wait for more. */
export type Drawing = 'quick' | 'traced' | undefined

/** Part of the exported size, along one side, that is drawn for the screen. */
const SHOWN = 0.5

/** The scene in quick light at once, and soon after in the light that it is exported with. */
function Sight({
  planned,
  format,
  held,
  traced,
  onLook,
  mark,
  onBusy,
}: {
  planned: PlannedFilm
  format: FormatId
  held: boolean
  traced: boolean
  /** Hears what is wrong with it, once it is on show. */
  onLook(looked: Looked, job: PlannedFilm['job']): void
  /** Lies over the picture. */
  mark: ReactNode
  /** Hears what it draws, so that lesser work can wait. */
  onBusy(drawing: Drawing): void
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [doing, setDoing] = useState('')
  const key = JSON.stringify([planned.job, format])
  const wish = useRef({ planned, format, held, traced, key })
  wish.current = { planned, format, held, traced, key }
  const running = useRef(false)
  const gone = useRef(false)
  /** What is on screen, and in which light. Outlives a run, or a resting picture would be drawn again and again. */
  const shown = useRef({ quick: '', traced: '', look: '' })
  /** The picture whose light is being traced. */
  const tracing = useRef('')
  useEffect(() => {
    gone.current = false
    return () => {
      gone.current = true
      void filmWorker().stop()
    }
  }, [])

  // Runs after every change. While one run is under way it picks changes up by itself.
  useEffect(() => {
    if (running.current) {
      // Nobody waits for the light on a picture that is no longer wanted.
      if (tracing.current && tracing.current !== key) void filmWorker().stop()
      return
    }
    if (held) return
    running.current = true
    const show = (bitmap: ImageBitmap, light: string) => {
      const c = canvas.current
      if (!c) return bitmap.close()
      c.width = bitmap.width
      c.height = bitmap.height
      c.getContext('bitmaprenderer')!.transferFromImageBitmap(bitmap)
      c.dataset.light = light
    }
    void (async () => {
      while (!gone.current && !wish.current.held) {
        const now = wish.current
        const { job, files } = now.planned
        const keys = { quick: now.key, look: JSON.stringify([job, files]), traced: now.key }
        const [width, height] = [PICTURES[now.format].width * SHOWN, PICTURES[now.format].height * SHOWN]
        const next = (['quick', 'look', ...(now.traced ? (['traced'] as const) : [])] as const).find(
          (step) => shown.current[step] !== keys[step],
        )
        if (!next) break
        if (next === 'look') {
          // Once nothing newer waits to be drawn, and before the light, which takes longer.
          onBusy('quick')
          try {
            onLook(
              await filmWorker().look(
                job,
                files.map((f) => f.format),
              ),
              job,
            )
          } catch (e) {
            if (!gone.current) useStore.getState().fail(e)
          }
          shown.current.look = keys.look
          continue
        }
        const light = next
        onBusy(light)
        // Said only when there is something to wait for.
        const late = setTimeout(() => setDoing(light === 'quick' ? 'Loading…' : 'Adding light…'), 200)
        try {
          if (light === 'quick') {
            await supplyFilm(useStore.getState().product!, now.planned)
            show(await filmWorker().frame(job, 0, width, height), light)
          } else {
            tracing.current = now.key
            const bitmap = await filmWorker().traced(job, 0, width, height)
            if (bitmap && wish.current.key === now.key) show(bitmap, light)
            else bitmap?.close()
            // Stopped: whatever is wanted now comes next.
            if (!bitmap && wish.current.key === now.key) break
          }
        } catch (e) {
          if (!gone.current) useStore.getState().fail(e)
        }
        clearTimeout(late)
        setDoing('')
        tracing.current = ''
        shown.current[light] = now.key
      }
      running.current = false
      if (!gone.current) onBusy(undefined)
    })()
  })

  const { name, width, height } = PICTURES[format]
  return (
    <div className="relative flex min-h-0 min-w-0 grow items-center justify-center bg-back p-6">
      <canvas
        ref={canvas}
        width={width * SHOWN}
        height={height * SHOWN}
        data-testid="scene"
        data-stage
        aria-label={`${planned.job.film.name}, ${name}`}
        className={`h-full w-full object-contain transition-opacity ${doing === 'Loading…' ? 'opacity-40' : ''}`}
      />
      {mark}
      <p
        role="status"
        aria-label="Preview"
        className={`absolute top-9 left-1/2 flex -translate-x-1/2 items-center gap-2 rounded-full bg-[#000000b0] px-3 py-1.5 text-xs text-white ${doing ? '' : 'hidden'}`}
      >
        <span className="size-3 animate-spin rounded-full border-2 border-white border-t-transparent" />
        {doing}
      </p>
    </div>
  )
}

export function Realistic({
  scene,
  own,
  list,
  listDrawn,
  go,
  onBusy,
}: {
  scene: Film
  /** Whether the user made it. */
  own: boolean
  /** Every mockup, to choose from. */
  list: ReactNode
  /** The light on one picture takes longer than the whole list, so it comes after. */
  listDrawn: boolean
  go(place: Place): void
  onBusy(busy: { drawing: Drawing; exporting: boolean }): void
}) {
  const product = useStore((s) => s.product)!
  const { update, fail } = useStore.getState()
  const doc = useMemo(() => studioDocument(product), [product])
  const planned = planScene(product, scene)
  const [format, setFormat] = useState<FormatId>('wide')
  const [looked, setLooked] = useState<{ job: PlannedFilm['job']; found: Looked }>()
  const [progress, setProgress] = useState<number | null>(null)
  const [result, setResult] = useState<Exported | null>(null)
  const exporting = progress !== null
  const stopped = useRef(false)
  useEffect(() => {
    stopped.current = false
    return () => {
      stopped.current = true
    }
  }, [])
  /** undefined until the browser has said. */
  const [able, setAble] = useState<boolean>()
  useEffect(() => {
    void canTrace().then(setAble, () => setAble(false))
  }, [])
  const [drawing, setDrawing] = useState<Drawing>()
  const change: Change = (patch, merge) =>
    update((p) => withStudioDocument(p, patch({ ...studioDocument(p), filmId: scene.id })), merge)
  const slots = slotsOf(scene)
  const { slot, setPicked, assign } = useScreens(scene, slots, change)
  const { aim, shapesOf } = useStageAim(scene, planned, slot)
  const drops = useDrops({ aim, held: exporting, onDrop: (on) => setPicked(on.slot) })
  // The list also waits for a drag, or the device under the pointer would be found seconds later.
  const busy = drops.over ? 'quick' : drawing
  useEffect(() => onBusy({ drawing: busy, exporting }), [onBusy, busy, exporting])

  async function runExport() {
    stopped.current = false
    setProgress(0)
    setResult(null)
    try {
      setResult(
        await exportScene(
          product,
          planned,
          // Asked here again: the answer may not have come when the button is pressed.
          (await canTrace()) ? 'traced' : 'quick',
          (part) => {
            if (!stopped.current) setProgress(part)
            return !stopped.current
          },
          useStore.getState().folder,
        ),
      )
    } catch (e) {
      fail(e)
    }
    setProgress(null)
  }

  const doneOf = Math.min(planned.files.length, Math.round((progress ?? 0) * planned.files.length) + 1)

  return (
    <div className="flex h-screen flex-col bg-back" {...drops.spread}>
      {drops.note}
      <TopBar title="Mockups">
        {exporting && (
          <button
            type="button"
            className="btn"
            onClick={() => {
              stopped.current = true
            }}
          >
            Cancel
          </button>
        )}
        <button
          type="button"
          className="btn btn-go"
          disabled={exporting || planned.files.length === 0 || !canStage()}
          onClick={runExport}
        >
          {exporting ? `Making picture ${doneOf} of ${planned.files.length}…` : 'Export mockup'}
        </button>
      </TopBar>
      <ErrorBar />
      <div className="flex min-h-0 grow">
        <Rail place="mockups" busy={exporting} go={go} />
        <aside className="w-60 shrink-0 overflow-auto border-r border-edge bg-panel">
          <fieldset disabled={exporting} className="min-w-0">
            <KeepFilm film={scene} doc={doc} own={own} change={change} />
          </fieldset>
          {list}
        </aside>
        <div className="flex min-w-0 grow flex-col">
          <div className="flex h-9 shrink-0 items-center gap-1.5 border-b border-edge bg-panel px-3 text-xs">
            {FORMAT_IDS.map((f) => (
              <button
                key={f}
                type="button"
                className="btn aria-pressed:border-pick"
                aria-pressed={f === format}
                disabled={exporting}
                onClick={() => setFormat(f)}
              >
                {PICTURES[f].name}
              </button>
            ))}
            <span className="ml-2 text-dim">
              {PICTURES[format].width} × {PICTURES[format].height}
            </span>
            {planned.missing && <span className="ml-auto text-warn">This mockup {planned.missing}.</span>}
          </div>
          {canStage() ? (
            <Sight
              planned={planned}
              format={format}
              held={exporting}
              traced={!!able && listDrawn}
              onLook={(found, job) => setLooked({ job, found })}
              mark={
                drops.over &&
                !exporting && (
                  <Aimed shapes={shapesOf(drops.over.slot)} ratio={PICTURES[format].width / PICTURES[format].height} />
                )
              }
              onBusy={setDrawing}
            />
          ) : (
            <p className="m-auto max-w-md p-6 text-center text-sm text-dim">
              This is a realistic mockup, which needs WebGL. This browser does not offer that on this computer. Choose a
              simple one from the list, or open the project in another browser.
            </p>
          )}
        </div>
        <aside className="w-68 shrink-0 overflow-auto border-l border-edge bg-panel">
          <fieldset disabled={exporting} className="min-w-0">
            <Settings
              film={scene}
              planned={planned}
              doc={doc}
              slots={slots}
              slot={slot}
              change={change}
              choose={(s) => {
                setPicked(s)
                toAssets()
              }}
            />
            {canStage() && (
              <Position
                scene={scene}
                planned={planned}
                doc={doc}
                looked={looked?.job.film.id === scene.id ? looked.found : undefined}
                current={JSON.stringify(looked?.job) === JSON.stringify(planned.job)}
                change={change}
              />
            )}
            <Section title="Export">
              {FORMAT_IDS.map((f) => (
                <label key={f} className="flex items-center gap-2 text-xs">
                  <input
                    type="checkbox"
                    checked={!doc.skip.includes(f)}
                    onChange={(e) =>
                      change((d) => ({
                        ...d,
                        skip: e.target.checked ? d.skip.filter((x) => x !== f) : [...d.skip, f],
                      }))
                    }
                  />
                  {PICTURES[f].name}
                  <span className="text-dim">
                    {PICTURES[f].width} × {PICTURES[f].height}
                  </span>
                </label>
              ))}
              <p className="text-[11px] text-dim">
                {able === false
                  ? 'Real light needs WebGPU, which this browser does not offer on this computer. Pictures are made with a simpler light.'
                  : 'PNG, with real light. Each takes 10 to 25 seconds on a fast graphics card.'}
              </p>
            </Section>
          </fieldset>
        </aside>
      </div>
      <Captures planned={planned} slot={slot} disabled={exporting} assign={assign} />
      {result && <ExportResult result={result} onClose={() => setResult(null)} />}
    </div>
  )
}
