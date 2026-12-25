/** What a change says of a film's movements, for an agent, and what there is of them to change. */
import { Ease, type Film } from '@storelit/films'
import { Fold, type Product } from '@storelit/schema'
import { z } from 'zod'
import { type FilmChanges, hingeThere, type PlannedFilm, planFilm } from './film'
import {
  addedEnd,
  CAMERA,
  carriedTo,
  ENDS,
  type End,
  FRAMING,
  type Framing,
  framingIn,
  framingRanges,
  groundOf,
  hasMove,
  heldBy,
  type Kept,
  keptFraming,
  keptStance,
  keyOf,
  keysIn,
  STANCE,
  type Stance,
  stanceIn,
  stanceRanges,
  waysOf,
  withKeys,
} from './keys'
import { known, only, stop } from './refuse'

/** A movement that does not fit as it was changed, so less of it is drawn. */
export interface Held {
  /** A device by its id, or `camera`. */
  what: string
  /** The scenes that it goes through without a cut, by their place in the film. */
  scenes: number[]
  /** How much of the change is left, from 0 to 1. */
  part: number
  /** What is in its way: a device or prop by its id, `floor`, `wall`, `camera`, or `edge` for the end of what it stands on. */
  by: string
}
/** Something that goes into something else, and in which scene. */
export interface Meeting {
  what: string
  other: string
  nth: number
}
/** A film in which everything fits. */
export interface Fitted {
  film: Film
  held: Held[]
  /** What would still be in something else: a device that was switched on where there is no room. */
  stuck: Meeting[]
}

/**
 * By `scene.start`, `scene.end`, or `scene` for both, then by device or `camera`. null undoes what was changed there.
 * What it can say of each is read once it is known which film it is for.
 */
export const KeysChange = z.record(z.string(), z.record(z.string(), z.unknown()).nullable()).nullable()
/** `scene.device` to whether it is there. null leaves that to the film. */
export const SeenChange = z.record(z.string(), z.boolean().nullable())

const CameraKey = only({
  /** Degrees round what it looks at, and above it. */
  orbit: z.number().optional(),
  height: z.number().optional(),
  /** Percent of the picture that its subject takes up. */
  zoom: z.number().optional(),
  roll: z.number().optional(),
  ease: Ease.optional(),
})
const DeviceKey = only({
  /** Degrees. */
  turn: z.number().optional(),
  lean: z.number().optional(),
  spin: z.number().optional(),
  /** Centimetres from its place, as the camera sees them where the scene starts. */
  right: z.number().optional(),
  near: z.number().optional(),
  up: z.number().optional(),
  fold: Fold.optional(),
  /** Second of the scene at which the movement starts, or ends. */
  at: z.number().nonnegative().optional(),
  ease: Ease.optional(),
})
type Values = z.infer<typeof CameraKey> & z.infer<typeof DeviceKey>

const round = (n: number, by = 100) => Math.round(n * by) / by || 0
/** As close as a number is told. */
const isNow = (asked: number, now: number | undefined) => now !== undefined && Math.abs(asked - now) < 0.0051

/** The changes with one keyframe as given. An empty one is none. */
export function withKept<D extends Pick<FilmChanges, 'keys'>>(
  film: Film,
  doc: D,
  scene: string,
  what: string,
  end: End | undefined,
  kept: Kept,
): D {
  const key = keyOf(film, scene, what, end)
  const { [key]: _, ...rest } = doc.keys ?? {}
  return { ...doc, keys: Object.keys(kept).length ? { ...rest, [key]: kept } : rest }
}
/** What of a film is needed to change its movements. It stays the same while only they are changed. */
export type Moving = Pick<PlannedFilm, 'made' | 'places'>
/** What was changed of a movement as a whole, without whether its device is there. */
const withHow = <D extends Pick<FilmChanges, 'keys'>>(
  film: Film,
  doc: D,
  scene: string,
  what: string,
  ease?: string,
) => {
  const { ease: _, ...rest } = keysIn(film, doc)(scene, what) ?? {}
  return withKept(film, doc, scene, what, undefined, ease ? { ...rest, ease } : rest)
}

