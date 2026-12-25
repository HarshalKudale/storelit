/** A mockup in real light: a scene that is seen, changed and exported whole. */
import {
  addressOf,
  type FilmChanges,
  type Looked,
  type PlannedFilm,
  planFilm,
  studioDocument,
  withHeld,
  withoutTracing,
  withStudioDocument,
} from '@storelit/core'
import { bothBy, type Film, FORMAT_IDS, type FormatId, PICTURES } from '@storelit/films'
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react'
import { useStore } from '../store'
import { canStage, canTrace, filmWorker, supplyFilm } from '../worker/film'
import { useDrops } from './Drop'
import { ExportDialog } from './ExportDialog'
import type { Exported } from './exportKit'
import { Handles } from './Handles'
import { useHere, useOwn } from './here'
import { KeepFilm } from './Keep'
import { Editing, Missing, type Open, useFolding, useKeeping } from './Preset'
import { ExportResult } from './parts'
import { ScenePanel } from './ScenePanel'
import { Aimed, useStageAim } from './Staged'
import { type Seen, useStanding } from './standing'

/** What is being drawn: the picture in quick light, or its real light, which can wait for more. */
export type Drawing = 'quick' | 'traced' | undefined

/** Part of the exported size, along one side, that is drawn for the screen. */
const SHOWN = 0.5

