/** Studio scenes came later and share their engine with films and mockups, which have to stay exactly as they were. */
import { createHash } from 'node:crypto'
import { films, secondsOf } from '@storelit/films'
import { DEVICES, type DeviceId, shapeOf } from '@storelit/schema'
import * as THREE from 'three'
import { expect, it, vi } from 'vitest'
import { modelsFromDisk } from '../../../scripts/models/read'
import { TRACED } from './lamps'
import { LOOKS } from './looks'
import { createSets } from './sets'
import { buildSolid } from './solid'

// Node has no canvas. The sets paint only slopes of colour on one, which count nothing here.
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

/** Every shape, place, material and lamp in a scene. Rounded, since computers differ in the last digits. */
function told(scene: THREE.Object3D, more: unknown) {
  const hash = createHash('sha256')
  const say = (v: unknown) => hash.update(JSON.stringify(v))
  const list = (a: ArrayLike<number>) => say(Array.from(a, (n) => Math.round(n * 1e4) + 0))
  scene.updateMatrixWorld(true)
  scene.traverse((o) => {
    say([o.type, o.visible])
    list(o.matrixWorld.elements)
    if (o instanceof THREE.Light) {
      say(o.color.getHexString())
      list([o.intensity])
    }
    if (!(o instanceof THREE.Mesh)) return
    list(o.geometry.attributes.position.array)
    if (o instanceof THREE.InstancedMesh) list(o.instanceMatrix.array)
    for (const m of [o.material].flat()) {
      say([m.type, m.name, m.color?.getHexString(), m.transparent])
      list([m.roughness ?? 0, m.metalness ?? 0, m.opacity, m.envMapIntensity ?? 0, m.clearcoat ?? 0])
    }
  })
  say(more)
  return hash.digest('hex').slice(0, 16)
}
const seen: Record<string, string> = {}
const nothing = new THREE.Texture()

it('films stand, move and are lit as they were', () => {
  const sets = createSets(() => nothing, 1)
  for (const film of films) {
    const aspects = Object.fromEntries(film.devices.map((d) => [d.id, d.slot.startsWith('desktop') ? 1.6 : 0.46]))
    seen[film.id] = [0, 0.5, 1]
      .map((part) => {
        const { set, camera, distance } = sets.pose(film, aspects, part * (secondsOf(film) - 0.04), 16 / 9, {})
        const round = (n: number) => Math.round(n * 1e4) / 1e4
        return told(set.scene, [camera.matrixWorld.elements.map(round), round(camera.fov), round(distance)])
      })
      .join(' ')
  }
  sets.clear()
  expect(seen).toMatchSnapshot()
})
it('mockups have the devices they had', () => {
  const devices = Object.fromEntries(
    (Object.keys(DEVICES) as DeviceId[]).map((kind) => {
      const [w, h] = shapeOf(kind) === 'desktop' ? [320, 200] : [100, 210]
      const solid = { kind, w, h, pose: { yaw: 24, pitch: 10, spin: 4 }, radius: 8, bezel: 4, bar: 0, chin: 6 }
      const { device } = buildSolid(
        { ...solid, body: '#26282c', dots: '#b9b7c2' },
        nothing,
        () => new THREE.MeshBasicMaterial({ color: '#336699' }),
      )
      return [kind, told(device, 0)]
    }),
  )
  expect(devices).toMatchSnapshot()
})
it('the looks of films have the lamps they had', () => {
  const { soft, dark, glow } = LOOKS
  expect({ quick: { soft, dark, glow }, traced: [TRACED.soft, TRACED.dark, TRACED.glow] }).toMatchSnapshot()
})
