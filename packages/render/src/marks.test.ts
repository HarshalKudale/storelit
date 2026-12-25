import { atRest, type Film, floorAxes, type Moved, parseFilm, scenes } from '@storelit/films'
import { shapeOf } from '@storelit/schema'
import * as THREE from 'three'
import { describe, expect, it, vi } from 'vitest'
import { modelsFromDisk } from '../../../scripts/models/read'
import type { Point } from './geometry'
import { marksOf } from './marks'
import { createSets } from './sets'

await modelsFromDisk()
vi.mock('./surfaces', async (original) => {
  const paper = { map: null, roughnessMap: null, bumpScale: 1, metalness: 0, mean: 1, tile: 1, edge: 0.03 }
  return { ...(await original<object>()), surfaceOf: () => paper }
})
vi.stubGlobal(
  'OffscreenCanvas',
  class {
    getContext = () => ({ createLinearGradient: () => ({ addColorStop() {} }), fillRect() {}, drawImage() {} })
  },
)
const ASPECT = { phone: 0.46, tablet: 0.75, desktop: 1.6, cover: 0.67, inner: 1.31 }
const sets = createSets(() => new THREE.Texture(), 1)
const marked = (film: Film, ratio = 16 / 9) => {
  const aspects = Object.fromEntries(film.devices.map((d) => [d.id, ASPECT[shapeOf(d.device)]]))
  return marksOf(film, sets.pose(film, aspects, 0, ratio, {}), ratio, sets)
}
const withMove = (scene: Film, id: string, moved: Partial<Moved>) =>
  parseFilm({ ...scene, devices: scene.devices.map((d) => (d.id === id ? { ...d, moved } : d)) })
const byId = (id: string) => scenes.find((s) => s.id === id)!
const middle = (all: readonly Point[]) => [0, 1].map((k) => all.reduce((n, p) => n + p[k]!, 0) / all.length)

