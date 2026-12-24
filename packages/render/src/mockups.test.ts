/** Simple mockups of foldables, whatever phone, angle and capture: whole in the picture, and every screen to be seen. */
import { emptyDocument, plan, withDevices } from '@storelit/core'
import { kitById } from '@storelit/kits'
import {
  type Asset,
  anglesOf,
  DEVICE_IDS,
  DEVICES,
  type DeviceId,
  parseProduct,
  SCHEMA_VERSION,
  shapeOf,
} from '@storelit/schema'
import { type Template, templatesFor } from '@storelit/templates'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { modelsFromDisk } from '../../../scripts/models/read'
import { cornerOf, faceOf } from './devices'
import { around, type Point } from './geometry'
import { boxOf } from './scene'
import { buildSolid, turnedTo } from './solid'

await modelsFromDisk()

const kit = kitById('mockups')!
const made = templatesFor('mockups').filter((t) => t.otherScreen)
const own = (t: Template) => (t.id.endsWith('-open') ? 'inner' : 'cover')
const screen = (id: DeviceId) => (DEVICES[id] as unknown as { screen: [number, number] }).screen
const BIG = { cover: screen('android-fold'), inner: screen('android-fold-open') }
function productFor(shape: 'cover' | 'inner', turned: boolean) {
  const [w, h] = BIG[shape]
  const [width, height] = turned ? [h, w] : [w, h]
  const capture = (n: number): Asset => ({
    id: `a${n}`,
    kind: 'screenshot',
    orientation: width > height ? 'landscape' : 'portrait',
    hash: String(n).padStart(64, '0'),
    file: `${String(n).padStart(64, '0')}.png`,
    name: `${n}.png`,
    mime: 'image/png',
    width,
    height,
  })
  return parseProduct({
    id: 'p',
    schemaVersion: SCHEMA_VERSION,
    revision: 0,
    name: 'N',
    tagline: 'T',
    types: ['android'],
    brand: { primary: '#112233', accent: '#445566' },
    assets: [1, 2, 3].map(capture),
    documents: {},
    cinematics: {},
  })
}

const inside = (outline: readonly Point[], [x, y]: Point) => {
  let sign = 0
  return outline.every(([ax, ay], i) => {
    const [bx, by] = outline[(i + 1) % outline.length]!
    const side = Math.sign((bx - ax) * (y - ay) - (by - ay) * (x - ax))
    if (side && sign && side !== sign) return false
    sign ||= side
    return true
  })
}
/** What is wrong with a picture: devices cut off, and screens behind another device. */
function wrongWith(template: Template, device: DeviceId, fold: number, turned: boolean) {
  const product = productFor(own(template), turned)
  const doc = withDevices(product, kit, template, emptyDocument(template.id), undefined, { device, fold })
  return plan(product, kit, template, doc).artifacts.flatMap(({ artifact, scenes }) =>
    scenes.flatMap(({ job, frames }) => {
      if (frames.some((f) => f.missing)) throw new Error(`${template.id} has no captures`)
      const { width: W, height: H } = job.frame
      const image = product.assets[0]!
      const aspect = image.width / image.height
      const drawn = job.scene.layers.flatMap((layer) => {
        if (layer.type !== 'screen') return []
        const kind = layer.device!
        const { x, y, w, h } = boxOf(layer, image as unknown as ImageBitmap, { x: 0, y: 0, w: W, h: H })
        const face = faceOf(kind, aspect)
        const solid = {
          kind,
          w,
          h,
          pose: layer.pose!,
          fold: layer.fold,
          radius: cornerOf(kind, w, h)!,
          bezel: face.bezel * w,
          bar: face.bar * w,
          chin: face.chin * w,
          body: '#888888',
          dots: '#888888',
        }
        const picture = new THREE.MeshBasicMaterial()
        const { device: thing, back } = buildSolid(solid, new THREE.Texture(), () => picture)
        const eye = turnedTo(solid, thing, back)
        thing.updateMatrixWorld(true)
        const parts: Point[][] = []
        const screen: Point[] = []
        thing.traverse((o) => {
          if (!(o instanceof THREE.Mesh)) return
          const at = o.geometry.getAttribute('position')
          const points = Array.from({ length: at.count }, (_, i): Point => {
            const p = new THREE.Vector3().fromBufferAttribute(at, i).applyMatrix4(o.matrixWorld)
            const k = eye / (eye - p.z)
            return [(x + w / 2 + p.x * k) / W, (y + h / 2 - p.y * k) / H]
          })
          if (o.userData.solid) parts.push(around(points))
          if (o.material === picture) screen.push(...points)
        })
        return [{ id: layer.id, parts, screen: around(screen) }]
      })
      const where = `${artifact.id} ${device} ${fold}°${turned ? ' turned' : ''}`
      return drawn.flatMap(({ id, parts, screen }, i) => {
        const all = parts.flat()
        const past = Math.max(...all.flatMap(([x, y]) => [-x, x - 1, -y, y - 1]))
        const [xs, ys] = [screen.map((p) => p[0]), screen.map((p) => p[1])]
        const grid = Array.from({ length: 900 }, (_, n): Point => {
          const [u, v] = [((n % 30) + 0.5) / 30, (Math.floor(n / 30) + 0.5) / 30]
          return [mix(Math.min(...xs), Math.max(...xs), u), mix(Math.min(...ys), Math.max(...ys), v)]
        }).filter((p) => inside(screen, p))
        const above = drawn.slice(i + 1).flatMap((d) => d.parts)
        const hidden = grid.filter((p) => above.some((outline) => inside(outline, p))).length / grid.length
        return [
          ...(past > 0 ? [`${where}: ${id} is ${Math.round(past * 100)} % outside`] : []),
          ...(hidden > 0.2 ? [`${where}: ${Math.round(hidden * 100)} % of the screen of ${id} is hidden`] : []),
        ]
      })
    }),
  )
}
const mix = (a: number, b: number, t: number) => a + (b - a) * t

describe.each(made.map((t) => [t.id, t] as const))('mockup %s', (_, template) => {
  const fits = DEVICE_IDS.filter((id) => shapeOf(id) === own(template))
  it.each(fits)('is whole, with every screen to be seen, on %s', (device) => {
    const [least, most] = anglesOf(device)!
    const angles = [0, 0.25, 0.5, 0.75, 1].map((part) => Math.round(mix(least, most, part)))
    expect(angles.flatMap((fold) => [false, true].flatMap((t) => wrongWith(template, device, fold, t)))).toEqual([])
  })
})
it('finds a phone that runs off the picture, and one that covers another', () => {
  const row = made.find((t) => t.id === 'fold-row')!
  const moved = JSON.parse(JSON.stringify(row)) as Template
  const [scene] = moved.artifacts.wide!
  const [right, middle, left] = scene!.layers.filter((l) => l.type === 'screen')
  left!.x = -0.1
  right!.x = middle!.x
  const wrong = wrongWith(moved, 'android-fold', 0, false)
  expect(wrong.some((w) => w.includes('left is'))).toBe(true)
  expect(wrong.some((w) => w.includes('of the screen of right is hidden'))).toBe(true)
})
