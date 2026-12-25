import { type FilmChanges, filmDocument, planFilm, screensSeen, withFilmDocument, withoutTracing } from '@storelit/core'
import { type Film, FORMAT_IDS, FORMATS, type FormatId, framesOf } from '@storelit/films'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useStore } from '../store'
import { canStage, canTrace } from '../worker/film'
import { useDrops } from './Drop'
import { ExportDialog } from './ExportDialog'
import { exportStill } from './exportFilm'
import type { Exported } from './exportKit'
import { FilmWords } from './FilmWords'
import { useHere, useOwn } from './here'
import { KeepFilm } from './Keep'
import { Player } from './Player'
import { Editing, Missing, type Open, useKeeping } from './Preset'
import { ExportResult, Section } from './parts'
import { Aimed, Settings, useScreens, useStageAim } from './Staged'

/** One film on one device: seen, changed and exported. */
export function Cinematics({ film, ...open }: Open & { film: Film }) {
  const { at, listDrawn, onBusy } = open
  const { product, update } = useHere()
  const { fail } = useStore.getState()
  const own = useOwn().films.includes(film)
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
  const slots = screensSeen(product, film, doc)
  /** From the settings to the last file. Nothing else can be done meanwhile, as they need the graphics card. */
  const [exporting, setExporting] = useState(false)
  const [result, setResult] = useState<Exported | null>(null)
  const [drawing, setDrawing] = useState(false)
  const frame = useRef(0)
  const jump = useRef<(second: number) => void>(() => {})
  const [saving, setSaving] = useState(false)
  const change = (patch: (d: FilmChanges) => FilmChanges, merge?: string, saved?: Film) =>
    update((p) => withFilmDocument(p, patch({ ...filmDocument(p), filmId: film.id })), merge, saved)
  const { slot, setPicked, assign } = useScreens(film, slots, change)
  const { aim, shapesOf } = useStageAim(film, planned, slot, doc)
  const drops = useDrops({ aim, held: exporting, onDrop: (on) => setPicked(on.slot) })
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
      menu={<KeepFilm film={film} doc={doc} own={own} change={change} {...keeping} />}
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
          {planned.job.say && (
            <FilmWords
              film={film}
              planned={planned}
              doc={doc}
              change={change}
              show={(second) => jump.current(second)}
            />
          )}
          <Settings
            at={at}
            film={film}
            planned={planned}
            doc={doc}
            slots={slots}
            slot={slot}
            change={change}
            pick={setPicked}
            assign={assign}
          />
          <Section title="Still">
            <button
              type="button"
              className="btn w-full"
              disabled={!!planned.missing || saving}
              onClick={() => void saveStill()}
            >
              {saving ? 'Saving…' : 'Save this moment as PNG'}
            </button>
          </Section>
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
        />
      ) : (
        <p className="m-auto max-w-md p-6 text-center text-sm text-dim">
          Films need WebGL. This browser does not offer that on this computer. Open the project in another browser.
        </p>
      )}
    </Editing>
  )
}
