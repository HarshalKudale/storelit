/** Device frames can be switched off. The screenshot then has to stay exactly where it is on the device. */
import { DEVICE_IDS, stripOf } from '@storelit/schema'
import * as THREE from 'three'
import { expect, it } from 'vitest'
import { modelsFromDisk } from '../../../scripts/models/read'
import { cornerOf, faceOf } from './devices'
import { buildSolid } from './solid'
import { wholeOn } from './whole'

await modelsFromDisk()
const nothing = new THREE.Texture()

it.each(DEVICE_IDS)('without its frame, what %s shows stays where it is', (kind) => {
  for (const [width, height] of [
    [2880, 1800],
    [1320, 2868],
    [2064, 2752],
    [1920, 1080],
    [1000, 1000],
  ] as const) {
    const { h: tall, bezel, bar, chin } = faceOf(kind, width / height)
    const w = 1000
    const place = (bare: boolean) => {
      const { screens, device } = buildSolid(
        {
          kind,
          w,
          h: w * tall,
          pose: { yaw: 0, pitch: 0, spin: 0 },
          radius: cornerOf(kind, w, w * tall) ?? 20,
          bezel: bezel * w,
          bar: bar * w,
          chin: chin * w,
          body: '#888888',
          dots: '#b9b7c2',
          image: { width, height } as ImageBitmap,
          bare,
        },
        nothing,
        () => new THREE.MeshBasicMaterial(),
      )
      device.updateMatrixWorld(true)
      return new THREE.Box3().setFromObject(screens[0]!.plate)
    }
    const [on, off] = [place(false), place(true)]
    // Where the picture is painted on the whole screen, measured from its upper left corner.
    const size = on.getSize(new THREE.Vector3())
    const at = wholeOn(width, height, { x: 0, y: 0, w: size.x, h: size.y }, stripOf(kind))
    const [left, right, top, low] = [at.x, at.x + at.w, at.y, at.y + at.h]
    // A shape that differs by less than a fiftieth is stretched to fill, with a frame and without.
    const slack = 0.02 * Math.max(size.x, size.y)
    const near = Math.min(at.w / size.x, at.h / size.y) < 0.98 ? 0.01 : slack
    expect(Math.abs(off.min.x - (on.min.x + left))).toBeLessThan(near)
    expect(Math.abs(off.max.x - (on.min.x + right))).toBeLessThan(near)
    expect(Math.abs(off.max.y - (on.max.y - top))).toBeLessThan(near)
    expect(Math.abs(off.min.y - (on.max.y - low))).toBeLessThan(near)
    expect(off.max.z).toBeCloseTo(on.max.z)
  }
})
