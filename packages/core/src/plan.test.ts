import { kitById } from '@assetkit/kits'
import { type Asset, NO_EDIT, type Product, parseProduct } from '@assetkit/schema'
import { templatesFor } from '@assetkit/templates'
import { describe, expect, it } from 'vitest'
import { allowedOn, assetForSlot, candidates, emptyDocument, plan, slotKey, themeFor } from './index'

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
  it('fills slots in the order added and never repeats a screenshot', () => {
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
      layers: { [field.id]: { 'phone/s1/headline': { ...NO_EDIT, dx: 0.1 } } },
    }
    const other = templatesFor('play-store')[1]!
    const job = (t: typeof field) => plan(five, play, t, doc).artifacts[0]!.scenes[0]!.job
    expect(job(other).texts['head.1']).toBe('Hello')
    const x = (t: typeof field) => t.artifacts.phone![0]!.layers.find((l) => l.id === 'headline')!.x
    const drawn = (t: typeof field) => job(t).scene.layers.find((l) => l.id === 'headline')!.x
    expect(drawn(field)).toBeCloseTo(x(field) + 0.1)
    expect(drawn(other)).toBe(x(other))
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
  const three = ['android', 'ios', 'chrome-extension']
  const chrome = kitById('chrome-web-store')!
  const wide = chrome.artifacts[0]!
  const mixed = product([shot(1, 1080, 2400, { platform: 'android' }), shot(2), shot(3, 1280, 800)], three)
  it('lets a browser kit use untagged files, and keeps phone captures out of desktop frames', () => {
    const open = { ...wide, screenAspect: undefined }
    expect(candidates(chrome, mixed, open).map((a) => a.id)).toEqual(['a3'])
    expect(
      candidates(chrome, product([shot(2), shot(3, 1280, 800)], ['chrome-extension']), open).map((a) => a.id),
    ).toEqual(['a3', 'a2'])
  })
  it('lets a launch-site kit use tagged files', () => {
    expect(allowedOn({ ...chrome, productTypes: ['any'] }, mixed, mixed.assets[1]!)).toBe(true)
    expect(allowedOn(chrome, mixed, mixed.assets[1]!)).toBe(false)
  })
  it('does not move earlier screenshots when a file is added', () => {
    const before = product([shot(5), shot(6)])
    const after = { ...before, assets: [...before.assets, shot(1)] }
    expect(candidates(play, after, phone).map((a) => a.id)).toEqual(['a5', 'a6', 'a1'])
  })
  it('keys choices by group and theme changes by template', () => {
    expect(slotKey(phone, 'screen.1')).toBe('phone:screen.1')
    const other = templatesFor('play-store')[1]!
    const doc = { ...emptyDocument(field.id), theme: { [field.id]: { ground: '#000000' } } }
    expect(themeFor(field, doc).ground).toBe('#000000')
    expect(themeFor(other, doc).ground).toBe(other.theme.ground)
  })
  it('flags the frame whose headline is empty, on the right half of a spread', () => {
    const doc = { ...emptyDocument(field.id), texts: { 'head.6': 'One map,' } }
    const spread = frames(eight, doc).filter((f) => f.id.startsWith('phone/s6'))
    expect(spread.map((f) => f.unfinished)).toEqual([undefined, 'no headline'])
  })
})
