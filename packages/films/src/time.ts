/** What a film looks like at one moment. Only arithmetic: the same time always gives the same answer. */
import { aloneIn, bothBy } from './hinge'
import type { Ease, Film, FilmDevice, Moved, Offset, Place, Shot, View, Words } from './schema'

export const FPS = 30
export const secondsOf = (film: Film) => film.shots.reduce((n, s) => n + s.seconds, 0)
export const framesOf = (film: Film, fps = FPS) => Math.round(secondsOf(film) * fps)

export function eased(ease: Ease, t: number) {
  const x = Math.min(1, Math.max(0, t))
  if (ease === 'in') return x * x * x
  if (ease === 'out') return 1 - (1 - x) ** 3
  if (ease === 'settle') return 1 - (1 - x) ** 5
  if (ease === 'inOut') return x < 0.5 ? 4 * x * x * x : 1 - (2 - 2 * x) ** 3 / 2
  return x
}
/** The shot at a time, and how far into it, from 0 to 1. The last frame belongs to the last shot. */
export function shotAt(film: Film, time: number): { shot: Shot; index: number; part: number } {
  let start = 0
  for (const [index, shot] of film.shots.entries()) {
    // Sums of tenths are not exact, so a cut counts from just before it.
    if (time < start + shot.seconds - 1e-6 || index === film.shots.length - 1)
      return { shot, index, part: Math.min(1, Math.max(0, (time - start) / shot.seconds)) }
    start += shot.seconds
  }
  throw new Error('A film needs a shot.')
}
/** What a view shows in each picture format. */
const seenIn = (view: View) =>
  JSON.stringify(
    [16 / 9, 1, 9 / 16].map((aspect) => {
      const { square: _, tall: __, ...own } = viewFor(view, aspect)
      return Object.entries(own).sort(([a], [b]) => (a < b ? -1 : 1))
    }),
  )
/** Whether a shot goes on from the one before without a cut: the camera is where it was, so nothing may jump there. */
export function runsOn({ shots }: Pick<Film, 'shots'>, nth: number): boolean {
  const [last, shot] = [shots[nth - 1], shots[nth]]
  return !!last && !!shot && (!!shot.follows || seenIn(last.to ?? last.from) === seenIn(shot.from))
}
/** Second at which each shot starts. */
export function startsOf(film: Pick<Film, 'shots'>): number[] {
  let start = 0
  return film.shots.map((s) => {
    const own = start
    start += s.seconds
    return own
  })
}
/** The frame of a film that shows a part of one of its shots, which is never one of the shot before or after. */
export function frameIn(film: Pick<Film, 'shots'>, nth: number, part: number, fps = FPS): number {
  const [at, { seconds }] = [startsOf(film)[nth]!, film.shots[nth]!]
  // Sums of tenths are not exact.
  const [first, next] = [at, at + seconds].map((s) => Math.ceil(s * fps - 1e-4))
  return Math.max(first!, Math.min(next! - 1, Math.round((at + part * seconds) * fps)))
}
/**
 * Second of the film at which a slot's recording starts: with the film, or with its own scene in a story, and where it was
 * chosen for that scene.
 */
