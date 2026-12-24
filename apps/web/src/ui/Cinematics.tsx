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
} from '@storelit/core'
import { type Film, FORMAT_IDS, FORMATS, type FormatId, framesOf } from '@storelit/films'
import type { FilmDocument } from '@storelit/schema'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useStore } from '../store'
import { canTrace } from '../worker/film'
import { ErrorBar } from './App'
import { DevicePicker } from './Devices'
import { useDrops } from './Drop'
import { exportFilm, exportStill } from './exportFilm'
import type { Exported } from './exportKit'
import { FilmWords } from './FilmWords'
import { KeepFilm } from './Keep'
import { Player } from './Player'
import { ExportResult, Rail, Section, TopBar, useUndoKeys } from './parts'
import { Aimed, Captures, FilmCard, Settings, useCards, useScreens, useStageAim } from './Staged'
import { toAssets } from './Tray'

/** Time to go, once enough is done to tell. */
function left(part: number, began: number) {
  const gone = (performance.now() - began) / 1000
  if (part < 0.02 || gone < 5) return ''
  const seconds = (gone / part) * (1 - part)
  return seconds < 90 ? `, ${Math.ceil(seconds / 10) * 10} s left` : `, ${Math.round(seconds / 60)} min left`
}

/** Films belong to the project, as mockups do. Every one is on the list, whichever captures there are. */
export function Cinematics() {
  useUndoKeys('cinematics')
  const product = useStore((s) => s.product)!
  const { update, fail } = useStore.getState()
  const doc = useMemo(() => filmDocument(product), [product])
  const all = useStore((s) => s.myFilms)
  const mine = useMemo(() => all.filter((f) => !f.kit), [all])
  const listed = useMemo(() => listFilms(product, mine), [product, mine])
  const film = filmOf(product, mine)
  const planned = planFilm(product, film, doc)
  const [format, setFormat] = useState<FormatId>('wide')
  const [run, setRun] = useState(0)
  const slots = slotsOf(film)
  /** Part done, 0 to 1. */
  const [progress, setProgress] = useState<number | null>(null)
  const [result, setResult] = useState<Exported | null>(null)
  const stopped = useRef(false)
  useEffect(() => {
    stopped.current = false
    return () => {
      stopped.current = true
    }
  }, [])
  const exporting = progress !== null
  const began = useRef(0)
  /** undefined until the browser has said. */
  const [able, setAble] = useState<boolean>()
  useEffect(() => {
    void canTrace().then(setAble, () => setAble(false))
  }, [])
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

  async function runExport() {
    stopped.current = false
    setProgress(0)
    began.current = performance.now()
    setResult(null)
    try {
      setResult(
        await exportFilm(
          product,
          planned,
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
          disabled={exporting || planned.files.length === 0}
          onClick={runExport}
        >
          {exporting ? `Rendering… ${Math.round(progress * 100)} %${left(progress, began.current)}` : 'Export film'}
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
            traced={!!able && listDrawn && doc.quality === 'traced' && planned.job.film.stage.look !== 'flat'}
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
            <Section title="Export">
              <label className="block text-[11px] text-[#c4c4c4]">
                Quality
                <select
                  aria-label="Quality"
                  className="field mt-0.5 py-0.5 text-xs"
                  value={able === false ? 'quick' : doc.quality}
                  disabled={!able}
                  onChange={(e) => change((d) => ({ ...d, quality: e.target.value as FilmDocument['quality'] }))}
                >
                  <option value="traced">Traced light: best, minutes for a film</option>
                  <option value="quick">Quick: seconds for a film</option>
                </select>
              </label>
              {able === false && (
                <p className="text-[11px] text-dim">
                  Traced light needs WebGPU, which this browser does not offer on this computer.
                </p>
              )}
              <div className="grid grid-cols-2 gap-2">
                <label className="block text-[11px] text-[#c4c4c4]">
                  Size
                  <select
                    aria-label="Size"
                    className="field mt-0.5 py-0.5 text-xs"
                    value={doc.resolution}
                    onChange={(e) =>
                      change((d) => ({ ...d, resolution: e.target.value as FilmDocument['resolution'] }))
                    }
                  >
                    <option value="1080p">Full HD</option>
                    <option value="4k">4K</option>
                  </select>
                </label>
                <label className="block text-[11px] text-[#c4c4c4]">
                  Speed
                  <select
                    aria-label="Speed"
                    className="field mt-0.5 py-0.5 text-xs"
                    value={doc.fps}
                    onChange={(e) => change((d) => ({ ...d, fps: Number(e.target.value) as FilmDocument['fps'] }))}
                  >
                    <option value={30}>30 fps</option>
                    <option value={60}>60 fps</option>
                  </select>
                </label>
              </div>
              {doc.quality === 'traced' && able && (doc.resolution === '4k' || doc.fps === 60) && (
                <p className="text-[11px] text-dim">
                  About {(doc.resolution === '4k' ? 4 : 1) * (doc.fps === 60 ? 2 : 1)} times the wait of Full HD at 30
                  fps.
                </p>
              )}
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
                  {FORMATS[f].name}
                  <span className="text-dim">
                    {FORMATS[f].width * (doc.resolution === '4k' ? 2 : 1)} ×{' '}
                    {FORMATS[f].height * (doc.resolution === '4k' ? 2 : 1)}
                  </span>
                </label>
              ))}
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
              <p className="text-[11px] text-dim">
                MP4 without sound, for YouTube, websites and posts. Not for App Store previews, which must show only the
                app itself.
              </p>
            </Section>
          </fieldset>
        </aside>
      </div>
      <Captures film={film} doc={doc} planned={planned} slot={slot} disabled={exporting} assign={assign} />
      {result && <ExportResult result={result} onClose={() => setResult(null)} />}
    </div>
  )
}
