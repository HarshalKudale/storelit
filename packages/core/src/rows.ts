/** What moves in a film and when, for the rows below it: the camera, and every device in each scene. */
import { type Film, frameIn, startsOf } from '@storelit/films'
import type { FilmChanges, PlannedFilm } from './film'
import { CAMERA, ENDS, type End, type Framing, framingIn, heldBy, keysIn, type Stance, stanceIn } from './keys'
import { timingIn } from './moves'

/** Something in one scene. */
export interface Span {
  /** The scene, by its place in the film and by its name in the preset. */
  nth: number
  scene: string
  /** Second of the film at which the scene starts, and how long it is. */
  at: number
  seconds: number
  what: string
  /** A device that is not seen in the scene has nothing further. */
  isThere: boolean
  /** Whether it moves in it, and in which part of the scene. */
  moves: boolean
  start: number
  end: number
  /** What its movement does, as people say it. The one that does most comes first. */
  does: string[]
  /** The keyframe that each of its ends hangs on. It is one of an earlier scene where the film goes over without a cut. */
  by: Record<End, { nth: number; end: End }>
  /** Which of them someone changed. */
  changed: Record<End, boolean>
  /** Whether the movement was added to something that stands still in the preset. */
  isAdded: boolean
}
export interface Row {
  what: string
  spans: Span[]
}

/** What each number is called while it changes, and how much of it is as much as one of another. */
const DOES = {
  turn: ['Turn', 1],
  lean: ['Lean', 1],
  spin: ['Spin', 1],
  fold: ['Hinge', 1],
  right: ['Move', 3],
  near: ['Move', 3],
  up: ['Lift', 3],
} as const satisfies Record<keyof Stance, readonly [string, number]>
const FILMS = {
  orbit: ['Orbit', 1],
  height: ['Height', 1],
  roll: ['Roll', 1],
  zoom: ['Zoom', 0.5],
} as const satisfies Record<keyof Framing, readonly [string, number]>
function doesOf(names: Record<string, readonly [string, number]>, from: object, to: object) {
  const most = new Map<string, number>()
  for (const [part, value] of Object.entries(to)) {
    const by = Math.abs(value - (from as Record<string, number>)[part]!)
    const [name, counts] = names[part]!
    if (by >= 0.05) most.set(name, Math.max(most.get(name) ?? 0, by * counts))
  }
  return [...most].sort(([, a], [, b]) => b - a).map(([name]) => name)
}

/** `shown` is the film as it is drawn, where that is known. */
export function rowsOf(film: Film, doc: FilmChanges, planned: PlannedFilm, shown = planned.job.film): Row[] {
  const { made, places } = planned
  const keys = keysIn(film, doc)
  const starts = startsOf(made)
  const spanOf = (what: string, nth: number): Span => {
    const { seconds, hide, moves } = made.shots[nth]!
    const place = { nth, scene: places[nth]!, at: starts[nth]!, seconds, what }
    const none = { moves: false, start: 0, end: 1, does: [], isAdded: false }
    const own = { start: { nth, end: 'start' }, end: { nth, end: 'end' } } as const
    if (hide.includes(what))
      return { ...place, ...none, isThere: false, by: own, changed: { start: false, end: false } }
    const by = {
      start: heldBy(made, keys, places, nth, what, 'start'),
      end: heldBy(made, keys, places, nth, what, 'end'),
    }
    const changed = Object.fromEntries(
      ENDS.map((end) => [end, !!keys(places[by[end].nth]!, what, by[end].end)]),
    ) as Span['changed']
    const time = timingIn(film, doc, planned, nth, what)
    if (!time) return { ...place, ...none, isThere: true, by, changed }
    const [from, to] = ENDS.map((end) =>
      what === CAMERA ? framingIn(shown, nth, end) : stanceIn(shown, made, nth, what, end),
    )
    return {
      ...place,
      isThere: true,
      moves: true,
      start: time.start,
      end: time.end,
      does: doesOf(what === CAMERA ? FILMS : DOES, from!, to!),
      by,
      changed,
      isAdded: !(what === CAMERA ? made.shots[nth]!.to : moves[what]),
    }
  }
  return [CAMERA, ...made.devices.map((d) => d.id)].map((what) => ({
    what,
    spans: made.shots.map((_, nth) => spanOf(what, nth)),
  }))
}

/** The frame that shows one end of what something does in a scene. */
export const frameOfEnd = (made: Film, span: Span, end: End) => frameIn(made, span.nth, span[end])
/** Which end of it a frame of the scene shows, if any. What stands still does so all along. */
export function endAt(made: Film, span: Span, frame: number, end: End): boolean {
  const [first, last] = [frameIn(made, span.nth, 0), frameIn(made, span.nth, 1)]
  if (frame < first || frame > last) return false
  if (!span.moves) return true
  return end === 'start' ? frame <= frameOfEnd(made, span, end) : frame >= frameOfEnd(made, span, end)
}
/** The end that is nearest to a frame. */
export function nearestEnd(made: Film, span: Span, frame: number): End {
  if (!span.moves) return 'start'
  const [start, end] = ENDS.map((e) => Math.abs(frameOfEnd(made, span, e) - frame))
  return end! < start! ? 'end' : 'start'
}