export function beginsAt(film: Film, slot: string): number {
  if (!film.story && !aloneIn(slot)) return 0
  // A scene names one screen of a folding phone, and may show both.
  const both = bothBy(slot)
  const nth = film.shots.findIndex((s) =>
    film.devices.some((d) => !s.hide.includes(d.id) && both.includes(s.slots[d.id] ?? d.slot)),
  )
  return startsOf(film)[nth] ?? 0
}
/** Frame that shows best what a film is like: of one that tells a story, its first scene with a device in it. */
export function coverOf(film: Film, fps = FPS) {
  const nth = film.story ? film.shots.findIndex((s) => film.devices.some((d) => !s.hide.includes(d.id))) : -1
  return nth < 0 ? framesOf(film, fps) - 1 : Math.round((startsOf(film)[nth]! + film.shots[nth]!.seconds * 0.8) * fps)
}
/** Whether anything lies over a film's pictures. A film without words is left exactly as it is drawn. */
export const isWorded = (film: Film) => film.shots.some((s) => s.words || s.enter)
/** The shot of a moment in which only words move, over a picture that stands still. */
export function restingShot(film: Film, time: number): Shot | undefined {
  const { shot } = shotAt(film, time)
  return isWorded(film) && !shot.to && film.devices.every((d) => shot.hide.includes(d.id)) ? shot : undefined
}
/** For every frame, whether its picture is drawn. Where one rests below the words, it is drawn once and used again. */
export function drawnFrames(film: Film, fps = FPS): boolean[] {
  let kept = ''
  return Array.from({ length: framesOf(film, fps) }, (_, i) => {
    const shot = restingShot(film, i / fps)
    if (!shot) return true
    const key = JSON.stringify([shot.sky, shot.from])
    const drawn = key !== kept
    kept = key
    return drawn
  })
}
type Offsets = Required<Offset> & {
  /** Degrees of `pitch` that it leans with its foot kept where it stands. */
  stood: number
}
const REST: Offsets = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, spin: 0, fold: 0, stood: 0 }
/** How far each device is from its place. */
export function offsetAt(shot: Shot, device: string, part: number): Offsets {
  const move = shot.moves[device]
  if (!move) return REST
  const { start, end, stood = [0, 0] } = move
  const [from, to] = [
    { ...REST, ...move.from, stood: stood[0] },
    { ...REST, ...move.to, stood: stood[1] },
  ]
  const t = eased(move.ease, end > start ? (part - start) / (end - start) : part >= end ? 1 : 0)
  const at = (k: keyof Offsets) => from[k] + (to[k] - from[k]) * t
  return {
    x: at('x'),
    y: at('y'),
    z: at('z'),
    yaw: at('yaw'),
    pitch: at('pitch'),
    spin: at('spin'),
    fold: at('fold'),
    stood: at('stood'),
  }
}
export const plus = (a: Place, b: Offset): Place => ({
  x: a.x + b.x,
  y: a.y + b.y,
  z: a.z + b.z,
  yaw: a.yaw + b.yaw,
  pitch: a.pitch + b.pitch,
  spin: a.spin + b.spin,
})

/** Along the floor, as x and z: to the right of a camera that looks from some angle, and towards it. */
export function floorWays(yaw: number) {
  const { right, back } = axes(yaw, 0)
  return { right: [right[0], right[2]], near: [back[0], back[2]] } as const
}
/** The same in the picture of a scene. */
export const floorAxes = (film: Pick<Film, 'shots'>) => floorWays(film.shots[0]!.from.yaw)
/** Where a device was moved to, before what it stands on has a say. */
export function movedTo(film: Pick<Film, 'shots'>, { place, moved }: Pick<FilmDevice, 'place' | 'moved'>): Place {
  if (!moved) return place
  const { right, near } = floorAxes(film)
  return {
    ...place,
    x: place.x + moved.right * right[0] + moved.near * near[0],
    z: place.z + moved.right * right[1] + moved.near * near[1],
    yaw: place.yaw + moved.turn,
    pitch: place.pitch + moved.lean,
  }
}
export const isMoved = (moved: Moved | undefined): moved is Moved => !!moved && Object.values(moved).some(Boolean)
/** One after the other, without the noise that sums of tenths have. */
export function bothMoved(a: Moved, b: Moved): Moved {
  const add = (key: keyof Moved) => Math.round((a[key] + b[key]) * 1e4) / 1e4
  return { right: add('right'), near: add('near'), turn: add('turn'), lean: add('lean') }
}

export type Vec = readonly [number, number, number]
export interface Camera {
  target: Vec
  yaw: number
  pitch: number
  roll: number
  distance: number
  /** Angle of view of the shorter side, in degrees. */
  lens: number
  shift: readonly [number, number]
  /** Set when the view says so, and then `sharp` as well. */
  blur?: number
  sharp?: readonly [number, number]
}
const rad = Math.PI / 180
const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
/** Directions of a camera: to the right, up, and from the subject to the eye. */
export function axes(yaw: number, pitch: number): { right: Vec; up: Vec; back: Vec } {
  const [sy, cy, sp, cp] = [Math.sin(yaw * rad), Math.cos(yaw * rad), Math.sin(pitch * rad), Math.cos(pitch * rad)]
  return { right: [cy, 0, -sy], up: [-sy * sp, cp, -cy * sp], back: [sy * cp, sp, cy * cp] }
}
/** Half the visible width and height at distance 1. */
export function reach(lens: number, aspect: number): readonly [number, number] {
  const short = Math.tan((lens * rad) / 2)
  return aspect >= 1 ? [short * aspect, short] : [short, short / aspect]
}

