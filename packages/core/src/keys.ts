/**
 * Keyframes: what someone changed at the start or the end of a movement, of a device or of the camera. A scene has at most
 * one movement of each. Kept are only the numbers that were changed, as the difference from the preset, so that whatever
 * the preset does otherwise goes on. The hinge is kept as its angle, and a zoom as a ratio.
 *
 * A film that runs on without a cut has one keyframe where two of its scenes meet. The later one takes what the earlier one
 * ends with, and a device stays as it was left until the next cut or its own next keyframe.
 */
import {
  canLean,
  type Ease,
  type Film,
  type FilmDevice,
  floorAxes,
  groundAt,
  type Offset,
  runsOn,
  type Shot,
  type View,
} from '@storelit/films'
import { hingeOf } from '@storelit/schema'
import { type FilmChanges, inFilm } from './film'
import { same } from './merge'
import { pairOf } from './scenes'

export type End = 'start' | 'end'
export const ENDS: readonly End[] = ['start', 'end']
/** What moves: a device by its id, or this. */
export const CAMERA = 'camera'
/** Numbers by name. Of an end `at`, the part of the scene; of a movement as a whole `ease`; and `off` of a device. */
export type Kept = Record<string, string | number>
/** Key of one end of a movement, or without an end of the movement as a whole. */
export const keyOf = (film: Pick<Film, 'id' | 'otherScreen'>, scene: string, what: string, end?: End) =>
  inFilm({ id: pairOf(film) }, `${scene}${end ? `.${end}` : ''}/${what}`)
/** Reads what was changed, by the scene of the preset. */
export type Keys = (scene: string, what: string, end?: End) => Kept | undefined
export const keysIn =
  (film: Pick<Film, 'id' | 'otherScreen'>, doc: Pick<FilmChanges, 'keys'>): Keys =>
  (scene, what, end) =>
    doc.keys?.[keyOf(film, scene, what, end)]

const PARTS = ['x', 'y', 'z', 'yaw', 'pitch', 'spin'] as const
/** Without the noise of sums. */
export const tidy = (n: number) => Math.round(n * 1e4) / 1e4 || 0
const numberOf = (kept: Kept | undefined, name: string) => {
  const n = kept?.[name]
  return typeof n === 'number' ? n : undefined
}
const EASES: readonly Ease[] = ['linear', 'in', 'out', 'inOut', 'settle']
const easeOf = (kept: Kept | undefined) => EASES.find((e) => e === kept?.ease)

/**
 * What a device stands on at one end of a scene, as the film is made: a prop by its id, or `floor`. There it can be moved,
 * turned and leaned with its foot down, and what sits flat not leaned. In the air it is free.
 */
export function groundOf(made: Film, nth: number, device: string, end: End): string | undefined {
  const { place } = made.devices.find((d) => d.id === device)!
  const { x = 0, y = 0, z = 0 } = offsetOf(made.shots[nth]!, device, end) ?? {}
  return groundAt(made, { x: place.x + x, y: place.y + y, z: place.z + z })
}
/** The parts of a change that count for a device there. */
const countsFor = (made: Film, nth: number, d: FilmDevice, end: End, by: Kept): Kept => {
  if (!groundOf(made, nth, d.id, end)) return by
  const { y: _, spin: __, pitch, ...rest } = by
  return pitch !== undefined && canLean(d) ? { ...rest, pitch } : rest
}
/** One end of a device's movement with what was changed. `rest` is how far a folding phone is open where it rests. */
function offsetWith(at: Offset | undefined, by: Kept, rest: number | undefined): Offset | undefined {
  const next: Record<string, number> = { ...at }
  for (const part of PARTS) {
    const n = numberOf(by, part)
    if (n) next[part] = tidy((at?.[part] ?? 0) + n)
  }
  const fold = numberOf(by, 'fold')
  if (fold !== undefined && rest !== undefined) next.fold = tidy(fold - rest)
  return Object.keys(next).length ? ({ x: 0, y: 0, z: 0, yaw: 0, pitch: 0, spin: 0, ...next } as Offset) : undefined
}
const [CLOSEST, FURTHEST] = [8, 0.1]
/** A view with what was changed, in all three picture formats alike. */
function viewWith(view: View, by: Kept | undefined): View {
  if (!by) return view
  const [turns, zoom] = [['yaw', 'pitch', 'roll'] as const, numberOf(by, 'zoom') ?? 1]
  const change = <T extends Partial<Pick<View, 'yaw' | 'pitch' | 'roll' | 'fill'>>>(v: T): T => {
    const next = { ...v }
    for (const name of turns) if (next[name] !== undefined) next[name] = tidy(next[name] + (numberOf(by, name) ?? 0))
    if (next.fill !== undefined) next.fill = tidy(Math.min(CLOSEST, Math.max(FURTHEST, next.fill * zoom)))
    return next
  }
  return {
    ...change(view),
    ...(view.square ? { square: change(view.square) } : {}),
    ...(view.tall ? { tall: change(view.tall) } : {}),
  }
}

