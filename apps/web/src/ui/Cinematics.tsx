import { filmOf, inFilm, isVideo, listFilms, planFilm, slotsOf } from '@storelit/core'
import { type Film, FORMAT_IDS, FORMATS, type FormatId, FPS, framesOf, LOOK_NAMES, type LookId } from '@storelit/films'
import { DEVICES, type DeviceId, type FilmDocument, familyOf } from '@storelit/schema'
import { useEffect, useMemo, useRef, useState } from 'react'
import { ACCEPT } from '../files'
import { useStore } from '../store'
import { canTrace, filmWorker, supplyFilm } from '../worker/film'
import { ErrorBar } from './App'
import { label } from './Assets'
import { exportFilm, exportStill } from './exportFilm'
import type { Exported } from './exportKit'
import { Picture, Spinner } from './Frame'
import { KeepFilm } from './Keep'
import { Player } from './Player'
import { ExportResult, type Place, Rail, Section, type Tab, TopBar, useUndoKeys } from './parts'
import { Thumb } from './Thumb'
import { useImport } from './useImport'

const CARD = 204
const slotName = (slot: string) => {
  const [kind, n] = slot.split('.')
  return `${kind![0]!.toUpperCase()}${kind!.slice(1)} ${n}`
}

/** Time to go, once enough is done to tell. */
function left(part: number, began: number) {
  const gone = (performance.now() - began) / 1000
  if (part < 0.02 || gone < 5) return ''
  const seconds = (gone / part) * (1 - part)
  return seconds < 90 ? `, ${Math.ceil(seconds / 10) * 10} s left` : `, ${Math.round(seconds / 60)} min left`
}

interface Card {
  signature: string
  /** Missing when it could not be drawn. */
  bitmap?: ImageBitmap
}
/** Outlives the page, so that coming back shows the list at once. Of one product only. */
const kept = { product: '', cards: new Map<string, Card>() }

/**
 * The last picture of every film with this product on it, drawn one after another from the top. A film without one
 * does not wait for the player, which may play for as long as it likes. One that only looks different now does.
 */
function useCards(list: Film[], document: FilmDocument, held: boolean, playing: boolean) {
  const product = useStore((s) => s.product)!
  const [cards, setCards] = useState(() => {
    if (kept.product !== product.id) kept.cards.clear()
    kept.product = product.id
    // What failed is tried again on each visit.
    for (const [id, card] of kept.cards) if (!card.bitmap) kept.cards.delete(id)
    return new Map(kept.cards)
  })
  const latest = useRef({ product, list, document, held, playing })
  latest.current = { product, list, document, held, playing }
  const running = useRef(false)
  const left = useRef(false)
  useEffect(() => {
    left.current = false
    return () => {
      left.current = true
    }
  }, [])
  // Runs after every change. While one run is under way it picks changes up by itself.
  // biome-ignore lint/correctness/useExhaustiveDependencies: read through `latest`
  useEffect(() => {
    if (running.current) return
    running.current = true
    void (async () => {
      while (!left.current && !latest.current.held) {
        const now = latest.current
        const all = now.list.map((film) => {
          const planned = planFilm(now.product, film, now.document)
          return { film, planned, signature: JSON.stringify(planned.job) }
        })
        const next =
          all.find(({ film }) => !kept.cards.has(film.id)) ??
          (now.playing ? undefined : all.find((f) => kept.cards.get(f.film.id)!.signature !== f.signature))
        if (!next) break
        const { film, planned, signature } = next
        const card: Card = { signature }
        try {
          await supplyFilm(now.product, planned)
          const width = CARD * Math.min(2, Math.ceil(devicePixelRatio))
          const height = Math.round((width * FORMATS.wide.height) / FORMATS.wide.width)
          card.bitmap = await filmWorker().card(planned.job, (framesOf(film) - 1) / FPS, width, height)
        } catch (e) {
          if (!left.current) useStore.getState().fail(e)
        }
        // Another product may have been opened meanwhile.
        if (kept.product !== now.product.id) break
        kept.cards.set(film.id, card)
        setCards(new Map(kept.cards))
      }
      running.current = false
    })()
  }, [product, list, document, held, playing])
  return cards
}

