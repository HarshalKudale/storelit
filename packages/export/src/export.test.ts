import { type ProjectData, SCHEMA_VERSION } from '@assetkit/schema'
import { describe, expect, it } from 'vitest'
import { guessAsset } from './guess'
import { buildKit } from './kit'
import { decodePng, encodePng, readPng, transparentPadding } from './png'
import { readBackup, writeBackup } from './zip'

const pixels = (w: number, h: number) => new Uint8Array(w * h * 4).map((_, i) => (i * 37 + (i >> 5)) % 256)

describe('png', () => {
  it.each([false, true])('round trips, alpha %s', (alpha) => {
    const src = pixels(31, 17)
    const out = decodePng(encodePng(src, 31, 17, alpha))
    expect(out).toMatchObject({ width: 31, height: 17, colorType: alpha ? 6 : 2, alpha })
    expect([...out.data]).toEqual([...src].filter((_, i) => alpha || i % 4 !== 3))
  })
  it('rejects a damaged file', () => {
    const png = encodePng(pixels(4, 4), 4, 4, false)
    png[20]! ^= 1
    expect(readPng(png)).toBeNull()
  })
  it('measures icon padding', () => {
    const data = new Uint8Array(10 * 10 * 4)
    data[(3 * 10 + 4) * 4 + 3] = 255
    expect(transparentPadding(data, 10, 10)).toBe(3)
  })
})

const hash = 'a'.repeat(64)
const base = { schemaVersion: SCHEMA_VERSION, projectId: 'p' } as const
const data: ProjectData = {
  project: {
    id: 'p',
    schemaVersion: SCHEMA_VERSION,
    name: 'N',
    tagline: { en: 'T' },
    platforms: ['chrome', 'firefox'],
    brand: { primary: '#112233', accent: '#445566' },
    styleId: 'dusk',
  },
  assets: [
    {
      ...base,
      id: 'a',
      kind: 'screenshot',
      surface: 'desktop',
      fileHash: hash,
      name: 'a.png',
      mime: 'image/png',
      width: 1280,
      height: 800,
    },
  ],
  shots: Array.from({ length: 7 }, (_, i) => ({
    ...base,
    id: `s${i}`,
    surface: 'desktop' as const,
    order: i,
    headline: { en: `Head ${i}` },
    assets: [{ assetId: 'a', focus: { x: 0.5, y: 0.5 } }],
  })),
  kitItems: [],
}

describe('buildKit', () => {
  const kit = buildKit(data)
  const paths = kit.images.map((i) => i.path)
  it('names files in upload order and stops at the store limit', () => {
    expect(paths.filter((p) => p.startsWith('chrome-web-store/screenshot'))).toEqual(
      [1, 2, 3, 4, 5].map((n) => `chrome-web-store/screenshot-0${n}.png`),
    )
    expect(paths.filter((p) => p.startsWith('firefox-addons/screenshot'))).toHaveLength(7)
    expect(kit.issues.map((i) => i.rule)).toContain('count-max')
  })
  it('shows the headline on every Chrome screenshot', () => {
    const chrome = kit.images.filter((i) => i.spec.id === 'chrome/screenshot')
    expect(chrome.map((i) => i.layout.id)).toEqual(['shot-left', 'shot-right', 'shot-top', 'shot-left', 'shot-right'])
  })
  it('uses a text-free layout for a shot without a headline', () => {
    const bare = buildKit({ ...data, shots: [{ ...data.shots[0]!, headline: { en: '' } }] })
    expect(bare.images.find((i) => i.spec.id === 'chrome/screenshot')!.layout.id).toMatch(/^plain-/)
  })
  it('only includes chosen stores', () =>
    expect(paths.every((p) => /^(chrome-web-store|firefox-addons)\//.test(p))).toBe(true))
  it('gives Firefox text-free layouts and a text file', () => {
    expect(
      kit.images.filter((i) => i.spec.id === 'firefox/screenshot').every((i) => i.layout.id.startsWith('plain-')),
    ).toBe(true)
    expect(kit.notes[0]).toMatchObject({ path: 'firefox-addons/listing.txt' })
    expect(kit.notes[0]!.text).toContain('1. Head 0')
  })
  it('never breaks a forbid list', () =>
    expect(
      buildKit({ ...data, project: { ...data.project, platforms: ['android', 'iphone', 'ipad'] } }).images.filter(
        (i) => i.spec.forbid.length && i.layout.nodes.some((n) => n.type === 'scene3d'),
      ),
    ).toEqual([]))
  it('reports a shot with no screenshot', () => {
    const bad = { ...data, shots: [{ ...data.shots[0]!, assets: [] }] }
    expect(buildKit(bad).issues.map((i) => i.rule)).toContain('missing-screenshot')
  })
})

describe('backup', () => {
  it('restores data and files unchanged', () => {
    const out = readBackup(writeBackup(data, new Map([[hash, new Uint8Array([1, 2, 3])]])))
    expect(out.data).toEqual(data)
    expect([...out.files.get(hash)!]).toEqual([1, 2, 3])
  })
  it('refuses a backup with a missing file', () =>
    expect(() => readBackup(writeBackup(data, new Map()))).toThrow(/missing/))
})

describe('guessAsset', () => {
  const file = { name: 'x.png', mime: 'image/png', width: 1280, height: 800, transparent: false }
  it('reads a small square as a logo', () =>
    expect(guessAsset({ ...file, width: 512, height: 512 }, ['chrome']).kind).toBe('logo'))
  it('treats a tall popup as desktop for a browser project', () =>
    expect(guessAsset({ ...file, width: 360, height: 690 }, ['chrome', 'firefox'])).toEqual({
      kind: 'screenshot',
      surface: 'desktop',
    }))
  it('uses shape when several screen types are wanted', () =>
    expect(guessAsset({ ...file, width: 1080, height: 2400 }, ['android', 'chrome']).surface).toBe('phone'))
  it('reads video as a recording', () =>
    expect(guessAsset({ ...file, mime: 'video/mp4' }, ['chrome']).kind).toBe('recording'))
})