/**
 * Something standing otherwise at one end of a scene, in the numbers of people. The scene is one of `made`. Where it
 * goes over from another one without a cut, that one has the keyframe, and `right` and `near` are still those seen here.
 */
export function withPose<D extends Pick<FilmChanges, 'keys'>>(
  film: Film,
  doc: D,
  { made, places }: Moving,
  nth: number,
  what: string,
  end: End,
  to: Partial<Stance> | Partial<Framing>,
  format?: 'square' | 'tall',
): D {
  const keys = keysIn(film, doc)
  const on = heldBy(made, keys, places, nth, what, end)
  const was = keys(places[on.nth]!, what, on.end) ?? {}
  if (what === CAMERA)
    return withKept(
      film,
      doc,
      places[on.nth]!,
      what,
      on.end,
      keptFraming(made, on.nth, on.end, was, to as Partial<Framing>, format),
    )
  const stance = { ...(to as Partial<Stance>) }
  if (on.nth !== nth && (stance.right !== undefined || stance.near !== undefined)) {
    const now = stanceIn(withKeys(made, keys, places), made, nth, what, end)
    const [here, there] = [waysOf(made, nth), waysOf(made, on.nth)]
    const [r, n] = [stance.right ?? now.right, stance.near ?? now.near]
    const [x, z] = [0, 1].map((i) => r * here.right[i]! + n * here.near[i]!) as [number, number]
    stance.right = x * there.right[0] + z * there.right[1]
    stance.near = x * there.near[0] + z * there.near[1]
  }
  const carried = carriedTo(made, keys, places, on.nth, what, on.end)
  return withKept(
    film,
    doc,
    places[on.nth]!,
    what,
    on.end,
    keptStance(made, on.nth, what, on.end, was, stance, carried),
  )
}
/** The keyframe as the film has it. One that ends an added movement takes the movement along. */
export function withoutPose<D extends Pick<FilmChanges, 'keys'>>(
  film: Film,
  doc: D,
  { made, places }: Moving,
  nth: number,
  what: string,
  end: End,
): D {
  const on = heldBy(made, keysIn(film, doc), places, nth, what, end)
  const next = withKept(film, doc, places[on.nth]!, what, on.end, {})
  return hasMove(made, keysIn(film, next), places, on.nth, what) ? next : withHow(film, next, places[on.nth]!, what)
}
/** Gives something that stands still in a scene a movement there. Nothing is seen of it until one of its ends is changed. */
export const withMovement = <D extends Pick<FilmChanges, 'keys'>>(
  film: Film,
  doc: D,
  { made, places }: Moving,
  nth: number,
  what: string,
): D => withKept(film, doc, places[nth]!, what, 'end', addedEnd(made, keysIn(film, doc), places, nth, what))
/** When a movement starts or ends, as a part of its scene. */
export function withTime<D extends Pick<FilmChanges, 'keys'>>(
  film: Film,
  doc: D,
  { made, places }: Moving,
  nth: number,
  device: string,
  end: End,
  part: number,
): D {
  const [scene, move] = [places[nth]!, made.shots[nth]!.moves[device]]
  const { at: _, ...rest } = keysIn(film, doc)(scene, device, end) ?? {}
  const usual = end === 'end' ? move?.end : (move?.start ?? 0)
  const at = Math.round(part * 1e4) / 1e4
  return withKept(film, doc, scene, device, end, at === usual ? rest : { ...rest, at })
}
export function withEase<D extends Pick<FilmChanges, 'keys'>>(
  film: Film,
  doc: D,
  { made, places }: Moving,
  nth: number,
  what: string,
  ease: Ease,
): D {
  const shot = made.shots[nth]!
  const usual = what === CAMERA ? shot.ease : (shot.moves[what]?.ease ?? 'inOut')
  return withHow(film, doc, places[nth]!, what, ease === usual ? undefined : ease)
}
/** When and how something moves in a scene, or nothing where it stands still. Times are parts of the scene. */
export function timingIn(
  film: Film,
  doc: Pick<FilmChanges, 'keys'>,
  { made, places }: Moving,
  nth: number,
  what: string,
) {
  const keys = keysIn(film, doc)
  if (!hasMove(made, keys, places, nth, what)) return undefined
  const shot = withKeys(made, keys, places).shots[nth]!
  if (what === CAMERA) return { start: 0, end: 1, ease: shot.ease }
  const { start, end, ease } = shot.moves[what]!
  return { start, end, ease }
}
/** Puts a device into a scene or takes it out. Undefined leaves that to the film. */
export function withSeen<D extends Pick<FilmChanges, 'keys'>>(
  film: Film,
  doc: D,
  scene: string,
  device: string,
  on: boolean | undefined,
): D {
  const { off: _, ...rest } = keysIn(film, doc)(scene, device) ?? {}
  const usual = !film.shots.find((s) => s.id === scene)!.hide.includes(device)
  const isUsual = on === undefined || on === usual
  return withKept(film, doc, scene, device, undefined, isUsual ? rest : { ...rest, off: on ? 0 : 1 })
}

