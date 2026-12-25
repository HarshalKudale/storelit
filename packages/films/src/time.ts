/** What a film looks like at one moment. Only arithmetic: the same time always gives the same answer. */
import { hingeOf, OPENS, SIDES, type Side } from '@storelit/schema'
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
/** Second at which each shot starts. */
export function startsOf(film: Pick<Film, 'shots'>): number[] {
  let start = 0
  return film.shots.map((s) => {
    const own = start
    start += s.seconds
    return own
  })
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
type Offsets = Required<Offset>
const REST: Offsets = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, spin: 0, fold: 0 }
/** How far each device is from its place. */
export function offsetAt(shot: Shot, device: string, part: number): Offsets {
  const move = shot.moves[device]
  if (!move) return REST
  const { start, end } = move
  const [from, to] = [
    { ...REST, ...move.from },
    { ...REST, ...move.to },
  ]
  const t = eased(move.ease, end > start ? (part - start) / (end - start) : part >= end ? 1 : 0)
  const at = (k: keyof Offset) => from[k] + (to[k] - from[k]) * t
  return {
    x: at('x'),
    y: at('y'),
    z: at('z'),
    yaw: at('yaw'),
    pitch: at('pitch'),
    spin: at('spin'),
    fold: at('fold'),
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

/** The angles between which the hinge of a folding phone goes in a shot, the lower one first. */
export function hingeIn(
  shot: Shot,
  own: Pick<FilmDevice, 'id' | 'device' | 'fold'>,
): readonly [number, number] | undefined {
  const rest = hingeOf(own.device, own.fold)
  if (rest === undefined) return undefined
  const { from, to } = shot.moves[own.id] ?? {}
  const ends = [from, to].map((end) => hingeOf(own.device, rest + (end?.fold ?? 0))!)
  return [Math.min(...ends), Math.max(...ends)]
}
/** Between these angles one screen of a folding phone gives way to the other, while its hinge moves. */
const FADES = [84, 96] as const
/**
 * How bright the inner screen is, from 0 to 1, on a hinge that goes from one angle to another. The outer one has the rest.
 * Where the hinge rests, or stays on one side, one of them is fully on.
 */
export function innerAt(fold: number, [least, most]: readonly [number, number] = [fold, fold]): number {
  if (least > OPENS) return 1
  if (most <= OPENS) return 0
  const [from, to] = [Math.max(FADES[0], least), Math.min(FADES[1], most)]
  const t = Math.min(1, Math.max(0, (fold - from) / (to - from)))
  return t * t * (3 - 2 * t)
}
/** The screens of a folding phone that are on in a shot. Undefined for any other device. */
export function sidesIn(shot: Shot, own: Pick<FilmDevice, 'id' | 'device' | 'fold'>): Side[] | undefined {
  const ends = hingeIn(shot, own)
  return ends && [...(ends[0] <= OPENS ? (['cover'] as const) : []), ...(ends[1] > OPENS ? (['inner'] as const) : [])]
}
/** The same place on one of a folding phone's screens: `cover.2` for `inner.2`. */
export const slotBy = (slot: string, side: Side) => `${side}.${slot.split('.')[1]}`
/**
 * The slots of a film in the order they first appear. A folding phone that opens or closes on camera has two in one
 * place, the outer screen first.
 */
export function slotsOf(film: Pick<Film, 'devices' | 'shots'>): string[] {
  const all = [...film.devices.map((d) => d.slot), ...film.shots.flatMap((s) => Object.values(s.slots))]
  const both = (slot: string) => {
    const on = film.shots.flatMap((s) =>
      film.devices.flatMap((d) =>
        (s.slots[d.id] ?? d.slot) === slot && !s.hide.includes(d.id) ? (sidesIn(s, d) ?? []) : [],
      ),
    )
    return SIDES.flatMap((side) => (on.includes(side) || slotBy(slot, side) === slot ? [slotBy(slot, side)] : []))
  }
  return [...new Set(all.flatMap((slot) => (/^(cover|inner)\./.test(slot) ? both(slot) : [slot])))]
}

/** Along the floor, as x and z: to the right in the picture of a scene, and towards its camera. */
export function floorAxes(film: Pick<Film, 'shots'>) {
  const { right, back } = axes(film.shots[0]!.from.yaw, 0)
  return { right: [right[0], right[2]], near: [back[0], back[2]] } as const
}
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
/** `outline` gives the points of a subject at its place. */
export function cameraAt(shot: Shot, part: number, aspect: number, outline: (on: string) => readonly Vec[]): Camera {
  const look = (v: View) => {
    const view = viewFor(v, aspect)
    return cameraFor(view, outline(view.on), aspect)
  }
  const from = look(shot.from)
  if (!shot.to) return from
  return between(from, look(shot.to), eased(shot.ease, part))
}
