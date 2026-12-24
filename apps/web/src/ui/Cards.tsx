/** Small pictures of presets and devices, each drawn with this product on it. */
import {
  type At,
  addressOf,
  devicesIn,
  emptyDocument,
  filmDocument,
  inside,
  isChangedAt,
  laidOut,
  type PlannedFilm,
  type PlannedScene,
  plan,
  planFilm,
  studioDocument,
  titleOf,
} from '@storelit/core'
import { CINEMATICS, coverOf, FPS, framesOf } from '@storelit/films'
import { MOCKUPS } from '@storelit/kits'
import type { Product } from '@storelit/schema'
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react'
import { useStore } from '../store'
import { canStage, filmWorker, supplyFilm } from '../worker/film'
import { Picture, Spinner } from './Frame'
import { usePreviews } from './usePreviews'

/** Pixels across, for every place a card is in, so that a page that is left has drawn them for the next. */
const WIDTH = devicePixelRatio > 1 ? 480 : 320
/** How many are kept. A few devices' worth, as each takes a quarter of a megabyte. */
const KEPT = 160

interface Drawn {
  signature: string
  /** Missing when it could not be drawn. */
  bitmap?: ImageBitmap
}
/** Outlives the page, so that coming back shows everything at once. Of one product only. */
const kept = { product: '', drawn: new Map<string, Drawn>() }

export interface Staged {
  key: string
  planned: PlannedFilm
  /** Width by height. 16:9 when absent. */
  ratio?: number
}
/**
 * The last picture of each, drawn one after another from the first. One without any does not wait for the player, which may
 * play for as long as it likes. One that only looks different now does.
 */
export function useStaged(list: Staged[], held = false, playing = false) {
  const product = useStore((s) => s.product)!
  const [drawn, setDrawn] = useState(() => {
    if (kept.product !== product.id) kept.drawn.clear()
    kept.product = product.id
    // What failed is tried again on each visit.
    for (const [key, one] of kept.drawn) if (!one.bitmap) kept.drawn.delete(key)
    return new Map(kept.drawn)
  })
  const latest = useRef({ product, list, held, playing })
  latest.current = { product, list, held, playing }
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
    if (running.current || !canStage()) return
    running.current = true
    void (async () => {
      while (!left.current && !latest.current.held) {
        const now = latest.current
        const next =
          now.list.find(({ key }) => !kept.drawn.has(key)) ??
          (now.playing ? undefined : now.list.find((s) => kept.drawn.get(s.key)!.signature !== signatureOf(s)))
        if (!next) break
        const { key, planned, ratio = 16 / 9 } = next
        const one: Drawn = { signature: signatureOf(next) }
        try {
          await supplyFilm(now.product, planned)
          const { job } = planned
          one.bitmap = await filmWorker().card(job, coverOf(job.film) / FPS, WIDTH, Math.round(WIDTH / ratio))
        } catch (e) {
          if (!left.current) useStore.getState().fail(e)
        }
        // Another product may have been opened meanwhile.
        if (kept.product !== now.product.id) break
        kept.drawn.delete(key)
        kept.drawn.set(key, one)
        const wanted = new Set(now.list.map((s) => s.key))
        for (const old of kept.drawn.keys()) {
          if (kept.drawn.size <= KEPT) break
          if (!wanted.has(old)) kept.drawn.delete(old)
        }
        setDrawn(new Map(kept.drawn))
      }
      running.current = false
    })()
  }, [product, list, held, playing])
  return drawn
}
/** All that is drawn, as text. Kept with the plan, as the same one is asked about after every picture. */
const written = new WeakMap<PlannedFilm, string>()
function signatureOf({ planned }: Staged) {
  const text = written.get(planned) ?? JSON.stringify(planned.job)
  written.set(planned, text)
  return text
}

