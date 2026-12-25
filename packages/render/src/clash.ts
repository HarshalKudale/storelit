/** Where words of a film and a device would be in the same place, measured on the set itself at every moment. */
import { type Film, FORMATS, type FormatId, secondsOf, wordsFor } from '@storelit/films'
import * as THREE from 'three'
import { around, type Point } from './geometry'
import { type Aspects, createSets, type Standing } from './sets'
import { wordsAt } from './words'

export interface Clash {
  format: FormatId
  shot: string
  device: string
  /** Second of the film at which it begins. */
  at: number
  /** How far the device reaches into the words' area, as a fraction of the picture's width. */
  deep: number
}
/** How far two shapes without dents reach into each other. 0 where a line fits between them. */
function overlap(a: Point[], b: Point[]) {
  let least = Number.POSITIVE_INFINITY
  for (const shape of [a, b])
    for (const [i, p] of shape.entries()) {
      const q = shape[(i + 1) % shape.length]!
      const long = Math.hypot(q[0] - p[0], q[1] - p[1])
      if (!long) continue
      const [nx, ny] = [(q[1] - p[1]) / long, -(q[0] - p[0]) / long]
      const span = (s: Point[]) => {
        const at = s.map((v) => v[0] * nx + v[1] * ny)
        return [Math.min(...at), Math.max(...at)] as const
      }
      const [[a0, a1], [b0, b1]] = [span(a), span(b)]
      least = Math.min(least, a1 - b0, b1 - a0)
      if (least <= 0) return 0
    }
  return least
}

/** The points of a body that can be at its edge, from wherever it is seen. A few of thousands. */
function edges(hull: readonly THREE.Vector3[]) {
  const kept = new Set<THREE.Vector3>()
  const n = 300
  const way = new THREE.Vector3()
  for (let i = 0; i < n; i++) {
    const y = 1 - (2 * (i + 0.5)) / n
    const r = Math.sqrt(1 - y * y)
    way.set(Math.cos(i * 2.3999632) * r, y, Math.sin(i * 2.3999632) * r)
    let [far, best] = [Number.NEGATIVE_INFINITY, hull[0]!]
    for (const h of hull) {
      const d = h.dot(way)
      if (d > far) [far, best] = [d, h]
    }
    kept.add(best)
  }
  return [...kept]
}

const outer = new WeakMap<object, THREE.Vector3[]>()
/** The outline of a device in a picture, from the upper left corner, both ways as a part of the picture's width. */
export function outlineOf({ group, hull }: Pick<Standing, 'group' | 'hull'>, camera: THREE.Camera, ratio: number) {
  group.updateMatrixWorld()
  const corners = outer.get(hull) ?? edges(hull)
  outer.set(hull, corners)
  const p = new THREE.Vector3()
  const seen = corners.flatMap((corner): Point[] => {
    p.copy(corner).applyMatrix4(group.matrixWorld).project(camera)
    // What is behind the eye would be thrown to the other side.
    return p.z > 1 ? [] : [[(p.x + 1) / 2, (1 - p.y) / 2 / ratio]]
  })
  return seen.length > 2 ? around(seen) : []
}

/** The outline of every device that is shown at a moment. */
export function outliner(film: Film, aspects: Aspects) {
  const nothing = new THREE.Texture()
  const sets = createSets(() => nothing, 1)
  return {
    clear: () => sets.clear(),
    /** `on` is a film's format or a picture's width / height, `far` how far away the device is. */
    at(
      on: FormatId | number,
      time: number,
      hide: readonly string[],
    ): { device: string; outline: Point[]; far: number; fold: number | undefined }[] {
      const ratio = typeof on === 'number' ? on : FORMATS[on].width / FORMATS[on].height
      const { set, camera } = sets.pose(film, aspects, time, ratio, {})
      camera.updateMatrixWorld(true)
      return set.devices
        .filter(({ spec }) => !hide.includes(spec.id))
        .map((standing) => ({
          device: standing.spec.id,
          outline: outlineOf(standing, camera, ratio),
          far: standing.group.position.distanceTo(camera.position),
          /** How far a folding phone is open. */
          fold: standing.fold,
        }))
    },
  }
}

/** What must stay free round words, as a fraction of the picture's width. */
const MARGIN = 0.012
/** Every time a device comes into the area of words that are there, or close to it, `every` so many seconds. */
export function clashesOf(film: Film, aspects: Aspects, formats: readonly FormatId[], every = 0.1): Clash[] {
  const devices = outliner(film, aspects)
  const found = new Map<string, Clash>()
  try {
    for (const format of formats) {
      const { width, height } = FORMATS[format]
      const ratio = width / height
      for (let time = 0; time < secondsOf(film); time += every) {
        const { shot, words } = wordsAt(film, time)
        if (!words) continue
        const { x, y, w, h } = wordsFor(words, ratio).at
        const area: Point[] = [
          [x - MARGIN, y / ratio - MARGIN],
          [x + w + MARGIN, y / ratio - MARGIN],
          [x + w + MARGIN, (y + h) / ratio + MARGIN],
          [x - MARGIN, (y + h) / ratio + MARGIN],
        ]
        for (const { device, outline } of devices.at(format, time, shot.hide)) {
          const deep = outline.length ? overlap(outline, area) : 0
          const key = `${format} ${shot.id} ${device}`
          const known = found.get(key)
          if (deep > 0.002)
            found.set(key, {
              format,
              shot: shot.id,
              device,
              at: known?.at ?? Math.round(time * 100) / 100,
              deep: Math.max(known?.deep ?? 0, Math.round(deep * 1000) / 1000),
            })
        }
      }
    }
    return [...found.values()]
  } finally {
    devices.clear()
  }
}
