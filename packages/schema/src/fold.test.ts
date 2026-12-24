import { describe, expect, it } from 'vitest'
import {
  anglesOf,
  categoryOf,
  DEVICE_IDS,
  DEVICES,
  type DeviceId,
  familyOf,
  foldingCapture,
  foldingOf,
  foldOf,
  isSquareInner,
  isTurned,
  screenOf,
  shapeOf,
} from './index'

describe('folding phones', () => {
  it('are one phone with two screens, each a device of its own', () => {
    expect(
      DEVICE_IDS.filter(foldingOf).map((id) => [id, shapeOf(id), foldingOf(id)!.open, foldingOf(id)!.isOpen]),
    ).toEqual([
      ['iphone-duo', 'cover', 'iphone-duo-open', false],
      ['iphone-duo-open', 'inner', 'iphone-duo-open', true],
      ['android-fold', 'cover', 'android-fold-open', false],
      ['android-fold-open', 'inner', 'android-fold-open', true],
    ])
    expect(foldingOf('iphone-pro')).toBeUndefined()
  })
  it('are a category of their own, and what is alike in it is a family for each screen', () => {
    for (const id of DEVICE_IDS.filter(foldingOf))
      expect([familyOf(id), categoryOf(id)]).toEqual([shapeOf(id), 'foldable'])
    expect(['iphone', 'ipad', 'laptop', 'monitor'].map((id) => categoryOf(id as DeviceId))).toEqual([
      'phone',
      'tablet',
      'computer',
      'computer',
    ])
  })
  it('open only as far as the screen that is on allows', () => {
    expect([foldOf('iphone-duo'), foldOf('iphone-duo-open')]).toEqual([0, 180])
    expect([foldOf('android-fold', 180), foldOf('android-fold-open', 0), foldOf('android-fold-open', 95)]).toEqual([
      anglesOf('android-fold')![1],
      anglesOf('android-fold-open')![0],
      95,
    ])
    expect([foldOf('iphone', 90), anglesOf('ipad')]).toEqual([undefined, undefined])
  })
  it('are turned by an upright capture when open, as they are wide by themselves', () => {
    expect([
      isTurned('iphone-duo-open', 0.7),
      isTurned('iphone-duo-open', 1.4),
      isTurned('iphone-duo-open', 1),
    ]).toEqual([true, false, false])
    expect([isTurned('iphone-duo', 0.69), isTurned('iphone-duo', 1.45)]).toEqual([false, true])
    expect(screenOf('iphone-duo-open', 0.7)).toBeCloseTo(1878 / 2670)
  })
})

it('a capture of the exact size of a foldable’s screen is told from a tablet’s, either way up', () => {
  for (const id of DEVICE_IDS.filter(foldingOf)) {
    const [w, h] = (DEVICES[id] as { screen: readonly [number, number] }).screen
    expect([foldingCapture(w, h), foldingCapture(h, w)]).toEqual([shapeOf(id), shapeOf(id)])
  }
  // The sizes that the stores ask for.
  expect([foldingCapture(2007, 2853), foldingCapture(2688, 2016), foldingCapture(1260, 2016)]).toEqual([
    'inner',
    'inner',
    'cover',
  ])
  for (const [w, h] of [
    [2064, 2752],
    [2048, 2732],
    [1668, 2388],
    [1640, 2360],
    [1488, 2266],
    [1600, 2560],
    [1200, 1920],
    [1206, 2622],
    [1080, 2400],
  ] as const)
    expect([foldingCapture(w, h), isSquareInner(w, h)], `${w}x${h}`).toEqual([undefined, false])
  // Other makers' inner screens are nearly square.
  expect([isSquareInner(1840, 2208), isSquareInner(2076, 2152), isSquareInner(1080, 1080)]).toEqual([true, true, false])
})
