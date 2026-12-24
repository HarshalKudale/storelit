/** Films for foldables end with every phone whole in the picture, in every format, however far it is open and turned. */

import { alikeIn3d } from '@storelit/core'
import { FORMAT_IDS, FORMATS, films, scenes, secondsOf, startsOf, stories } from '@storelit/films'
import { anglesOf, foldingOf, screenOf } from '@storelit/schema'
import * as THREE from 'three'
import { describe, expect, it, vi } from 'vitest'
import { modelsFromDisk } from '../../../scripts/models/read'
import { outliner } from './clash'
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
  const first = film.devices[0]!.device
  it.each(alikeIn3d(first))('ends whole with %s', (device) => {
    const [least, most] = anglesOf(device)!
    const cut: string[] = []
    for (const part of [0, 1 / 3, 2 / 3, 1])
      for (const turned of [false, true]) {
        const fold = Math.round(least + (most - least) * part)
        const aspect = turned ? 1 / screenOf(device) : screenOf(device)
        const cast = { ...film, devices: film.devices.map((d) => ({ ...d, device, fold })) }
        const { at, clear } = outliner(cast, Object.fromEntries(cast.devices.map((d) => [d.id, aspect])))
        for (const format of FORMAT_IDS) {
          const high = FORMATS[format].height / FORMATS[format].width
          const shown = at(format, secondsOf(film) - 0.04, film.shots.at(-1)!.hide ?? [])
          expect(shown.length).toBeGreaterThan(0)
          for (const { device: id, outline } of shown) {
            const [xs, ys] = [outline.map((p) => p[0]), outline.map((p) => p[1])]
            const room = Math.min(...xs, 1 - Math.max(...xs), ...ys, high - Math.max(...ys)) / Math.min(1, high)
            if (room < ROOM) cut.push(`${format}, ${fold}°${turned ? ', turned' : ''}: ${id} ${room.toFixed(3)}`)
          }
        }
        clear()
      }
    expect(cut).toEqual([])
  })
})

/**
 * Beside the words, a phone may run out of the picture below, but not over its side. As it comes, shut or flat and with
 * upright captures of the outer screen and wide ones of the inner, it is whole. Half open or turned it takes more room:
 * then a narrow strip may be missing, as a camera far enough back for that would show the usual phone small.
 */
const STRIP = 0.05
describe.each(stories.filter((f) => f.otherScreen).map((f) => [f.id, f] as const))('%s', (_, film) => {
  it.each(alikeIn3d(film.devices[0]!.device))('keeps %s off the sides', (device) => {
    const [least, most] = anglesOf(device)!
    const cut: string[] = []
    for (const [fold, turned] of [least, Math.round((least + most) / 2), most].flatMap((f) => [
      [f, false] as const,
      [f, true] as const,
    ])) {
      const aspect = turned ? 1 / screenOf(device) : screenOf(device)
      const aspects = Object.fromEntries(film.devices.map((d) => [d.id, aspect]))
      const { at, clear } = outliner({ ...film, devices: film.devices.map((d) => ({ ...d, device, fold })) }, aspects)
      const starts = startsOf(film)
      for (const format of FORMAT_IDS)
        for (const [i, shot] of film.shots.entries()) {
          if (shot.id === 'open' || shot.id === 'end') continue
          for (const part of [0.6, 0.98])
            for (const { outline } of at(format, starts[i]! + shot.seconds * part, shot.hide ?? [])) {
              const xs = outline.map((p) => p[0])
              const room = Math.min(...xs, 1 - Math.max(...xs))
              const usual = !turned && fold === (foldingOf(device)!.isOpen ? most : least)
              if (room < (usual ? 0.005 : -STRIP))
                cut.push(`${format}, ${fold}°${turned ? ', turned' : ''}, ${shot.id} at ${part}: ${room.toFixed(3)}`)
            }
        }
      clear()
    }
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
  it.each(alikeIn3d(film.devices[0]!.device))('has room below for all of %s', (device) => {
    const sets = createSets(() => new THREE.Texture(), 1)
    const [least, most] = anglesOf(device)!
    const off: string[] = []
    for (const part of [0, 1 / 3, 2 / 3, 1])
      for (const turned of [false, true]) {
        const fold = Math.round(least + (most - least) * part)
        const aspect = turned ? 1 / screenOf(device) : screenOf(device)
        const cast = { ...film, devices: film.devices.map((d) => ({ ...d, device, fold })) }
        const { set } = sets.pose(
          cast,
          Object.fromEntries(cast.devices.map((d) => [d.id, aspect])),
          secondsOf(film) - 0.04,
          1,
          {},
        )
        for (const { device: own, prop } of under) {
          const { group, hull } = set.devices.find((d) => d.spec.id === own.id)!
          group.updateMatrixWorld()
          const points = hull.map((h) => h.clone().applyMatrix4(group.matrixWorld))
          const low = Math.min(...points.map((p) => p.y))
          for (const p of points.filter((q) => q.y < low + 0.02)) {
            const local = p
              .sub(new THREE.Vector3(...prop.at))
              .applyAxisAngle(new THREE.Vector3(0, 1, 0), (-(prop.yaw ?? 0) * Math.PI) / 180)
            const out =
              prop.shape === 'cylinder'
                ? Math.hypot(local.x, local.z) - prop.size[0] / 2
                : Math.max(Math.abs(local.x) - prop.size[0] / 2, Math.abs(local.z) - prop.size[2] / 2)
            if (out > 0.02)
              off.push(`${own.id} at ${fold}°${turned ? ', turned' : ''}: ${out.toFixed(2)} beside ${prop.id}`)
          }
        }
      }
    sets.clear()
    expect([...new Set(off)]).toEqual([])
  })
})
it('looks at what stands on something', () =>
  expect(ON.map(([id]) => id)).toEqual(expect.arrayContaining(['fold-podium', 'fold-terraces', 'fold-clay'])))
