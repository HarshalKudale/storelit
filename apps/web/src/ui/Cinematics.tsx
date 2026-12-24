import {
  type FilmChanges,
  filmDocument,
  filmOf,
  filmOnDevice,
  listFilms,
  madeForDevice,
  onePerPair,
  planFilm,
  slotsOf,
  withFilmDocument,
  withoutTracing,
} from '@storelit/core'
import { type Film, FORMAT_IDS, FORMATS, type FormatId, framesOf } from '@storelit/films'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useStore } from '../store'
import { canTrace } from '../worker/film'
import { ErrorBar } from './App'
import { DevicePicker } from './Devices'
import { useDrops } from './Drop'
import { ExportDialog } from './ExportDialog'
import { exportStill } from './exportFilm'
import type { Exported } from './exportKit'
import { FilmWords } from './FilmWords'
import { KeepFilm } from './Keep'
import { Player } from './Player'
import { ExportResult, Rail, Section, TopBar, useUndoKeys } from './parts'
import { Aimed, Captures, FilmCard, Settings, useCards, useScreens, useStageAim } from './Staged'
import { toAssets } from './Tray'

/** Films belong to the project, as mockups do. Every one is on the list, whichever captures there are. */
export function Cinematics() {
  useUndoKeys('cinematics')
  const product = useStore((s) => s.product)!
  const { update, fail } = useStore.getState()
  /** undefined until the browser has said. */
  const [able, setAble] = useState<boolean>()
  useEffect(() => {
    void canTrace().then(setAble, () => setAble(false))
  }, [])
  const doc = useMemo(() => {
    const own = filmDocument(product)
    return able === false ? { ...own, export: withoutTracing('film', own.export!) } : own
  }, [product, able])
  const all = useStore((s) => s.myFilms)
  const mine = useMemo(() => all.filter((f) => !f.kit), [all])
  const listed = useMemo(() => listFilms(product, mine), [product, mine])
  const film = filmOf(product, mine)
  const planned = planFilm(product, film, doc)
  const [format, setFormat] = useState<FormatId>('wide')
  const [run, setRun] = useState(0)
  const slots = slotsOf(film)
  /** From the settings to the last file. Nothing else can be done meanwhile, as they need the graphics card. */
  const [exporting, setExporting] = useState(false)
  const [result, setResult] = useState<Exported | null>(null)
  const [drawing, setDrawing] = useState(false)
  const at = useRef(0)
  const jump = useRef<(second: number) => void>(() => {})
  const [saving, setSaving] = useState(false)
  const device = useStore((s) => s.device)
  /** A film with the device that the list is for. */
  const onDevice = (d: FilmChanges, f: Film) => (device ? filmOnDevice(product, f, d, device) : d)
  const inList = useMemo(
    // The one on show stays as it is, whatever is on its other devices.
    () =>
      device
        ? listed.reduce((d, { film: f }) => (f.id === film.id ? d : filmOnDevice(product, f, d, device)), doc)
        : doc,
    [listed, doc, device, product, film.id],
  )
  const shown = useMemo(() => {
    const own = listed.filter(({ film: f }) => mine.includes(f))
    const all = listed.filter(({ film: f }) => !mine.includes(f))
    const ours = device ? madeForDevice(all, ({ film: f }) => f, device) : all
    return [
      ...own,
      ...onePerPair(
        ours,
        ({ film: f }) => f,
        film.id,
        ({ missing }) => !!missing,
      ),
    ]
  }, [listed, mine, film.id, device])
  const list = useMemo(() => shown.map(({ film: f }) => f), [shown])

  const change = (patch: (d: FilmChanges) => FilmChanges, merge?: string) =>
    update((p) => withFilmDocument(p, patch({ ...filmDocument(p), filmId: film.id })), merge)
  const { slot, setPicked, assign } = useScreens(film, slots, change)
  const { aim, shapesOf } = useStageAim(film, planned, slot, doc)
  const drops = useDrops({ aim, held: exporting, onDrop: (on) => setPicked(on.slot) })
  // The list also waits for a drag, or the device under the pointer would be found seconds later.
  const cards = useCards(list, inList, exporting || !!drops.over, drawing)
  // The best light on one picture takes longer than the whole list.
  const listDrawn = list.every((f) => cards.has(f.id))

  const card = ({ film: f, seconds }: (typeof listed)[number]) => (
    <FilmCard
      key={f.id}
      film={f}
      card={cards.get(f.id)}
      note={`${seconds.toFixed(1)} s`}
      missing={planFilm(product, f, inList).missing}
      chosen={f.id === film.id}
      disabled={exporting}
      onClick={() => {
        // The one on show may still be on another device than the list.
        if (f.id !== doc.filmId || onDevice(doc, f) !== doc) change((d) => ({ ...onDevice(d, f), filmId: f.id }))
        setRun(run + 1)
      }}
    />
  )

  return (
    <div className="flex h-screen flex-col bg-back" {...drops.spread}>
      {drops.note}
      <TopBar title="Cinematics" place="cinematics">
        <button type="button" className="btn btn-go" disabled={exporting} onClick={() => setExporting(true)}>
          Export film
        </button>
      </TopBar>
      <ErrorBar />
      <div className="flex min-h-0 grow">
        <Rail place="cinematics" busy={exporting} />
        <aside className="w-60 shrink-0 overflow-auto border-r border-edge bg-panel">
          <fieldset disabled={exporting} className="min-w-0">
            <KeepFilm film={film} doc={doc} own={mine.includes(film)} change={change} />
            <DevicePicker shown={film} onPick={(id) => change((d) => filmOnDevice(product, film, d, id))} />
          </fieldset>
          {mine.length > 0 && (
            <Section title="My films">{shown.filter(({ film: f }) => mine.includes(f)).map(card)}</Section>
          )}
          {[true, false].map((promo) => {
            const some = shown.filter(({ film: f }) => !!f.story === promo && !mine.includes(f))
            return (
              some.length > 0 && (
                <Section key={String(promo)} title={promo ? 'Promo films' : 'Cinematics'}>
                  {some.map(card)}
                </Section>
              )
            )
          })}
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
                {FORMATS[f].name}
              </button>
            ))}
            <span className="ml-2 text-dim">
              {FORMATS[format].width} × {FORMATS[format].height}
            </span>
            {planned.missing && <span className="ml-auto text-warn">This film {planned.missing}.</span>}
          </div>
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
            run={run}
            onBusy={setDrawing}
            at={at}
            jump={jump}
            traced={!!able && listDrawn && planned.quality.light === 'traced'}
          />
        </div>
        <aside className="w-68 shrink-0 overflow-auto border-l border-edge bg-panel">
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
              film={film}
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
            <Section title="Still">
              <button
                type="button"
                className="btn w-full"
                disabled={!!planned.missing || saving}
                onClick={async () => {
                  setSaving(true)
                  try {
                    setResult(
                      await exportStill(
                        product,
                        planned,
                        format,
                        Math.min(at.current, framesOf(planned.job.film) - 1),
                        useStore.getState().folder,
                      ),
                    )
                  } catch (e) {
                    fail(e)
                  }
                  setSaving(false)
                }}
              >
                {saving ? 'Saving…' : 'Save this moment as PNG'}
              </button>
            </Section>
          </fieldset>
        </aside>
      </div>
      <Captures film={film} doc={doc} planned={planned} slot={slot} disabled={exporting} assign={assign} />
      {exporting && (
        <ExportDialog
          planned={planned}
          doc={doc}
          able={able}
          format={format}
          at={at.current}
          change={change}
          onDone={(made) => {
            setExporting(false)
            setResult(made ?? null)
          }}
        />
      )}
      {result && <ExportResult result={result} onClose={() => setResult(null)} />}
    </div>
  )
}
