/** Export of a film or a realistic mockup: how good and how large, one picture to judge that by, and then how far it is. */
import {
  type FilmChanges,
  lasting,
  type PlannedFilm,
  PRESET_IDS,
  PRESETS,
  type Progress,
  presetOf,
  QUALITY_NAMES,
  type Quality,
  type QualityId,
  RESOLUTION_IDS,
  type Resolution,
  SAMPLES,
  SPEEDS,
  type Speed,
  sizeOf,
  type Trial,
  wholeTime,
} from '@storelit/core'
import { FORMAT_IDS, FORMATS, type FormatId, FPS, framesOf } from '@storelit/films'
import { useEffect, useRef, useState } from 'react'
import { useStore } from '../store'
import { filmWorker } from '../worker/film'
import { exportFilm, tryPicture } from './exportFilm'
import type { Exported } from './exportKit'
import { Spinner } from './Frame'

const SIZES: Record<PlannedFilm['kind'], Record<Resolution, string>> = {
  film: { '720p': 'HD', '1080p': 'Full HD', '1440p': 'Quad HD', '4k': '4K' },
  mockup: { '720p': 'A third', '1080p': 'Half', '1440p': 'Two thirds', '4k': 'Full size' },
}
/** Width of the film that is seen while it is made. */
const SEEN = 640

/** One picture that was tried, and what with. */
interface Tried extends Trial {
  url: string
  width: number
  height: number
  about: string
}
/** The last time that light took, by film. Outlives the popup, so that it can say at once how long an export takes. */
const timed = new Map<string, Trial>()
const lightKey = ({ job: { film } }: PlannedFilm) => `${film.id} ${film.stage.look}`