describe.each(scenes.map((s) => [s.id, s] as const))('where the devices of %s are taken hold of', (_, scene) => {
  it.each([16 / 9, 1, 0.8])('follows them, in a picture of %d', (ratio) => {
    const { devices, yaw } = marked(scene, ratio)
    expect(devices.map((d) => d.device).sort()).toEqual(scene.devices.map((d) => d.id).sort())
    expect(yaw).toBe(scene.shots[0]!.from.yaw)
    for (const mark of devices) {
      expect([mark.right, mark.near].map((n) => Math.abs(n))).toEqual([0, 0])
      expect(mark.outline.length).toBeGreaterThan(5)
      expect(mark.ring).toHaveLength(72)
      // The ring lies round its foot, is wider than the device stands, and its first point is nearest to the camera.
      const [x, y] = mark.foot
      const lowest = mark.ring.reduce((a, b) => (b[1] > a[1] ? b : a))
      expect(mark.ring[0]![1]).toBeGreaterThan(y)
      expect(mark.ring[18]![0]).toBeGreaterThan(x)
      expect(mark.ring[54]![0]).toBeLessThan(x)
      expect(lowest[1] - mark.ring[0]![1]).toBeLessThan(0.05)
      expect(mark.across[0]).toBeGreaterThan(0)
      expect(mark.along[1]).toBeGreaterThan(0)
      // Its upper end belongs to it.
      const [xs, ys] = [0, 1].map((k) => mark.outline.map((p) => p[k]!))
      expect(mark.top[0]).toBeGreaterThan(Math.min(...xs!) - 1e-3)
      expect(mark.top[0]).toBeLessThan(Math.max(...xs!) + 1e-3)
      expect(mark.top[1]).toBeGreaterThan(Math.min(...ys!) - 1e-3)
    }
  })
  it('moves with them as far in the picture as it says', () => {
    for (const { id } of scene.devices) {
      const find = (film: Film) => marked(film).devices.find((d) => d.device === id)!
      const home = find(scene)
      for (const [key, by] of [
        ['right', home.across],
        ['near', home.along],
      ] as const) {
        const there = find(withMove(scene, id, { [key]: -0.05 }))
        // Some stand at the very edge of a block already.
        if (Math.abs(there[key] + 0.05) > 1e-6) continue
        expect(there.foot[0] - home.foot[0]).toBeCloseTo(by[0] * -0.05, 2)
        expect(there.foot[1] - home.foot[1]).toBeCloseTo(by[1] * -0.05, 2)
        const [a, b] = [middle(home.outline), middle(there.outline)]
        expect(Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!)).toBeGreaterThan(0)
      }
    }
  })
})
describe('a mark', () => {
  it('says how it stands, and what it can be moved about in', () => {
    const scene = byId('leaf-shade')
    const [mark] = marked(withMove(scene, 'phone', { right: 0.5, near: 0.25, turn: 20, lean: 12 })).devices
    expect(mark).toMatchObject({ yaw: 34, pitch: 12, slot: 'phone.1' })
    expect(mark!.right).toBeCloseTo(0.5, 6)
    expect(mark!.near).toBeCloseTo(0.25, 6)
    // The area is the same wherever it stands in it, and holds it.
    const [home] = marked(withMove(scene, 'phone', { turn: 20, lean: 12 })).devices
    for (const [i, corner] of mark!.area.entries())
      for (const k of [0, 1]) expect(corner[k]).toBeCloseTo(home!.area[i]![k]!, 6)
    const xs = mark!.area.map((p) => p[0])
    expect(mark!.foot[0]).toBeGreaterThan(Math.min(...xs))
    expect(mark!.foot[0]).toBeLessThan(Math.max(...xs))
    expect(floorAxes(scene).right[0]).toBeGreaterThan(0.9)
  })
  it('comes with the nearest device first', () => {
    const { devices } = marked(byId('clay-trio'))
    const [near, far] = [devices[0]!, devices.at(-1)!]
    expect(near.foot[1]).toBeGreaterThan(far.foot[1])
  })
})
describe('a folding phone', () => {
  const opened = (scene: Film, fold: number) =>
    atRest(parseFilm({ ...scene, devices: scene.devices.map((d) => ({ ...d, fold })) }))
  it.each(['fold-night', 'fold-leaves', 'fold-stone', 'fold-clay'])('is opened by its free edge in %s', (id) => {
    for (const layout of [id, `${id}-open`])
      for (const { device, hinge, outline } of marked(opened(byId(layout), 60)).devices) {
        const [shut, flat] = hinge!.ends
        // Far enough apart for a hand, the shut one on the right as the phone faces the camera.
        expect(Math.hypot(flat[0] - shut[0], flat[1] - shut[1]), device).toBeGreaterThan(0.05)
        expect(shut[0], device).toBeGreaterThan(flat[0])
        expect(hinge!.fold).toBe(60)
        const [xs, ys] = [0, 1].map((k) => outline.map((p) => p[k]!))
        for (const [k, all] of [xs!, ys!].entries()) {
          expect(hinge!.free[k]).toBeGreaterThan(Math.min(...all) - 2e-3)
          expect(hinge!.free[k]).toBeLessThan(Math.max(...all) + 2e-3)
        }
      }
    const [now] = marked(opened(byId(id), 0)).devices
    expect(now!.hinge!.free).toEqual(now!.hinge!.ends[0])
  })
  it('is drawn as it is when let go, though its set stays while a hand holds it', () => {
    const film = byId('fold-leaves')
    const [{ id }] = film.devices as [Film['devices'][number]]
    const aspects = { [id]: ASPECT.cover }
    const at = (fold: number, held?: string) => {
      const { set, camera } = sets.pose(opened(film, fold), aspects, 0, 16 / 9, {}, held)
      set.scene.updateMatrixWorld(true)
      const [d] = set.devices
      const points = d!.hull.slice(0, 200).map((h) => h.clone().applyMatrix4(d!.group.matrixWorld))
      return { set, seen: points.flatMap((p) => p.project(camera).toArray()) }
    }
    for (const fold of [40, 88]) {
      const first = at(0, id)
      const held = at(fold, id)
      expect(held.set).toBe(first.set)
      const free = at(fold)
      expect(free.set).not.toBe(first.set)
      expect(free.seen).toHaveLength(held.seen.length)
      for (const [i, n] of free.seen.entries()) expect(held.seen[i]).toBeCloseTo(n, 6)
    }
  })
})