/** Whether something has a movement in a scene: the preset's, or one that was added. */
export const hasMove = (made: Film, keys: Keys, places: readonly string[], nth: number, what: string) =>
  !!keys(places[nth]!, what, 'end') || !!(what === CAMERA ? made.shots[nth]!.to : made.shots[nth]!.moves[what])
/** Whether a device is there in the scene before too, and that one goes over into this without a cut. */
const comesFrom = (made: Film, nth: number, what: string) =>
  runsOn(made, nth) && (what === CAMERA || !made.shots[nth - 1]!.hide.includes(what))
/**
 * The keyframe that says how something is at one end of a scene. What stands still has one for both ends, and where a film
 * runs on that is the one it was left with before.
 */
export function heldBy(
  made: Film,
  keys: Keys,
  places: readonly string[],
  nth: number,
  what: string,
  end: End,
): { nth: number; end: End } {
  if (end === 'end' && hasMove(made, keys, places, nth, what)) return { nth, end }
  if (comesFrom(made, nth, what)) return heldBy(made, keys, places, nth - 1, what, 'end')
  return { nth, end: 'start' }
}

/** Without what says when and how, which belongs to one movement. */
const poseOf = ({ at: _, ease: __, off: ___, ...pose }: Kept): Kept => pose
/**
 * How far each device is from where the film has it, at both ends of a scene. Without a cut it stays as the scene before
 * left it, and one that stands still has one place all along.
 */
function changesIn(made: Film, keys: Keys, places: readonly string[]) {
  let left = new Map<string, Kept>()
  return made.shots.map((shot, nth) => {
    const all = new Map<string, Record<End, Kept>>()
    for (const d of made.devices) {
      if (shot.hide.includes(d.id)) continue
      const own = (end: End) => {
        const kept = keys(places[nth]!, d.id, end)
        return kept && poseOf(kept)
      }
      const carried = comesFrom(made, nth, d.id) ? (left.get(d.id) ?? {}) : undefined
      const start = carried ?? own('start') ?? {}
      const goesOn = carried || !hasMove(made, keys, places, nth, d.id)
      all.set(d.id, {
        start: countsFor(made, nth, d, 'start', start),
        end: countsFor(made, nth, d, 'end', { ...(goesOn ? start : {}), ...own('end') }),
      })
    }
    left = new Map([...all].map(([id, { end }]) => [id, end]))
    return all
  })
}
/** What a device has at one end of a scene without a keyframe of its own there: what the scene before left. */
export function carriedTo(made: Film, keys: Keys, places: readonly string[], nth: number, device: string, end: End) {
  if (!comesFrom(made, nth, device)) return {}
  return changesIn(made, keys, places)[end === 'end' ? nth : nth - 1]!.get(device)![end === 'end' ? 'start' : 'end']
}
/** The end of a movement that is added to something that stood still: nothing is seen of it until one of its ends is changed. */
export function addedEnd(made: Film, keys: Keys, places: readonly string[], nth: number, what: string): Kept {
  const from = heldBy(made, keys, places, nth, what, 'start')
  // A device takes along what the scene before leaves by itself.
  const isAlong = what !== CAMERA && comesFrom(made, nth, what)
  return { ...(isAlong ? {} : poseOf(keys(places[from.nth]!, what, from.end) ?? {})), at: 1 }
}

