/**
 * Where a device of a film or scene goes into another one, into a prop, the floor or the wall, measured on the set itself
 * at every moment. A folding phone is two halves here and a laptop its lid and its base, so what stands in the angle
 * between them is not taken for being inside.
 */
import { type Film, FPS, framesOf, shotAt } from '@storelit/films'
import * as THREE from 'three'
import { type Aspects, type Built, createSets, type Standing } from './sets'

export interface Touch {
  device: string
  /** Another device or a prop by its id, or `floor` or `wall`. */
  other: string
  /** Seconds between which it was seen. */
  from: number
  until: number
  /** How far they are in each other at most, in units of ten centimetres. */
  deep: number
}
/** A shape without dents, by its corners in the world. */
interface Block {
  corners: THREE.Vector3[]
  middle: THREE.Vector3
  round: number
}
/** Ways to look for a plane between two shapes, evenly all around. */
const WAYS = Array.from({ length: 400 }, (_, i) => {
  const y = 1 - (i + 0.5) / 400
  const r = Math.sqrt(1 - y * y)
  return new THREE.Vector3(Math.cos(i * 2.3999632) * r, y, Math.sin(i * 2.3999632) * r)
})
/** Standing on something and the rounding of an edge: 2 mm. */
export const NONE = 0.02

/** The corners that can be the furthest in some direction. A ball has thousands, of which a few hundred will do. */
function outermost(points: readonly THREE.Vector3[]) {
  if (points.length < 200) return [...points]
  const kept = new Set<THREE.Vector3>()
  for (const way of WAYS)
    for (const side of [1, -1]) {
      let [far, best] = [Number.NEGATIVE_INFINITY, points[0]!]
      for (const p of points) {
        const d = p.dot(way) * side
        if (d > far) [far, best] = [d, p]
      }
      kept.add(best)
    }
  return [...kept]
}
function blockOf(corners: THREE.Vector3[]): Block {
  const box = new THREE.Box3().setFromPoints(corners)
  const middle = box.getCenter(new THREE.Vector3())
  return { corners, middle, round: Math.max(...corners.map((c) => c.distanceTo(middle))) }
}
/** The way that a plane between two shapes faces. */
export interface Between {
  way?: THREE.Vector3
}
/**
 * How far two shapes would have to move to come apart. 0 where a plane fits between them. It stops looking once that is
 * no more than `enough`. `last` remembers the plane, which is tried first where the two are a little further on.
 */
export function depthOf(a: Block, b: Block, axes: readonly THREE.Vector3[], enough = NONE, last: Between = {}) {
  if (a.middle.distanceTo(b.middle) > a.round + b.round) return 0
  const along = (way: THREE.Vector3) => {
    let [a0, a1, b0, b1] = [Infinity, -Infinity, Infinity, -Infinity]
    for (const p of a.corners) {
      const d = p.dot(way)
      if (d < a0) a0 = d
      if (d > a1) a1 = d
    }
    for (const p of b.corners) {
      const d = p.dot(way)
      if (d < b0) b0 = d
      if (d > b1) b1 = d
    }
    return Math.min(a1 - b0, b1 - a0)
  }
  let [least, best] = [Number.POSITIVE_INFINITY, WAYS[0]!]
  for (const way of [...(last.way ? [last.way] : []), ...axes, ...WAYS]) {
    const d = along(way)
    if (d < least) [least, best] = [d, way]
    if (least <= enough) {
      last.way = best
      return Math.max(0, least)
    }
  }
  // From the best of those, ever smaller steps to where it is least.
  const way = new THREE.Vector3()
  for (let step = 0.08; step > 0.002; step *= 0.6)
    for (const other of WAYS)
      for (const side of [step, -step]) {
        const d = along(way.copy(best).addScaledVector(other, side).normalize())
        if (d < least) [least, best] = [d, way.clone()]
        if (least <= enough) {
          last.way = best
          return Math.max(0, least)
        }
      }
  last.way = best
  return least
}
const axesOf = (m: THREE.Matrix4) => {
  const [x, y, z] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]
  m.extractBasis(x, y, z)
  return [x.normalize(), y.normalize(), z.normalize()]
}

