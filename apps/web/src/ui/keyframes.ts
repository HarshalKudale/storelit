/** Changing the movements of a film, by hand and by numbers: all of it goes this way, and only as far as there is room. */
import {
  asFar,
  CAMERA,
  type End,
  type FilmChanges,
  type Fitted,
  type Framing,
  framingIn,
  framingRanges,
  type Hinge,
  heldBy,
  hingeThere,
  keysIn,
  type PlannedFilm,
  planFilm,
  type Span,
  type Stance,
  type Stand,
  stanceIn,
  stanceRanges,
  withPose,
} from '@storelit/core'
import type { Film, FormatId } from '@storelit/films'
import type { Product } from '@storelit/schema'
import { useEffect, useRef, useState } from 'react'
import { announce, useStore } from '../store'
import { filmWorker, supplyFilm } from '../worker/film'
import type { Change } from './Staged'
import type { Standing } from './standing'
import type { Place } from './Timeline'

/** One keyframe: a device or the camera at one end of what it does in a scene. */
export interface Key extends Place {
  end: End
}
export type Pose = Partial<Record<keyof Stance | keyof Framing, number>>
type Ranges = Partial<Record<keyof Pose, readonly [number, number]>>

/** The film as it is drawn, and what had to go back for that. Until that is known, as it was asked for. */
export function useFitted(planned: PlannedFilm): Fitted {
  const { job } = planned
  const key = job.base ? JSON.stringify([job.film, job.base, job.slots]) : ''
  const [known, setKnown] = useState<{ key: string; fitted: Fitted }>()
  const wish = useRef({ key, planned })
  wish.current = { key, planned }
  useEffect(() => {
    if (!key) return
    void (async () => {
      const { planned } = wish.current
      try {
        await supplyFilm(useStore.getState().product!, planned)
        const fitted = await filmWorker().fit(planned.job)
        if (wish.current.key === key) setKnown({ key, fitted })
      } catch {
        // The picture says what is wrong.
      }
    })()
  }, [key])
  return known?.key === key ? known.fitted : { film: job.film, held: [], stuck: [] }
}

/** What there is to a keyframe: its numbers as they are drawn, and how far each of them goes. */
export interface Posed {
  is: Pose
  ranges: Ranges
  hinge?: Hinge | undefined
}
export function posedAt(
  product: Product,
  film: Film,
  doc: FilmChanges,
  planned: PlannedFilm,
  shown: Film,
  { nth, what }: Pick<Span, 'nth' | 'what'>,
  end: End,
  format?: 'square' | 'tall',
): Posed {
  const { made, places } = planned
  if (what === CAMERA)
    return { is: { ...framingIn(shown, nth, end, format) }, ranges: framingRanges(made, nth, end, format) }
  const on = heldBy(made, keysIn(film, doc), places, nth, what, end)
  const there = hingeThere(product, film, doc, planned, nth, what)
  const is = stanceIn(shown, made, nth, what, end)
  return {
    is: { ...is },
    ranges: stanceRanges(made, on.nth, what, on.end, there),
    hinge: there && { ...there, now: is.fold ?? there.now },
  }
}

/** Numbers as they are read, to tell whether they are still the same. */
const told = (pose: Pose) =>
  JSON.stringify(Object.entries(pose).map(([part, v]) => [part, Math.round(v * 100) / 100 || 0]))
interface Wish {
  to: Pose
  /** Along what is in the way, as by hand. Else it stops there. */
  slide: boolean
  merge: string | undefined
}
export interface Hands {
  posed: Posed
  /** Numbers that something kept from being what was typed last. */
  stopped: (keyof Pose)[]
  /** Asks for some of the numbers. What is in the way stops it. Only the last wish counts while one is looked into. */
  to(pose: Pose, slide?: boolean, merge?: string): void
  /** The same by a little, from where it is or is about to be. */
  by(pose: Pose, merge?: string): void
  stop(): void
}