/** What a part of a keyframe is missing for. */
const NOT_THERE = {
  lean: 'It stands flat there, so it cannot be leaned.',
  spin: 'It stands on something there, so it can be turned and moved about, not spun.',
  up: 'It stands on something there, so it can be turned and moved about, not lifted.',
  fold: 'It does not fold.',
} as Record<string, string>
const UNITS = { right: 'cm', near: 'cm', up: 'cm', zoom: 'percent' } as Record<string, string>

/** The movements and devices of single scenes as a change gives them. */
export function withMoves(
  product: Product,
  film: Film,
  was: FilmChanges,
  change: { keys?: z.infer<typeof KeysChange> | undefined; seen?: z.infer<typeof SeenChange> | undefined },
): FilmChanges {
  let doc = was
  const ids = film.devices.map((d) => d.id)
  for (const [name, on] of Object.entries(change.seen ?? {})) {
    const [scene, device, ...more] = name.split('.')
    const all = film.shots.flatMap((s) => ids.map((id) => `${s.id}.${id}`))
    known(`device in a scene of ${film.id}`, more.length ? name : `${scene}.${device}`, all, (n) => n)
    doc = withSeen(film, doc, scene!, device!, on ?? undefined)
    const isEmpty = ids.every((id) => {
      const off = keysIn(film, doc)(scene!, id)?.off
      return off === undefined ? film.shots.find((s) => s.id === scene)!.hide.includes(id) : !!off
    })
    if (on === false && isEmpty) stop(`${name}: "${device}" is the only device in "${scene}", and one stays.`)
  }
  if (change.keys === undefined) return doc
  if (change.keys === null) {
    const { all, seen } = { all: doc.keys ?? {}, seen: {} as Record<string, Kept> }
    for (const shot of film.shots)
      for (const what of [CAMERA, ...ids]) {
        const { off } = keysIn(film, { keys: all })(shot.id, what) ?? {}
        if (off !== undefined) seen[keyOf(film, shot.id, what)] = { off }
      }
    const own = new Set(
      film.shots.flatMap((s) =>
        [CAMERA, ...ids].flatMap((what) => [undefined, ...ENDS].map((end) => keyOf(film, s.id, what, end))),
      ),
    )
    return { ...doc, keys: { ...Object.fromEntries(Object.entries(all).filter(([k]) => !own.has(k))), ...seen } }
  }
  const planned = planFilm(product, film, doc)
  const { made, places } = planned
  const keysNow = () => keysIn(film, doc)
  const named = Object.entries(change.keys).map(([name, given]) => {
    const [scene, end, ...more] = name.split('.')
    const shots = film.shots.map((s) => s.id)
    if (!shots.includes(scene!) || more.length || (end !== undefined && end !== 'start' && end !== 'end'))
      stop(
        `There is no keyframe "${name}" in ${film.id}. There are: ${shots.map((s) => `${s}.start, ${s}.end`).join(', ')}, and each scene by itself for both of its ends.`,
      )
    const nth = places.indexOf(scene!)
    if (nth < 0) stop(`${name}: "${scene}" is left out of this film, as it has no capture to show.`)
    return { name, scene: scene!, end: end as End | undefined, nth, given }
  })
  // The order in which a change names them does not matter.
  const order = (end: End | undefined) => (end === undefined ? 0 : end === 'start' ? 1 : 2)
  named.sort((a, b) => a.nth - b.nth || order(a.end) - order(b.end))
  for (const { name, scene, end, nth, given } of named) {
    const here = [CAMERA, ...ids.filter((id) => !made.shots[nth]!.hide.includes(id))]
    const ends = end ? [end] : ENDS
    if (given === null) {
      for (const what of here) for (const e of ends) doc = withoutPose(film, doc, planned, nth, what, e)
      if (!end) for (const what of here) doc = withHow(film, doc, scene, what)
      continue
    }
    for (const [what, value] of Object.entries(given)) {
      const at = `${name}/${what}`
      if (ids.includes(what) && !here.includes(what))
        stop(
          `${at}: It is not seen in "${scene}". Switch it on with "seen", as in {"seen": {"${scene}.${what}": true}}.`,
        )
      known(`thing that moves in "${scene}"`, what, here, (n) => n)
      if (value === null) {
        for (const e of ends) doc = withoutPose(film, doc, planned, nth, what, e)
        if (!end) doc = withHow(film, doc, scene, what)
        continue
      }
      const read = (what === CAMERA ? CameraKey : DeviceKey).safeParse(value)
      if (!read.success)
        return stop(read.error.issues.map((i) => `${[at, ...i.path].join('.')}: ${i.message}`).join('\n'))
      const { at: second, ease, ...pose } = read.data as Values
      const asks = Object.entries(pose).filter(([, v]) => v !== undefined) as [string, number][]
      const moves = () => hasMove(made, keysNow(), places, nth, what)
      if (second !== undefined && !end) stop(`${at}.at: Say of which end, as in "${scene}.end".`)
      // What is asked to end somewhere has to move.
      if (end === 'end' && !moves() && (asks.length || second !== undefined))
        doc = withMovement(film, doc, planned, nth, what)
      for (const e of moves() ? ends : (['start'] as const)) {
        const on = heldBy(made, keysNow(), places, nth, what, e)
        const now = withKeys(made, keysNow(), places)
        const is = what === CAMERA ? framingIn(now, nth, e) : stanceIn(now, made, nth, what, e)
        const to = asks.filter(([part, v]) => !isNow(v, is[part as keyof typeof is]))
        if (!to.length) continue
        const ranges = (
          what === CAMERA
            ? framingRanges(made, on.nth, on.end)
            : stanceRanges(made, on.nth, what, on.end, hingeThere(product, film, doc, planned, nth, what))
        ) as Record<string, readonly [number, number]>
        for (const [part, v] of to) {
          const range = ranges[part]
          if (!range) return stop(`${at}.${part}: ${NOT_THERE[part]}`)
          const [least, most] = range
          if (v < least - 0.005 || v > most + 0.005) {
            const lacks = part === 'fold' && hingeThere(product, film, doc, planned, nth, what)?.lacks
            stop(
              `${at}.${part} goes from ${round(least, 10)} to ${round(most, 10)} ${UNITS[part] ?? 'degrees'} here, not ${v}.${lacks ? ` Its ${least ? 'outer' : 'inner'} screen has nothing to show.` : ''}`,
            )
          }
        }
        doc = withPose(film, doc, planned, nth, what, e, Object.fromEntries(to))
      }
      if (second === undefined && ease === undefined) continue
      if (!moves())
        return stop(
          `${at}.${ease ? 'ease' : 'at'}: It stands still in "${scene}". Say where it ends, as in "${scene}.end".`,
        )
      const { seconds } = made.shots[nth]!
      if (second !== undefined) {
        const time = timingIn(film, doc, planned, nth, what)!
        const [least, most] = end === 'start' ? [0, time.end * seconds] : [time.start * seconds, seconds]
        if (!isNow(second, round(time[end!] * seconds))) {
          if (second < least - 0.005 || second > most + 0.005)
            stop(`${at}.at goes from ${round(least)} to ${round(most)} seconds here, not ${second}.`)
          doc = withTime(film, doc, planned, nth, what, end!, Math.min(1, second / seconds))
        }
      }
      if (ease) doc = withEase(film, doc, planned, nth, what, ease)
    }
  }
  return doc
}