export function Cinematics({ tab, go }: { tab: Tab; go(place: Place, tab: Tab): void }) {
  const product = useStore((s) => s.product)!
  const { update, fail } = useStore.getState()
  const { busy, add } = useImport()
  useUndoKeys()
  const doc = product.cinematics
  const mine = useStore((s) => s.myFilms)
  const listed = useMemo(() => listFilms(product, mine), [product, mine])
  const film = filmOf(product, mine)
  const planned = planFilm(product, film, doc)
  const [format, setFormat] = useState<FormatId>('wide')
  const [run, setRun] = useState(0)
  const [picked, setPicked] = useState('')
  const slots = slotsOf(film)
  const slot = slots.includes(picked) ? picked : slots[0]!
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
  const [saving, setSaving] = useState(false)
  const shown = useMemo(
    () => [...listed.filter(({ film: f }) => mine.includes(f)), ...listed.filter(({ film: f }) => !mine.includes(f))],
    [listed, mine],
  )
  const list = useMemo(() => shown.map(({ film: f }) => f), [shown])
  const cards = useCards(list, doc, exporting || tab !== 'templates', drawing)
  // The best light on one picture takes longer than the whole list.
  const listDrawn = tab !== 'templates' || list.every((f) => cards.has(f.id))

  const change = (patch: (d: FilmDocument) => FilmDocument, merge?: string) =>
    update((p) => ({ ...p, cinematics: patch({ ...p.cinematics, filmId: film.id }) }), merge)
  const setColours = (colours: Record<string, string>, merge?: string) =>
    change((d) => ({ ...d, theme: { ...d.theme, [film.id]: colours } }), merge)
  /** null leaves the screen empty, undefined fills it automatically. */
  const assign = (id: string | null | undefined) =>
    change((d) => {
      const key = inFilm(film, slot)
      const { [key]: _, ...rest } = d.slots
      return { ...d, slots: id === undefined ? rest : { ...rest, [key]: id } }
    })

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

  const card = ({ film: f, missing }: { film: Film; missing?: string | undefined }) => (
    <button
      key={f.id}
      type="button"
      aria-pressed={f.id === film.id}
      disabled={exporting}
      onClick={() => {
        if (f.id !== doc.filmId) change((d) => ({ ...d, filmId: f.id }))
        setRun(run + 1)
      }}
      className="block w-full cursor-pointer rounded bg-head p-2 text-left aria-pressed:bg-[#4a4a4a]"
    >
      <b className="mb-1.5 flex justify-between text-xs">
        {f.name}
        <span className="font-normal text-dim">{(framesOf(f) / FPS).toFixed(1)} s</span>
      </b>
      <span className="relative block min-h-[115px] rounded-sm bg-control">
        {cards.get(f.id)?.bitmap && <Picture bitmap={cards.get(f.id)!.bitmap!} width={CARD} />}
        {!cards.has(f.id) && <Spinner />}
      </span>
      {missing && <span className="mt-1 block text-[11px] text-dim">{missing}</span>}
    </button>
  )

  return (
    <div className="flex h-screen flex-col bg-back">
      <TopBar title="Cinematics">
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
        <Rail place="cinematics" tab={tab} busy={exporting} go={go} />
        <aside className="w-60 shrink-0 overflow-auto border-r border-edge bg-panel">
          {tab === 'templates' ? (
            <>
              <fieldset disabled={exporting} className="min-w-0">
                <KeepFilm film={film} doc={doc} own={mine.includes(film)} change={change} />
              </fieldset>
              {mine.length > 0 && (
                <Section title="My films">{shown.filter(({ film: f }) => mine.includes(f)).map(card)}</Section>
              )}
              <Section title="Cinematics">{shown.filter(({ film: f }) => !mine.includes(f)).map(card)}</Section>
            </>
          ) : (
            <Section title="Assets">
              <p className="text-[11px] text-dim">Click a recording or screenshot to show it on {slotName(slot)}.</p>
              <div className="grid grid-cols-3 gap-1.5">
                {product.assets
                  .filter((a) => a.kind !== 'logo')
                  .map((a) => (
                    <button
                      key={a.id}
                      type="button"
                      title={`${a.name} · ${label(a)}`}
                      aria-label={`Use ${a.name}`}
                      aria-pressed={planned.media[slot]?.id === a.id}
                      disabled={exporting}
                      onClick={() => assign(a.id)}
                      className="cursor-pointer rounded bg-edge p-1 aria-pressed:outline-2 aria-pressed:outline-pick"
                    >
                      <Thumb asset={a} className="h-20 w-full" />
                      <span className="block truncate text-[10px]">{a.name}</span>
                    </button>
                  ))}
              </div>
              <label className="btn">
                {busy ? 'Adding…' : 'Add assets…'}
                <input
                  type="file"
                  multiple
                  accept={ACCEPT}
                  className="sr-only"
                  onChange={(e) => {
                    void add([...(e.target.files ?? [])])
                    e.target.value = ''
                  }}
                />
              </label>
            </Section>
          )}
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
            held={exporting}
            run={run}
            onBusy={setDrawing}
            at={at}
            traced={!!able && listDrawn && doc.quality === 'traced' && planned.job.film.stage.look !== 'flat'}
          />
        </div>
        <aside className="w-68 shrink-0 overflow-auto border-l border-edge bg-panel">
          <fieldset disabled={exporting} className="min-w-0">
            <Section title="Light">
              <select
                aria-label="Light"
                className="field py-0.5 text-xs"
                value={planned.job.film.stage.look}
                onChange={(e) => change((d) => ({ ...d, looks: { ...d.looks, [film.id]: e.target.value } }))}
              >
                {(Object.keys(LOOK_NAMES) as LookId[]).map((id) => (
                  <option key={id} value={id}>
                    {LOOK_NAMES[id]}
                  </option>
                ))}
              </select>
            </Section>
            <Section title="Colours">
              <div className="flex justify-between text-[11px] text-[#c4c4c4]">
                {(['ground', 'ink', 'accent', 'alt'] as const).map((key) => (
                  <label key={key} className="flex items-center gap-1 capitalize">
                    <input
                      type="color"
                      className="h-5 w-6 border-0 bg-transparent p-0"
                      value={planned.job.film.theme[key]}
                      onChange={(e) => setColours({ ...doc.theme[film.id], [key]: e.target.value }, `film-${key}`)}
                    />
                    {key}
                  </label>
                ))}
              </div>
              <div className="flex gap-1">
                <button
                  type="button"
                  className="btn"
                  onClick={() =>
                    setColours({ ...doc.theme[film.id], accent: product.brand.accent, alt: product.brand.primary })
                  }
                >
                  Use logo colours
                </button>
                <button type="button" className="btn" onClick={() => setColours({})}>
                  Reset
                </button>
              </div>
            </Section>
            <Section title="Screens">
              {slots.map((s) => {
                const asset = planned.media[s]
                const key = inFilm(film, s)
                return (
                  <div
                    key={s}
                    className={`flex gap-2 rounded p-1.5 text-[11px] ${s === slot ? 'bg-[#4a4a4a]' : 'bg-head'}`}
                  >
                    <button
                      type="button"
                      aria-label={`Change ${slotName(s)}`}
                      aria-pressed={s === slot}
                      className="shrink-0 cursor-pointer rounded bg-edge"
                      onClick={() => {
                        setPicked(s)
                        go('cinematics', 'assets')
                      }}
                    >
                      {asset ? <Thumb asset={asset} className="h-14 w-14" /> : <span className="block h-14 w-14" />}
                    </button>
                    <div className="min-w-0 grow space-y-1">
                      <b className="block">{slotName(s)}</b>
                      <span className="block truncate text-dim">{asset?.name ?? 'Empty'}</span>
                      {asset && isVideo(asset) && (
                        <label className="flex items-center gap-1 text-dim">
                          Starts at
                          <input
                            type="number"
                            min={0}
                            step={0.5}
                            className="w-14 rounded border border-line bg-edge px-1"
                            value={planned.job.starts[s] ?? 0}
                            onChange={(e) => {
                              const start = { asset: asset.id, at: Math.max(0, Number(e.target.value) || 0) }
                              change((d) => ({ ...d, starts: { ...d.starts, [key]: start } }), key)
                            }}
                          />
                          s
                        </label>
                      )}
                      {key in doc.slots && (
                        <button
                          type="button"
                          className="cursor-pointer underline"
                          onClick={() =>
                            change((d) => {
                              const { [key]: _, ...rest } = d.slots
                              return { ...d, slots: rest }
                            })
                          }
                        >
                          Automatic
                        </button>
                      )}
                    </div>
                  </div>
                )
              })}
            </Section>
            <Section title="Devices">
              {film.devices.map((d) => {
                const now = planned.job.film.devices.find((x) => x.id === d.id)!.device
                return (
                  <label key={d.id} className="block text-[11px] text-[#c4c4c4] capitalize">
                    {d.id.replace(/-/g, ' ')}
                    <select
                      aria-label={`Device ${d.id}`}
                      className="field mt-0.5 py-0.5 text-xs"
                      value={now}
                      onChange={(e) =>
                        change((c) => ({
                          ...c,
                          devices: {
                            ...c.devices,
                            [inFilm(film, d.id)]: {
                              ...c.devices[inFilm(film, d.id)],
                              device: e.target.value as DeviceId,
                            },
                          },
                        }))
                      }
                    >
                      {(Object.keys(DEVICES) as DeviceId[])
                        .filter((id) => familyOf(id) === familyOf(d.device))
                        .map((id) => (
                          <option key={id} value={id}>
                            {DEVICES[id].name}
                          </option>
                        ))}
                    </select>
                  </label>
                )
              })}
              {planned.issues.map((i) => (
                <p key={i.rule} className="text-[11px] text-warn">
                  {i.message}
                </p>
              ))}
            </Section>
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
                        Math.min(at.current, framesOf(film) - 1),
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
      {result && <ExportResult result={result} onClose={() => setResult(null)} />}
    </div>
  )
}