/** A preset on a device, as a card shows it. */
export interface Card {
  at: At
  /** `mockups/samsung-fold/under-leaves` */
  address: string
  name: string
  missing: string | undefined
  changed: boolean
  /** How many devices are in the picture. */
  count: number
  /** Of a film. */
  seconds: number | undefined
  staged?: Staged
  scene?: PlannedScene
}
export function cardOf(product: Product, asked: At): Card {
  const at = laidOut(product, asked)
  const { made } = at
  const there = inside(product, at)
  const card = {
    at: asked,
    address: addressOf(asked),
    name: titleOf(made),
    changed: isChangedAt(product, at),
  }
  if ('shots' in made) {
    const planned = planFilm(there, made, asked.kit === CINEMATICS ? filmDocument(there) : studioDocument(there))
    return {
      ...card,
      missing: planned.missing,
      count: made.devices.length,
      seconds: asked.kit === CINEMATICS ? framesOf(planned.job.film) / FPS : undefined,
      staged: { key: card.address, planned },
    }
  }
  const { artifacts } = plan(there, MOCKUPS, made, there.documents[MOCKUPS.id] ?? emptyDocument(made.id))
  const [first] = artifacts
  return {
    ...card,
    missing: first?.scenes.flatMap((s) => s.frames).find((f) => f.missing)?.missing,
    count: devicesIn(made).filter(({ key }) => key.startsWith(`${first?.artifact.id}/`)).length,
    seconds: undefined,
    ...(first?.scenes[0] ? { scene: first.scenes[0] } : {}),
  }
}

/** Their pictures, by address. `drawn` says whether all of those that take the film's drawing thread have one. */
export function usePictures(cards: Card[], held = false, playing = false) {
  const list = useMemo(() => cards.flatMap(({ staged }) => staged ?? []), [cards])
  const films = useStaged(list, held, playing)
  const { drawn, waits } = usePreviews(
    cards.flatMap(({ address, scene }) => (scene ? [{ key: address, job: scene.job, width: WIDTH }] : [])),
  )
  const pictureOf = ({ address, scene }: Card): ReactNode => {
    const bitmap = scene ? drawn[address]?.frames[0] : films.get(address)?.bitmap
    return <Pic bitmap={bitmap} waits={scene ? waits(address) : canStage() && !films.has(address)} ratio={16 / 9} />
  }
  return { pictureOf, drawn: !canStage() || list.every(({ key }) => films.has(key)) }
}
/** A picture as wide as its place, or room for it. */
export const Pic = ({ bitmap, waits, ratio }: { bitmap: ImageBitmap | undefined; waits: boolean; ratio: number }) => (
  <span
    className="pic relative block overflow-hidden rounded-[10px] bg-sunk [&>canvas]:h-full! [&>canvas]:w-full! [&>canvas]:object-cover"
    style={{ aspectRatio: ratio }}
  >
    {bitmap && <Picture bitmap={bitmap} width={WIDTH} />}
    {!bitmap && waits && <Spinner />}
  </span>
)

export function PresetCard({ card, picture, note }: { card: Card; picture: ReactNode; note?: string }) {
  const id = useStore((s) => s.product!.id)
  const { address, name, count, seconds, missing, changed } = card
  const about = [
    note ?? (count === 1 ? '1 device' : `${count} devices`),
    seconds !== undefined && `${seconds.toFixed(1)} s`,
    changed && 'changed',
  ]
  return (
    <a
      href={`#/p/${id}/${address}`}
      aria-label={name}
      className="group grid min-w-0 grid-cols-[minmax(0,1fr)] content-start text-sm"
      data-address={address}
    >
      <span className="rounded-[10px] group-hover:ring-3 group-hover:ring-pick">{picture}</span>
      <b className="mt-2 truncate font-semibold">{name}</b>
      <span className="text-xs text-dim">{about.filter(Boolean).join(', ')}</span>
      {missing && <span className="text-xs text-warn">{missing}</span>}
    </a>
  )
}