/**
 * Every keyframe of a film with its numbers, in the shape that a change gives them, so that any of it can be given back.
 * What stands still in a scene has one, by the scene's name alone. One where two scenes meet without a cut is there once,
 * as the end of the first. `shown` is the film as it is drawn, where that is known.
 */
export function describeKeys(product: Product, film: Film, doc: FilmChanges, planned: PlannedFilm, shown?: Film) {
  const { made, places } = planned
  const keys = keysIn(film, doc)
  const now = shown ?? planned.job.film
  const all: Record<string, Record<string, Record<string, number | string>>> = {}
  const put = (name: string, what: string, values: Record<string, number | string>) => {
    if (Object.keys(values).length) all[name] = { ...all[name], [what]: { ...all[name]?.[what], ...values } }
  }
  eachKey(film, doc, planned, (nth, what, end, isStill) => {
    const { values } = partsAt(product, film, doc, planned, now, nth, what, end)
    put(isStill ? places[nth]! : `${places[nth]}.${end}`, what, values)
  })
  for (const [nth, shot] of made.shots.entries())
    for (const what of [CAMERA, ...film.devices.map((d) => d.id)]) {
      if (shot.hide.includes(what) || !hasMove(made, keys, places, nth, what)) continue
      const { start, end, ease } = timingIn(film, doc, planned, nth, what)!
      if (what !== CAMERA && start) put(`${places[nth]}.start`, what, { at: round(start * shot.seconds) })
      put(`${places[nth]}.end`, what, { ...(what === CAMERA ? {} : { at: round(end * shot.seconds) }), ease })
    }
  return all
}
/** How far each number can go in one scene. */
export function describeLimits(product: Product, film: Film, doc: FilmChanges, planned: PlannedFilm, scene: string) {
  known(`scene in ${film.id}`, scene, planned.places, (s) => s)
  const all: Record<string, Record<string, Record<string, readonly [number, number]>>> = {}
  eachKey(film, doc, planned, (nth, what, end, isStill) => {
    if (planned.places[nth] !== scene) return
    const name = isStill ? scene : `${scene}.${end}`
    all[name] = { ...all[name], [what]: partsAt(product, film, doc, planned, planned.made, nth, what, end).ranges }
  })
  return all
}
/**
 * The changes with nothing in them that is drawn otherwise: a keyframe that had to go back says where it is. `shown` is
 * the film as it is drawn.
 */
