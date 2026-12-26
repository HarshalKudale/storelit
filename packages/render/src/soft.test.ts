/** How large captures are drawn: measured in films and scenes, and told in advance for the pictures of kits. */
import { deviceIn, emptyDocument, enlargedOn, plan, SOFT } from '@storelit/core'
import { allFilms, type Film, FORMATS, PICTURES, scenes } from '@storelit/films'
import { kits, MOCKUPS } from '@storelit/kits'
import {
  type Asset,
  type DeviceId,
  deviceBy,
  foldingOf,
  LISTED,
  parseProduct,
  recordOf,
  SCHEMA_VERSION,
  type Side,
  shapeOf,
} from '@storelit/schema'
import { templatesFor } from '@storelit/templates'
import { describe, expect, it, vi } from 'vitest'
import { modelsFromDisk } from '../../../scripts/models/read'
import { faceOf } from './devices'
import { boxOf } from './scene'
import { largest } from './soft'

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

type Size = readonly [number, number]
const usual = (id: DeviceId): Size => recordOf(id).screen ?? [2880, 1800]
/** With a capture from each of its devices, `part` as large as usual. */
function measured(film: Film, sizes: readonly { width: number; height: number }[], part = 1, sizeOf = usual) {
  const deviceOf = (slot: string) => {
    const [kind, place] = slot.split('.')
    const its = (d: Film['devices'][number]) => [d.slot, ...film.shots.flatMap((s) => s.slots[d.id] ?? [])]
    const { device } =
      film.devices.find((d) => its(d).includes(slot)) ??
      film.devices.find((d) => foldingOf(d.device) && its(d).some((s) => s.split('.')[1] === place))!
    return foldingOf(device) ? deviceBy(device, kind as Side) : device
  }
  const shown = (slot: string) => {
    const [width, height] = sizeOf(deviceOf(slot))
    return { width: width * part, height: height * part }
  }
  const aspects = Object.fromEntries(
    film.devices.map(({ id, device }) => {
      const [w, h] = sizeOf(device)
      return [id, w / h]
    }),
  )
  return largest(film, aspects, shown, sizes)
}
const HD = Object.values(FORMATS)

describe('films and scenes', () => {
  it.each([
    ['their own', usual],
    ['1080 × 2340', (id: DeviceId): Size => (shapeOf(id) === 'phone' ? [1080, 2340] : usual(id))],
  ])(
    'show usual captures sharp, as films at 1080p and as pictures in their full size: %s',
    (_, sizeOf) => {
      const soft = [
        ...allFilms.map((f) => [f, HD] as const),
        ...scenes.map((f) => [f, Object.values(PICTURES)] as const),
      ]
        .flatMap(([film, sizes]) => {
          const found = measured(film, sizes, 1, sizeOf)
          expect(found.length, film.id).toBeGreaterThan(0)
          return found.map(({ slot, by }) => ({ at: `${film.id} ${slot}`, by }))
        })
        .filter(({ by }) => by > SOFT)
      expect(soft).toEqual([])
    },
    60_000,
  )
  it('are twice as large in 4K, and so are the captures of half the size', () => {
    const film = allFilms.find((f) => f.devices.length > 1)!
    const [one, large, small] = [
      measured(film, HD),
      measured(
        film,
        HD.map(({ width, height }) => ({ width: width * 2, height: height * 2 })),
      ),
      measured(film, HD, 0.5),
    ]
    for (const [i, { slot, by }] of one.entries())
      for (const twice of [large, small]) {
        expect(twice[i]!.slot).toBe(slot)
        expect(twice[i]!.by / by).toBeCloseTo(2, 6)
      }
  })
})

describe('pictures of kits', () => {
  it('have captures about as large as was said before anything was drawn', () => {
    const assets = LISTED.flatMap((device, i): Asset[] =>
      // And a tall page, which is narrower in a window.
      [usual(device), ...(recordOf(device).screen ? [] : [[1200, 2400] as const])].map(([width, height], j) => {
        const id = `${i}-${j}`
        const hash = `${i}${j}`.padStart(64, '0')
        const orientation = width > height ? 'landscape' : 'portrait'
        const name = `${id}.png`
        const file = `${hash}.png`
        return {
          ...{ id, hash, name, file, orientation, device, width, height },
          kind: 'screenshot',
          mime: 'image/png',
        }
      }),
    )
    const p = parseProduct({
      ...{ id: 'p', schemaVersion: SCHEMA_VERSION, revision: 0, name: 'N', tagline: 'T', assets },
      ...{ types: ['ios', 'ipad', 'android', 'android-tablet', 'mac', 'web'], documents: {}, cinematics: {} },
      brand: { primary: '#112233', accent: '#445566' },
    })
    let looked = 0
    for (const kit of [...kits, MOCKUPS])
      for (const template of templatesFor(kit.id))
        for (const { job } of plan(p, kit, template, emptyDocument(template.id)).artifacts.flatMap((a) => a.scenes))
          for (const layer of job.scene.layers) {
            const asset = assets.find((a) => a.hash === job.screens[layer.id])
            if (layer.type !== 'screen' || !asset) continue
            const frame = { x: 0, y: 0, w: job.frame.width, h: job.frame.height }
            const box = boxOf(layer, asset, frame, job.swings?.[layer.id])
            const edge = layer.frame === 'plain' ? 0 : faceOf(deviceIn(layer), asset.width / asset.height).bezel
            const real = (box.w * (1 - 2 * edge)) / asset.width
            const said = enlargedOn(layer, asset, job.frame, deviceIn(layer), job.swings?.[layer.id]).by
            const where = `${kit.id}/${template.id}/${job.key}/${layer.id}: ${asset.name}`
            expect(said / real, where).toBeGreaterThan(0.95)
            expect(said / real, where).toBeLessThan(1.25)
            looked++
          }
    expect(looked).toBeGreaterThan(300)
  })
})