/**
 * The film as someone moved things in it. `made` is the film as the preset has it, and `places` says for each of its shots
 * which scene of the preset it is: a story that leaves some out gives them other names.
 */
export function withKeys(made: Film, keys: Keys, places: readonly string[] = made.shots.map((s) => s.id)): Film {
  if (made.kit) return made
  const changes = changesIn(made, keys, places)
  let last: Shot | undefined
  let isChanged = false
  const shots = made.shots.map((shot, nth): Shot => {
    const place = places[nth]!
    const moves = { ...shot.moves }
    for (const d of made.devices) {
      if (shot.hide.includes(d.id)) continue
      const own = (end?: End) => keys(place, d.id, end)
      const move = shot.moves[d.id]
      const { start, end } = changes[nth]!.get(d.id)!
      const rest = hingeOf(d.device, d.fold)
      // What leans with its foot down does so about that, and not about its middle.
      const leans = ENDS.map((at, i) => (groundOf(made, nth, d.id, at) && numberOf([start, end][i], 'pitch')) || 0)
      const stood = leans.some(Boolean) ? { stood: leans as [number, number] } : {}
      if (!move && !own('end')) {
        // It stands still, somewhere else.
        const at = offsetWith(undefined, start, rest)
        if (at) moves[d.id] = { from: at, to: at, ease: 'linear', start: 0, end: 1, ...stood }
        continue
      }
      const usual = { ease: 'inOut' as const, start: 0, end: 1 }
      const { from, to, ...how } = { ...usual, ...move }
      moves[d.id] = {
        from: offsetWith(from, start, rest),
        to: offsetWith(to, end, rest),
        ease: easeOf(own()) ?? how.ease,
        start: numberOf(own('start'), 'at') ?? how.start,
        end: numberOf(own('end'), 'at') ?? how.end,
        ...stood,
      }
    }
    // A scene that goes on from the one before starts with what that one ends with, where it was changed.
    const [ends, was] = [last, made.shots[nth - 1]].map((s) => s && (s.to ?? s.from))
    const from = !runsOn(made, nth)
      ? viewWith(shot.from, keys(place, CAMERA, 'start'))
      : same(ends, was)
        ? shot.from
        : ends!
    const further = keys(place, CAMERA, 'end')
    const to = shot.to || further ? viewWith(shot.to ?? shot.from, further) : undefined
    const next = { ...shot, from, ...(to ? { to } : {}), ease: easeOf(keys(place, CAMERA)) ?? shot.ease, moves }
    last = next
    isChanged ||=
      JSON.stringify([next.from, next.to, next.ease, moves]) !==
      JSON.stringify([shot.from, shot.to, shot.ease, shot.moves])
    return next
  })
  return isChanged ? { ...made, shots } : made
}
/** The film with devices switched off and on in single scenes. */
export function withSwitches(film: Film, keys: Keys): Film {
  if (film.kit) return film
  const isOff = (shot: Shot, d: FilmDevice) => {
    const off = numberOf(keys(shot.id, d.id), 'off')
    return off === undefined ? shot.hide.includes(d.id) : !!off
  }
  const hidden = film.shots.map((s) => film.devices.filter((d) => isOff(s, d)).map((d) => d.id))
  if (film.shots.every((s, i) => hidden[i]!.length === s.hide.length && hidden[i]!.every((id) => s.hide.includes(id))))
    return film
  return { ...film, shots: film.shots.map((s, i) => ({ ...s, hide: hidden[i]! })) }
}

