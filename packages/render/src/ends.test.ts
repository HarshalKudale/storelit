/** Films for foldables end with every phone whole in the picture, in every format, however far it is open and turned. */

import { FORMAT_IDS, FORMATS, films, scenes, secondsOf, startsOf, stories } from '@storelit/films'
import { foldingOf, screenOf } from '@storelit/schema'
import * as THREE from 'three'
import { describe, expect, it, vi } from 'vitest'
import { modelsFromDisk } from '../../../scripts/models/read'
import { outliner } from './clash'
import { hingeCasts } from './hinges.casts'
import { createSets } from './sets'

vi.stubGlobal(
  'OffscreenCanvas',
  class {
    constructor(
      public width: number,
      public height: number,
    ) {}
    getContext = () => ({ createLinearGradient: () => ({ addColorStop() {} }), fillRect() {}, drawImage() {} })
  },
)
await modelsFromDisk()

/** So much room is left at the edge, as a part of the picture's shorter side. */
const ROOM = 0.02
const mine = films.filter((f) => f.devices.every((d) => foldingOf(d.device)))
it('is about all of them', () => expect(mine.map((f) => f.id)).toHaveLength(11))
describe.each(mine.map((f) => [f.id, f] as const))('%s', (_, film) => {
  it('ends whole, however far each of its phones is open and turned', () => {
    const cut = hingeCasts(film).flatMap(({ name, film: cast, aspects }) => {
      const { at, clear } = outliner(cast, aspects)
      const out = FORMAT_IDS.flatMap((format) => {
        const high = FORMATS[format].height / FORMATS[format].width
        const shown = at(format, secondsOf(film) - 0.04, film.shots.at(-1)!.hide ?? [])
        expect(shown.length).toBeGreaterThan(0)
        return shown.flatMap(({ device: id, outline }) => {
          const [xs, ys] = [outline.map((p) => p[0]), outline.map((p) => p[1])]
          const room = Math.min(...xs, 1 - Math.max(...xs), ...ys, high - Math.max(...ys)) / Math.min(1, high)
          return room < ROOM ? [`${format}, ${name}: ${id} ${room.toFixed(3)}`] : []
        })
      })
      clear()
      return out
    })
    expect(cut).toEqual([])
  }, 60_000)
})

/**
 * Beside the words, a phone may run out of the picture below, but not over its side. As it comes, shut or flat and with
 * upright captures of the outer screen and wide ones of the inner, it is whole. Partly open or turned it takes more room:
 * then a narrow strip may be missing, as a camera far enough back for that would show the usual phone small.
 */
const STRIP = 0.05
describe.each(stories.filter((f) => f.otherScreen).map((f) => [f.id, f] as const))('%s', (_, film) => {
  it('keeps its phone off the sides', () => {
    const starts = startsOf(film)
    const cut = hingeCasts(film).flatMap(({ name, film: cast, aspects }) => {
      const { device, fold } = cast.devices[0]!
      const isUsual = aspects[film.devices[0]!.id] === screenOf(device) && [0, 180].includes(fold!)
      const { at, clear } = outliner(cast, aspects)
      const out = FORMAT_IDS.flatMap((format) =>
        film.shots.flatMap((shot, i) => {
          if (shot.id === 'open' || shot.id === 'end') return []
          return [0.6, 0.98].flatMap((part) =>
            at(format, starts[i]! + shot.seconds * part, shot.hide ?? []).flatMap(({ outline }) => {
              const xs = outline.map((p) => p[0])
              const room = Math.min(...xs, 1 - Math.max(...xs))
              return room < (isUsual ? 0.005 : -STRIP)
                ? [`${format}, ${name}, ${shot.id} at ${part}: ${room.toFixed(3)}`]
                : []
            }),
          )
        }),
      )
      clear()
      return out
    })
    expect(cut).toEqual([])
  })
})

/** A phone that opens is twice as wide, and its other half must not hang in the air beside the block. */
const ON = [...films, ...scenes].flatMap((film) => {
  const under = film.devices.flatMap((d) => {
    const prop = film.props.find((p) => {
      const [dx, dz] = [d.place.x - p.at[0], d.place.z - p.at[2]]
      return Math.abs(p.at[1] + p.size[1] - d.place.y) < 0.001 && Math.hypot(dx, dz) < p.size[0] / 2
    })
    return foldingOf(d.device) && prop ? [{ device: d, prop }] : []
  })
  return under.length ? [[film.id, film, under] as const] : []
})
describe.each(ON)('%s', (_, film, under) => {
  it('has room below for all of each phone', () => {
    const sets = createSets(() => new THREE.Texture(), 1)
    const off = hingeCasts(film).flatMap(({ name, film: cast, aspects }) => {
      const { set } = sets.pose(cast, aspects, secondsOf(film) - 0.04, 1, {})
      return under.flatMap(({ device: own, prop }) => {
        const { group, hull } = set.devices.find((d) => d.spec.id === own.id)!
        group.updateMatrixWorld()
        const points = hull.map((h) => h.clone().applyMatrix4(group.matrixWorld))
        const low = Math.min(...points.map((p) => p.y))
        const out = Math.max(
          ...points
            .filter((q) => q.y < low + 0.02)
            .map((p) => {
              const local = p
                .sub(new THREE.Vector3(...prop.at))
                .applyAxisAngle(new THREE.Vector3(0, 1, 0), (-(prop.yaw ?? 0) * Math.PI) / 180)
              return prop.shape === 'cylinder'
                ? Math.hypot(local.x, local.z) - prop.size[0] / 2
                : Math.max(Math.abs(local.x) - prop.size[0] / 2, Math.abs(local.z) - prop.size[2] / 2)
            }),
        )
        return out > 0.02 ? [`${name}: ${own.id} ${out.toFixed(2)} beside ${prop.id}`] : []
      })
    })
    sets.clear()
    expect(off).toEqual([])
  })
})
it('looks at what stands on something', () =>
  expect(ON.map(([id]) => id)).toEqual(expect.arrayContaining(['fold-podium', 'fold-terraces', 'fold-clay'])))
