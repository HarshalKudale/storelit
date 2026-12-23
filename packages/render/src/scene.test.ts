import type { Layer } from '@assetkit/templates'
import { describe, expect, it } from 'vitest'
import { boxOf } from './scene'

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
