/**
 * Where the devices of a studio picture are in it, and where a hand can take hold of them. Measured on the very set that
 * was drawn, so that it always fits the picture.
 */
import { type Film, floorWays, movedTo, offsetAt, plus, shotAt } from '@storelit/films'
import * as THREE from 'three'
import { outlineOf } from './clash'
import { areaFor } from './footing'
import type { Point } from './geometry'
import type { createSets, Posed } from './sets'

/** Points are parts of the picture's width, both ways, from its upper left corner. */
export interface Mark {
  device: string
  slot: string
  outline: Point[]
  /** How far it was moved, as far as what it stands on let it. */
  right: number
  near: number
  /** Its angles as they are now, in degrees. */
  yaw: number
  pitch: number
  /** The point below its middle, where it turns. */
  foot: Point
  /** Round that, on what it stands on: 72 points, the first towards the camera, going on to the right. */
  ring: Point[]
  /** The highest point of it. */
  top: Point
  /** How far one unit to the right and one towards the camera go in the picture, there. */
  across: Point
  along: Point
  /** What its foot can be moved about in, as long as nothing is in the way. */
  area: Point[]
  /** Of a folding phone. */
  hinge?: Hinged
}
/** Where a folding phone is opened. */
export interface Hinged {
  /** How far it is open, in degrees. */
  fold: number
  /** The middle of its free edge, and of its hinge. */
  free: Point
  at: Point
  /** Where the free edge is when the phone is shut, and when it is flat. */
  ends: [Point, Point]
}
export interface Marks {
  /** The camera's, in degrees. */
  yaw: number
  pitch: number
  /** The nearest first. */
  devices: Mark[]
}

const rad = Math.PI / 180
/** Points of the ring. */
const ROUND = 72
/** How much wider the ring is than the device, and how wide it is at least. */
const [WIDER, WIDTH] = [1.12, 0.55]

/**
 * The same of one moment of a film. To the right and near are here as the camera sees it at that moment, so a hand moves
 * things the way that it goes, however far the camera went round since its scene began.
 */
export const marksAt = (film: Film, time: number, posed: Posed, ratio: number, sets: ReturnType<typeof createSets>) =>
  marksOf(film, posed, ratio, sets, time)
export function marksOf(
  film: Film,
  { set, camera }: Posed,
  ratio: number,
  sets: ReturnType<typeof createSets>,
  time?: number,
): Marks {
  const now = time === undefined ? undefined : shotAt(film, time)
  const view = film.shots[0]!.from
  const [yaw, pitch] = now ? [camera.rotation.y / rad, -camera.rotation.x / rad] : [view.yaw, view.pitch]
  const { right, near } = floorWays(yaw)
  camera.updateMatrixWorld(true)
  const p = new THREE.Vector3()
  const devices = set.devices.flatMap((standing, nth) => {
    const { spec, group, hull } = standing
    if (now?.shot.hide.includes(spec.id)) return []
    const own = film.devices[nth]!
    group.updateMatrixWorld()
    const { x, z } = group.position
    const body = hull.map((h) => h.clone().applyMatrix4(group.matrixWorld))
    const box = new THREE.Box3().setFromPoints(body)
    const low = box.min.y
    const wide = Math.max(...body.map((h) => Math.hypot(h.x - x, h.z - z)))
    // The middle of its upper edge, not the corner that is a hair higher.
    const top = box.setFromPoints(body.filter((h) => h.y > box.max.y - 0.03)).getCenter(new THREE.Vector3())
    const seen = (at: THREE.Vector3): Point | undefined => {
      p.copy(at).project(camera)
      return p.z > 1 ? undefined : [(p.x + 1) / 2, (1 - p.y) / 2 / ratio]
    }
    /** What stands on the same height, `r` to the right and `n` towards the camera from some place. */
    const beside = (r: number, n: number) =>
      seen(new THREE.Vector3(x + r * right[0] + n * near[0], low, z + r * right[1] + n * near[1]))
    const foot = beside(0, 0) ?? [0.5, 0.5 / ratio]
    const step = (r: number, n: number): Point => {
      const at = beside(r * 0.01, n * 0.01) ?? foot
      return [(at[0] - foot[0]) * 100, (at[1] - foot[1]) * 100]
    }
    const place = now ? plus(spec.place, offsetAt(now.shot, spec.id, now.part)) : movedTo(film, own)
    const hinged = (): Hinged | undefined => {
      const { edges, fold } = standing
      if (!edges || fold === undefined) return undefined
      const [now, shut, flat] = [fold, 0, 180].map((at) => edges(at, place.pitch))
      const to = (at: THREE.Vector3) => seen(at.applyMatrix4(group.matrixWorld)) ?? foot
      return { fold, free: to(now!.free), at: to(now!.hinge), ends: [to(shut!.free), to(flat!.free)] }
    }
    const hinge = hinged()
    const [dx, dz] = [x - own.place.x, z - own.place.z]
    const out = Math.max(WIDTH, wide * WIDER)
    return {
      device: spec.id,
      slot: own.slot,
      outline: outlineOf(standing, camera, ratio),
      right: dx * right[0] + dz * right[1],
      near: dx * near[0] + dz * near[1],
      yaw: place.yaw,
      pitch: place.pitch,
      foot,
      ring: Array.from({ length: ROUND }, (_, i) => {
        const a = (i / ROUND) * Math.PI * 2
        return beside(Math.sin(a) * out, Math.cos(a) * out) ?? foot
      }),
      top: seen(top) ?? foot,
      across: step(1, 0),
      along: step(0, 1),
      // In a film what is in the way is another thing at every moment, so there it is only found on the way.
      area: now
        ? []
        : areaFor(film, sets.footing(film, set, nth), spec.place, sets.footAt(standing, place)).corners.flatMap(
            ([cx, cz]) => {
              const at = seen(new THREE.Vector3(cx, low, cz))
              return at ? [at] : []
            },
          ),
      ...(hinge ? { hinge } : {}),
      far: group.position.distanceTo(camera.position),
    }
  })
  return {
    yaw,
    pitch,
    devices: devices.sort((a, b) => a.far - b.far).map(({ far: _, ...mark }) => mark),
  }
}
