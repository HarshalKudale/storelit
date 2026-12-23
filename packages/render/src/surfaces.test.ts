import type { SurfaceId } from '@storelit/films'
import { expect, it, vi } from 'vitest'
import { surfaceOf } from './surfaces'

const bytes = (t: { image: unknown }) => (t.image as { data: Uint8Array; width: number }).data
const kinds: Exclude<SurfaceId, 'matte' | 'gloss'>[] = ['metal', 'plaster']

it.each(kinds)('%s is the same every time, with nothing taken from chance', { timeout: 30_000 }, async (kind) => {
  const first = surfaceOf(kind)
  vi.resetModules()
  const again = (await import('./surfaces')).surfaceOf(kind)
  expect(again).not.toBe(first)
  for (const key of ['map', 'roughnessMap'] as const)
    expect(Buffer.compare(Buffer.from(bytes(again[key])), Buffer.from(bytes(first[key])))).toBe(0)
})
it.each(kinds)('%s shows no seam where it repeats', { timeout: 30_000 }, (kind) => {
  const { map } = surfaceOf(kind)
  const data = bytes(map)
  const n = (map.image as { width: number }).width
  /** Mean step from one column, or row, to the next. */
  const step = (a: number, b: number, across: boolean) => {
    let sum = 0
    for (let i = 0; i < n; i++) {
      const [p, q] = across ? [i * n + a, i * n + b] : [a * n + i, b * n + i]
      sum += Math.abs(data[p * 4]! - data[q * 4]!)
    }
    return sum / n
  }
  for (const across of [true, false]) {
    const usual = [100, 700, 1300, 1900].map((k) => step(k, k + 1, across))
    expect(step(n - 1, 0, across)).toBeLessThan(Math.max(...usual) * 2 + 1)
  }
})
