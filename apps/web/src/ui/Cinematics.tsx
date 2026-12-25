import {
  addressOf,
  type FilmChanges,
  filmDocument,
  planFilm,
  type Screen,
  scenesIn,
  withFilmDocument,
  withoutTracing,
} from '@storelit/core'
import { aloneIn, calledIn, type Film, FORMAT_IDS, FORMATS, type FormatId, FPS, framesOf } from '@storelit/films'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useStore } from '../store'
import { canStage, canTrace } from '../worker/film'
import { useDrops } from './Drop'
import { ExportDialog } from './ExportDialog'
import { exportStill } from './exportFilm'
import type { Exported } from './exportKit'
import { FilmScreen } from './FilmScreen'
import { FilmWords } from './FilmWords'
import { useHere, useOwn } from './here'
import { KeepFilm } from './Keep'
import { Player } from './Player'
import { Editing, Hinge, Missing, type Open, useKeeping } from './Preset'
import { capital, ExportResult } from './parts'
import { Aimed, Look, Notes, useStageAim } from './Staged'
import { type Place, railOf, Timeline } from './Timeline'

/** One film on one device: seen, changed and exported. */
export function Cinematics({ film, ...open }: Open & { film: Film }) {
  const { at, listDrawn, onBusy } = open
  const { product, update } = useHere()
  const { fail } = useStore.getState()
  const isMine = useOwn().films.includes(film)
  const keeping = useKeeping(at)
  /** undefined until the browser has said. */
  const [able, setAble] = useState<boolean>()
  useEffect(() => {
    void canTrace().then(setAble, () => setAble(false))
  }, [])
  const doc = useMemo(() => {
    const own = filmDocument(product)
    return able === false ? { ...own, export: withoutTracing('film', own.export!) } : own
  }, [product, able])
  const planned = planFilm(product, film, doc)
  const [format, setFormat] = useState<FormatId>('wide')
  const scenes = scenesIn(film, doc, planned)
  /** From the settings to the last file. Nothing else can be done meanwhile, as they need the graphics card. */
  const [exporting, setExporting] = useState(false)
  const [result, setResult] = useState<Exported | null>(null)
  const [drawing, setDrawing] = useState(false)
  const frame = useRef(0)
  const jump = useRef<(second: number) => void>(() => {})
  const [saving, setSaving] = useState(false)
  const change = (patch: (d: FilmChanges) => FilmChanges, merge?: string, saved?: Film) =>
    update((p) => withFilmDocument(p, patch({ ...filmDocument(p), filmId: film.id })), merge, saved)
  const address = addressOf(at)
  // On another preset or device nothing is selected yet.
  const [chosen, setChosen] = useState<{ address: string; place: Place | undefined }>({ address, place: undefined })
  const picked = chosen.address === address ? chosen.place : undefined
  const setPicked = (place: Place | undefined) => setChosen({ address, place })
  const scene = picked && scenes.find((s) => s.id === picked.scene)
  const own = scene && planned.job.film.devices.find((d) => d.id === picked.device)
  const selected = scene?.screens.some((s) => s.device === own?.id) ? picked : undefined
  const close = useRef(() => {})
  close.current = () => {
    // What had the keyboard goes with the panel, so it is given back to where that came from.
    if (document.activeElement?.closest('.insp'))
      document.querySelector<HTMLElement>('.cell[aria-pressed=true]')?.focus()
    setPicked(undefined)
  }
  // A scene that comes in is shown at once.
  const isIn = !!scene?.seconds
  const was = useRef({ scene: '', isIn })
  useEffect(() => {
    if (scene && isIn && was.current.scene === scene.id && !was.current.isIn) jump.current(scene.at + scene.seconds / 2)
    was.current = { scene: scene?.id ?? '', isIn }
  }, [scene, isIn])
  useEffect(() => {
    if (!selected) return
    const onKey = (e: KeyboardEvent) => {
      // First it closes what lies over the page.
      if (e.key !== 'Escape' || e.defaultPrevented || document.querySelector(':popover-open, dialog[open]')) return
      close.current()
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [selected])
  /** What a file is for that is dropped beside the picture: the selected screen, or else the first one of the scene on show. */
  const nearest = () => {
    const at = frame.current / FPS
    const now = scenes.findLast((s) => s.seconds > 0 && s.at <= at + 1e-6 && s.screens.length)
    const all = (selected ? scene : undefined) ?? now ?? scenes.find((s) => s.screens.length)
    return (all?.screens.find((s) => s.device === selected?.device) ?? all?.screens[0])!.slot
  }
  const { aim, shapesOf } = useStageAim(film, planned, nearest, doc)
  const drops = useDrops({ aim, held: exporting, onDrop: (on) => setPicked(aloneIn(on.slot)) })
  /** Selects a screen, and shows a moment of its scene unless one is on show. */
  const select = (place: Place, { side }: Screen) => {
    setPicked(place)
    const s = scenes.find((x) => x.id === place.scene)!
    const now = frame.current / FPS
    const isTwice = s.screens.filter((x) => x.device === place.device).length > 1
    if (!s.seconds || (!isTwice && now >= s.at && now < s.at + s.seconds)) return
    // A phone that opens there has its outer screen on at first and then the inner one.
    jump.current(s.at + s.seconds * (isTwice ? (side === 'cover' ? 0.1 : 0.9) : 0.5))
  }
  // The list also waits for a drag, or the device under the pointer would be found seconds later.
  const busy = drops.over ? 'quick' : drawing ? 'traced' : undefined
  useEffect(() => onBusy({ drawing: busy, exporting }), [onBusy, busy, exporting])

  async function saveStill() {
    setSaving(true)
    try {
      const now = Math.min(frame.current, framesOf(planned.job.film) - 1)
      setResult(await exportStill(product, planned, format, now, useStore.getState().folder))
    } catch (e) {
      fail(e)
    }
    setSaving(false)
  }

  return (
    <Editing
      open={open}
      made={film}
      busy={exporting}
      menu={<KeepFilm film={film} doc={doc} own={isMine} change={change} {...keeping} />}
      middle={
        <fieldset className="seg" aria-label="Canvas">
          {FORMAT_IDS.map((f) => (
            <button
              key={f}
              type="button"
              aria-pressed={f === format}
              disabled={exporting}
              title={`${FORMATS[f].width} × ${FORMATS[f].height}`}
              onClick={() => setFormat(f)}
            >
              <i
                aria-hidden="true"
                className="h-3 rounded-[2.5px] border-[1.5px] border-current"
                style={{ aspectRatio: `${FORMATS[f].width}/${FORMATS[f].height}` }}
              />
              {FORMATS[f].name}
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
          Export<span className="max-md:sr-only">&nbsp;film</span>
        </button>
      }
      panel={
        <fieldset disabled={exporting} className="min-w-0">
          {selected && scene && own ? (
            <FilmScreen
              key={`${scene.id}/${own.id}`}
              {...{ film, own, scene, scenes, doc, change }}
              onClose={() => close.current()}
            />
          ) : (
            <>
              {planned.job.say && (
                <FilmWords
                  film={film}
                  planned={planned}
                  doc={doc}
                  change={change}
                  show={(second) => jump.current(second)}
                />
              )}
              <Look film={film} planned={planned} doc={doc} change={change} />
              <Hinge at={at} hinges={planned.hinges} />
              <p className="p-2.5 text-[11px] text-dim">
                Click a screen below the picture to change what it shows in that scene, or drop a file on it.
              </p>
            </>
          )}
          <Notes planned={planned} />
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
              at={frame.current}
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
      {planned.missing && <Missing>This film {planned.missing}.</Missing>}
      {canStage() ? (
        <Player
          planned={planned}
          format={format}
          // A film that ran on would carry the device away from under the file.
          held={exporting || !!drops.over}
          mark={
            drops.over &&
            !exporting && (
              <Aimed shapes={shapesOf(drops.over.slot)} ratio={FORMATS[format].width / FORMATS[format].height} />
            )
          }
          onBusy={setDrawing}
          at={frame}
          jump={jump}
          traced={!!able && listDrawn && planned.quality.light === 'traced'}
          rail={railOf(scenes)}
          rows={
            <Timeline
              scenes={scenes}
              selected={selected}
              held={exporting}
              nameOf={({ device, side }) =>
                `${capital(calledIn(planned.job.film.devices.find((d) => d.id === device)!))}${side ? `, ${side === 'cover' ? 'outer' : 'inner'} screen,` : ''}`
              }
              onGo={(second) => jump.current(second)}
              onSelect={select}
            />
          }
          tools={
            <button
              type="button"
              className="btn"
              disabled={!!planned.missing || saving || exporting}
              title="Save this moment as a PNG"
              onClick={() => void saveStill()}
            >
              {saving ? 'Saving…' : 'Save Frame'}
            </button>
          }
        />
      ) : (
        <p className="m-auto max-w-md p-6 text-center text-sm text-dim">
          Films need WebGL. This browser does not offer that on this computer. Open the project in another browser.
        </p>
      )}
    </Editing>
  )
}
