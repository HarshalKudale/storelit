/** What the editors of films and of realistic mockups share. */
import { type FilmChanges, type PlannedFilm, placeOfSlot, WORD_RULES } from '@storelit/core'
import {
  aloneIn,
  bothBy,
  calledIn,
  coloursOf,
  type Film,
  FPS,
  LOOK_NAMES,
  looksOf,
  shotAt,
  sideOf,
  slotAlone,
} from '@storelit/films'
import { deviceBy, type FilmDocument } from '@storelit/schema'
import { useRef, useState } from 'react'
import { filmWorker } from '../worker/film'
import type { Aim, Pointed } from './Drop'
import { useHere } from './here'
import { Section } from './parts'
import { sceneName } from './Timeline'
import { useSoft } from './useSoft'

export type Change = (patch: (d: FilmChanges) => FilmChanges, merge?: string) => void

/**
 * The place that a slot is on. For one of a folding phone that is either of its screens, whichever the film was made for.
 * A story leaves out scenes, so the slot is looked up in the whole one.
 */
const placeIn = (film: Film, slot: string) => {
  const alone = aloneIn(slot)
  if (alone) return film.devices.find((d) => d.id === alone.device)!
  const both = bothBy(slot)
  return film.devices.find((d) => both.includes(d.slot) || film.shots.some((s) => both.includes(s.slots[d.id] ?? '')))!
}
/** The device that a slot is on, as the film is `drawn`: the half of a folding phone with that screen. */
const deviceOf = (film: Film, drawn: Film, slot: string) => {
  const place = placeIn(film, slot)
  const { device } = drawn.devices.find((d) => d.id === place.id) ?? place
  const side = sideOf(slot)
  return side ? deviceBy(device, side) : device
}

/** What people call a screen of a film: "phone in “Close”". */
export const screenName = (film: Film, slot: string) =>
  `the ${calledIn(placeIn(film, slot))} in “${sceneName(aloneIn(slot)!.scene)}”`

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
 * What a drop on the picture is for: the device under the pointer, or the screen that is there in a row or in the settings, else
 * the one that is selected. The picture is found by its `data-stage`, and says in `data-frame` which moment of the film it is.
 * Where its devices are takes a moment to be known, longer than some people need to drop a file.
 */
export function useStageAim(film: Film, { job }: PlannedFilm, selected: () => string, doc: FilmDocument) {
  const [seen, setSeen] = useState<{ key: string; list: Outlines }>({ key: '', list: [] })
  const asked = useRef<{ key: string; list: Promise<Outlines> }>({ key: '', list: Promise.resolve([]) })
  /** Measured when something is dragged, and again only once the picture is another one. */
  function outlinesOn(stage: HTMLCanvasElement) {
    const { width, height } = stage
    const time = Number(stage.dataset.frame ?? 0) / FPS
    const key = JSON.stringify([job, time, (width / height).toFixed(3)])
    if (asked.current.key !== key) {
      // Without them a drop is for the selected screen.
      const list = Promise.resolve(filmWorker().outlines(job, time, width / height))
        // In a film a drop is for the scene on show, and for no other.
        .then((all) =>
          film.kit
            ? all
            : all.map((o) => ({ ...o, slot: slotAlone(o.slot, shotAt(job.film, time).shot.id, o.device) })),
        )
        .catch((): Outlines => [])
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
  const made = (on = selected()): Aim & { slot: string } => ({
    key: on,
    slot: on,
    name: film.kit ? `the ${calledIn(placeIn(film, on))}` : screenName(job.film, on),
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

/** The light and the colours of the film or scene on show: those that are seen in it, by what they paint. */
export function Look({
  film,
  planned,
  doc,
  change,
}: {
  film: Film
  planned: PlannedFilm
  doc: FilmDocument
  change: Change
}) {
  const { product } = useHere()
  const drawn = planned.job.film
  const own = doc.theme[film.id] ?? {}
  const setColours = (colours: Record<string, string>, merge?: string) =>
    change((d) => ({ ...d, theme: { ...d.theme, [film.id]: colours } }), merge)
  const looks = looksOf(film)
  const colours = coloursOf(drawn)
  return (
    <>
      {looks.length > 1 && (
        <Section title="Light">
          <select
            aria-label="Light"
            className="field py-0.5 text-xs"
            value={drawn.stage.look}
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
        {colours.map(({ key, name }) => (
          <label key={key} className="flex min-h-7 cursor-pointer items-center justify-between gap-2 text-xs">
            {name}
            <input
              type="color"
              className="h-6 w-9 shrink-0 cursor-pointer border-0 bg-transparent p-0"
              value={drawn.theme[key]}
              onChange={(e) => setColours({ ...own, [key]: e.target.value }, `film-${key}`)}
            />
          </label>
        ))}
        <div className="flex gap-1">
          {!film.story?.colours && colours.some(({ key }) => key === 'accent' || key === 'alt') && (
            <button
              type="button"
              className="btn"
              onClick={() => setColours({ ...own, accent: product.brand.accent, alt: product.brand.primary })}
            >
              Use logo colours
            </button>
          )}
          <button type="button" className="btn" disabled={!Object.keys(own).length} onClick={() => setColours({})}>
            {film.story?.colours ? 'Follow the logo' : 'Reset'}
          </button>
        </div>
      </Section>
    </>
  )
}

/** Second at which the recording on a screen starts. */
export function StartsAt({ second, onChange }: { second: number; onChange(second: number): void }) {
  return (
    <label className="flex items-center gap-1 text-[11px] text-dim">
      Starts at
      <input
        type="number"
        min={0}
        step={0.5}
        className="w-14 rounded border border-line bg-app px-1"
        value={second}
        onChange={(e) => onChange(Math.max(0, Number(e.target.value) || 0))}
      />
      s
    </label>
  )
}

/** What is worth knowing about the captures in it. */
export function Notes({ planned }: { planned: PlannedFilm }) {
  const soft = useSoft(planned)
  const notes = [...planned.issues.filter((i) => !WORD_RULES.includes(i.rule)), ...soft]
  if (!notes.length) return null
  return (
    <Section title="Notes">
      {notes.map((i) => (
        <p key={i.message} className="text-[11px] text-warn">
          {i.message}
        </p>
      ))}
    </Section>
  )
}
