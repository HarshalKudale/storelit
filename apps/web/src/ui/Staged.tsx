/** What the places for films and for realistic mockups share. */
import { type FilmChanges, inFilm, isVideo, type PlannedFilm, planFilm, WORD_RULES } from '@storelit/core'
import { coverOf, type Film, FORMATS, FPS, LOOK_NAMES, looksOf } from '@storelit/films'
import { DEVICES, type DeviceId, type FilmDocument, familyOf } from '@storelit/schema'
import { type ReactNode, useEffect, useRef, useState } from 'react'
import { ACCEPT } from '../files'
import { useStore } from '../store'
import { filmWorker, supplyFilm } from '../worker/film'
import { label } from './Assets'
import { Picture, Spinner } from './Frame'
import { Section } from './parts'
import { Thumb } from './Thumb'
import { useImport } from './useImport'

const CARD = 204
const slotName = (slot: string) => {
  const [kind, n] = slot.split('.')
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

/** Every capture of the product, to put on the screen that is being changed. */
export function Captures({
  planned,
  slot,
  disabled,
  assign,
}: {
  planned: PlannedFilm
  slot: string
  disabled: boolean
  assign(id: string): void
}) {
  const product = useStore((s) => s.product)!
  const { busy, add } = useImport()
  return (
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
              disabled={disabled}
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
            <div key={s} className={`flex gap-2 rounded p-1.5 text-[11px] ${s === slot ? 'bg-[#4a4a4a]' : 'bg-head'}`}>
              <button
                type="button"
                aria-label={`Change ${slotName(s)}`}
                aria-pressed={s === slot}
                className="shrink-0 cursor-pointer rounded bg-edge"
                onClick={() => {
                  choose(s)
                }}
              >
                {asset ? <Thumb asset={asset} className="h-14 w-14" /> : <span className="block h-14 w-14" />}
              </button>
              <div className="min-w-0 grow space-y-1">
                <b className="block">{slotName(s)}</b>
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
        {planned.issues
          .filter((i) => !WORD_RULES.includes(i.rule))
          .map((i) => (
            <p key={i.rule} className="text-[11px] text-warn">
              {i.message}
            </p>
          ))}
      </Section>
    </>
  )
}