export function asDrawn<D extends Pick<FilmChanges, 'keys'>>(film: Film, doc: D, planned: PlannedFilm, shown: Film): D {
  const { made } = planned
  let next = doc
  eachKey(film, doc, planned, (nth, what, end) => {
    const [asked, is] = [planned.job.film, shown].map((f) =>
      Object.entries(what === CAMERA ? framingIn(f, nth, end) : stanceIn(f, made, nth, what, end)),
    )
    const back = is!.filter(([, v], i) => Math.abs(v - asked![i]![1]) > 1e-3)
    if (back.length) next = withPose(film, next, planned, nth, what, end, Object.fromEntries(back))
  })
  return next
}
/** Every keyframe there is. */
export function eachKey(
  film: Film,
  doc: Pick<FilmChanges, 'keys'>,
  { made, places }: Moving,
  see: (nth: number, what: string, end: End, isStill: boolean) => void,
) {
  const keys = keysIn(film, doc)
  for (const [nth, shot] of made.shots.entries())
    for (const what of [CAMERA, ...made.devices.map((d) => d.id)]) {
      if (shot.hide.includes(what)) continue
      const isStill = !hasMove(made, keys, places, nth, what)
      if (heldBy(made, keys, places, nth, what, 'start').nth === nth) see(nth, what, 'start', isStill)
      if (!isStill) see(nth, what, 'end', false)
    }
}
function partsAt(
  product: Product,
  film: Film,
  doc: FilmChanges,
  planned: PlannedFilm,
  now: Film,
  nth: number,
  what: string,
  end: End,
) {
  const { made } = planned
  const [is, ranges] =
    what === CAMERA
      ? [framingIn(now, nth, end), framingRanges(made, nth, end)]
      : [
          stanceIn(now, made, nth, what, end),
          stanceRanges(made, nth, what, end, hingeThere(product, film, doc, planned, nth, what)),
        ]
  const parts = (what === CAMERA ? FRAMING : STANCE).filter((p) => p in ranges)
  const told = (of: (part: string) => number | readonly [number, number]) =>
    Object.fromEntries(parts.map((p) => [p, of(p)]))
  return {
    values: told((p) => round((is as unknown as Record<string, number>)[p]!)) as Record<string, number>,
    ranges: told((p) => {
      const [least, most] = (ranges as Record<string, readonly [number, number]>)[p]!
      return [round(least), round(most)]
    }) as Record<string, readonly [number, number]>,
  }
}

