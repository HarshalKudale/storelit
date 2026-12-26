import type { Layer } from '@storelit/templates'
import { describe, expect, it } from 'vitest'
import { boxOf, liftedFrom } from './scene'

type Screen = Extract<Layer, { type: 'screen' }>
const frame = { x: 0, y: 0, w: 1280, h: 800 }
const window = { id: 's', type: 'screen', slot: 'screen.1', frame: 'window', x: 0.4, y: 0.2, w: 0.5, rotation: 0 }
const layer = (more: Partial<Screen> = {}) => ({ round: 1, anchor: 'top', ...window, ...more }) as Screen
const popup = { width: 660, height: 1296 }
const page = { width: 2560, height: 1600 }

describe('the box of a capture', () => {
  it('is as wide as its place for a page', () => {
    const box = boxOf(layer(), page, frame)
    expect([box.x, box.y, box.w]).toEqual([512, 160, 640])
  })
  it('is as tall as a page would be for a popup, in the middle, uncut and in its own shape', () => {
    const box = boxOf(layer(), popup, frame)
    expect(box.y).toBe(160)
    expect(box.h).toBeCloseTo(400)
    expect(box.w / box.h).toBeCloseTo(660 / 1296, 1)
    expect(box.x + box.w / 2).toBeCloseTo(512 + 320)
    // It still grows with its layer, so it can be made larger by hand.
    expect(boxOf(layer({ w: 1 }), popup, frame).h).toBeCloseTo(800)
  })
  it('stands on the same line as a page where the place is measured from below', () => {
    const box = boxOf(layer({ y: 0.9, anchor: 'bottom' }), popup, frame)
    expect(box.y + box.h).toBeCloseTo(720)
  })
  it('leaves phones alone, which are upright anyway', () => {
    expect(boxOf(layer({ frame: 'phone' }), { width: 1080, height: 2400 }, frame).w).toBe(640)
  })
})

describe('a piece lifted off a capture', () => {
  const picture = { x: 0, y: 0, w: 1000, h: 2000 }
  const screen = { x: 100, y: 400, w: 800, h: 1760 }
  const piece = (more: object = {}) =>
    ({ id: 'p', type: 'art', art: 'piece.1', on: 'screen', x: 0, y: 0, w: 1.2, ...more }) as Extract<
      Layer,
      { type: 'art' }
    >
  const lift = (at: number[], more: object = {}) => liftedFrom(screen, at, piece(more), picture, 0.3)
  it('is larger, around its own place', () => {
    const box = lift([0.1, 0.4, 0.5, 0.07])!
    expect(box.w).toBeCloseTo(480)
    expect(box.x + box.w / 2).toBeCloseTo(100 + 0.35 * 800)
    expect(box.y + box.h / 2).toBeCloseTo(400 + 0.435 * 1760)
  })
  it('is all but whole inside the picture where its place is not', () => {
    const box = lift([0.02, 0.9, 0.96, 0.1])!
    expect(box.x).toBeGreaterThan(0)
    expect(box.x + box.w).toBeLessThan(1000)
    // So low that nothing of the capture is seen under it: only its own margin is outside.
    expect(box.y + box.h).toBeGreaterThan(2000)
    expect(box.y + box.h).toBeLessThan(2020)
  })
  it('is left out when it is small and its place is far outside', () => {
    expect(lift([0.1, 0.97, 0.2, 0.05])).toBeUndefined()
  })
})
