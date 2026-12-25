import { MOCKUPS } from '@storelit/kits'
import { type Asset, FilmDocument, type KitDocument, NO_EDIT, type Product } from '@storelit/schema'
import { type Template, templatesFor } from '@storelit/templates'
import { describe, expect, it } from 'vitest'
import { emptyDocument, plan, shapeOfAsset, withPlacesOf } from './index'

const shot = (id: string, width: number, height: number, extra: Partial<Asset> = {}): Asset => ({
  id,
  kind: 'screenshot',
  orientation: width > height ? 'landscape' : 'portrait',
  hash: id.padEnd(64, '0'),
  file: `${id.padEnd(64, '0')}.png`,
  name: `${id}.png`,
  mime: 'image/png',
  width,
  height,
  ...extra,
})
const product = (types: string[], ...assets: Asset[]): Product => ({
  id: 'p',
  schemaVersion: 3,
  revision: 0,
  name: 'N',
  tagline: '',
  types,
  brand: { primary: '#112233', accent: '#445566' },
  assets,
  documents: {},
  cinematics: FilmDocument.parse({}),
})
const screen = (id: string, slot: string, device: 'phone' | 'laptop') => ({
  id,
  type: 'screen' as const,
  slot,
  device,
  frame: 'phone' as const,
  x: 0,
  y: 0,
  w: 0.3,
  h: 0.9,
  rotation: 0,
  shadow: true,
  anchor: 'top' as const,
  round: 1,
  pose: { yaw: 0, pitch: 0, spin: 0 },
})
const preset: Template = {
  ...templatesFor(MOCKUPS.id)[0]!,
  id: 'pair',
  artifacts: Object.fromEntries(
    MOCKUPS.artifacts.map((a) => [
      a.id,
      [
        {
          id: 'main',
          span: 1,
          layers: [
            screen('a', 'phone.1', 'phone'),
            screen('b', 'phone.2', 'phone'),
            screen('c', 'desktop.1', 'laptop'),
          ],
        },
      ],
    ]),
  ),
}
const first = (p: Product, doc = emptyDocument(preset.id)) => plan(p, MOCKUPS, preset, doc).artifacts[0]!.scenes[0]!
const hash = (id: string) => id.padEnd(64, '0')

describe('mockups', () => {
  it('fill each device with a capture of its kind, and start again when they run out', () => {
    const p = product(['android', 'chrome-extension'], shot('d', 1280, 800), shot('e', 1080, 2400))
    expect(first(p).job.screens).toEqual({ a: hash('e'), b: hash('e'), c: hash('d') })
  })
  it('say which kind of capture is missing and are not exported without it', () => {
    const { missing, file } = first(product(['android'], shot('e', 1080, 2400))).frames[0]!
    expect([missing, file]).toEqual(['needs a screenshot for “Dell XPS Style”, 2880 × 1800', undefined])
  })
  it('follow the device the user puts in place', () => {
    const doc = {
      ...emptyDocument(preset.id),
      layers: { pair: { 'wide/main/c': { ...NO_EDIT, device: 'iphone' as const } } },
    }
    const { frames, job } = first(product(['ios'], shot('e', 1290, 2796)), doc)
    expect(job.screens.c).toBe(hash('e'))
    expect(frames[0]!.file).toBe('solo-wide.png')
  })
  it('keep a chosen capture, one size and one preset at a time', () => {
    const p = product(['android'], shot('e', 1080, 2400), shot('f', 1080, 2400))
    const doc = { ...emptyDocument(preset.id), slots: { 'wide:phone.1@pair': 'f' } }
    const [wide, square] = plan(p, MOCKUPS, preset, doc).artifacts
    expect(wide!.scenes[0]!.job.screens.a).toBe(hash('f'))
    expect(square!.scenes[0]!.job.screens.a).toBe(hash('e'))
    const shown = (id: string, d: KitDocument = doc) =>
      plan(p, MOCKUPS, { ...preset, id }, d).artifacts[0]!.scenes[0]!.job.screens.a
    expect(shown('other')).toBe(hash('e'))
    expect(shown('my-copy', withPlacesOf(doc, { id: 'pair', artifacts: {} }, 'my-copy'))).toBe(hash('f'))
  })
  it('tell captures apart by shape and by what the product runs on', () => {
    const kind = (types: string[], w: number, h: number) => shapeOfAsset({ types }, shot('x', w, h))
    expect(kind(['android'], 1080, 1920)).toBe('phone')
    expect(kind(['android'], 2400, 1080)).toBe('phone')
    expect(kind(['android'], 1920, 1080)).toBe('phone')
    expect(kind(['chrome-extension'], 1920, 937)).toBe('desktop')
    expect(kind(['ios'], 1488, 2266)).toBe('tablet')
    expect(kind(['android'], 1600, 2560)).toBe('tablet')
    expect(kind(['ios'], 2064, 2752)).toBe('tablet')
    expect(kind(['ios'], 2752, 2064)).toBe('tablet')
    expect(kind(['ios', 'chrome-extension'], 1280, 800)).toBe('desktop')
  })
})
