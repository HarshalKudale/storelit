/** How far a hand can push a device: the limits that the numbers and an agent have, from any side. */
import { type Film, type Moved, parseFilm, scenes } from '@storelit/films'
import { shapeOf } from '@storelit/schema'
import { describe, expect, it, vi } from 'vitest'
import { modelsFromDisk } from '../../../scripts/models/read'
import { createExaminer } from './faults'

await modelsFromDisk()
vi.mock('./surfaces', async (original) => {
  const paper = { map: null, roughnessMap: null, bumpScale: 1, metalness: 0, mean: 1, tile: 1, edge: 0.03 }
  return { ...(await original<object>()), surfaceOf: () => paper }
})
vi.stubGlobal(
  'OffscreenCanvas',
  class {
    getContext = () => ({ createLinearGradient: () => ({ addColorStop() {} }), fillRect() {}, drawImage() {} })
  },
)
const one = [{ format: 'wide', ratio: 16 / 9 } as const]
const ASPECT = { phone: 0.46, tablet: 0.75, desktop: 1.6, cover: 0.67, inner: 1.31 }
const aspectsOf = (film: Film) => Object.fromEntries(film.devices.map((d) => [d.id, ASPECT[shapeOf(d.device)]]))
const withMove = (scene: Film, id: string, moved: Partial<Moved>): Film =>
  parseFilm({ ...scene, devices: scene.devices.map((d) => (d.id === id ? { ...d, moved } : d)) })

describe.each(scenes.map((s) => [s.id, s] as const))('devices of %s', (_, plain) => {
  it('come as far as that when they are pushed, and no further than they may from any side', () => {
    const examiner = createExaminer()
    for (const d of plain.devices) {
      const went = (film: Film, to: { right: number; near: number }, slide: boolean) =>
        examiner.go(film, aspectsOf(film), d.id, to, slide)
      const { across, along } = examiner.room(plain, aspectsOf(plain))[d.id]!
      for (const [key, [least, most]] of [
        ['right', across],
        ['near', along],
      ] as const)
        for (const [far, end] of [
          [-99, -least],
          [99, most],
        ] as const) {
          const to = { right: 0, near: 0, [key]: far }
          const straight = went(plain, to, false)
          // To the last whole millimetre before it.
          const came = Math.abs(straight[key])
          expect(came, `${d.id} ${key} ${far}`).toBeLessThan(end + 1e-6)
          expect(came, `${d.id} ${key} ${far}`).toBeGreaterThan(end - 0.0101)
          expect(straight[key === 'right' ? 'near' : 'right']).toBe(0)
          // By hand it slides along the edge of what it stands on, but not to a place that is nearer.
          expect(Math.sign(far) * went(plain, to, true)[key]).toBeGreaterThan(came - 0.0101)
        }
    }
    examiner.clear()
  })
  it.each([0, 35])(
    'never end up in something, or off what they stand on, turned by %d degrees',
    (turn) => {
      const examiner = createExaminer()
      for (const d of plain.devices) {
        // Round and round, in jumps as a quick hand makes them.
        let film = withMove(plain, d.id, { turn })
        // Turned where it stands it may be in something already. Then it can go anywhere.
        if (examiner.look(film, aspectsOf(film), one).found.some((f) => f.is === 'stuck')) continue
        for (let n = 0; n < 9; n++) {
          const [a, far] = [n * 2.2, 0.4 + (n % 5) * 0.7]
          const to = { right: Math.cos(a) * far, near: Math.sin(a) * far }
          const at = examiner.go(film, aspectsOf(film), d.id, to, true)
          film = withMove(plain, d.id, { turn, ...at })
          const { found } = examiner.look(film, aspectsOf(film), one)
          const bad = found.filter((f) => f.is === 'stuck' || f.is === 'floats' || f.is === 'held')
          expect(bad, `${d.id} ${JSON.stringify({ turn, ...at })}`).toEqual([])
        }
      }
      examiner.clear()
    },
    20_000,
  )
})
