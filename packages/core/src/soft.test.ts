/** What is said about captures that are drawn clearly larger than they are, and what someone says of how one is to lie. */
import { allFilms, scenes } from '@storelit/films'
import { kits, MOCKUPS } from '@storelit/kits'
import {
  type Asset,
  type DeviceId,
  LISTED,
  type Product,
  parseProduct,
  recordOf,
  SCHEMA_VERSION,
  shapeOf,
} from '@storelit/schema'
import { templatesFor } from '@storelit/templates'
import { describe, expect, it } from 'vitest'
import {
  applyChange,
  emptyDocument,
  filmDocument,
  plan,
  planFilm,
  SOFT,
  softIn,
  softNotes,
  withAsset,
  withFile,
  withFit,
} from './index'

let made = 0
const file = (width: number, height: number, more: Partial<Asset> = {}): Asset => {
  const id = String(++made)
  const hash = id.padStart(64, '0')
  return {
    ...{ id, hash, width, height, orientation: width > height ? 'landscape' : 'portrait' },
    ...{ kind: 'screenshot', mime: 'image/png', file: `${hash}.png`, name: `${id}.png` },
    ...more,
  }
}
const from = (device: DeviceId, part = 1) => {
  const [width, height] = recordOf(device).screen ?? [2880, 1800]
  return file(Math.round(width * part), Math.round(height * part), { device })
}
const project = (types: string[], ...assets: Asset[]): Product =>
  parseProduct({
    ...{ id: 'p', schemaVersion: SCHEMA_VERSION, revision: 0, name: 'N', tagline: 'T', types, assets },
    ...{ brand: { primary: '#112233', accent: '#445566' }, documents: {}, cinematics: {} },
  })
const ALL = ['ios', 'ipad', 'android', 'android-tablet', 'mac', 'web']
/** Every kit and every simple mockup with these captures. */
const plans = (p: Product) =>
  [...kits, MOCKUPS].flatMap((kit) =>
    templatesFor(kit.id).map((t) => ({ where: `${kit.id}/${t.id}`, planned: plan(p, kit, t, emptyDocument(t.id)) })),
  )

describe('a capture that is drawn larger than it is', () => {
  it('says so only where it is clearly larger, and once, for where it is largest', () => {
    const [a, b] = [file(1080, 2340), file(1000, 2000, { mime: 'video/mp4', kind: 'recording' })]
    expect(softNotes([{ asset: a, by: SOFT }])).toEqual([])
    const [one, two, ...more] = softNotes([...[1.6, 2.04, 1.8].map((by) => ({ asset: a, by })), { asset: b, by: 1.7 }])
    expect(more).toEqual([])
    expect(one).toMatchObject({ level: 'warning', rule: 'capture-size' })
    expect(one!.message).toBe(
      `“${a.name}” is 1080 × 2340 px and drawn 2.0 times as large here, so it looks soft. Use a larger screenshot if you have one.`,
    )
    expect(two!.message).toContain('Use a larger recording')
  })
  it.each([
    ['their own', (id: DeviceId) => from(id)],
    // The one that is most common on Android, on phones with more pixels.
    ['1080 × 2340', (id: DeviceId) => (shapeOf(id) === 'phone' ? file(1080, 2340, { device: id }) : from(id))],
  ])('is never said of captures in the usual sizes in a kit or a simple mockup: %s', (_, capture) => {
    const all = plans(project(ALL, ...LISTED.map(capture)))
    expect(all.length).toBeGreaterThan(50)
    expect(
      all.flatMap(({ where, planned }) =>
        planned.issues.filter((i) => i.rule === 'capture-size').map((i) => `${where}: ${i.message}`),
      ),
    ).toEqual([])
  })
  it('is said of small ones, which are used all the same', () => {
    const [large, small] = [
      project(ALL, ...LISTED.map((id) => from(id))),
      project(ALL, ...LISTED.map((id) => from(id, 0.3))),
    ]
    const [as, now] = [plans(large), plans(small)]
    const said = now.filter(({ planned }) => planned.issues.some((i) => i.rule === 'capture-size'))
    expect(said.length).toBeGreaterThan(20)
    const files = (all: typeof as) =>
      all.map(({ where, planned }) => [
        where,
        planned.artifacts.flatMap((a) => a.scenes.flatMap((s) => s.frames.map((f) => f.file))),
      ])
    expect(files(now)).toEqual(files(as))
    // Nothing else is any different.
    const rest = (all: typeof as) =>
      all.map(({ planned }) => planned.issues.map((i) => i.rule).filter((r) => r !== 'capture-size'))
    expect(rest(now)).toEqual(rest(as))
  })
  it('names what is in a slot of a film, and that a lower resolution would do', () => {
    const p = project(ALL, ...LISTED.map((id) => from(id)))
    const film = allFilms[0]!
    const planned = planFilm(p, film, filmDocument(p))
    const slot = Object.keys(planned.media).find((s) => planned.media[s])!
    const at = (resolution: '720p' | '4k') =>
      softIn({ ...planned, quality: { ...planned.quality, resolution } }, [
        { slot, by: 1.9 },
        { slot: 'nothing.9', by: 9 },
      ])
    expect(at('4k')).toHaveLength(1)
    expect(at('4k')[0]!.message).toContain(`“${planned.media[slot]!.name}”`)
    expect(at('4k')[0]!.message).toMatch(/, or export in a lower resolution\.$/)
    expect(at('720p')[0]!.message).toMatch(/if you have one\.$/)
  })
})

