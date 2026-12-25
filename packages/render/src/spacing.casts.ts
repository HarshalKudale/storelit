/** For `spacing.*.test.ts`: every device that can be chosen in a film or scene, and whether it goes into something. */
import { choicesAt } from '@storelit/core'
import type { Film } from '@storelit/films'
import { foldingOf, screenOf } from '@storelit/schema'
import { describe, expect, it, vi } from 'vitest'
import { modelsFromDisk } from '../../../scripts/models/read'
import { hingeCasts } from './hinges.casts'
import { touchesIn } from './spacing'

vi.mock('./surfaces', async (original) => {
  const paper = { map: null, roughnessMap: null, bumpScale: 1, metalness: 0, mean: 1, tile: 1, edge: 0.03 }
  return { ...(await original<object>()), surfaceOf: () => paper }
})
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

type Cast = { name: string; film: Film; aspects: Record<string, number> }
/** A film with every device it can have: all alike, and each beside every other one. */
function castsOf(film: Film): Cast[] {
  if (film.devices.every((d) => foldingOf(d.device))) return hingeCasts(film)
  const choices = film.devices.map((d) => choicesAt(d))
  const most = Math.max(...choices.map((c) => c.length))
  const casts = new Map<string, Cast>()
  const add = (at: (place: number) => number) => {
    const devices = film.devices.map((d, i) => ({ ...d, device: choices[i]![at(i) % choices[i]!.length]! }))
    const name = devices.map((d) => d.device).join(', ')
    const aspects = Object.fromEntries(devices.map((d) => [d.id, screenOf(d.device)]))
    casts.set(name, { name, film: { ...film, devices }, aspects })
  }
  for (let n = 0; n < most; n++) {
    add(() => n)
    if (film.devices.length > 1) for (let step = 1; step < most; step++) add((place) => n + place * step)
  }
  return [...casts.values()]
}
const touches = ({ film, aspects }: Cast) =>
  touchesIn(film, aspects, foldingOf(film.devices[0]!.device) ? 4 : 2).map(
    (t) => `${t.device} is ${t.deep} in ${t.other} from ${t.from} to ${t.until} s`,
  )

/** Tests of these films. They are spread over files, which run side by side. */
export const nothingTouches = (some: readonly Film[]) =>
  describe.each(some.map((f) => [f.id, f] as const))('in %s', (_, film) => {
    it('no device goes into another one, a prop, the floor or the wall', { timeout: 120_000 }, () => {
      const casts = castsOf(film)
      expect(casts.length).toBeGreaterThan(film.devices.some((d) => d.device === 'window') ? 0 : 1)
      const wrong = casts.flatMap((c) => touches(c).map((t) => `${c.name}: ${t}`))
      expect(wrong).toEqual([])
    })
  })