type Numbers = Record<string, number>
/**
 * What is kept of numbers that were asked for, once it is known how far they `came`. `was` is what is kept now, and `short`
 * names those that did not come all the way. Something that was stopped may have gone aside along what is in its way.
 */
export function asFar(asked: Numbers, came: Numbers, was: Numbers): { kept: Numbers; short: string[] } {
  const short = Object.keys(asked).filter((part) => Math.abs(came[part]! - asked[part]!) >= 0.005)
  const along = ['right', 'near']
  const parts = new Set([...Object.keys(asked), ...(short.some((part) => along.includes(part)) ? along : [])])
  const kept = [...parts].flatMap((part): [string, number][] => {
    // What came all the way is kept as it was asked for.
    const is = part in asked && !short.includes(part) ? asked[part]! : came[part]!
    return Math.abs(is - was[part]!) < 1e-4 ? [] : [[part, is]]
  })
  return { kept: Object.fromEntries(kept), short }
}

/** What is in the way of something, in words. */
const inWay = (by: string) =>
  by === 'edge'
    ? 'it would leave what it stands on'
    : by === 'floor' || by === 'wall' || by === 'camera'
      ? `the ${by} is in its way`
      : `"${by}" is in its way`
/** Why a film is drawn with less of a movement than someone asked for. `names` are those of its scenes, in order. */
export const heldInWords = (names: readonly string[], held: readonly Held[]): string[] =>
  held.map(({ what, scenes, part, by }) => {
    const where = scenes.map((nth) => names[nth]).join(' and ')
    const how = part ? `goes ${Math.round(part * 100)}% of the way that was asked for` : 'stays as the film has it'
    return `${what === CAMERA ? 'The camera' : `"${what}"`} in ${where} ${how}, as ${inWay(by)}.`
  })
/** Why a device cannot be switched on in a scene. */
export const stuckInWords = (names: readonly string[], stuck: readonly Meeting[]): string[] =>
  stuck.map(({ what, other, nth }) => `There is no room for "${what}" in ${names[nth]}, as ${inWay(other)}.`)

/** Whether something stands on a thing or the floor at one end of a scene. */
export const standsAt = (made: Film, nth: number, device: string, end: End) => !!groundOf(made, nth, device, end)
