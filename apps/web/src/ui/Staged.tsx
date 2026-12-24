/** What the editors of films and of realistic mockups share. */
import {
  type At,
  type FilmChanges,
  inFilm,
  isVideo,
  mayBeOn,
  type PlannedFilm,
  placeOfSlot,
  WORD_RULES,
} from '@storelit/core'
import { type Film, FPS, LOOK_NAMES, looksOf } from '@storelit/films'
import { type DeviceId, type FilmDocument, shapeOf } from '@storelit/schema'
import { useRef, useState } from 'react'
import { filmWorker } from '../worker/film'
import type { Aim, Pointed } from './Drop'
import { useHere } from './here'
import { Picker } from './Picker'
import { Hinge } from './Preset'
import { Section } from './parts'
import { Thumb } from './Thumb'
import { toAssets } from './Tray'

/** By the kind of device that is there now, which need not be the one that the slot was named after. */
const slotName = (slot: string, on?: DeviceId) => {
  const [made, n] = slot.split('.')
  const kind = on ? shapeOf(on) : made
  if (kind === 'cover' || kind === 'inner') return `${kind === 'cover' ? 'Outer' : 'Inner'} screen ${n}`
  return `${kind![0]!.toUpperCase()}${kind!.slice(1)} ${n}`
}

export type Change = (patch: (d: FilmChanges) => FilmChanges, merge?: string) => void

/** The device that a slot is on, as the film is `drawn`. A story leaves out scenes, so the slot is looked up in the whole one. */
const deviceOf = (film: Film, drawn: Film, slot: string) => {
  const place = film.devices.find((d) => d.slot === slot || film.shots.some((s) => s.slots[d.id] === slot))!
  return (drawn.devices.find((d) => d.id === place.id) ?? place).device
}

/** Which slot is being changed, and what puts another capture on it. */
export function useScreens(film: Film, slots: string[], change: Change) {
  const [picked, setPicked] = useState('')
  const slot = slots.includes(picked) ? picked : slots[0]!
  /** null leaves the screen empty, undefined fills it automatically. */
  const assign = (id: string | null | undefined) =>
    change((d) => {
      const key = inFilm(film, slot)
      const { [key]: _, ...rest } = d.slots
      return { ...d, slots: id === undefined ? rest : { ...rest, [key]: id } }
    })
  return { slot, setPicked, assign }
}

type Outlines = Awaited<ReturnType<ReturnType<typeof filmWorker>['outlines']>>
/** Whether a point lies in a shape without dents. */
const inside = (shape: Outlines[number]['outline'], x: number, y: number) =>
  shape.length > 2 &&
  shape.every(([ax, ay], i) => {
    const [bx, by] = shape[(i + 1) % shape.length]!
    return (bx - ax) * (y - ay) - (by - ay) * (x - ax) >= 0
  })
/** The screen at a point of a picture, from the nearest device to the farthest. */
const slotAt = (list: Outlines, x: number, y: number) => list.find(({ outline }) => inside(outline, x, y))?.slot

/**
 * What a drop on the picture is for: the device under the pointer, or the screen whose row in the settings is, else the one
 * that is selected. The picture is found by its `data-stage`, and says in `data-frame` which moment of the film it is.
 * Where its devices are takes a moment to be known, longer than some people need to drop a file.
 */
export function useStageAim(film: Film, { job }: PlannedFilm, slot: string, doc: FilmDocument) {
  const [seen, setSeen] = useState<{ key: string; list: Outlines }>({ key: '', list: [] })
  const asked = useRef<{ key: string; list: Promise<Outlines> }>({ key: '', list: Promise.resolve([]) })
  /** Measured when something is dragged, and again only once the picture is another one. */
  function outlinesOn(stage: HTMLCanvasElement) {
    const { width, height } = stage
    const time = Number(stage.dataset.frame ?? 0) / FPS
    const key = JSON.stringify([job, time, (width / height).toFixed(3)])
    if (asked.current.key !== key) {
      // Without them a drop is for the selected screen.
      const list = Promise.resolve(filmWorker().outlines(job, time, width / height)).catch((): Outlines => [])
      asked.current = { key, list }
      void list.then((list) => asked.current.key === key && setSeen({ key, list }))
    }
    return seen.key === key ? seen.list : asked.current.list
  }
  function under({ clientX, clientY, target }: Pointed): string | undefined | Promise<string | undefined> {
    const row = (target as Element | null)?.closest<HTMLElement>('[data-slot]')
    if (row) return row.dataset.slot
    const stage = document.querySelector<HTMLCanvasElement>('canvas[data-stage]')
    if (!stage) return undefined
    const list = outlinesOn(stage)
    // Beside the picture there is nothing to wait for.
    if (!stage.parentElement!.contains(target as Node | null)) return undefined
    const { left, top, width, height } = stage.getBoundingClientRect()
    // The picture lies whole in the middle of its element.
    const wide = Math.min(width, (height * stage.width) / stage.height)
    const x = (clientX - left - (width - wide) / 2) / wide
    const y = (clientY - top - (height - (wide * stage.height) / stage.width) / 2) / wide
    return list instanceof Promise ? list.then((l) => slotAt(l, x, y)) : slotAt(list, x, y)
  }
  const made = (on = slot): Aim & { slot: string } => ({
    key: on,
    slot: on,
    name: slotName(on, deviceOf(film, job.film, on)),
    target: {
      on: 'film',
      film,
      slot: on,
      place: { ...placeOfSlot(film, doc, on), shown: deviceOf(film, job.film, on) },
    },
  })
  return {
    aim(at: Pointed) {
      const on = under(at)
      return on instanceof Promise ? { ...made(), sure: () => on.then(made) } : made(on)
    },
    /** The devices that show a screen, to mark them. */
    shapesOf: (on: string) =>
      seen.key === asked.current.key ? seen.list.filter((s) => s.slot === on).map((s) => s.outline) : [],
  }
}
/** Marks what a drop would fill, on top of a picture that lies whole in the middle of the same box. */
export const Aimed = ({ shapes, ratio }: { shapes: Outlines[number]['outline'][]; ratio: number }) => (
  <svg
    aria-hidden="true"
    data-testid="aim"
    className="pointer-events-none absolute inset-6 size-[calc(100%-3rem)]"
    viewBox={`0 0 1 ${1 / ratio}`}
  >
    {shapes.map((shape) => (
      <polygon
        key={shape.join()}
        points={shape.join(' ')}
        className="fill-pick/30 stroke-pick stroke-2"
        vectorEffect="non-scaling-stroke"
      />
    ))}
  </svg>
)

