/** Simple mockups of foldables, whatever phone, angle and capture: whole in the picture, and every screen to be seen. */
import { emptyDocument, plan, type ScreenLayer } from '@storelit/core'
import { kitById } from '@storelit/kits'
import {
  type Asset,
  DEVICES,
  type DeviceId,
  deviceBy,
  NO_EDIT,
  parseProduct,
  SCHEMA_VERSION,
  SIDES,
  shapeOf,
} from '@storelit/schema'
import { type Template, templatesFor } from '@storelit/templates'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { modelsFromDisk } from '../../../scripts/models/read'
import { cornerOf, faceOf } from './devices'
import { around, type Point } from './geometry'
import { anglesOfAll, isHalfway, layoutOf } from './hinges.casts'
import { boxOf } from './scene'
import { buildSolid, turnedTo } from './solid'

await modelsFromDisk()

const kit = kitById('mockups')!
const made = templatesFor('mockups').filter((t) => t.otherScreen)
const own = (t: Template) => (t.id.endsWith('-open') ? 'inner' : 'cover')
const screen = (id: DeviceId) => (DEVICES[id] as unknown as { screen: [number, number] }).screen
const BIG = { cover: screen('android-fold'), inner: screen('android-fold-open') }
/** With captures of both screens, held upright or on its side. */
function productFor(turned: boolean) {
  const captures = SIDES.flatMap((side, s) =>
    [1, 2, 3].map((n): Asset => {
      const [w, h] = BIG[side]
      const [width, height] = turned ? [h, w] : [w, h]
      const hash = String(s * 3 + n).padStart(64, '0')
      const orientation = width > height ? 'landscape' : 'portrait'
      const name = `${side}${n}`
      return {
        id: name,
        kind: 'screenshot',
        orientation,
        hash,
        file: `${hash}.png`,
        name: `${name}.png`,
        mime: 'image/png',
        width,
        height,
      }
    }),
  )
  return parseProduct({
    id: 'p',
    schemaVersion: SCHEMA_VERSION,
    revision: 0,
    name: 'N',
    tagline: 'T',
    types: ['android'],
    brand: { primary: '#112233', accent: '#445566' },
    assets: captures,
    documents: {},
    cinematics: {},
  })
}
const phonesIn = (template: Template) =>
  Object.values(template.artifacts)[0]![0]!.layers.filter((l) => l.type === 'screen')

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
interface Drawn {
  /** Outlines of its solid parts, and of what is on the screen that is on, in parts of the picture. */
  parts: Point[][]
  screen: Point[]
}
const known = new Map<string, Drawn>()
/** Where a device is drawn. The same one comes up in many pictures here. */
function drawnAt(layer: ScreenLayer, image: Asset, made: DeviceId | undefined, W: number, H: number): Drawn {
  const key = JSON.stringify([layer, image.width, image.height, made, W, H])
  const before = known.get(key)
  if (before) return before
  const aspect = image.width / image.height
  const kind = layer.device!
  const { x, y, w, h } = boxOf(layer, image, { x: 0, y: 0, w: W, h: H }, made)
  const face = faceOf(kind, aspect)
  const solid = {
    kind,
    w,
    h,
    pose: layer.pose!,
    fold: layer.fold,
    swings: !!made,
    radius: cornerOf(kind, w, h)!,
    bezel: face.bezel * w,
    bar: face.bar * w,
    chin: face.chin * w,
    body: '#888888',
    dots: '#888888',
  }
  const picture = new THREE.MeshBasicMaterial()
  const { device: thing, back } = buildSolid(solid, new THREE.Texture(), (_, side) =>
    side && side !== shapeOf(kind) ? new THREE.MeshBasicMaterial() : picture,
  )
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
  const drawn = { parts, screen: around(screen) }
  known.set(key, drawn)
  return drawn
}
/** What is wrong with a picture: devices cut off, and screens behind another device. */
function wrongWith(template: Template, device: DeviceId, folds: readonly number[], turned: boolean) {
  const product = productFor(turned)
  const phones = phonesIn(template).map((l) => l.id)
  const edits = Object.entries(template.artifacts).flatMap(([artifact, scenes]) =>
    scenes.flatMap((scene) =>
      phones.map((id, i) => [`${artifact}/${scene.id}/${id}`, { ...NO_EDIT, device, fold: folds[i]! }] as const),
    ),
  )
  const doc = { ...emptyDocument(template.id), layers: { [template.id]: Object.fromEntries(edits) } }
  return plan(product, kit, template, doc).artifacts.flatMap(({ artifact, scenes }) =>
    scenes.flatMap(({ job, frames }) => {
      if (frames.some((f) => f.missing)) throw new Error(`${template.id} has no captures`)
      const { width: W, height: H } = job.frame
      const drawn = job.scene.layers.flatMap((layer) => {
        if (layer.type !== 'screen') return []
        const image = product.assets.find((a) => a.hash === job.screens[layer.id])!
        const at = drawnAt(layer, image, job.swings?.[layer.id], W, H)
        return [{ id: layer.id, ...at, away: isHalfway(layer.fold ?? 0) }]
      })
      const where = `${artifact.id} ${device} ${folds.map((f) => `${f}°`).join(', ')}${turned ? ' turned' : ''}`
      return drawn.flatMap(({ id, parts, screen, away }, i) => {
        const all = parts.flat()
        const past = Math.max(...all.flatMap(([x, y]) => [-x, x - 1, -y, y - 1]))
        const [xs, ys] = [screen.map((p) => p[0]), screen.map((p) => p[1])]
        const grid = Array.from({ length: 900 }, (_, n): Point => {
          const [u, v] = [((n % 30) + 0.5) / 30, (Math.floor(n / 30) + 0.5) / 30]
          return [mix(Math.min(...xs), Math.max(...xs), u), mix(Math.min(...ys), Math.max(...ys), v)]
        }).filter((p) => inside(screen, p))
        const isNear = (part: Point[]) =>
          [xs, ys].every((own, axis) => {
            const other = part.map((p) => p[axis]!)
            return Math.min(...other) < Math.max(...own) && Math.max(...other) > Math.min(...own)
          })
        const above = drawn.slice(i + 1).flatMap((d) => d.parts.filter(isNear))
        const hidden = grid.filter((p) => above.some((outline) => inside(outline, p))).length / grid.length
        return [
          ...(past > 0 ? [`${where}: ${id} is ${Math.round(past * 100)} % outside`] : []),
          ...(!away && hidden > 0.2
            ? [`${where}: ${Math.round(hidden * 100)} % of the screen of ${id} is hidden`]
            : []),
        ]
      })
    }),
  )
}
const mix = (a: number, b: number, t: number) => a + (b - a) * t

describe.each(made.map((t) => [t.id, t] as const))('mockup %s', (_, template) => {
  it.each(['android-fold', 'iphone-duo'] as const)(
    'is whole, with every screen to be seen, on %s',
    (maker) => {
      const wrong = anglesOfAll(layoutOf(template), phonesIn(template).length).flatMap((folds) =>
        [false, true].flatMap((t) => wrongWith(template, deviceBy(maker, own(template)), folds, t)),
      )
      expect(wrong).toEqual([])
    },
    60_000,
  )
})
it('finds a phone that runs off the picture, and one that covers another', () => {
  const row = made.find((t) => t.id === 'fold-row')!
  const moved = JSON.parse(JSON.stringify(row)) as Template
  const [scene] = moved.artifacts.wide!
  const [right, middle, left] = scene!.layers.filter((l) => l.type === 'screen')
  left!.x = -0.1
  right!.x = middle!.x
  const wrong = wrongWith(moved, 'android-fold', [0, 0, 0], false)
  expect(wrong.some((w) => w.includes('left is'))).toBe(true)
  expect(wrong.some((w) => w.includes('of the screen of right is hidden'))).toBe(true)
})