/** Where a device is at one end of a scene, as people read it: angles in degrees, and how far from its place in cm. */
export interface Stance {
  turn: number
  lean: number
  spin: number
  /** To the right in the picture that the scene starts with, and towards its camera. */
  right: number
  near: number
  up: number
  /** Of a folding phone. */
  fold?: number
}
/** What a camera shows, in one picture format. `zoom` is how much of the picture its subject takes up, in percent. */
export interface Framing {
  orbit: number
  height: number
  zoom: number
  roll: number
}
export const STANCE = [
  'turn',
  'lean',
  'spin',
  'right',
  'near',
  'up',
  'fold',
] as const satisfies readonly (keyof Stance)[]
export const FRAMING = ['orbit', 'height', 'zoom', 'roll'] as const satisfies readonly (keyof Framing)[]

type Range = readonly [number, number]
/** How far something can be moved by hand: standing on something, in the air, and the camera round what it looks at. */
const FAR = {
  stands: { turn: [-720, 720], lean: [0, 60], right: [-30, 30], near: [-30, 30] },
  floats: {
    turn: [-720, 720],
    lean: [-180, 180],
    spin: [-360, 360],
    right: [-100, 100],
    near: [-100, 100],
    up: [-100, 100],
  },
} as const satisfies Record<string, Partial<Record<keyof Stance, Range>>>
const wide = ([least, most]: Range, now: number): Range => [Math.min(least, now), Math.max(most, now)]
/**
 * What can be changed of a device at one end of a scene, and how far. `usual` is how it is there in the preset, which is
 * always within, and `hinge` how far a folding phone can go in that scene.
 */
export function stanceRanges(
  made: Film,
  nth: number,
  device: string,
  end: End,
  hinge?: { least: number; most: number },
): Partial<Record<keyof Stance, Range>> {
  const own = made.devices.find((d) => d.id === device)!
  const usual = stanceIn(made, made, nth, device, end)
  const { lean, ...others } = groundOf(made, nth, device, end) ? FAR.stands : FAR.floats
  const all: Partial<Record<keyof Stance, Range>> = {
    ...others,
    ...(!groundOf(made, nth, device, end) || canLean(own) ? { lean } : {}),
  }
  const ranges = Object.fromEntries(
    STANCE.flatMap((part) => (all[part] && part !== 'fold' ? [[part, wide(all[part], usual[part])]] : [])),
  )
  return { ...ranges, ...(hinge ? { fold: [hinge.least, hinge.most] as const } : {}) }
}
/** The same of the camera in one picture format. It goes once round what it looks at, and from the floor to above it. */
export function framingRanges(
  made: Film,
  nth: number,
  end: End,
  format?: 'square' | 'tall',
): Record<keyof Framing, Range> {
  const usual = framingIn(made, nth, end, format)
  return {
    orbit: [usual.orbit - 180, usual.orbit + 180],
    height: wide([-30, 90], usual.height),
    zoom: [FURTHEST * 100, CLOSEST * 100],
    roll: wide([-45, 45], usual.roll),
  }
}