/** Light, colours, screens and hinges of the film or scene on show. */
export function Settings({
  at,
  film,
  planned,
  doc,
  slots,
  slot,
  change,
  pick,
  assign,
}: {
  at: At
  film: Film
  planned: PlannedFilm
  doc: FilmDocument
  slots: string[]
  slot: string
  change: Change
  /** Chooses the slot whose captures are offered. */
  pick(slot: string): void
  assign(id: string): void
}) {
  const { product } = useHere()
  const captures = product.assets.filter((a) => a.kind !== 'logo')
  const setColours = (colours: Record<string, string>, merge?: string) =>
    change((d) => ({ ...d, theme: { ...d.theme, [film.id]: colours } }), merge)
  const looks = looksOf(film)
  const notes = planned.issues.filter((i) => !WORD_RULES.includes(i.rule))
  return (
    <>
      {looks.length > 1 && (
        <Section title="Light">
          <select
            aria-label="Light"
            className="field py-0.5 text-xs"
            value={planned.job.film.stage.look}
            onChange={(e) => change((d) => ({ ...d, looks: { ...d.looks, [film.id]: e.target.value } }))}
          >
            {looks.map((id) => (
              <option key={id} value={id}>
                {LOOK_NAMES[id]}
              </option>
            ))}
          </select>
        </Section>
      )}
      <Section title="Colours">
        <div className="flex justify-between text-[11px] text-dim">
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
          {!film.story?.colours && (
            <button
              type="button"
              className="btn"
              onClick={() =>
                setColours({ ...doc.theme[film.id], accent: product.brand.accent, alt: product.brand.primary })
              }
            >
              Use logo colours
            </button>
          )}
          <button type="button" className="btn" onClick={() => setColours({})}>
            {film.story?.colours ? 'Follow the logo' : 'Reset'}
          </button>
        </div>
      </Section>
      <Section title="Screens">
        {slots.map((s) => {
          const asset = planned.media[s]
          const key = inFilm(film, s)
          const device = deviceOf(film, planned.job.film, s)
          const name = slotName(s, device)
          const place = placeOfSlot(film, doc, s)
          const usable = s === slot ? captures.filter((a) => mayBeOn(product, a, place)) : []
          return (
            <div key={s} data-slot={s} className="space-y-1.5">
              <div className={`flex gap-2 rounded-lg p-1.5 text-[11px] ${s === slot ? 'bg-picked' : 'bg-head'}`}>
                <button
                  type="button"
                  aria-label={`Change ${name}`}
                  aria-pressed={s === slot}
                  className="shrink-0 cursor-pointer rounded bg-sunk"
                  onClick={() => {
                    pick(s)
                    toAssets()
                  }}
                >
                  {asset ? <Thumb asset={asset} className="h-14 w-14" /> : <span className="block h-14 w-14" />}
                </button>
                <div className="min-w-0 grow space-y-1">
                  <b className="block">{name}</b>
                  <span className="block truncate text-dim">{asset?.name ?? (film.story ? 'Left out' : 'Empty')}</span>
                  {asset && isVideo(asset) && (
                    <label className="flex items-center gap-1 text-dim">
                      Starts at
                      <input
                        type="number"
                        min={0}
                        step={0.5}
                        className="w-14 rounded border border-line bg-app px-1"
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
                  {film.story && asset && (
                    <button
                      type="button"
                      className="ml-2 cursor-pointer underline first-of-type:ml-0"
                      onClick={() => change((d) => ({ ...d, slots: { ...d.slots, [key]: null } }))}
                    >
                      Leave out
                    </button>
                  )}
                </div>
              </div>
              {s === slot && <Picker assets={usable} all={captures} used={asset?.id} device={device} onPick={assign} />}
            </div>
          )
        })}
      </Section>
      <Hinge at={at} made={film} devices={planned.job.film.devices} />
      {notes.length > 0 && (
        <Section title="Notes">
          {notes.map((i) => (
            <p key={i.message} className="text-[11px] text-warn">
              {i.message}
            </p>
          ))}
        </Section>
      )}
    </>
  )
}