/** Takes hold of one keyframe. `span` is what the thing does in that scene. */
export function useHands({
  product,
  film,
  doc,
  planned,
  shown,
  span,
  end,
  format,
  change,
}: {
  product: Product
  film: Film
  doc: FilmChanges
  planned: PlannedFilm
  /** The film as it is drawn. */
  shown: Film
  span: Span | undefined
  end: End
  format: FormatId
  change: Change
}): Hands | undefined {
  const canvas = format === 'wide' ? undefined : format
  const latest = useRef({ product, film, doc, planned })
  latest.current = { product, film, doc, planned }
  const what = span && `${film.id}/${span.scene}/${span.what}/${end}`
  const on = useRef(what)
  on.current = what
  const wish = useRef<Wish>(undefined)
  /** Where the last wish wants it, until that is done. */
  const going = useRef<Wish>(undefined)
  /** What stood in the way of numbers, until the keyframe is another one. */
  const [stopped, setStopped] = useState<{ pose: string; parts: (keyof Pose)[] }>()
  /** Counts up when what is under way is given up. */
  const run = useRef(0)
  function stop() {
    run.current++
    wish.current = going.current = undefined
    announce(undefined)
  }
  // Whoever has let go of it wants nothing more of it.
  // biome-ignore lint/correctness/useExhaustiveDependencies: another keyframe is what it stops for
  useEffect(() => () => void (going.current && stop()), [what])
  if (!span) return undefined
  const { nth } = span
  const posed = posedAt(product, film, doc, planned, shown, span, end, canvas)

  function to(pose: Pose, slide = false, merge?: string) {
    const asked = Object.fromEntries(
      Object.entries(pose).flatMap(([part, v]) => {
        const range = posed.ranges[part as keyof Pose]
        return range ? [[part, Math.min(range[1], Math.max(range[0], v))]] : []
      }),
    ) as Pose
    if (!Object.keys(asked).length) return
    const under = !!going.current
    going.current = wish.current = { to: asked, slide, merge }
    announce({ merge: merge ?? '', callOff: stop })
    if (under) return
    const mine = run.current
    const project = useStore.getState().product?.id
    void (async () => {
      try {
        while (wish.current) {
          const now: Wish = wish.current
          wish.current = undefined
          const { product, film, doc, planned } = latest.current
          const { made } = planned
          const poseIn = (f: Film): Record<string, number> => ({
            ...(span!.what === CAMERA ? framingIn(f, nth, end, canvas) : stanceIn(f, made, nth, span!.what, end)),
          })
          const with_ = (d: FilmChanges, pose: Pose) => withPose(film, d, planned, nth, span!.what, end, pose, canvas)
          const next = planFilm(product, film, with_(doc, now.to))
          await supplyFilm(product, planned)
          const came = poseIn(await filmWorker().reach(planned.job, next.job, span!.what, now.slide))
          if (mine !== run.current) return
          if (on.current !== what || useStore.getState().product?.id !== project) break
          const was = poseIn(planned.job.film)
          const { kept, short } = asFar(now.to, came, was)
          // A hand sees that it goes no further. Whoever typed a number is told.
          setStopped(
            !now.slide && short.length
              ? { pose: told({ ...was, ...kept }), parts: short as (keyof Pose)[] }
              : undefined,
          )
          if (Object.keys(kept).length) change((d) => with_(d, kept), now.merge)
          // The next one starts from there, which is known here once the page is up to date.
          await new Promise((done) => setTimeout(done))
          if (mine !== run.current) return
        }
      } catch (e) {
        useStore.getState().fail(e)
      }
      if (mine === run.current) stop()
    })()
  }
  return {
    posed,
    stopped: stopped?.pose === told(posed.is) ? stopped.parts : [],
    to,
    stop,
    by(pose, merge) {
      const from = { ...posed.is, ...going.current?.to }
      to(
        Object.fromEntries(Object.entries(pose).map(([part, v]) => [part, (from[part as keyof Pose] ?? 0) + v])),
        false,
        merge,
      )
    },
  }
}

const FIXED = [0, 0] as const
/** The same for the ring and the knobs on the picture, which count in units of ten centimetres. */
export function standingOf({ posed: { is, ranges }, to, by, stop }: Hands): Standing {
  const stand: Stand = {
    turn: is.turn ?? 0,
    turns: ranges.turn ?? FIXED,
    ...(ranges.lean ? { lean: is.lean ?? 0 } : {}),
    leans: ranges.lean ?? FIXED,
    right: (is.right ?? 0) / 10,
    near: (is.near ?? 0) / 10,
  }
  return {
    of: () => stand,
    turn: (_, turn, merge) => to({ turn }, true, merge),
    lean: (_, lean, merge) => to({ lean }, true, merge),
    go: (_, { right, near }, slide, merge) => to({ right: right * 10, near: near * 10 }, slide, merge),
    nudge: (_, { right, near }, merge) => by({ right: right * 10, near: near * 10 }, merge),
    stop,
  }
}
