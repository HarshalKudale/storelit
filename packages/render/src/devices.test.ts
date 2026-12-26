import { DEVICE_IDS, DEVICES, screenOf, shapeOf, stripOf } from '@storelit/schema'
import { describe, expect, it } from 'vitest'
import { faceOf, frontOf } from './devices'
import { MODEL_IDS, shapeOfModel } from './models'
import { boxOf } from './scene'
import { SHAPES } from './shapes'
import { wholeOn } from './whole'

const real = DEVICE_IDS.filter((id) => id !== 'window')
/** Captures of every kind, wrong ones among them. */
const CAPTURES = [
  [1000, 1000],
  [1080, 1920],
  [1080, 2400],
  [400, 3000],
  [2400, 1080],
  [1920, 1080],
  [3000, 400],
] as const

describe('a device keeps its shape', () => {
  it.each(real)('%s, whatever is on its screen', (id) => {
    const own = frontOf(id)
    const [long, short] = [Math.max(own.w, own.h), Math.min(own.w, own.h)]
    for (const [w, h] of CAPTURES) {
      const front = frontOf(id, w / h)
      expect(Math.max(front.w, front.h)).toBeCloseTo(long)
      expect(Math.min(front.w, front.h)).toBeCloseTo(short)
      expect(front.bezel).toBeCloseTo(own.bezel)
      expect(front.radius).toBeCloseTo(own.radius)
      // The screen inside the edges is the real one, upright or on its side. A model's edges differ by a millimetre
      // between top and side, which counts for nothing when it lies down.
      const inside = (front.w - front.bezel * 2) / (front.h - front.bezel * 2 - front.bar - front.chin)
      const { screen } = DEVICES[id] as { screen: readonly [number, number] }
      const ratio = screen[0] / screen[1]
      expect([ratio, 1 / ratio].some((r) => Math.abs(r / inside - 1) < 0.025)).toBe(true)
    }
  })
  it('and the models are made for those screens', () => {
    for (const id of real) {
      const { size, edge } = shapeOfModel(id)!
      const ratio = (size[0] - edge[0] * 2) / (size[1] - edge[1] - edge[2])
      expect(ratio / screenOf(id), id).toBeCloseTo(1, 2)
    }
  })
  it('and no model or measure is there that no device is drawn from', () => {
    const used = real.map((id) => shapeOfModel(id))
    for (const [name, shape] of Object.entries(SHAPES)) expect(used, name).toContain(shape)
    expect(MODEL_IDS.filter((name) => !(name in SHAPES))).toEqual([])
  })
  it('and phones and tablets have the same edge all round, as the makers’ sizes give it', () => {
    for (const id of real.filter((id) => shapeOf(id) !== 'desktop')) {
      const [side, above, below] = shapeOfModel(id)!.edge
      expect(above, id).toBe(below)
      expect(Math.abs(side - above), id).toBeLessThan(0.3)
    }
  })
  it('only a wide capture lays a phone or tablet on its side, and never a laptop', () => {
    for (const id of real) {
      const turned = (w: number, h: number) => screenOf(id, w / h) !== screenOf(id)
      expect(turned(1000, 1000)).toBe(false)
      // An open foldable is wide by itself, so there it is the other way round.
      const wide = shapeOf(id) === 'inner'
      expect(turned(1080, 2400)).toBe(wide)
      expect(turned(2400, 1080)).toBe(shapeOf(id) !== 'desktop' && !wide)
    }
  })
  it('in a store picture too, solid or flat', () => {
    const frame = { x: 0, y: 0, w: 1080, h: 1920 }
    const place = { id: 's', type: 'screen', slot: 'screen.1', x: 0.1, y: 0.2, w: 0.8, rotation: 0, round: 1 } as const
    const pose = { yaw: 20, pitch: 0, spin: 0 }
    for (const more of [{ frame: 'phone' }, { frame: 'phone', device: 'iphone-pro', pose }] as const) {
      const layer = { ...place, anchor: 'top', shadow: true, ...more } as Parameters<typeof boxOf>[0]
      const usual = boxOf(layer, undefined, frame)
      for (const [w, h] of [CAPTURES[0], CAPTURES[1], CAPTURES[3]]) {
        const box = boxOf(layer, { width: w, height: h }, frame)
        expect(box.w / box.h).toBeCloseTo(usual.w / usual.h)
      }
    }
  })
  it('a browser window still takes the shape of its page', () => {
    expect(1 / faceOf('window', 0.5).h).toBeCloseTo(0.5)
    expect(frontOf('window', 1.6).h).toBeGreaterThan(frontOf('window', 2.4).h)
  })
})

describe('a capture on a screen of another shape', () => {
  const on = { x: 10, y: 20, w: 460, h: 1000 }
  it('is shown whole, in its own shape, in the middle', () => {
    for (const [w, h] of CAPTURES) {
      const at = wholeOn(w, h, on)
      expect(at.w / at.h).toBeCloseTo(w / h, 1)
      expect(at.w).toBeLessThanOrEqual(on.w + 1e-9)
      expect(at.h).toBeLessThanOrEqual(on.h + 1e-9)
      expect(at.x + at.w / 2).toBeCloseTo(on.x + on.w / 2)
      expect(at.y + at.h / 2).toBeCloseTo(on.y + on.h / 2)
    }
  })
  it('fills the screen where only rounding differs', () => {
    expect(wholeOn(1206, 2622, { ...on, w: 1179, h: 2556 })).toEqual({ ...on, w: 1179, h: 2556 })
  })
  it('begins below the camera of a Mac, pixel for pixel, and only a capture of the whole screen lies beside it', () => {
    for (const id of ['macbook-pro', 'macbook-air'] as const) {
      const [width, height] = DEVICES[id].screen
      const all = { x: 0, y: 0, w: width, h: height }
      const { strip } = DEVICES[id]
      // What the Mac App Store asks for.
      const at = wholeOn(2880, 1800, all, stripOf(id))
      expect(at.w).toBeCloseTo(width)
      expect(at.y).toBeCloseTo(strip, 0)
      expect(at.y + at.h).toBeCloseTo(height)
      expect(wholeOn(width, height, all, stripOf(id))).toBe(all)
      // Anything else stands whole in the middle of what is below the strip.
      const wide = wholeOn(1920, 1080, all, stripOf(id))
      expect(wide.y - strip).toBeCloseTo(height - wide.y - wide.h)
      expect(wide.w / wide.h).toBeCloseTo(16 / 9)
    }
    expect(DEVICE_IDS.filter((id) => stripOf(id))).toEqual(['macbook-pro', 'macbook-air'])
  })
})