/** A body as it is measured: its blocks, each with the ways that its sides face. */
type Solid = Block & { axes: THREE.Vector3[] }
export interface Body {
  id: string
  blocks: Solid[]
}
/** Every pair of blocks of two bodies, with the ways to look for a plane between them. */
export function* blocksOf(a: Body, b: Body): Generator<[Solid, Solid, THREE.Vector3[]]> {
  for (const x of a.blocks)
    for (const y of b.blocks) {
      const across = x.axes.flatMap((u) => y.axes.map((v) => u.clone().cross(v)))
      yield [x, y, [...x.axes, ...y.axes, ...across.filter((v) => v.lengthSq() > 1e-4).map((v) => v.normalize())]]
    }
}
/** Measures the devices and props of a set as it is posed. It remembers the shapes, so keep it as long as the set. */
export function createBodies() {
  const few = new WeakMap<THREE.BufferGeometry, THREE.Vector3[]>()
  const cornersOf = (g: THREE.BufferGeometry) => {
    const known = few.get(g)
    if (known) return known
    const at = g.getAttribute('position')
    const own = outermost(Array.from({ length: at.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(at, i)))
    few.set(g, own)
    return own
  }
  const solid = (mesh: THREE.Mesh): Solid => ({
    ...blockOf(cornersOf(mesh.geometry).map((p) => p.clone().applyMatrix4(mesh.matrixWorld))),
    axes: axesOf(mesh.matrixWorld),
  })
  return {
    device({ spec, group }: Pick<Standing, 'spec' | 'group'>): Body {
      const blocks: Solid[] = []
      group.traverse((o) => {
        if (o instanceof THREE.Mesh && o.userData.solid) blocks.push(solid(o))
      })
      if (!blocks.length) throw new Error(`Nothing of "${spec.id}" can be measured.`)
      return { id: spec.id, blocks }
    },
    props: (film: Film, set: Pick<Built, 'props'>): Body[] =>
      set.props.map((mesh, i) => ({ id: film.props[i]!.id, blocks: [solid(mesh)] })),
  }
}

/** Everything that goes into something else in a film, frame by frame, or every `every`th. */
export function touchesIn(film: Film, aspects: Aspects, every = 1): Touch[] {
  const nothing = new THREE.Texture()
  const sets = createSets(() => nothing, 1)
  const found = new Map<string, Touch>()
  const measure = createBodies()
  try {
    const last = framesOf(film) - 1
    let before = ''
    for (let frame = 0; frame <= last; frame = frame === last ? last + 1 : Math.min(last, frame + every)) {
      const time = frame / FPS
      const { set } = sets.pose(film, aspects, time, 16 / 9, {})
      set.scene.updateMatrixWorld(true)
      const { shot } = shotAt(film, time)
      const bodies = set.devices.filter(({ spec }) => !shot.hide.includes(spec.id)).map(measure.device)
      // Where only the camera moves, one look is enough.
      const now = JSON.stringify(bodies.map(({ id, blocks }) => [id, blocks.map((b) => b.corners[0]!.toArray())]))
      if (now === before) continue
      before = now
      const props = measure.props(film, set)
      const note = (device: string, other: string, deep: number) => {
        if (deep <= NONE) return
        const key = `${device} ${other}`
        const known = found.get(key)
        found.set(key, {
          device,
          other,
          from: known?.from ?? Math.round(time * 100) / 100,
          until: Math.round(time * 100) / 100,
          deep: Math.max(known?.deep ?? 0, Math.round(deep * 1000) / 1000),
        })
      }
      for (const [i, body] of bodies.entries()) {
        const corners = body.blocks.flatMap((b) => b.corners)
        if (film.stage.floor !== null) note(body.id, 'floor', -Math.min(...corners.map((c) => c.y)))
        if (film.stage.wall) note(body.id, 'wall', set.behind - Math.min(...corners.map((c) => c.z)))
        for (const other of [...bodies.slice(i + 1), ...props])
          for (const [a, b, axes] of blocksOf(body, other)) note(body.id, other.id, depthOf(a, b, axes))
      }
    }
    return [...found.values()]
  } finally {
    sets.clear()
  }
}