export function ExportDialog({
  planned,
  doc,
  able,
  format,
  at,
  change,
  onDone,
}: {
  planned: PlannedFilm
  doc: FilmChanges
  /** Whether light can be traced here. undefined until the browser has said. */
  able: boolean | undefined
  /** The shape and the frame on show behind it, which are tried first. */
  format: FormatId
  at: number
  change(patch: (d: FilmChanges) => FilmChanges): void
  /** Closed, with what was written if anything was asked for. */
  onDone(result?: Exported | null): void
}) {
  const product = useStore((s) => s.product)!
  const { kind, quality, files } = planned
  const isFilm = kind === 'film'
  const flat = planned.job.film.stage.look === 'flat'
  const chosen = doc.export!
  const frames = framesOf(planned.job.film)
  const [frame, setFrame] = useState(Math.min(at, frames - 1))
  const [progress, setProgress] = useState<Progress | null>(null)
  const [trying, setTrying] = useState(false)
  const [problem, setProblem] = useState('')
  const [tried, setTried] = useState<ReadonlyMap<string, Tried>>(new Map())
  const [last, setLast] = useState('')
  const [whole, setWhole] = useState(false)
  const dialog = useRef<HTMLDialogElement>(null)
  const seen = useRef<HTMLCanvasElement>(null)
  const ending = useRef(new AbortController())
  const urls = useRef<string[]>([])

  useEffect(() => {
    dialog.current?.showModal()
    ending.current = new AbortController()
    return () => {
      ending.current.abort()
      void filmWorker().halt()
      for (const url of urls.current) URL.revokeObjectURL(url)
    }
  }, [])
  const busy = !!progress
  useEffect(() => {
    if (!busy) return
    // The browser asks before it closes or reloads the page, which would end the export.
    const ask = (e: BeforeUnloadEvent) => e.preventDefault()
    addEventListener('beforeunload', ask)
    return () => removeEventListener('beforeunload', ask)
  }, [busy])
  // Whoever waits is often in another tab.
  useEffect(() => {
    if (!progress) return
    const title = document.title
    document.title = `${Math.floor(progress.part * 100)}% · ${title.replace(/^\d+% · /, '')}`
    return () => {
      document.title = title
    }
  }, [progress])

  const shape = files.find((f) => f.format === format) ?? files[0]
  const key = JSON.stringify([shape?.format, isFilm ? frame : 0, quality])
  const own = tried.get(key)
  const shown = own ?? tried.get(last)
  const trial = own ?? timed.get(lightKey(planned))
  const lit = quality.light === 'traced'
  const count = files.length * (isFilm ? framesOf(planned.job.film, quality.fps) : 1)

  const set = (next: Quality) => change((d) => ({ ...d, export: next }))
  const pick = (id: QualityId) => set(id === 'custom' ? { ...chosen, id } : presetOf(kind, id))
  const custom = (values: Partial<Quality>) => set({ ...chosen, ...values, id: 'custom' })

  async function tryOne() {
    if (!shape) return
    setTrying(true)
    setProblem('')
    try {
      const made = await tryPicture(product, planned, shape.format, isFilm ? frame / FPS : 0)
      if (made) {
        const url = URL.createObjectURL(made.file)
        urls.current.push(url)
        const { width, height } = shape
        const { seconds } = made
        const one = { size: width * height, samples: quality.samples, seconds }
        if (made.light === 'traced') timed.set(lightKey(planned), one)
        const about = `${QUALITY_NAMES[quality.id]}, ${width} × ${height}${made.light === 'traced' ? `, ${quality.samples} samples` : ''}, drawn in ${seconds.toFixed(1)} s`
        setTried((all) => new Map(all).set(key, { ...one, url, width, height, about }))
        setLast(key)
      }
    } catch (e) {
      setProblem(e instanceof Error ? e.message : String(e))
    }
    setTrying(false)
  }

  async function run() {
    const { folder, fail } = useStore.getState()
    setProgress({ file: 1, files: files.length, format: files[0]!.format, frame: 0, frames: count, part: 0, gone: 0 })
    try {
      const { signal } = ending.current
      const show = (bitmap: ImageBitmap) => {
        const canvas = seen.current
        if (!canvas) return bitmap.close()
        canvas.width = bitmap.width
        canvas.height = bitmap.height
        canvas.getContext('bitmaprenderer')!.transferFromImageBitmap(bitmap)
      }
      const see = isFilm ? { width: SEEN, frame: show } : undefined
      onDone(await exportFilm(product, planned, folder, { step: setProgress, see, signal }))
    } catch (e) {
      fail(e)
      onDone()
    }
  }

  const time =
    lit && trial
      ? `About ${lasting(wholeTime(planned, trial))} on this computer, going by the frame you tried.`
      : lit
        ? `Try one ${isFilm ? 'frame' : 'picture'} to see how long all of ${count === 1 ? 'it' : 'them'} will take.`
        : isFilm
          ? 'Seconds to a minute or two.'
          : 'A few seconds.'
  const what = isFilm ? 'film' : 'mockup'

  return (
    <dialog
      ref={dialog}
      aria-label={`Export ${what}`}
      className="m-auto max-h-[92vh] w-[62rem] max-w-[96vw] overflow-hidden rounded-lg border border-edge bg-panel text-text backdrop:bg-black/60"
      onCancel={(e) => {
        // Escape would throw away what is half done.
        if (progress) e.preventDefault()
      }}
      onClose={() => onDone()}
    >
      <div className="flex max-h-[92vh] flex-col">
        <h2 className="border-b border-edge bg-head px-4 py-2.5 text-sm font-semibold">
          {progress ? 'Exporting' : 'Export'} {planned.job.film.name}
        </h2>
        <div className="grid min-h-0 grow grid-cols-[1fr_19rem]">
          <div className="flex min-w-0 flex-col bg-back">
            <div
              className={`relative flex h-[27rem] shrink grow ${whole && shown && !progress ? 'overflow-auto' : 'items-center justify-center overflow-hidden p-3'}`}
            >
              {progress ? (
                isFilm ? (
                  <canvas
                    ref={seen}
                    aria-label="The frame that was just made"
                    className="h-full w-full object-contain"
                  />
                ) : shown ? (
                  <img src={shown.url} alt="" className="h-full w-full object-contain" />
                ) : (
                  <Spinner />
                )
              ) : shown ? (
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
                  Try one {isFilm ? 'frame' : 'picture'} here before you export {count === 1 ? 'it' : `all ${count}`}.
                </p>
              )}
            </div>
            {!progress && (
              <div className="space-y-2 border-t border-edge bg-panel px-3 py-2 text-xs">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    className="btn shrink-0"
                    disabled={!shape || !!planned.missing || trying}
                    onClick={tryOne}
                  >
                    {trying ? 'Drawing…' : isFilm ? 'Preview this frame' : 'Preview'}
                  </button>
                  {isFilm && (
                    <>
                      <input
                        type="range"
                        aria-label="Moment"
                        className="grow accent-[#b4b4b4]"
                        min={0}
                        max={frames - 1}
                        value={frame}
                        disabled={trying}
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
            )}
          </div>
          {progress ? (
            <Going progress={progress} isFilm={isFilm} guess={lit && trial ? wholeTime(planned, trial) : undefined} />
          ) : (
            <div className="space-y-4 overflow-auto border-l border-edge p-4">
              <fieldset className="space-y-1.5" disabled={trying}>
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
                      <span className="text-dim">{aboutOf(kind, id, flat)}</span>
                    </label>
                  )
                })}
                {able === false && (
                  <p className="text-[11px] text-dim">
                    The others need WebGPU, which this browser does not offer on this computer.
                  </p>
                )}
                {flat && (
                  <p className="text-[11px] text-dim">
                    This {what} stands in plain colours. There is no light to follow, so only size and speed count.
                  </p>
                )}
              </fieldset>
              {chosen.id === 'custom' && (
                <fieldset className="grid grid-cols-2 gap-2" disabled={trying}>
                  <legend className="sr-only">Custom quality</legend>
                  <Choice
                    name="Light"
                    value={flat ? 'quick' : chosen.light}
                    disabled={flat || !able}
                    options={[
                      ['traced', 'Real light'],
                      ['quick', 'Quick light'],
                    ]}
                    onChoose={(v) => custom({ light: v as Quality['light'] })}
                  />
                  <Samples
                    value={chosen.samples}
                    disabled={!lit}
                    onChange={(samples) => custom({ samples })}
                    key={chosen.light}
                  />
                  <Choice
                    name="Size"
                    value={chosen.resolution}
                    options={RESOLUTION_IDS.map((r) => [r, SIZES[kind][r]] as const)}
                    onChoose={(v) => custom({ resolution: v as Resolution })}
                  />
                  {isFilm && (
                    <Choice
                      name="Speed"
                      value={String(chosen.fps)}
                      options={SPEEDS.map((s) => [String(s), `${s} fps`] as const)}
                      onChoose={(v) => custom({ fps: Number(v) as Speed })}
                    />
                  )}
                </fieldset>
              )}
              <fieldset className="space-y-1.5" disabled={trying}>
                <legend className="mb-1.5 text-xs font-semibold">Shapes</legend>
                {FORMAT_IDS.map((f) => {
                  const { width, height } = sizeOf(kind, f, quality.resolution)
                  return (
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
                        {width} × {height}
                      </span>
                    </label>
                  )
                })}
              </fieldset>
              {isFilm && (
                <p className="text-[11px] text-dim">
                  MP4 without sound, for YouTube, websites and posts. Not for App Store previews, which must show only
                  the app itself.
                </p>
              )}
            </div>
          )}
        </div>
        <div className="flex items-center gap-3 border-t border-edge px-4 py-2.5 text-xs">
          <p className="grow text-dim" role="status" aria-label="Export time">
            {progress
              ? 'Keep this page open until it is done.'
              : able === undefined
                ? 'Seeing what light this computer can draw…'
                : !files.length
                  ? 'Choose a shape.'
                  : planned.missing
                    ? `This ${what} ${planned.missing}.`
                    : `${isFilm ? `${files.length} ${files.length === 1 ? 'film' : 'films'}, ${count} frames` : `${count} ${count === 1 ? 'picture' : 'pictures'}`}. ${time}`}
          </p>
          {progress ? (
            <button type="button" className="btn" onClick={() => ending.current.abort()}>
              Cancel
            </button>
          ) : (
            <>
              <button type="button" className="btn" onClick={() => onDone()}>
                Close
              </button>
              <button
                type="button"
                className="btn btn-go"
                disabled={trying || !files.length || !!planned.missing || able === undefined}
                onClick={run}
              >
                Export
              </button>
            </>
          )}
        </div>
      </div>
    </dialog>
  )
}

