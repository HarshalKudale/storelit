import { PICTURES, scenes } from '@storelit/films'
import { describe, expect, it, vi } from 'vitest'
import { modelsFromDisk } from '../../../scripts/models/read'
import { filmDrawer } from './film'

vi.mock('./surfaces', async (original) => {
  const paper = { map: null, roughnessMap: null, bumpScale: 1, metalness: 0, mean: 1, tile: 1, edge: 0.03 }
  return { ...(await original<object>()), surfaceOf: () => paper }
})
// Node has no canvas. What is painted on one counts nothing here: only where things stand does.
vi.stubGlobal(
  'OffscreenCanvas',
  class {
    constructor(
      public width: number,
      public height: number,
    ) {}
    getContext = () => ({ createLinearGradient: () => ({ addColorStop() {} }), fillRect() {}, drawImage() {} })
  },
)

await modelsFromDisk()

describe('where a drop on a picture goes', () => {
  const drawer = filmDrawer(() => undefined)
  const film = scenes.find((s) => s.id === 'clay-trio')!
  const { width, height } = PICTURES.wide
  const seen = drawer.outlines({ film, slots: {} }, 0, width / height)
  const middle = (slot: string) => {
    const { outline } = seen.find((s) => s.slot === slot)!
    const mean = (n: 0 | 1) => outline.reduce((sum, p) => sum + p[n], 0) / outline.length
    return [mean(0), mean(1)] as const
  }
  it('knows every device, also without captures, by the screen it shows', () => {
    expect(seen.map((s) => s.slot).sort()).toEqual(['phone.1', 'phone.2', 'phone.3'])
    // As they stand in the picture: the second on the left, the first in the middle and lowest, the third on the right.
    const [first, second, third] = [middle('phone.1'), middle('phone.2'), middle('phone.3')]
    expect(second[0]).toBeLessThan(first[0])
    expect(first[0]).toBeLessThan(third[0])
    expect(first[1]).toBeGreaterThan(second[1])
    for (const [x, y] of [first, second, third]) {
      expect(x).toBeGreaterThan(0)
      expect(x).toBeLessThan(1)
      expect(y).toBeGreaterThan(0)
      expect(y).toBeLessThan(height / width)
    }
  })
  it('names the nearest first, which is the one that is seen where two cover each other', () => {
    expect(seen[0]!.slot).toBe('phone.1')
  })
})
