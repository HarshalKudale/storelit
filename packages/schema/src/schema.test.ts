import { describe, expect, it } from 'vitest'
import { parseProduct } from './index'

const hash = 'a'.repeat(64)
const v1 = {
  project: {
    id: 'p1',
    schemaVersion: 1,
    name: 'Sample',
    tagline: { en: 'A sample' },
    platforms: ['chrome', 'firefox'],
    brand: { primary: '#0f8c78', accent: '#dc6e28', logoAssetId: 'l' },
    styleId: 'dusk',
  },
  assets: [
    {
      id: 'a',
      schemaVersion: 1,
      projectId: 'p1',
      kind: 'screenshot',
      surface: 'desktop',
      fileHash: hash,
      name: 'one.png',
      mime: 'image/png',
      width: 1280,
      height: 800,
    },
  ],
  shots: [
    {
      id: 's',
      schemaVersion: 1,
      projectId: 'p1',
      surface: 'desktop',
      order: 0,
      headline: { en: 'One' },
      subline: { en: 'Two' },
      assets: [{ assetId: 'a', focus: { x: 0.5, y: 0.5 } }],
    },
  ],
  kitItems: [],
}

describe('parseProduct', () => {
  it('carries a version 1 project over', () => {
    const p = parseProduct(v1)
    expect(p).toMatchObject({
      schemaVersion: 3,
      name: 'Sample',
      tagline: 'A sample',
      types: ['chrome-extension', 'firefox-addon'],
      brand: { logoAssetId: 'l' },
    })
    expect(p.assets[0]).toMatchObject({ file: `${hash}.png`, orientation: 'landscape' })
    for (const kit of ['chrome-web-store', 'firefox-addons'])
      expect(p.documents[kit]).toMatchObject({ slots: { 'screen.1': 'a' }, texts: { 'head.1': 'One', 'sub.1': 'Two' } })
  })
  it('reads its own output unchanged', () => expect(parseProduct(parseProduct(v1))).toEqual(parseProduct(v1)))
  it('gives a version 2 project empty cinematics', () => {
    const { cinematics, ...v2 } = parseProduct(v1)
    expect(cinematics).toEqual({
      filmId: '',
      skip: [],
      quality: 'traced',
      resolution: '1080p',
      fps: 30,
      theme: {},
      looks: {},
      devices: {},
      slots: {},
      starts: {},
    })
    expect(parseProduct({ ...v2, schemaVersion: 2 })).toEqual({ ...v2, cinematics })
  })
  it('refuses a newer version', () => expect(() => parseProduct({ schemaVersion: 4 })).toThrow(/newer/))
  it('refuses an asset path that leaves the folder', () => {
    const p = parseProduct(v1)
    expect(() => parseProduct({ ...p, assets: [{ ...p.assets[0], file: '../../etc/passwd' }] })).toThrow()
  })
})
