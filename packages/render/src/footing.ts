/**
 * Where a device of a studio scene can stand once someone moves it: the part of it that touches stays on what it stands
 * on, and nothing of it goes into the wall. Seen from above, so every point here is an x and a z.
 */
import { type Film, floorAxes, movedTo, type Place } from '@storelit/films'
import * as THREE from 'three'
import { around, type Point } from './geometry'

/** How far a device can be moved each way at most: 30 cm. */
const FAR = 3
/** What is this close to the lowest point of a device touches, and to the top of a thing belongs to its top: 3 mm. */
const LEVEL = 0.03
/** Free space before a wall. */
const GAP = 0.02
const rad = Math.PI / 180
const dot = (a: Point, b: Point) => a[0] * b[0] + a[1] * b[1]

/** Points no further along `way` than `most`. */
interface Limit {
  way: Point
  most: number
}
/** Something without dents, by its corners and by its sides. */
export interface Area {
  corners: Point[]
  limits: Limit[]
}

/** The part of the floor that is level: a backdrop curves up from here on, a wall a little later. */
export const bendOf = (stage: Film['stage'], behind: number) => (stage.wall ? 0.4 : Math.min(5, -behind * 0.6))

/** What of a shape lies within a limit. */
function cut(corners: Point[], { way, most }: Limit): Point[] {
  return corners.flatMap((a, i) => {
    const b = corners[(i + 1) % corners.length]!
    const [from, to] = [dot(way, a) - most, dot(way, b) - most]
    const own = from <= 1e-9 ? [a] : []
    if (from <= 1e-9 === to <= 1e-9) return own
    const t = from / (from - to)
    return [...own, [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t] as const]
  })
}
/** The sides of a shape whose corners are given in order. */
function sidesOf(corners: readonly Point[]): Limit[] {
  const middle = middleOf(corners)
  return corners.flatMap((a, i) => {
    const b = corners[(i + 1) % corners.length]!
    const long = Math.hypot(b[0] - a[0], b[1] - a[1])
    if (long < 1e-6) return []
    const out: Point = [(b[1] - a[1]) / long, -(b[0] - a[0]) / long]
    const way: Point = dot(out, a) < dot(out, middle) ? [-out[0], -out[1]] : out
    return [{ way, most: dot(way, a) }]
  })
}
const middleOf = (points: readonly Point[]): Point => [
  points.reduce((n, p) => n + p[0], 0) / points.length,
  points.reduce((n, p) => n + p[1], 0) / points.length,
]
const isWithin = (limits: readonly Limit[], p: Point) => limits.every(({ way, most }) => dot(way, p) <= most + 1e-6)

/** The point of an area that is nearest to one. */
export function nearest({ corners, limits }: Area, p: Point): Point {
  if (isWithin(limits, p)) return p
  let [best, least] = [corners[0]!, Number.POSITIVE_INFINITY]
  for (const [i, a] of corners.entries()) {
    const b = corners[(i + 1) % corners.length]!
    const along: Point = [b[0] - a[0], b[1] - a[1]]
    const long = dot(along, along)
    const t = long ? Math.min(1, Math.max(0, dot([p[0] - a[0], p[1] - a[1]], along) / long)) : 0
    const at: Point = [a[0] + along[0] * t, a[1] + along[1] * t]
    const far = Math.hypot(p[0] - at[0], p[1] - at[1])
    if (far < least) [best, least] = [at, far]
  }
  return best
}
/** How far one can go from a point of an area, against `way` and along it. */
export function span({ limits }: Area, from: Point, way: Point): [number, number] {
  let [lo, hi] = [Number.NEGATIVE_INFINITY, Number.POSITIVE_INFINITY]
  for (const { way: out, most } of limits) {
    const [slope, left] = [dot(out, way), most - dot(out, from)]
    if (slope > 1e-9) hi = Math.min(hi, left / slope)
    else if (slope < -1e-9) lo = Math.max(lo, left / slope)
  }
  return [Math.min(0, lo), Math.max(0, hi)]
}

/** What a device is at some angle, seen from above and from its own middle. */
export interface Foot {
  /** Round what touches. */
  corners: Point[]
  /** Its point furthest back. */
  back: number
}
export function footOf(hull: readonly THREE.Vector3[], { yaw, pitch, spin }: Place): Foot {
  const turn = new THREE.Quaternion().setFromEuler(new THREE.Euler(-pitch * rad, yaw * rad, -spin * rad, 'YXZ'))
  const points = hull.map((h) => h.clone().applyQuaternion(turn))
  let [low, back] = [Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY]
  for (const p of points) [low, back] = [Math.min(low, p.y), Math.min(back, p.z)]
  return { corners: around(points.flatMap((p) => (p.y < low + LEVEL ? [[p.x, p.z] as const] : []))), back }
}