/** Stands the camera so that the subject, given by its outline, takes up `fill` of the picture. */
export function cameraFor(view: View, points: readonly Vec[], aspect: number): Camera {
  const { right, up, back } = axes(view.yaw, view.pitch)
  const span = (axis: Vec) => {
    let lo = Number.POSITIVE_INFINITY
    let hi = Number.NEGATIVE_INFINITY
    for (const p of points) {
      const d = dot(p, axis)
      lo = Math.min(lo, d)
      hi = Math.max(hi, d)
    }
    return [(lo + hi) / 2, (hi - lo) / 2] as const
  }
  const [cx, hw] = span(right)
  const [cy, hh] = span(up)
  const [cz, hd] = span(back)
  const [rx, ry] = reach(view.lens, aspect)
  // The part nearest the eye looks largest, so it decides; close up it is the surface that is looked at.
  const distance = Math.max(hw / rx, hh / ry) / view.fill + hd
  const x = cx + view.focus[0] * hw
  const y = cy + view.focus[1] * hh
  const target: Vec = [
    right[0] * x + up[0] * y + back[0] * cz,
    right[1] * x + up[1] * y + back[1] * cz,
    right[2] * x + up[2] * y + back[2] * cz,
  ]
  return {
    target,
    yaw: view.yaw,
    pitch: view.pitch,
    roll: view.roll,
    distance,
    lens: view.lens,
    shift: view.shift,
    ...(view.blur === undefined
      ? {}
      : { blur: view.blur, sharp: view.sharp ?? [view.shift[0] * 2, view.shift[1] * 2] }),
  }
}

/** A camera between two. Distance changes by ratio, so a zoom feels even. */
export function between(a: Camera, b: Camera, t: number): Camera {
  const mix = (p: number, q: number) => p + (q - p) * t
  return {
    target: [mix(a.target[0], b.target[0]), mix(a.target[1], b.target[1]), mix(a.target[2], b.target[2])],
    yaw: mix(a.yaw, b.yaw),
    pitch: mix(a.pitch, b.pitch),
    roll: mix(a.roll, b.roll),
    distance: a.distance * (b.distance / a.distance) ** t,
    lens: mix(a.lens, b.lens),
    shift: [mix(a.shift[0], b.shift[0]), mix(a.shift[1], b.shift[1])],
    ...(a.blur === undefined || b.blur === undefined
      ? {}
      : { blur: mix(a.blur, b.blur), sharp: [mix(a.sharp![0], b.sharp![0]), mix(a.sharp![1], b.sharp![1])] as const }),
  }
}
/** Which of the three picture formats this width / height is one of. */
export const formatOf = (aspect: number) => (aspect < 0.9 ? 'tall' : aspect < 1.2 ? 'square' : 'wide')
/** A view as it is in a picture of this width / height. */
export function viewFor(view: View, aspect: number): View {
  const format = formatOf(aspect)
  const instead = format === 'wide' ? undefined : view[format]
  return instead ? { ...view, ...instead } : view
}
/** The same for words. */
export function wordsFor(words: Words, aspect: number): Words {
  const format = formatOf(aspect)
  return format === 'wide' ? words : { ...words, ...words[format] }
}
/** The camera of a scene at any part of it. `outline` gives the points of a subject at its place, and is asked once. */
export function cameraIn(shot: Shot, aspect: number, outline: (on: string) => readonly Vec[]) {
  const look = (v: View) => {
    const view = viewFor(v, aspect)
    return cameraFor(view, outline(view.on), aspect)
  }
  const from = look(shot.from)
  const to = shot.to && look(shot.to)
  return (part: number): Camera => (to ? between(from, to, eased(shot.ease, part)) : from)
}
export const cameraAt = (shot: Shot, part: number, aspect: number, outline: (on: string) => readonly Vec[]) =>
  cameraIn(shot, aspect, outline)(part)