/** The scene in quick light at once, and soon after in the light that it is exported with. */
function Sight({
  planned,
  format,
  held,
  moving,
  traced,
  onLook,
  onSeen,
  mark,
  onBusy,
}: {
  planned: PlannedFilm
  format: FormatId
  held: boolean
  /** A hand moves something in it. Then only the picture itself counts, as often as it can be drawn. */
  moving: boolean
  traced: boolean
  /** Hears what is wrong with it, once it is on show. */
  onLook(looked: Looked, job: PlannedFilm['job']): void
  /** Hears where its devices are, with every picture that is drawn. */
  onSeen(seen: Seen): void
  /** Lies over the picture. */
  mark: ReactNode
  /** Hears what it draws, so that lesser work can wait. */
  onBusy(drawing: Drawing): void
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [doing, setDoing] = useState('')
  const key = JSON.stringify([planned.job, format])
  const wish = useRef({ planned, format, held, moving, traced, key })
  wish.current = { planned, format, held, moving, traced, key }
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
      if (tracing.current && (held || tracing.current !== key)) void filmWorker().stop()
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
        const steps = ['quick', 'look', 'traced'] as const
        const next = steps
          .slice(0, now.moving ? 1 : now.traced ? 3 : 2)
          .find((step) => shown.current[step] !== keys[step])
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
        const late = setTimeout(
          () => wish.current.moving || setDoing(light === 'quick' ? 'Loading…' : 'Adding light…'),
          200,
        )
        let ended = false
        try {
          if (light === 'quick') {
            await supplyFilm(useStore.getState().product!, now.planned)
            const { bitmap, marks } = await filmWorker().staged(job, width, height)
            show(bitmap, light)
            if (marks && !gone.current) onSeen({ job, format: now.format, marks })
          } else {
            tracing.current = now.key
            const bitmap = await filmWorker().traced(job, 0, width, height)
            if (bitmap && wish.current.key === now.key) show(bitmap, light)
            else bitmap?.close()
            // Stopped: whatever is wanted now comes next.
            ended = !bitmap && wish.current.key === now.key
          }
        } catch (e) {
          if (!gone.current) useStore.getState().fail(e)
        }
        clearTimeout(late)
        setDoing('')
        tracing.current = ''
        if (ended) break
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

export function Realistic({ scene, ...open }: Open & { scene: Film }) {
  const { at, listDrawn, onBusy } = open
  const { product, update } = useHere()
  const own = useOwn().scenes.includes(scene)
  const keeping = useKeeping(at)
  /** undefined until the browser has said. */
  const [able, setAble] = useState<boolean>()
  useEffect(() => {
    void canTrace().then(setAble, () => setAble(false))
  }, [])
  const doc = useMemo(() => {
    const own = studioDocument(product)
    return able === false ? { ...own, export: withoutTracing('mockup', own.export!) } : own
  }, [product, able])
  const planned = planFilm(product, scene, doc)
  const [format, setFormat] = useState<FormatId>('wide')
  const [looked, setLooked] = useState<{ job: PlannedFilm['job']; found: Looked }>()
  /** From the settings to the last file. Nothing else can be done meanwhile, as they need the graphics card. */
  const [exporting, setExporting] = useState(false)
  const [result, setResult] = useState<Exported | null>(null)
  const [drawing, setDrawing] = useState<Drawing>()
  const change = (patch: (d: FilmChanges) => FilmChanges, merge?: string, saved?: Film) =>
    update((p) => withStudioDocument(p, patch({ ...studioDocument(p), filmId: scene.id })), merge, saved)
  const [seen, setSeen] = useState<Seen>()
  /** A hand is on a device, or on the hinge of one. */
  const [hand, setHand] = useState<{ on: boolean; hinge?: string | undefined }>({ on: false })
  const onFold = useFolding(at)
  const standing = useStanding(scene, planned, seen, change)
  // Of this preset only: others have devices that are called the same. Its two layouts have the same devices.
  const address = addressOf(at)
  const [chosen, select] = useState({ address, id: undefined as string | undefined })
  const selected = chosen.address === address ? scene.devices.find((d) => d.id === chosen.id)?.id : undefined
  const setSelected = (id: string | undefined) => select({ address, id })
  useEffect(() => {
    if (!selected) return
    const onKey = (e: KeyboardEvent) => {
      // First it closes what lies over the page.
      if (e.key !== 'Escape' || e.defaultPrevented || document.querySelector(':popover-open, dialog[open]')) return
      select({ address, id: undefined })
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [address, selected])
  // Folding phones by the screen that is on, which the scene itself need not say.
  const { devices } = planned.job.film
  const { slot } = devices.find((d) => d.id === selected) ?? devices[0]!
  const { aim, shapesOf } = useStageAim(scene, planned, () => slot, doc)
  const drops = useDrops({
    aim,
    held: exporting,
    onDrop: (on) => setSelected(devices.find((d) => bothBy(d.slot).includes(on.slot))?.id),
  })
  // The list also waits for a drag, or the device under the pointer would be found seconds later, and for a hand.
  const busy = drops.over || hand.on ? 'quick' : drawing
  useEffect(() => onBusy({ drawing: busy, exporting }), [onBusy, busy, exporting])

  const ratio = PICTURES[format].width / PICTURES[format].height
  return (
    <Editing
      open={open}
      made={scene}
      busy={exporting}
      menu={<KeepFilm film={scene} doc={doc} own={own} change={change} {...keeping} />}
      middle={
        <fieldset className="seg" aria-label="Canvas">
          {FORMAT_IDS.map((f) => (
            <button
              key={f}
              type="button"
              aria-pressed={f === format}
              disabled={exporting}
              title={`${PICTURES[f].width} × ${PICTURES[f].height}`}
              onClick={() => setFormat(f)}
            >
              <i
                aria-hidden="true"
                className="h-3 rounded-[2.5px] border-[1.5px] border-current"
                style={{ aspectRatio: `${PICTURES[f].width}/${PICTURES[f].height}` }}
              />
              {PICTURES[f].name}
            </button>
          ))}
        </fieldset>
      }
      action={
        <button
          type="button"
          className="btn btn-go ml-1.5 h-9 px-4 text-sm"
          disabled={exporting || !canStage()}
          onClick={() => setExporting(true)}
        >
          Export<span className="max-md:sr-only">&nbsp;mockup</span>
        </button>
      }
      panel={
        <fieldset disabled={exporting} className="min-w-0">
          <ScenePanel
            at={at}
            scene={scene}
            planned={planned}
            doc={doc}
            selected={selected}
            standing={canStage() ? standing : undefined}
            looked={JSON.stringify(looked?.job) === JSON.stringify(planned.job) ? looked?.found : undefined}
            change={change}
            onSelect={setSelected}
          />
        </fieldset>
      }
      over={
        <>
          {drops.note}
          {exporting && (
            <ExportDialog
              planned={planned}
              doc={doc}
              able={able}
              format={format}
              at={0}
              change={change}
              onDone={(made) => {
                setExporting(false)
                setResult(made ?? null)
              }}
            />
          )}
          {result && <ExportResult result={result} onClose={() => setResult(null)} />}
        </>
      }
      {...drops.spread}
    >
      {planned.missing && <Missing>This mockup {planned.missing}.</Missing>}
      {canStage() ? (
        <Sight
          planned={withHeld(planned, hand.hinge)}
          format={format}
          held={exporting}
          moving={hand.on}
          traced={!!able && listDrawn}
          onLook={(found, job) => setLooked({ job, found })}
          onSeen={setSeen}
          mark={
            exporting ? null : (
              <>
                {/* Also while the other layout is on its way: a hand that opens a phone holds something in here. */}
                {seen && [scene.id, scene.otherScreen].includes(seen.job.film.id) && seen.format === format && (
                  <Handles
                    key={address}
                    scene={scene}
                    marks={seen.marks}
                    ratio={ratio}
                    selected={selected}
                    onSelect={setSelected}
                    standing={standing}
                    hinges={planned.hinges}
                    onFold={onFold}
                    onHold={(on, hinge) => setHand({ on, hinge })}
                    unseen={!!drops.over}
                  />
                )}
                {drops.over && <Aimed shapes={shapesOf(drops.over.slot)} ratio={ratio} />}
              </>
            )
          }
          onBusy={setDrawing}
        />
      ) : (
        <p className="m-auto max-w-md p-6 text-center text-sm text-dim">
          This mockup needs WebGL. This browser does not offer that on this computer. Choose one in flat colour from the
          list, or open the project in another browser.
        </p>
      )}
    </Editing>
  )
}