const viewAt = (shot: Shot, end: End) => (end === 'end' ? (shot.to ?? shot.from) : shot.from)
const offsetOf = (shot: Shot, device: string, end: End) => shot.moves[device]?.[end === 'end' ? 'to' : 'from']
/** A scene's own two ways along the floor. They are the preset's, so that turning its camera moves no device. */
export const waysOf = (made: Film, nth: number) => floorAxes({ shots: [made.shots[nth]!] })
export function stanceIn(film: Film, made: Film, nth: number, device: string, end: End): Stance {
  const d = film.devices.find((d) => d.id === device)!
  const at = offsetOf(film.shots[nth]!, device, end)
  const { right, near } = waysOf(made, nth)
  const { x = 0, y = 0, z = 0, yaw = 0, pitch = 0, spin = 0, fold = 0 } = at ?? {}
  const rest = hingeOf(d.device, d.fold)
  const cm = (units: number) => Math.round(units * 1e3) / 100 || 0
  return {
    turn: tidy(d.place.yaw + yaw),
    lean: tidy(d.place.pitch + pitch),
    spin: tidy(d.place.spin + spin),
    right: cm(x * right[0] + z * right[1]),
    near: cm(x * near[0] + z * near[1]),
    up: cm(y),
    ...(rest === undefined ? {} : { fold: hingeOf(d.device, rest + fold)! }),
  }
}
export function framingIn(film: Film, nth: number, end: End, format?: 'square' | 'tall'): Framing {
  const view = viewAt(film.shots[nth]!, end)
  const { yaw, pitch, roll, fill } = { ...view, ...(format ? view[format] : {}) } as View
  return { orbit: tidy(yaw), height: tidy(pitch), zoom: tidy(fill * 100), roll: tidy(roll) }
}

/**
 * What is to be kept so that a device stands there. `made` is the film before anyone moved anything, and `carried` what it
 * has there without this keyframe: see `carriedTo`.
 */
export function keptStance(
  made: Film,
  nth: number,
  device: string,
  end: End,
  was: Kept,
  to: Partial<Stance>,
  carried: Kept = {},
): Kept {
  const [d, own] = [made.devices.find((d) => d.id === device)!, offsetOf(made.shots[nth]!, device, end)]
  const next: Kept = { ...was }
  const by = (part: string) => numberOf(was, part) ?? numberOf(carried, part) ?? 0
  const put = (part: string, value: number) => {
    if (tidy(value) !== (numberOf(carried, part) ?? 0)) next[part] = tidy(value)
    else delete next[part]
  }
  if (to.turn !== undefined) put('yaw', to.turn - d.place.yaw - (own?.yaw ?? 0))
  if (to.lean !== undefined) put('pitch', to.lean - d.place.pitch - (own?.pitch ?? 0))
  if (to.spin !== undefined) put('spin', to.spin - d.place.spin - (own?.spin ?? 0))
  if (to.up !== undefined) put('y', to.up / 10 - (own?.y ?? 0))
  if (to.right !== undefined || to.near !== undefined) {
    const { right, near } = waysOf(made, nth)
    const [x, z] = [(own?.x ?? 0) + by('x'), (own?.z ?? 0) + by('z')]
    const r = to.right === undefined ? x * right[0] + z * right[1] : to.right / 10
    const n = to.near === undefined ? x * near[0] + z * near[1] : to.near / 10
    put('x', r * right[0] + n * near[0] - (own?.x ?? 0))
    put('z', r * right[1] + n * near[1] - (own?.z ?? 0))
  }
  if (to.fold !== undefined) {
    const usual = numberOf(carried, 'fold') ?? stanceIn(made, made, nth, device, end).fold
    if (to.fold !== usual) next.fold = to.fold
    else delete next.fold
  }
  return next
}
export function keptFraming(
  made: Film,
  nth: number,
  end: End,
  was: Kept,
  to: Partial<Framing>,
  format?: 'square' | 'tall',
): Kept {
  const own = framingIn(made, nth, end, format)
  const next: Kept = { ...was }
  const put = (part: string, value: number) => {
    if (tidy(value)) next[part] = tidy(value)
    else delete next[part]
  }
  if (to.orbit !== undefined) put('yaw', to.orbit - own.orbit)
  if (to.height !== undefined) put('pitch', to.height - own.height)
  if (to.roll !== undefined) put('roll', to.roll - own.roll)
  if (to.zoom !== undefined) {
    // Finer than the rest, as a ratio of large numbers would not come out even.
    const zoom = Math.round((to.zoom / own.zoom) * 1e7) / 1e7
    if (zoom === 1) delete next.zoom
    else next.zoom = zoom
  }
  return next
}