describe('how someone wants a capture to lie', () => {
  const p = project(ALL, ...LISTED.map((id) => from(id)))
  const [first] = p.assets
  it('is kept with it, also when a newer file takes its place, and can be taken back', () => {
    const now = withFit(p, first!.id, 'whole')
    expect(now.assets.map((a) => a.fit)).toEqual([now.assets[0]!.fit, ...now.assets.slice(1).map(() => undefined)])
    expect(now.assets[0]!.fit).toBe('whole')
    expect(parseProduct(JSON.parse(JSON.stringify(now))).assets[0]!.fit).toBe('whole')
    const newer = file(first!.width, first!.height, { name: first!.name })
    expect(withAsset(now, newer).product.assets[0]).toMatchObject({ hash: newer.hash, fit: 'whole' })
    expect(withFile(now, first!.id, newer).assets[0]).toMatchObject({ hash: newer.hash, fit: 'whole' })
    expect(withFit(now, first!.id, undefined)).toEqual(p)
  })
  it('is changed by an agent by its name, and only to one of the two', () => {
    const now = applyChange(p, { captures: { [first!.name]: { fit: 'fill' } } })
    expect(now.assets[0]!.fit).toBe('fill')
    expect('fit' in applyChange(now, { captures: { [first!.name]: { fit: null } } }).assets[0]!).toBe(false)
    expect(() => applyChange(p, { captures: { [first!.name]: { fit: 'stretch' } } })).toThrow()
  })
  it('goes with it into every picture, film and scene that shows it, and into no other', () => {
    const all = { ...p, assets: p.assets.map((a, i) => (i % 2 ? { ...a, fit: 'fill' as const } : a)) }
    const wanted = new Map(all.assets.map((a) => [a.hash, a.fit]))
    let [set, unset] = [0, 0]
    const same = (screens: Record<string, string>, fits: Record<string, unknown> = {}) => {
      for (const [at, hash] of Object.entries(screens)) {
        expect(fits[at]).toBe(wanted.get(hash))
        wanted.get(hash) ? set++ : unset++
      }
      expect(Object.keys(fits).every((k) => k in screens)).toBe(true)
    }
    for (const { planned } of plans(all))
      for (const { job } of planned.artifacts.flatMap((a) => a.scenes)) same(job.screens, job.fits)
    for (const film of [...allFilms, ...scenes]) {
      const planned = planFilm(all, film, filmDocument(all))
      same(planned.job.slots, planned.job.fits)
    }
    expect(Math.min(set, unset)).toBeGreaterThan(100)
  })
})
