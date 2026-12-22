import { describe, expect, it } from 'vitest'
import { develop } from './develop'

const linear = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
const grey = (values: number[]) => Float32Array.from(values.flatMap((v) => [v, v, v, 1]))
const reds = (d: Uint8ClampedArray) => [...d].filter((_, i) => i % 4 === 0)

describe('develop', () => {
  it('shows every colour of a screen exactly as captured', () => {
    const all = Array.from({ length: 256 }, (_, n) => n)
    // Half precision, as the card keeps it.
    const raw = grey(all.map((n) => Math.fround(linear(n / 255))))
    const own = new Uint8Array(256).fill(1)
    expect(reds(develop(new Float32Array(1024), raw, own))).toEqual(all)
  })
  it('keeps shape in bright light instead of cutting it off', () => {
    const light = grey([0.5, 0.8, 1, 2, 4])
    const [a, b, c, d, e] = reds(develop(light, light, new Uint8Array(5))) as [number, number, number, number, number]
    expect(a < b && b < c && c < d && d < e).toBe(true)
    expect(a).toBeGreaterThanOrEqual(187)
    expect(a).toBeLessThanOrEqual(189)
  })
  it('hides steps in dark slopes, the same way every time', () => {
    const n = 20_000
    const slope = grey(Array.from({ length: n }, () => linear(10.5 / 255)))
    const once = develop(slope, slope, new Uint8Array(n))
    const values = reds(once)
    expect(new Set(values)).toEqual(new Set([10, 11]))
    expect(values.reduce((s, v) => s + v, 0) / n).toBeCloseTo(10.5, 1)
    expect(develop(slope, slope, new Uint8Array(n))).toEqual(once)
  })
})
