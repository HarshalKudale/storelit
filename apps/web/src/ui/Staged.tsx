/** What the places for films and for realistic mockups share. */
import {
  choicesAt,
  type FilmChanges,
  filmOnOther,
  inFilm,
  isVideo,
  mayBeOn,
  onOther,
  type PlannedFilm,
  placeOfSlot,
  planFilm,
  WORD_RULES,
} from '@storelit/core'
import { coverOf, type Film, FORMATS, FPS, films, LOOK_NAMES, looksOf, scenes, stories } from '@storelit/films'
import { DEVICES, type DeviceId, type FilmDocument, shapeOf } from '@storelit/schema'
import { type ReactNode, useEffect, useRef, useState } from 'react'
import { useStore } from '../store'
import { filmWorker, supplyFilm } from '../worker/film'
import { DeviceSelect, Folding, ScreenChoice } from './Devices'
import type { Aim, Pointed } from './Drop'
import { Picture, Spinner } from './Frame'
import { Section } from './parts'
import { Thumb } from './Thumb'
import { Tray } from './Tray'

const CARD = 204
/** By the kind of device that is there now, which need not be the one that the slot was named after. */
const slotName = (slot: string, on?: DeviceId) => {
  const [made, n] = slot.split('.')
  const kind = on ? shapeOf(on) : made
  if (kind === 'cover' || kind === 'inner') return `${kind === 'cover' ? 'Outer' : 'Inner'} screen ${n}`
  return `${kind![0]!.toUpperCase()}${kind!.slice(1)} ${n}`
}

export type Change = (patch: (d: FilmChanges) => FilmChanges, merge?: string) => void

interface Card {
  signature: string
  /** Missing when it could not be drawn. */
  bitmap?: ImageBitmap
}
/** Outlives the page, so that coming back shows the list at once. Of one product only. */
const kept = { product: '', cards: new Map<string, Card>() }

/**
 * The last picture of every film or scene with this product on it, drawn one after another from the top. A film without one
 * does not wait for the player, which may play for as long as it likes. One that only looks different now does.
 */
export function useCards(list: Film[], document: FilmChanges, held: boolean, playing: boolean) {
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
          card.bitmap = await filmWorker().card(planned.job, coverOf(planned.job.film) / FPS, width, height)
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

export function FilmCard({
  film,
  card,
  note,
  missing,
  chosen,
  disabled,
  onClick,
}: {
  film: Film
  card: Card | undefined
  note?: ReactNode
  missing: string | undefined
  chosen: boolean
  disabled: boolean
  onClick(): void
}) {
  return (
    <button
      type="button"
      aria-pressed={chosen}
      disabled={disabled}
      title={film.about}
      onClick={onClick}
      className="block w-full cursor-pointer rounded bg-head p-2 text-left aria-pressed:bg-[#4a4a4a]"
    >
      <b className="mb-1.5 flex justify-between text-xs">
        {film.name}
        {note && <span className="font-normal text-dim">{note}</span>}
      </b>
      <span className="relative block min-h-[105px] rounded-sm bg-control [&>canvas]:h-auto! [&>canvas]:w-full!">
        {card?.bitmap && <Picture bitmap={card.bitmap} width={CARD} />}
        {!card && <Spinner />}
      </span>
      {missing && <span className="mt-1 block text-[11px] text-dim">{missing}</span>}
    </button>
  )
}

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

/** The captures that can be on the screen that is being changed. */
export function Captures({
  film,
  doc,
  planned,
  slot,
  disabled,
  assign,
}: {
  film: Film
  doc: FilmDocument
  planned: PlannedFilm
  slot: string
  disabled: boolean
  assign(id: string): void
}) {
  const product = useStore((s) => s.product)!
  const all = product.assets.filter((a) => a.kind !== 'logo')
  const listed = useStore((s) => s.device)
  const place = placeOfSlot(film, doc, slot)
  // With one device chosen for the list, only its captures are offered.
  if (!place.chosen && listed && place.choices.includes(listed)) place.chosen = listed
  const assets = all.filter((a) => mayBeOn(product, a, place))
  const device = deviceOf(film, planned.job.film, slot)
  const others = all.length - assets.length
  return (
    <Tray
      assets={assets}
      used={planned.media[slot]?.id}
      note={`${
        assets.length === 0
          ? `No recordings or screenshots for “${DEVICES[device].name}” yet.`
          : `Click one to show it on ${slotName(slot, device)}.`
      }${others ? ` ${others} ${others === 1 ? 'is' : 'are'} for other devices.` : ''}`}
      device={device}
      disabled={disabled}
      onPick={assign}
    />
  )
}

/** Light, colours, screens and devices of the film or scene on show. */
export function Settings({
  film,
  planned,
  doc,
  slots,
  slot,
  change,
  choose,
}: {
  film: Film
  planned: PlannedFilm
  doc: FilmDocument
  slots: string[]
  slot: string
  change: Change
  /** Opens the captures for a slot. */
  choose(slot: string): void
}) {
  const product = useStore((s) => s.product)!
  const setColours = (colours: Record<string, string>, merge?: string) =>
    change((d) => ({ ...d, theme: { ...d.theme, [film.id]: colours } }), merge)
  const looks = looksOf(film)
  const other = onOther(film, [...films, ...stories, ...scenes])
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
          return (
            <div
              key={s}
              data-slot={s}
              className={`flex gap-2 rounded p-1.5 text-[11px] ${s === slot ? 'bg-[#4a4a4a]' : 'bg-head'}`}
            >
              <button
                type="button"
                aria-label={`Change ${slotName(s, deviceOf(film, planned.job.film, s))}`}
                aria-pressed={s === slot}
                className="shrink-0 cursor-pointer rounded bg-edge"
                onClick={() => {
                  choose(s)
                }}
              >
                {asset ? <Thumb asset={asset} className="h-14 w-14" /> : <span className="block h-14 w-14" />}
              </button>
              <div className="min-w-0 grow space-y-1">
                <b className="block">{slotName(s, deviceOf(film, planned.job.film, s))}</b>
                <span className="block truncate text-dim">{asset?.name ?? (film.story ? 'Left out' : 'Empty')}</span>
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
          )
        })}
      </Section>
      <Section title="Devices">
        {other && (
          <ScreenChoice device={film.devices[0]!.device} onOther={() => change((d) => filmOnOther(d, film, other))} />
        )}
        {film.devices.map((d) => {
          const now = planned.job.film.devices.find((x) => x.id === d.id)!
          const key = inFilm(film, d.id)
          const name = d.id.replace(/-/g, ' ')
          const set = (to: { device?: DeviceId; fold?: number }, merge?: string) =>
            change((c) => {
              const { fold, ...was } = c.devices[key] ?? {}
              // How far one phone was open says nothing about the next.
              const next = to.device ? was : { ...was, fold }
              return { ...c, devices: { ...c.devices, [key]: { ...next, ...to } } }
            }, merge)
          return (
            <div key={d.id} className="space-y-1.5 text-[11px] text-[#c4c4c4]">
              <span className="block capitalize">{name}</span>
              <DeviceSelect
                label={`Device ${d.id}`}
                ids={choicesAt(d)}
                value={now.device}
                onChange={(id) => set({ device: id as DeviceId })}
              />
              <Folding of={name} device={now.device} fold={now.fold} onFold={(fold) => set({ fold }, `fold-${key}`)} />
            </div>
          )
        })}
        {planned.issues
          .filter((i) => !WORD_RULES.includes(i.rule))
          .map((i) => (
            <p key={i.message} className="text-[11px] text-warn">
              {i.message}
            </p>
          ))}
      </Section>
    </>
  )
}
