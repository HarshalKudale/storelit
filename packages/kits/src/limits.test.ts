/**
 * What Apple and Google publish, written down once more by hand and apart from the kits, so that a slip in a kit's data
 * cannot make a store turn a picture away. Read on 2026-12-24.
 * https://developer.apple.com/help/app-store-connect/reference/app-information/screenshot-specifications/
 * https://support.google.com/googleplay/android-developer/answer/9866151
 */
import { describe, expect, it } from 'vitest'
import { type Artifact, kitById } from './index'

const pictures = (kit: string) => kitById(kit)!.artifacts.filter((a) => a.role === 'screenshot')
const size = ({ size: { width, height } }: Artifact) => `${width}x${height}`

describe('the App Store', () => {
  /** By the row of Apple's table, upright. Every size may also lie on its side. */
  const ROWS: Record<string, [number, number][]> = {
    'iPhone Duo': [
      [1398, 2034],
      [2007, 2853],
    ],
    'iPhone with Dynamic Island (large display)': [
      [1260, 2736],
      [1290, 2796],
      [1320, 2868],
    ],
    'iPhone with Dynamic Island (medium display)': [
      [1179, 2556],
      [1206, 2622],
    ],
    'iPad 13"': [
      [2064, 2752],
      [2048, 2732],
    ],
  }
  const rowOf = (a: Artifact) =>
    Object.keys(ROWS).find((row) => ROWS[row]!.some(([w, h]) => [`${w}x${h}`, `${h}x${w}`].includes(size(a))))
  it('gets only sizes from its table, in RGB without transparency', () => {
    for (const a of pictures('app-store')) {
      expect(rowOf(a), `${a.id} ${size(a)}`).toBeDefined()
      expect(a.alpha, a.id).toBe(false)
      expect(a.file, a.id).toMatch(/\.png$/)
    }
  })
  it('gets no more than ten pictures for each device size, both displays of iPhone Duo together', () => {
    const most: Record<string, number> = {}
    for (const a of pictures('app-store')) most[rowOf(a)!] = (most[rowOf(a)!] ?? 0) + a.count.max!
    expect(Object.keys(most).sort()).toEqual(Object.keys(ROWS).sort())
    for (const [row, n] of Object.entries(most)) expect(n, row).toBeLessThanOrEqual(10)
  })
  it('gets pictures of the outer and of the inner display of iPhone Duo', () => {
    const of = (screen: string) => pictures('app-store').filter((a) => a.screen === screen)
    expect(of('cover').map(size)).toEqual(['1398x2034'])
    expect(of('inner').map(size)).toEqual(['2853x2007'])
  })
})

describe('Google Play', () => {
  const sides = (a: Artifact) => [Math.min(a.size.width, a.size.height), Math.max(a.size.width, a.size.height)] as const
  const LIMITS = {
    phone: { least: 320, most: 3840, count: [2, 8] },
    tablet: { least: 1080, most: 7680, count: [4, 8] },
    foldable: { least: 960, most: 3840, count: [3, 8] },
  }
  const section = (a: Artifact): keyof typeof LIMITS =>
    a.set === 'foldable' ? 'foldable' : a.screen === 'tablet' ? 'tablet' : 'phone'
  it('gets sides within its limits, at most 8 MB, and no transparency', () => {
    for (const a of pictures('play-store')) {
      const [short, long] = sides(a)
      const { least, most } = LIMITS[section(a)]
      expect(short, a.id).toBeGreaterThanOrEqual(least)
      expect(long, a.id).toBeLessThanOrEqual(most)
      if (section(a) !== 'foldable') expect(long / short, a.id).toBeLessThanOrEqual(2.3)
      expect(a.maxBytes, a.id).toBeLessThanOrEqual(8 * 1024 * 1024)
      expect(a.alpha, a.id).toBe(false)
    }
  })
  it('gets as many pictures as each section takes', () => {
    const [phone] = pictures('play-store').filter((a) => section(a) === 'phone')
    expect([phone!.count.min, phone!.count.max]).toEqual(LIMITS.phone.count)
    for (const a of pictures('play-store').filter((a) => section(a) === 'tablet'))
      expect([a.count.min, a.count.max]).toEqual(LIMITS.tablet.count)
    const folding = pictures('play-store').filter((a) => section(a) === 'foldable')
    const all = (of: 'min' | 'max') => folding.reduce((n, a) => n + a.count[of]!, 0)
    expect([all('min'), all('max')]).toEqual(LIMITS.foldable.count)
  })
  it('gets the three shapes that it wants of a foldable: 1:1, 4:3 on its side and 10:16 upright', () => {
    const ratios = pictures('play-store')
      .filter((a) => section(a) === 'foldable')
      .map((a) => a.size.width / a.size.height)
    expect(ratios).toEqual([1, 4 / 3, 10 / 16])
  })
})
