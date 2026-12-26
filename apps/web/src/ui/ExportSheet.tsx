/** What is asked before something is exported: what, in which canvases, how good, how long that takes and where it goes. */
import {
  type At,
  filmDocument,
  type PlannedFilm,
  PRESET_IDS,
  PRESETS,
  presetOf,
  QUALITY_NAMES,
  type Quality,
  type QualityId,
  RESOLUTION_IDS,
  type Resolution,
  roughly,
  SAMPLES,
  SPEEDS,
  type Speed,
  sizeOf,
  skippedIn,
  studioDocument,
  withoutTracing,
  withQuality,
  withSkipped,
} from '@storelit/core'
import { CINEMATICS, FORMAT_IDS, FORMATS, type FormatId, FPS, framesOf, PICTURES } from '@storelit/films'
import { type Kit, MOCKUPS } from '@storelit/kits'
import type { Template } from '@storelit/templates'
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react'
import { isWeb } from '../edition'
import { folderIn, start, useExports, waitingIn } from '../exports'
import { useStore } from '../store'
import { canStage, canTrace, filmWorker } from '../worker/film'
import { nameOfDevice } from './Browse'
import { Destination } from './Destination'
import { tryPicture } from './exportFilm'
import { isLit, type Line, lineAt, lineOfKit, notesOf, useTiming } from './exporting'
import { picturesIn } from './exportKit'
import { Picture } from './Frame'
import { Issues } from './parts'
import { usePreviews } from './usePreviews'
import { useSoft } from './useSoft'

