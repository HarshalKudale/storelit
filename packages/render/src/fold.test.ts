import { DEVICE_IDS, type DeviceId, foldingOf } from '@storelit/schema'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { modelsFromDisk } from '../../../scripts/models/read'
import { cornerOf, faceOf } from './devices'
import { BENDS, foldedAt, lyingAt, STRIPS, stripAt } from './fold'
import { shapeOfModel } from './models'
import { buildSolid, type Solid } from './solid'

await modelsFromDisk()
const PHONES = DEVICE_IDS.flatMap((id) => {
  const folding = foldingOf(id)
  return folding && !folding.isOpen ? [[folding.shut, folding.open] as const] : []
})
const ANGLES = [180, 170, 135, 120, 90, 60, 40]
const at = (m: THREE.Matrix4, x: number, z = 0) => new THREE.Vector3(x, 0, z).applyMatrix4(m)

describe.each(PHONES)('the hinge of %s', (shut, open) => {
  const flat = shapeOfModel(open)!
  it('lies flat when it is open', () => {
    const { pieces, strips, wide } = foldedAt(flat, 180, 0)
    for (const m of [pieces[0], pieces[1], ...strips]) {
      const p = at(m, 10)
      expect([p.x, p.z].map((v) => Math.abs(Math.round(v * 1e6) / 1e6))).toEqual([10, 0])
    }
    expect(wide).toBeCloseTo(1)
  })
  it('bends its screen without a gap or a step, and hardly changes how long it is', () => {
    const half = BENDS / STRIPS
    for (const angle of ANGLES)
      for (const [lying, front] of [
        [0, undefined],
        [1, undefined],
        [0, 'inner'],
      ] as const) {
        const { pieces, strips } = foldedAt(flat, angle, lying, front)
        const edges = [
          at(pieces[1], -BENDS),
          ...strips.flatMap((m, n) => [at(m, stripAt(n) - half), at(m, stripAt(n) + half)]),
          at(pieces[0], BENDS),
        ]
        let long = 0
        for (let i = 0; i < edges.length; i += 2)
          expect(edges[i]!.distanceTo(edges[i + 1]!), `${angle}`).toBeLessThan(1e-6)
        for (let i = 1; i < edges.length - 1; i += 2) long += edges[i]!.distanceTo(edges[i + 1]!)
        // A real one slips a little too. Nearly shut, 5 mm of the whole screen are lost in the fold.
        expect(Math.abs(long - BENDS * 2) / flat.size[0], `${angle}`).toBeLessThan(angle < 60 ? 0.035 : 0.025)
      }
  })
  /** Which way each half runs from left to right: the one with the cameras, and the one with the outer screen. */
  const halves = (...how: Parameters<typeof foldedAt>) =>
    foldedAt(...how).pieces.map((m) => new THREE.Vector3(1, 0, 0).transformDirection(m)) as [
      THREE.Vector3,
      THREE.Vector3,
    ]
  it('has the angle asked for between its halves, both alike to the viewer once it is well open', () => {
    for (const front of ['inner', undefined] as const)
      for (const angle of ANGLES) {
        const [right, left] = halves(flat, angle, 0, front)
        expect((right.angleTo(left.clone().negate()) * 180) / Math.PI).toBeCloseTo(angle, 4)
        if (!front && angle < 130) continue
        expect(right.x).toBeCloseTo(left.x, 6)
        // Towards the viewer, never away.
        expect(right.z).toBeGreaterThanOrEqual(-1e-9)
      }
  })
  it('keeps one half on the table when it lies on its back', () => {
    expect([0, 30, 90, -90].map(lyingAt)).toEqual([0, 0, 1, 1])
    for (const angle of ANGLES) {
      expect(halves(flat, angle, 1, 'inner')[1].x).toBeCloseTo(1, 6)
      // Shut, its outer screen looks up, so the half with the cameras is the one below, all the way.
      expect(halves(flat, angle, 1)[0].x).toBeCloseTo(1, 6)
    }
  })
  it('opens in one movement, without a jump, from its outer screen in front to its inner one', () => {
    for (const lying of [0, 1]) {
      let before = foldedAt(flat, 0, lying)
      // Shut, the outer screen is on the back of the half that swings, so that half is turned right round.
      expect(halves(flat, 0, lying)[1].x).toBeCloseTo(-1, 6)
      expect(halves(flat, 0, lying)[0].x).toBeCloseTo(1, 6)
      for (let angle = 1; angle <= 180; angle++) {
        const now = foldedAt(flat, angle, lying)
        for (const [i, m] of now.pieces.entries())
          for (const x of [-flat.size[0] / 2, 0, flat.size[0] / 2]) {
            const far = at(m, x).distanceTo(at(before.pieces[i]!, x))
            expect(far, `${angle}`).toBeLessThan(flat.size[0] * 0.03)
          }
        before = now
      }
      // As the pictures of a store have it, wherever such a phone is at rest: shut, and well open.
      for (const [angle, front] of [
        [0, 'cover'],
        [150, 'inner'],
        [180, 'inner'],
      ] as const) {
        if (lying && angle === 150) continue
        const [a, b] = [foldedAt(flat, angle, lying), foldedAt(flat, angle, lying, front)]
        for (const [i, m] of a.pieces.entries())
          for (const x of [-30, 30]) expect(at(m, x).distanceTo(at(b.pieces[i]!, x))).toBeLessThan(0.6)
      }
    }
  })

  const build = (kind: DeviceId, fold?: number, more: Partial<Solid> = {}) => {
    const { h, bezel, bar, chin } = faceOf(kind)
    const w = 1000
    const solid = buildSolid(
      {
        kind,
        w,
        h: w * h,
        pose: { yaw: 0, pitch: 0, spin: 0 },
        ...(fold === undefined ? {} : { fold }),
        radius: cornerOf(kind, w, w * h)!,
        bezel: bezel * w,
        bar: bar * w,
        chin: chin * w,
        body: '#888888',
        dots: '#888888',
        ...more,
      },
      new THREE.Texture(),
      () => new THREE.MeshBasicMaterial(),
    )
    return { ...solid, size: new THREE.Box3().setFromPoints(solid.hull).getSize(new THREE.Vector3()) }
  }
  it('shut, is as wide, high and thick as its maker says', () => {
    const { size } = build(shut)
    const [w, h, deep] = shapeOfModel(shut)!.size
    const k = w / 1000
    expect(Math.abs(size.x * k - w)).toBeLessThan(2.5)
    expect(Math.abs(size.y * k - h)).toBeLessThan(1.5)
    // The cameras stand out behind it.
    expect(size.z * k).toBeGreaterThan(deep - 0.6)
    expect(size.z * k).toBeLessThan(deep + 6)
  })
  it('shows its screen in the same place however far it is open, as wide as it then looks', () => {
    for (const [kind, angles] of [
      [shut, [0, 60, 120]],
      [open, [180, 120, 60]],
    ] as const)
      for (const fold of angles) {
        const { screens, device } = build(kind, fold)
        device.updateMatrixWorld(true)
        expect(screens.map((s) => s.side)).toEqual([kind === open ? 'inner' : 'cover'])
        const box = new THREE.Box3().setFromObject(screens[0]!.plate)
        expect(box.getCenter(new THREE.Vector3()).x).toBeCloseTo(0, 6)
        expect(box.max.z).toBeCloseTo(box.min.z, 6)
      }
  })
  it('gives every part of the screen its part of the capture, upright and turned', () => {
    for (const aspect of [undefined, shapeOfModel(open)!.size[1] / shapeOfModel(open)!.size[0]])
      for (const fold of [180, 120]) {
        const picture = new THREE.MeshBasicMaterial()
        const { h } = faceOf(open, aspect)
        const { device } = buildSolid(
          {
            kind: open,
            w: 1000,
            h: 1000 * h,
            pose: { yaw: 0, pitch: 0, spin: 0 },
            fold,
            radius: 20,
            bezel: 20,
            chin: 20,
            bar: 0,
            body: '#888888',
            dots: '#888888',
          },
          new THREE.Texture(),
          () => picture,
        )
        device.updateMatrixWorld(true)
        const parts: THREE.Mesh[] = []
        device.traverse((o) => o instanceof THREE.Mesh && o.material === picture && parts.push(o))
        expect(parts.length).toBe(fold === 180 ? 1 : 2 + STRIPS)
        const seen: { u: number; v: number; p: THREE.Vector3 }[] = parts.flatMap((o) => {
          const { position, uv } = o.geometry.attributes as Record<string, THREE.BufferAttribute>
          return Array.from({ length: position!.count }, (_, i) => ({
            u: uv!.getX(i),
            v: uv!.getY(i),
            p: new THREE.Vector3().fromBufferAttribute(position!, i).applyMatrix4(o.matrixWorld),
          }))
        })
        const span = (of: (s: (typeof seen)[number]) => number) => [
          Math.min(...seen.map(of)),
          Math.max(...seen.map(of)),
        ]
        for (const [least, most] of [span((s) => s.u), span((s) => s.v)]) {
          expect(least).toBeCloseTo(0, 5)
          expect(most).toBeCloseTo(1, 5)
        }
        // From left to right and from the top down, whatever the bend is.
        const sorted = [...seen].sort((a, b) => a.u - b.u)
        for (const [a, b] of [[sorted[0]!, sorted.at(-1)!]] as const) expect(a.p.x).toBeLessThan(b.p.x)
        const down = [...seen].sort((a, b) => a.v - b.v)
        expect(down[0]!.p.y).toBeGreaterThan(down.at(-1)!.p.y)
      }
  })
  it('bends on in a film without new shapes, so that traced light can follow it', () => {
    const { device, bend, hull } = build(open, 90, { bends: true })
    const shapes = () => {
      const all: THREE.BufferGeometry[] = []
      device.traverse((o) => o instanceof THREE.Mesh && all.push(o.geometry))
      return all
    }
    const before = [shapes(), hull.map((p) => p.clone())] as const
    bend!(180, 0)
    expect(shapes()).toEqual(before[0])
    expect(shapes().every((g, i) => g === before[0][i])).toBe(true)
    expect(hull).not.toEqual(before[1])
    bend!(90, 0)
    for (const [i, p] of hull.entries()) expect(p.distanceTo(before[1][i]!)).toBeLessThan(1e-6)
  })
})
