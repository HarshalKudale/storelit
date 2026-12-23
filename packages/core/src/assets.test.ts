import { type Asset, type Product, parseProduct, SCHEMA_VERSION } from '@assetkit/schema'
import { expect, test } from 'vitest'
import {
  applyChange,
  byName,
  emptyDocument,
  withAssetAt,
  withFile,
  withLogo,
  withoutAsset,
  withPlatform,
} from './index'

const asset = (id: string, more: Partial<Asset> = {}): Asset => {
  const hash = id.charCodeAt(0).toString(16).padStart(64, '0')
  return {
    id,
    kind: 'screenshot',
    orientation: 'portrait',
    hash,
    file: `${hash}.png`,
    name: `${id}.png`,
    mime: 'image/png',
    width: 1080,
    height: 2400,
    ...more,
  }
}
const product: Product = {
  ...parseProduct({
    id: 'p',
    schemaVersion: SCHEMA_VERSION,
    revision: 0,
    name: 'N',
    tagline: '',
    types: ['android', 'ios'],
    brand: { primary: '#111111', accent: '#222222', logoAssetId: 'l' },
    assets: [
      asset('l', { kind: 'logo', orientation: 'square', width: 512, height: 512 }),
      asset('a', { platform: 'android' }),
      asset('b', { platform: 'android' }),
      asset('i', { platform: 'ios' }),
    ],
    documents: {},
    cinematics: {},
  }),
}
const chosen: Product = {
  ...product,
  documents: {
    'play-store': { ...emptyDocument('press'), slots: { 'phone:screen.1': 'b', 'phone:screen.2': null } },
    'product-hunt': { ...emptyDocument('orbit'), slots: { 'gallery:screen.1': 'b' } },
  },
  cinematics: { ...product.cinematics, slots: { 'phone.1@hero': 'b' } },
}
const order = (p: Product) => p.assets.map((a) => a.id).join('')

test('a file that is taken out leaves no choice behind', () => {
  const next = withoutAsset(chosen, 'b')
  expect(order(next)).toBe('lai')
  expect(next.documents['play-store']!.slots).toEqual({ 'phone:screen.2': null })
  expect(next.cinematics.slots).toEqual({})
  expect(withoutAsset(chosen, 'l').brand).toEqual({ primary: '#111111', accent: '#222222' })
  // The command line does the same.
  expect(applyChange(chosen, { remove: ['b.png'] })).toEqual(next)
})
test('files can be put in another order', () => {
  expect(order(withAssetAt(product, 'i', 1))).toBe('liab')
  expect(order(withAssetAt(product, 'l', 99))).toBe('abil')
  expect(order(withAssetAt(product, 'gone', 0))).toBe('labi')
  expect(order(applyChange(product, { order: ['i.png', 'b.png'] }))).toBe('ibla')
  expect(() => applyChange(product, { order: ['x.png'] })).toThrow(/There is no file/)
})
test('a picture taken for the logo can be a screenshot again, of a platform', () => {
  const wrong = withLogo(product, 'a')
  expect(wrong.assets[1]).toMatchObject({ kind: 'logo' })
  expect(wrong.assets[1]!.platform).toBeUndefined()
  const right = withPlatform(wrong, 'a', 'ios')
  expect(right.assets[1]).toMatchObject({ kind: 'screenshot', platform: 'ios' })
  expect(right.brand.logoAssetId).toBeUndefined()
  expect(withPlatform(product, 'a', 'ios').brand.logoAssetId).toBe('l')
})
test('another platform takes a screenshot out of the kits that may not show it, and no others', () => {
  const next = withPlatform(chosen, 'b', 'ios')
  expect(next.documents['play-store']!.slots).toEqual({ 'phone:screen.2': null })
  expect(next.documents['product-hunt']!.slots).toEqual({ 'gallery:screen.1': 'b' })
  expect(next.cinematics.slots).toEqual({ 'phone.1@hero': 'b' })
})
test('of files that come together, the one named as the logo comes first', () => {
  const sorted = (...names: string[]) => names.sort(byName)
  expect(sorted('arrow.svg', 'logo.png', '1-home.png')).toEqual(['logo.png', '1-home.png', 'arrow.svg'])
  expect(sorted('logo.png', 'logo.svg', 'arrow.svg')).toEqual(['logo.svg', 'logo.png', 'arrow.svg'])
  expect(sorted('app-icon.png', 'App Icon.SVG')[0]).toBe('App Icon.SVG')
  expect(sorted('10-end.png', '2-list.png', 'b.mp4', '1-home.png')).toEqual([
    '1-home.png',
    '2-list.png',
    '10-end.png',
    'b.mp4',
  ])
})
test('another file takes the place of one', () => {
  const file = asset('z', { width: 1200, name: 'new.png' })
  const next = withFile(chosen, 'b', file)
  expect(next.assets[2]).toEqual({ ...file, id: 'b', platform: 'android' })
  expect(next.documents).toEqual(chosen.documents)
  expect(() => withFile(chosen, 'b', asset('v', { kind: 'recording' }))).toThrow(/not a video/)
})