function aboutOf(kind: PlannedFilm['kind'], id: QualityId, flat: boolean) {
  if (id === 'custom') return kind === 'film' ? 'Size, samples and speed' : 'Size and samples'
  const { light, samples, resolution } = PRESETS[kind][id]
  const size = SIZES[kind][resolution]
  if (flat) return size
  return light === 'quick' ? `${size}, simple light` : `${size}, ${samples} samples`
}

/** How far it is. */
function Going({
  progress: p,
  isFilm,
  guess,
}: {
  progress: Progress
  isFilm: boolean
  /** Seconds that all of it takes, going by a picture that was tried. Said until this export says better. */
  guess?: number
}) {
  const percent = Math.floor(p.part * 100)
  const left = p.left ?? (guess && Math.max(0, guess - p.gone))
  return (
    <div className="space-y-3 border-l border-edge p-4 text-xs" data-testid="progress">
      <p className="text-3xl font-semibold tabular-nums">{percent}%</p>
      <div
        role="progressbar"
        aria-label="Export"
        aria-valuenow={percent}
        className="h-2 overflow-hidden rounded-full bg-edge"
      >
        <div className="h-full rounded-full bg-go transition-[width]" style={{ width: `${p.part * 100}%` }} />
      </div>
      <p className="text-sm">{left === undefined ? 'Working out how long it takes…' : `About ${lasting(left)} left`}</p>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-dim tabular-nums">
        {isFilm && (
          <>
            <dt>Frame</dt>
            <dd>
              {p.frame} of {p.frames}
            </dd>
          </>
        )}
        <dt>{isFilm ? 'Film' : 'Picture'}</dt>
        <dd>
          {p.file} of {p.files}, {FORMATS[p.format].name.toLowerCase()}
        </dd>
        <dt>Running for</dt>
        <dd>{p.gone < 60 ? `${Math.floor(p.gone)} s` : lasting(p.gone)}</dd>
      </dl>
    </div>
  )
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
    <label className="block text-[11px] text-[#c4c4c4]">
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
    <label className="block text-[11px] text-[#c4c4c4]">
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
