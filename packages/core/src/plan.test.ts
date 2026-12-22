import { kitById } from '@assetkit/kits'
import { type Asset, type Product, parseProduct } from '@assetkit/schema'
import { templatesFor } from '@assetkit/templates'
import { describe, expect, it } from 'vitest'
import { assetForSlot, emptyDocument, plan, slotKey } from './index'

const shot = (n: number, width = 1080, height = 2400, extra: Partial<Asset> = {}): Asset => ({
  id: `a${n}`,
  kind: 'screenshot',
  orientation: width > height ? 'landscape' : 'portrait',
  hash: String(n).padStart(64, '0'),
  file: `${String(n).padStart(64, '0')}.png`,
  name: `shot-${n}.png`,
  mime: 'image/png',
  width,
  height,
  ...extra,
})
const logo: Asset = { ...shot(99, 512, 512), id: 'logo', kind: 'logo', orientation: 'square', name: 'logo.png' }
const product = (assets: Asset[], types = ['android']): Product =>
  parseProduct({
    id: 'p',
    schemaVersion: 2,
    revision: 0,
    name: 'N',
    tagline: 'T',
    types,
    brand: { primary: '#112233', accent: '#445566', logoAssetId: 'logo' },
    assets: [logo, ...assets],
    documents: {},
  })

const play = kitById('play-store')!
const field = templatesFor('play-store')[0]!
const phone = play.artifacts[0]!
const frames = (p: Product, doc = emptyDocument(field.id)) =>
  plan(p, play, field, doc).artifacts[0]!.scenes.flatMap((s) => s.frames)

describe('plan', () => {
  const five = product([1, 2, 3, 4, 5].map((n) => shot(n)))
  it('fills slots in name order and never repeats a screenshot', () => {
    expect(frames(five).map((f) => f.missing ?? 'ok')).toEqual([
      'ok',
      'ok',
      'ok',
      'ok',
      'needs a screenshot',
      'needs a screenshot',
      'needs a screenshot',
      'needs a screenshot',
    ])
    expect(
      frames(five)
        .filter((f) => f.file)
        .map((f) => f.file),
    ).toEqual(['phone-01.png', 'phone-02.png', 'phone-03.png', 'phone-04.png'])
  })
  const eight = product([1, 2, 3, 4, 5, 6, 7, 8].map((n) => shot(n)))
  it('exports a spread as two files, or not at all', () => {
    expect(frames(eight).filter((f) => f.file)).toHaveLength(8)
    const off = frames(eight, { ...emptyDocument(field.id), disabled: ['phone/s6#1'] })
    expect(off.filter((f) => f.id.startsWith('phone/s6')).map((f) => f.file)).toEqual([undefined, undefined])
  })
  it('changing one slot changes only that slot', () => {
    const doc = { ...emptyDocument(field.id), slots: { [slotKey(phone, 'screen.6')]: 'a1' } }
    for (const n of [1, 2, 3, 4, 5, 7, 8])
      expect(assetForSlot(play, eight, phone, doc, `screen.${n}`)?.id).toBe(`a${n}`)
    expect(assetForSlot(play, eight, phone, doc, 'screen.6')?.id).toBe('a1')
  })
  it('keeps words across templates and position edits with their own template', () => {
    const doc = {
      ...emptyDocument(field.id),
      texts: { 'head.1': 'Hello' },
      layers: { [field.id]: { 'phone/s1/headline': { dx: 0.1, dy: 0, scale: 1, rotation: 0, hidden: false } } },
    }
    const other = templatesFor('play-store')[1]!
    const job = (t: typeof field) => plan(five, play, t, doc).artifacts[0]!.scenes[0]!.job
    expect(job(other).texts['head.1']).toBe('Hello')
    expect(job(field).edits.headline?.dx).toBe(0.1)
    expect(job(other).edits).toEqual({})
  })
  it('never shows another platform’s screenshots, even when chosen', () => {
    const both = product([shot(1, 1080, 2400, { platform: 'android' }), shot(2)], ['android', 'ios'])
    const ios = kitById('app-store')!
    const artifact = ios.artifacts[0]!
    expect(assetForSlot(ios, both, artifact, emptyDocument(''), 'screen.1')).toBeUndefined()
    expect(
      assetForSlot(ios, both, artifact, { ...emptyDocument(''), slots: { 'screen.1': 'a1' } }, 'screen.1'),
    ).toBeUndefined()
  })
})
