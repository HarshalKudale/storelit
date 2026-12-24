import { editedLayer } from '@storelit/core'
import { kitById } from '@storelit/kits'
import { LayerEdit, NO_EDIT } from '@storelit/schema'
import { Layer } from '@storelit/templates'
import { describe, expect, it } from 'vitest'
import { type Box, fit, type Handle, middle, resized, swapScale, tilted, toCanvas, turn, zoomAt } from './view'

describe('view', () => {
  it('keeps the point under the pointer while zooming, also at the limits', () => {
    const v = { x: 40, y: -30, z: 0.8 }
    const at = { x: 311, y: 207 }
    for (const factor of [1.3, 0.5, 1000, 0.0001]) {
      const after = toCanvas(zoomAt(v, at, factor), at)
      expect(after.x).toBeCloseTo(toCanvas(v, at).x)
      expect(after.y).toBeCloseTo(toCanvas(v, at).y)
    }
  })
  it('fits a box in the middle', () => {
    const v = fit({ x: 100, y: 50, w: 200, h: 400 }, { w: 1000, h: 500 }, 50)
    expect(v.z).toBe(1)
    expect(toCanvas(v, { x: 500, y: 250 })).toEqual({ x: 200, y: 250 })
  })
})

// The frame is 180 wide on the canvas, as in the app.
const artifact = kitById('play-store')!.artifacts[0]!
const frame = { w: 180, h: (180 * artifact.size.height) / artifact.size.width }
const ratio = 2.1
function boxOf(l: Layer): Box {
  const w = l.w * frame.w
  const h = l.h === undefined ? w * ratio : l.h * frame.h
  const y = l.y * frame.h - (l.type === 'screen' && l.anchor === 'bottom' && l.h === undefined ? h : 0)
  return { x: l.x * frame.w, y, w, h }
}
const corner = (b: Box, [x, y]: Handle, rotation: number) => {
  const c = middle(b)
  const p = turn({ x: (x * b.w) / 2, y: (y * b.h) / 2 }, rotation)
  return { x: c.x + p.x, y: c.y + p.y }
}
const base = { id: 'a', x: 0.2, y: 0.4, w: 0.5, rotation: 12 }
const layers = {
  text: Layer.parse({ ...base, type: 'text', text: 'head.1', size: 0.1, h: 0.2 }),
  shape: Layer.parse({ ...base, type: 'shape', shape: 'rect', color: 'ink', h: 0.3 }),
  'screen from its top': Layer.parse({ ...base, type: 'screen', slot: 'screen.1', frame: 'phone' }),
  'screen from its foot': Layer.parse({ ...base, type: 'screen', slot: 'screen.1', frame: 'phone', anchor: 'bottom' }),
}
describe.each(Object.entries(layers))('resizing a %s', (_, layer) => {
  const first = LayerEdit.parse({ dx: 0.05, dy: -0.02, scale: 1.2, rotation: 9 })
  const start = editedLayer(layer, first, artifact)
  const handles: Handle[] =
    layer.type === 'screen'
      ? [
          [1, 1],
          [-1, -1],
        ]
      : [
          [1, 1],
          [-1, 1],
          [1, 0],
          [0, -1],
        ]
  it.each(handles)('by %i,%i follows the pointer and holds the far side', (...handle) => {
    const box = boxOf(start)
    const far: Handle = [-handle[0] as 0, -handle[1] as 0]
    const held = corner(box, handle, start.rotation)
    const fixed = corner(box, far, start.rotation)
    const to = { x: fixed.x + (held.x - fixed.x) * 1.4, y: fixed.y + (held.y - fixed.y) * 1.4 }
    const change = resized(start, { edit: first, box, rotation: start.rotation }, handle, to, frame)
    const after = editedLayer(layer, { ...first, ...change }, artifact)
    const got = [corner(boxOf(after), handle, after.rotation), corner(boxOf(after), far, after.rotation)]
    expect(got[0]!.x).toBeCloseTo(to.x)
    expect(got[0]!.y).toBeCloseTo(to.y)
    expect(got[1]!.x).toBeCloseTo(fixed.x)
    expect(got[1]!.y).toBeCloseTo(fixed.y)
  })
})
it('an untouched layer stays as the template has it', () =>
  expect(editedLayer(layers.text, NO_EDIT, artifact)).toEqual(layers.text))

it('resizing a turned device holds the far corner of what is seen, which is not its box', () => {
  const layer = layers['screen from its top']
  const first = LayerEdit.parse({ scale: 1.1 })
  const start = editedLayer(layer, first, artifact)
  const box = boxOf(start)
  // Seen wider than it is, and off its middle.
  const seenOf = (b: Box): Box => ({ x: b.x - b.w * 0.2, y: b.y + b.h * 0.1, w: b.w * 1.3, h: b.h * 0.7 })
  const fixed = corner({ ...seenOf(box) }, [-1, -1], 0)
  const held = corner(seenOf(box), [1, 1], 0)
  const to = { x: fixed.x + (held.x - fixed.x) * 1.5, y: fixed.y + (held.y - fixed.y) * 1.5 }
  const change = resized(start, { edit: first, box, seen: seenOf(box), rotation: 0 }, [1, 1], to, frame)
  const after = seenOf(boxOf(editedLayer(layer, { ...first, ...change }, artifact)))
  expect(corner(after, [1, 1], 0).x).toBeCloseTo(to.x)
  expect(corner(after, [-1, -1], 0).x).toBeCloseTo(fixed.x)
  expect(corner(after, [-1, -1], 0).y).toBeCloseTo(fixed.y)
})
it('turning follows the finger, settles at the front and stops before the back', () => {
  const from = { yaw: 10, pitch: 0, spin: 5 }
  expect(tilted(from, { x: 50, y: -25 }, false)).toEqual({ yaw: 30, pitch: 10, spin: 5 })
  expect(tilted(from, { x: -24, y: 0 }, false).yaw).toBe(0)
  expect(tilted(from, { x: 900, y: 900 }, false)).toEqual({ yaw: 75, pitch: -75, spin: 5 })
})

it('draws another device as large as the one it replaces, and back again', () => {
  const box = { w: 0.475, h: 1 }
  const there = swapScale(box, 'phone', 'laptop')
  // Fitted into the box, the laptop's area is now that of the phone.
  expect((box.w * there) ** 2 / 1.55 / (box.w * box.h)).toBeCloseTo(1, 1)
  expect(there * swapScale(box, 'laptop', 'phone')).toBeCloseTo(1)
  expect(swapScale(box, 'phone', 'android-round')).toBeCloseTo(1, 1)
})