const SIZES: Record<PlannedFilm['kind'], Record<Resolution, string>> = {
  film: { '720p': 'HD', '1080p': 'Full HD', '1440p': 'Quad HD', '4k': '4K' },
  mockup: { '720p': 'A third', '1080p': 'Half', '1440p': 'Two thirds', '4k': 'Full size' },
}
const NONE: Template[] = []
const count = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`

/** Presets of one device, or store kits. */
export type Subject = { ats: At[] } | { kits: Kit[] }

export function ExportSheet({
  of,
  title,
  format,
  at = 0,
  onClose,
}: {
  of: Subject
  /** What it is all called. */
  title: string
  /** The canvas and the frame that are on show behind it, which are seen first. */
  format?: FormatId
  at?: number
  onClose(): void
}) {
  const product = useStore((s) => s.product)!
  const mine = useStore((s) => s.mine) ?? NONE
  const { update } = useStore.getState()
  const [first] = 'ats' in of ? of.ats : []
  const stage = first?.kit
  const kind = stage === CINEMATICS ? 'film' : 'mockup'
  /** undefined until the browser has said. */
  const [able, setAble] = useState<boolean>()
  useEffect(() => {
    if (stage && canStage()) void canTrace().then(setAble, () => setAble(false))
    else setAble(false)
  }, [stage])

  const isFlat = 'ats' in of && of.ats.every((a) => !('shots' in a.made))
  const skip = useMemo(() => (stage ? skippedIn(product, stage, isFlat) : []), [product, stage, isFlat])
  const chosen = useMemo(() => {
    const own = (stage === CINEMATICS ? filmDocument(product) : studioDocument(product)).export!
    return able === false ? withoutTracing(kind, own) : own
  }, [product, stage, kind, able])
  const lines = useMemo(
    () =>
      'ats' in of
        ? of.ats.map((a) => lineAt(product, a, skip, chosen))
        : of.kits.flatMap((k) => lineOfKit(product, k, mine) ?? []),
    [of, product, skip, chosen, mine],
  )
  /** Those that someone took off the list. */
  const [off, setOff] = useState<ReadonlySet<string>>(new Set())
  const isAny = !stage || skip.length < FORMAT_IDS.length
  const wanted = lines.filter((l) => isAny && !l.missing && !off.has(l.key))
  const only = lines.length === 1 ? lines[0]! : undefined
  const isStaged = lines.some((l) => 'planned' in l.what)
  const trying = useRef<Promise<unknown>>(undefined)
  const time = useTiming(able === undefined ? [] : wanted, trying)
  const before = useExports(({ jobs }) => Math.max(0, ...wanted.map((l) => waitingIn(jobs, l.what))))

  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => dialog.current?.showModal(), [])

  const setQuality = (q: Quality) => update((p) => withQuality(p, kind, q))
  const files = wanted.flatMap(({ what }) =>
    'planned' in what ? what.planned.files.map((f) => f.name) : Array(picturesIn(what.plan)).fill(''),
  ).length
  const frames = wanted.reduce(
    (n, { what }) =>
      'planned' in what && kind === 'film'
        ? n + what.planned.files.length * framesOf(what.planned.job.film, chosen.fps)
        : n,
    0,
  )
  // Of several only what counts for each of them, whatever they show. The rest is said beside each one's picture.
  const soft = useSoft(only && 'planned' in only.what ? only.what.planned : undefined)
  const issues = only
    ? [...notesOf(only), ...soft.map((i) => ({ ...i, where: only.name }))]
    : wanted.flatMap((l) => notesOf(l).flatMap((i) => (i.rule === 'apple-style' ? { ...i, where: l.name } : [])))
  const folders = [...new Set(wanted.map((l) => folderIn(l.what)))]

  const said = () => {
    if (able === undefined) return 'Seeing what light this computer can draw…'
    if (!isAny) return 'Choose a canvas.'
    if (only?.missing) return `This ${stage ? kind : 'kit'} ${only.missing}.`
    if (!wanted.length) return 'Choose something to export.'
    const what =
      kind === 'film' && stage ? `${count(files, 'film')}, ${count(frames, 'frame')}` : count(files, 'picture')
    const last = time.seconds !== undefined ? ` ${roughly(time.seconds).replace(/^./, (c) => c.toUpperCase())}.` : ''
    const wait = time.isComing ? ' Working out how long it takes…' : ' How long it takes is said once it has started.'
    return `${what}.${last || wait}${before ? ` ${count(before, 'export')} ${before === 1 ? 'is' : 'are'} done first.` : ''}`
  }

  return (
    <dialog
      ref={dialog}
      aria-label={`Export ${title}`}
      className="m-auto max-h-[92vh] w-[62rem] max-w-[96vw] overflow-hidden rounded-lg border border-edge bg-panel text-text backdrop:bg-black/60"
      onClose={onClose}
      // What is dropped here is not for the picture below.
      onDragOver={(e) => {
        e.preventDefault()
        e.stopPropagation()
        e.dataTransfer.dropEffect = 'none'
      }}
      onDrop={(e) => {
        e.preventDefault()
        e.stopPropagation()
      }}
    >
      <div className="flex max-h-[92vh] flex-col">
        <h2 className="border-b border-edge bg-head px-4 py-2.5 text-sm font-semibold">
          Export {title}
          {first && <span className="ml-2 font-normal text-dim">{nameOfDevice(first.device)}</span>}
        </h2>
        <div className="grid min-h-0 grow grid-cols-[1fr_19rem] max-md:grid-cols-1 max-md:overflow-auto">
          {only && 'planned' in only.what ? (
            <Trial
              planned={only.what.planned}
              missing={!!only.missing}
              format={format}
              at={at}
              trying={trying}
              onTry={time.end}
            />
          ) : (
            <div className="min-h-[20rem] overflow-auto bg-app px-4 py-2">
              {only ? (
                <Files line={only} />
              ) : (
                <Which lines={lines} off={off} onChange={setOff} one={stage ? kind : 'kit'} />
              )}
            </div>
          )}
          <div className="space-y-4 overflow-auto border-l border-edge p-4 max-md:border-t max-md:border-l-0">
            {isStaged && (
              <Qualities
                {...{ kind, chosen, able, onChange: setQuality }}
                isFlat={!lines.some(isLit)}
                isMixed={lines.some((l) => !isLit(l))}
              />
            )}
            {stage && (
              <fieldset className="space-y-1.5">
                <legend className="mb-1.5 text-xs font-semibold">Canvases</legend>
                {FORMAT_IDS.map((f) => {
                  const { size } = MOCKUPS.artifacts.find((a) => a.id === f)!
                  const { width, height } = isFlat ? size : sizeOf(kind, f, chosen.resolution)
                  return (
                    <label key={f} className="flex items-center gap-2 text-xs">
                      <input
                        type="checkbox"
                        checked={!skip.includes(f)}
                        onChange={(e) =>
                          update((p) =>
                            withSkipped(p, stage, e.target.checked ? skip.filter((x) => x !== f) : [...skip, f]),
                          )
                        }
                      />
                      {(kind === 'film' ? FORMATS : PICTURES)[f].name}
                      <span className="text-dim">
                        {width} × {height}
                      </span>
                    </label>
                  )
                })}
              </fieldset>
            )}
            {kind === 'film' && stage && (
              <p className="text-[11px] text-dim">
                MP4 without sound, for YouTube, websites and posts. Not for App Store previews, which must show only the
                app itself.
              </p>
            )}
            {!stage && (
              <p className="text-xs text-dim">
                The stores say how large each picture is and what it may hold, so there is nothing to choose.{' '}
                {isWeb
                  ? 'You get one ZIP, which you can download again under Exports.'
                  : 'An export takes the place of the one before it.'}
              </p>
            )}
            {issues.length > 0 && (
              <section aria-label="Before you export" className="space-y-1.5">
                <h3 className="text-xs font-semibold">To know</h3>
                <Issues issues={issues} />
              </section>
            )}
          </div>
        </div>
        <div className="flex items-center gap-3 border-t border-edge px-4 py-2.5 text-xs max-md:flex-wrap">
          <div className="min-w-0 grow">
            <p role="status" aria-label="Export time">
              {said()}
            </p>
            {wanted.length > 0 && (
              <p className="text-dim">
                <Destination folders={folders} />
              </p>
            )}
          </div>
          <button type="button" className="btn" onClick={() => dialog.current?.close()}>
            Close
          </button>
          <button
            type="button"
            className="btn btn-go"
            disabled={!wanted.length || able === undefined}
            onClick={() => {
              time.end()
              start(
                wanted.map((l) => ({
                  name: l.name,
                  about: [
                    first ? nameOfDevice(first.device) : 'Store kit',
                    ...('planned' in l.what ? [QUALITY_NAMES[l.what.planned.quality.id]] : []),
                  ].join(' · '),
                  href: l.href,
                  what: l.what,
                  guess: time.of(l),
                })),
              )
              dialog.current?.close()
            }}
          >
            Export
          </button>
        </div>
      </div>
    </dialog>
  )
}

/** Several presets or kits, of which some can be left out. */
function Which({
  lines,
  off,
  one,
  onChange,
}: {
  lines: Line[]
  off: ReadonlySet<string>
  one: string
  onChange(off: ReadonlySet<string>): void
}) {
  const there = lines.filter((l) => !l.missing)
  const all = there.every((l) => !off.has(l.key))
  return (
    <fieldset>
      <legend className="sr-only">What to export</legend>
      <label className="flex items-center gap-2.5 border-b border-line py-2 text-xs text-dim">
        <input
          type="checkbox"
          checked={all}
          disabled={!there.length}
          onChange={() => onChange(new Set(all ? there.map((l) => l.key) : []))}
        />
        All that are ready: {count(there.length, one)}
      </label>
      {lines.map((l) => (
        <label
          key={l.key}
          className={`flex items-baseline gap-2.5 border-b border-edge py-2 text-sm ${l.missing ? 'text-dim' : 'cursor-pointer'}`}
        >
          <input
            type="checkbox"
            className="translate-y-0.5"
            checked={!l.missing && !off.has(l.key)}
            disabled={!!l.missing}
            onChange={(e) => {
              const next = new Set(off)
              if (e.target.checked) next.delete(l.key)
              else next.add(l.key)
              onChange(next)
            }}
          />
          <span className="min-w-0 grow">{l.name}</span>
          <span className="text-right text-xs text-dim">{l.missing ? `Left out: ${l.missing}` : sizeInWords(l)}</span>
        </label>
      ))}
    </fieldset>
  )
}
const sizeInWords = ({ what }: Line) =>
  'planned' in what
    ? what.planned.kind === 'film'
      ? `${(framesOf(what.planned.job.film) / FPS).toFixed(1)} s`
      : isLit({ key: '', name: '', href: '', what })
        ? 'photographed'
        : ''
    : what.kit === MOCKUPS.id
      ? 'flat colour'
      : count(picturesIn(what.plan), 'picture')

/** Height of the pictures in the list, in pixels of the page. */
const HIGH = 88
/** What a kit or a flat mockup writes, by kind of picture. */
function Files({ line: { what } }: { line: Line }) {
  const rows = useMemo(
    () =>
      'planned' in what
        ? []
        : what.plan.artifacts.flatMap(({ artifact, scenes }) => {
            const all = scenes.flatMap((s) => s.frames).filter((f) => f.enabled)
            const lacks = [...new Set(all.flatMap((f) => f.missing ?? []))]
            const shown = scenes.filter((s) => s.frames.some((f) => f.file))
            return all.length ? [{ artifact, ready: all.filter((f) => f.file).length, lacks, shown }] : []
          }),
    [what],
  )
  const { drawn } = usePreviews(
    rows.flatMap(({ shown }) =>
      shown.map(({ job }) => ({
        key: job.key,
        job,
        width: Math.round(((HIGH * job.frame.width) / job.frame.height) * Math.min(2, devicePixelRatio)),
      })),
    ),
  )
  return (
    <ul aria-label="Files">
      {rows.map(({ artifact, ready, lacks, shown }) => (
        <li key={artifact.id} className="border-b border-edge py-2.5 text-sm">
          <p className="flex items-baseline gap-3">
            <span className="min-w-0 grow">{artifact.label}</span>
            <span className={`text-right text-xs ${ready ? 'text-dim' : 'text-warn'}`}>
              {ready ? count(ready, 'picture') : lacks.join(', ')}
            </span>
            <span className="w-24 text-right text-xs text-dim tabular-nums">
              {artifact.size.width} × {artifact.size.height}
            </span>
          </p>
          {shown.length > 0 && (
            <span aria-hidden="true" className="mt-2 flex flex-wrap gap-1.5">
              {shown.flatMap(({ job, frames }) =>
                frames.map((f) => {
                  const bitmap = drawn[job.key]?.frames[f.index]
                  const width = (HIGH * job.frame.width) / job.frame.height
                  return (
                    <span key={f.id} className="block overflow-hidden rounded bg-sunk" style={{ width, height: HIGH }}>
                      {bitmap && <Picture bitmap={bitmap} width={width} />}
                    </span>
                  )
                }),
              )}
            </span>
          )}
        </li>
      ))}
    </ul>
  )
}

/** One picture that was tried. */
interface Tried {
  url: string
  width: number
  about: string
}
/** One picture exactly as the export will have it, to judge the quality by. */
function Trial({
  planned,
  missing,
  format,
  at,
  trying,
  onTry,
}: {
  planned: PlannedFilm
  missing: boolean
  format: FormatId | undefined
  at: number
  /** Filled while one is drawn. */
  trying: { current: Promise<unknown> | undefined }
  onTry(): void
}) {
  const product = useStore((s) => s.product)!
  const { files, quality, kind } = planned
  const isFilm = kind === 'film'
  const frames = framesOf(planned.job.film)
  const [frame, setFrame] = useState(Math.min(at, frames - 1))
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const [tried, setTried] = useState<ReadonlyMap<string, Tried>>(new Map())
  const [last, setLast] = useState('')
  const [whole, setWhole] = useState(false)
  const urls = useRef<string[]>([])
  const gone = useRef(false)
  useEffect(() => {
    gone.current = false
    return () => {
      gone.current = true
      // The editor needs that thread again, and a picture in the best light takes long.
      if (trying.current) void filmWorker().halt()
      for (const url of urls.current) URL.revokeObjectURL(url)
    }
  }, [trying])
  const file = files.find((f) => f.format === format) ?? files[0]
  const key = JSON.stringify([file?.format, isFilm ? frame : 0, quality])
  const own = tried.get(key)
  const shown = own ?? tried.get(last)

  async function tryOne() {
    if (!file) return
    setBusy(true)
    setProblem('')
    onTry()
    const work = tryPicture(product, planned, file.format, isFilm ? frame / FPS : 0, () => gone.current)
    trying.current = work.catch(() => {})
    try {
      const made = await work
      if (made && !gone.current) {
        const url = URL.createObjectURL(made.file)
        urls.current.push(url)
        const { width, height } = file
        const light = made.light === 'traced' ? `, ${quality.samples} samples` : ''
        const about = `${QUALITY_NAMES[quality.id]}, ${width} × ${height}${light}, drawn in ${made.seconds.toFixed(1)} s`
        setTried((all) => new Map(all).set(key, { url, width, about }))
        setLast(key)
      }
    } catch (e) {
      setProblem(e instanceof Error ? e.message : String(e))
    }
    trying.current = undefined
    setBusy(false)
  }
  return (
    <div className="flex min-w-0 flex-col bg-back">
      <div
        className={`relative flex h-[27rem] shrink grow max-md:h-56 ${whole && shown ? 'overflow-auto' : 'items-center justify-center overflow-hidden p-3'}`}
      >
        {shown ? (
          <button
            type="button"
            className={`shrink-0 ${whole ? 'm-auto cursor-zoom-out' : 'h-full w-full cursor-zoom-in'}`}
            aria-label={whole ? 'Show all of it' : 'Show it pixel for pixel'}
            onClick={() => setWhole(!whole)}
          >
            <img
              src={shown.url}
              alt={shown.about}
              className={`transition-opacity ${own ? '' : 'opacity-50'} ${whole ? 'max-w-none' : 'h-full w-full object-contain'}`}
              style={whole ? { width: shown.width / devicePixelRatio } : undefined}
            />
          </button>
        ) : (
          <p className="max-w-xs text-center text-sm text-dim">
            Try one {isFilm ? 'frame' : 'picture'} here to see how good it will be.
          </p>
        )}
      </div>
      <div className="space-y-2 border-t border-edge bg-panel px-3 py-2 text-xs">
        <div className="flex items-center gap-3">
          <button type="button" className="btn shrink-0" disabled={!file || missing || busy} onClick={tryOne}>
            {busy ? 'Drawing…' : isFilm ? 'Preview this frame' : 'Preview'}
          </button>
          {isFilm && (
            <>
              <input
                type="range"
                aria-label="Moment"
                className="min-w-0 grow accent-pick"
                min={0}
                max={frames - 1}
                value={frame}
                disabled={busy}
                onChange={(e) => setFrame(Number(e.target.value))}
              />
              <span className="w-20 text-right tabular-nums text-dim">
                {(frame / FPS).toFixed(1)} / {(frames / FPS).toFixed(1)} s
              </span>
            </>
          )}
        </div>
        <p role="status" aria-label="Preview" className={problem ? 'text-bad' : 'text-dim'}>
          {problem ||
            (own
              ? `${own.about}. ${whole ? 'Shown pixel for pixel.' : 'Click it to see every pixel.'}`
              : shown
                ? `Still the one before: ${shown.about}. Preview again for what is chosen now.`
                : 'It is drawn exactly as the export will be.')}
        </p>
      </div>
    </div>
  )
}

/** Four that anyone can choose from, and everything by itself under Custom. */
function Qualities({
  kind,
  chosen,
  able,
  isFlat,
  isMixed,
  onChange,
}: {
  kind: PlannedFilm['kind']
  chosen: Quality
  able: boolean | undefined
  /** All of it stands in plain colours, or some does. */
  isFlat: boolean
  isMixed: boolean
  onChange(quality: Quality): void
}) {
  const pick = (id: QualityId) => onChange(id === 'custom' ? { ...chosen, id } : presetOf(kind, id))
  const custom = (values: Partial<Quality>) => onChange({ ...chosen, ...values, id: 'custom' })
  const note = (words: ReactNode) => <p className="text-[11px] text-dim">{words}</p>
  return (
    <>
      <fieldset className="space-y-1.5">
        <legend className="mb-1.5 text-xs font-semibold">Quality</legend>
        {[...PRESET_IDS, 'custom' as const].map((id) => {
          const off = id !== 'quick' && id !== 'custom' && able === false
          return (
            <label
              key={id}
              className={`flex items-baseline gap-2 rounded border px-2.5 py-1.5 text-xs ${chosen.id === id ? 'border-pick bg-control' : 'border-line'} ${off ? 'opacity-40' : 'cursor-pointer'}`}
            >
              <input
                type="radio"
                name="quality"
                className="translate-y-0.5"
                checked={chosen.id === id}
                disabled={off}
                onChange={() => pick(id)}
              />
              <b className="w-16 shrink-0">{QUALITY_NAMES[id]}</b>
              <span className="text-dim">{aboutOf(kind, id, isFlat)}</span>
            </label>
          )
        })}
        {able === false && note('The others need WebGPU, which this browser does not offer on this computer.')}
        {isFlat
          ? note(`This ${kind} stands in plain colours. There is no light to follow, so only size and speed count.`)
          : isMixed &&
            note(
              kind === 'film'
                ? 'Films in plain colours have no light to follow. For them only size and speed count.'
                : 'Mockups in flat colour always come in full size.',
            )}
      </fieldset>
      {chosen.id === 'custom' && (
        <fieldset className="grid grid-cols-2 gap-2">
          <legend className="sr-only">Custom quality</legend>
          <Choice
            name="Light"
            value={isFlat ? 'quick' : chosen.light}
            disabled={isFlat || !able}
            options={[
              ['traced', 'Real light'],
              ['quick', 'Quick light'],
            ]}
            onChoose={(v) => custom({ light: v as Quality['light'] })}
          />
          <Samples
            value={chosen.samples}
            disabled={isFlat || chosen.light !== 'traced'}
            onChange={(samples) => custom({ samples })}
            key={chosen.light}
          />
          <Choice
            name="Size"
            value={chosen.resolution}
            options={RESOLUTION_IDS.map((r) => [r, SIZES[kind][r]] as const)}
            onChoose={(v) => custom({ resolution: v as Resolution })}
          />
          {kind === 'film' && (
            <Choice
              name="Speed"
              value={String(chosen.fps)}
              options={SPEEDS.map((s) => [String(s), `${s} fps`] as const)}
              onChoose={(v) => custom({ fps: Number(v) as Speed })}
            />
          )}
        </fieldset>
      )}
    </>
  )
}
function aboutOf(kind: PlannedFilm['kind'], id: QualityId, flat: boolean) {
  if (id === 'custom') return kind === 'film' ? 'Size, samples and speed' : 'Size and samples'
  const { light, samples, resolution } = PRESETS[kind][id]
  const size = SIZES[kind][resolution]
  if (flat) return size
  return light === 'quick' ? `${size}, simple light` : `${size}, ${samples} samples`
}

function Choice({
  name,
  value,
  disabled,
  options,
  onChoose,
}: {
  name: string
  value: string
  disabled?: boolean
  /** Each with what it is called. */
  options: (readonly [string, string])[]
  onChoose(value: string): void
}) {
  return (
    <label className="block text-[11px] text-dim">
      {name}
      <select
        aria-label={name}
        className="field mt-0.5 py-0.5 text-xs"
        value={value}
        disabled={disabled}
        onChange={(e) => onChoose(e.target.value)}
      >
        {options.map(([id, words]) => (
          <option key={id} value={id}>
            {words}
          </option>
        ))}
      </select>
    </label>
  )
}

/** Takes any number while it is typed, and holds it to what there is once it is done. */
function Samples({ value, disabled, onChange }: { value: number; disabled: boolean; onChange(samples: number): void }) {
  const [typed, setTyped] = useState(String(value))
  const read = (text: string) => {
    const n = Math.round(Number(text))
    return n >= SAMPLES.least && n <= SAMPLES.most ? n : undefined
  }
  return (
    <label className="block text-[11px] text-dim">
      Samples
      <input
        type="number"
        aria-label="Samples"
        title="Paths of light followed for each pixel. Twice as many are smoother and take almost twice as long."
        className="field mt-0.5 py-0.5 text-xs"
        min={SAMPLES.least}
        max={SAMPLES.most}
        step={8}
        value={typed}
        disabled={disabled}
        onChange={(e) => {
          setTyped(e.target.value)
          const n = read(e.target.value)
          if (n) onChange(n)
        }}
        onBlur={() => {
          const n = read(typed) ?? Math.min(SAMPLES.most, Math.max(SAMPLES.least, Math.round(Number(typed)) || value))
          setTyped(String(n))
          if (n !== value) onChange(n)
        }}
      />
    </label>
  )
}