/** The top of a thing, as far as it is level. */
export function topOf(mesh: THREE.Mesh): { height: number; corners: Point[] } {
  const at = mesh.geometry.getAttribute('position')
  const p = new THREE.Vector3()
  const world = Array.from({ length: at.count }, (_, i) =>
    p.fromBufferAttribute(at, i).applyMatrix4(mesh.matrixWorld).toArray(),
  )
  const height = world.reduce((n, v) => Math.max(n, v[1]), Number.NEGATIVE_INFINITY)
  return { height, corners: around(world.flatMap((v) => (v[1] > height - LEVEL ? [[v[0], v[2]] as const] : []))) }
}

/** What a device stands on in its scene. */
export interface Footing {
  /** The thing it stands on. Without it, that is the floor, or nothing we know. */
  on?: string
  /** What its foot has to stay within, and what all of it has to. */
  foot: Limit[]
  body: Limit[]
  /** How much of its foot stands on that already in the scene: a part of it may stick out there. */
  part: number
}
interface Set {
  props: readonly THREE.Mesh[]
  behind: number
}
export function footingOf(film: Film, set: Set, place: Place, hull: readonly THREE.Vector3[]): Footing {
  const { floor, wall } = film.stage
  const own = footOf(hull, place)
  const middle = middleOf(own.corners)
  const at: Point = [place.x + middle[0], place.z + middle[1]]
  const found = set.props
    .map((mesh, i) => ({ id: film.props[i]!.id, ...topOf(mesh) }))
    .find(
      ({ height, corners }) =>
        Math.abs(height - place.y) < LEVEL * 2 && corners.length > 2 && isWithin(sidesOf(corners), at),
    )
  const back = (z: number): Limit => ({ way: [0, -1], most: -z - GAP })
  const footing: Footing = {
    ...(found ? { on: found.id } : {}),
    foot: found
      ? sidesOf(found.corners)
      : floor !== null && Math.abs(place.y) < LEVEL * 2
        ? [back(set.behind + bendOf(film.stage, set.behind))]
        : [],
    body: wall ? [back(set.behind)] : [],
    part: 1,
  }
  while (footing.part > 0 && !isWithin(limitsFor(footing, own), [place.x, place.z]))
    footing.part = Math.max(0, footing.part - 0.05)
  return footing
}
/** The same limits for the middle of a device that has this foot. */
function limitsFor({ foot, body, part }: Footing, { corners, back }: Foot): Limit[] {
  const middle = middleOf(corners)
  const reach = (way: Point) =>
    Math.max(...corners.map((c) => dot(way, middle) + part * (dot(way, c) - dot(way, middle))))
  return [
    ...foot.map(({ way, most }) => ({ way, most: most - reach(way) })),
    ...body.map(({ way, most }) => ({ way, most: most + back })),
  ]
}
/** Where a device can be, by its middle. It is never empty: a foot that is too large sticks out evenly. */
export function areaFor(film: Film, footing: Footing, home: Place, foot: Foot): Area {
  const { right, near } = floorAxes(film)
  const square = (
    [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ] as const
  ).map(([a, b]): Point => [home.x + FAR * (a * right[0] + b * near[0]), home.z + FAR * (a * right[1] + b * near[1])])
  for (let part = footing.part; ; part = Math.max(0, part - 0.05)) {
    const own = limitsFor({ ...footing, part }, foot)
    let corners = square
    for (const limit of own) corners = cut(corners, limit)
    if (corners.length) return { corners, limits: [...sidesOf(square), ...own] }
    // Not even its middle fits, which only a wall can be the reason for.
    if (!part) return { corners: [[home.x, home.z]], limits: [] }
  }
}
/** Where a device stands that someone moved. */
export function settled(
  film: Film,
  device: Film['devices'][number],
  footing: Footing,
  hull: readonly THREE.Vector3[],
): Place {
  const wish = movedTo(film, device)
  const area = areaFor(film, footing, device.place, footOf(hull, wish))
  const [x, z] = nearest(area, [wish.x, wish.z])
  return { ...wish, x, z }
}
