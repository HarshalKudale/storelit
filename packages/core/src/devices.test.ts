import { films } from '@storelit/films'
import { type Kit, kitById, MOCKUPS } from '@storelit/kits'
import {
  type Asset,
  DEVICE_IDS,
  DEVICES,
  type DeviceId,
  isHidden,
  NO_EDIT,
  type Product,
  parseProduct,
  SCHEMA_VERSION,
  shapeOf,
} from '@storelit/schema'
import { templatesFor } from '@storelit/templates'
import { describe, expect, it } from 'vitest'
import { devicesFor, emptyDocument, inFilm, listedOnce, plan, planFilm, shownOn } from './index'

const file = (n: number, extra: Partial<Asset> = {}): Asset => ({
  id: `a${n}`,
  kind: 'screenshot',
  orientation: 'portrait',
  hash: String(n).padStart(64, '0'),
  file: `${String(n).padStart(64, '0')}.png`,
  name: `${n}.png`,
  mime: 'image/png',
  width: 1206,
  height: 2622,
  ...extra,
})
const eight = (extra: Partial<Asset> = {}, from = 1) => Array.from({ length: 8 }, (_, i) => file(from + i, extra))
const product = (types: string[], assets: Asset[]): Product =>
  parseProduct({
    id: 'p',
    schemaVersion: SCHEMA_VERSION,
    revision: 0,
    name: 'N',
    tagline: 'T',
    types,
    brand: { primary: '#112233', accent: '#445566', logoAssetId: 'logo' },
    assets: [{ ...file(99, { width: 512, height: 512 }), id: 'logo', kind: 'logo', orientation: 'square' }, ...assets],
    documents: {},
    cinematics: {},
  })
/** Devices in all of a kit's pictures that would be exported, whatever the template. */
function drawn(p: Product, kit: Kit): DeviceId[] {
  const all = templatesFor(kit.id).flatMap((t) =>
    plan(p, kit, t, emptyDocument(t.id)).artifacts.flatMap((a) =>
      a.scenes.filter((s) => s.frames.some((f) => f.file)).flatMap((s) => shownOn(s.job.scene.layers, s.job.hidden)),
    ),
  )
  return [...new Set(all)]
}
const makers = (ids: DeviceId[]) => new Set(ids.map((id) => DEVICES[id].of))
const kit = (id: string) => kitById(id)!
const launch = kit('product-hunt')

describe('devices as they come', () => {
  it('an iOS capture is never on an Android phone, an Android one never on an iPhone', () => {
    for (const k of [launch, kit('gumroad'), kit('link-previews'), MOCKUPS]) {
      const ios = drawn(product(['ios'], eight()), k)
      const android = drawn(product(['android'], eight()), k)
      expect(ios.length, k.id).toBeGreaterThan(0)
      expect(makers(ios), k.id).not.toContain('android')
      expect(android.length, k.id).toBeGreaterThan(0)
      expect(makers(android), k.id).not.toContain('apple')
    }
  })
  it('in a product for both, each capture goes by its own platform', () => {
    const both = (platform: 'ios' | 'android') => product(['ios', 'android'], eight({ platform }))
    expect(makers(drawn(both('ios'), launch))).not.toContain('android')
    expect(makers(drawn(both('android'), launch))).not.toContain('apple')
  })
  it('an extension is shown on laptops, monitors and windows, also its upright popup', () => {
    const popup = { width: 400, height: 600 }
    const p = product(['chrome-extension'], [...eight(popup), ...eight({ width: 1600, height: 1000 }, 11)])
    for (const k of [launch, kit('chrome-web-store')]) {
      const shapes = drawn(p, k).map((id) => shapeOf(id))
      expect(shapes.length, k.id).toBeGreaterThan(0)
      expect(new Set(shapes), k.id).toEqual(new Set(['desktop']))
    }
  })
  it('films follow the capture too, unless another device was chosen', () => {
    const cast = (p: Product, doc = p.cinematics) =>
      films.flatMap((f) => {
        const { job, missing } = planFilm(p, f, doc)
        return missing ? [] : job.film.devices.map((d) => d.device)
      })
    const ios = product(['ios'], eight())
    expect(cast(ios).length).toBeGreaterThan(0)
    expect(makers(cast(ios))).not.toContain('android')
    expect(makers(cast(product(['android'], eight())))).not.toContain('apple')
    const film = films.find((f) => !planFilm(ios, f, ios.cinematics).missing)!
    const doc = { ...ios.cinematics, devices: { [inFilm(film, film.devices[0]!.id)]: { device: 'phone' as const } } }
    expect(planFilm(ios, film, doc).job.film.devices[0]!.device).toBe('phone')
  })
})

/** The kits for computers of no platform. */
const DESKS = ['microsoft-store', 'snap-store', 'chrome-web-store', 'edge-addons', 'firefox-addons']
describe('devices in a store', () => {
  const ios = product(['ios'], [...eight(), ...eight({ width: 2064, height: 2752 }, 11)])
  const store = kit('app-store')
  const clean = templatesFor(store.id).find((t) => t.id === 'clean')!
  const screen = (doc = emptyDocument(clean.id)) => {
    const first = plan(ios, store, clean, doc).artifacts[0]!.scenes[0]!.job
    const layer = first.scene.layers.find((l) => l.type === 'screen')!
    return { key: `${first.key}/${layer.id}`, layer: layer as Extract<typeof layer, { type: 'screen' }> }
  }
  it('a device saved before the rule gives way to one that belongs, and one that belongs stays', () => {
    const { key } = screen()
    const saved = (device: DeviceId) => ({
      ...emptyDocument(clean.id),
      layers: { [clean.id]: { [key]: { ...NO_EDIT, device } } },
    })
    expect(DEVICES[screen(saved('android-square')).layer.device!].of).toBe('apple')
    expect(screen(saved('iphone-notch')).layer.device).toBe('iphone-notch')
  })
  it('a store offers every device of its platform, a folding phone once, and none of another', () => {
    const listed = (id: string) => listedOnce(devicesFor(kit(id)))
    expect(listed('app-store')).toEqual(['iphone-pro', 'iphone', 'iphone-air', 'iphone-notch', 'ipad', 'iphone-duo'])
    expect(listed('play-store')).toHaveLength(6)
    expect(makers(devicesFor(store))).toEqual(new Set(['apple']))
    expect(makers(devicesFor(kit('play-store')))).not.toContain('apple')
  })
  it('every device that can be chosen is in the kits of its platform', () => {
    const inKit = (name: string, id: DeviceId) => devicesFor(kit(name)).includes(id)
    for (const id of DEVICE_IDS.filter((d) => !isHidden(d))) {
      const { of } = DEVICES[id]
      const desk = shapeOf(id) === 'desktop'
      const kits = of === 'android' ? ['play-store'] : of === 'apple' ? [desk ? 'mac-app-store' : 'app-store'] : DESKS
      for (const name of kits) expect(inKit(name, id), `${id} in ${name}`).toBe(true)
    }
  })
  it('switched off, every screenshot stays where it is and no device is left', () => {
    const doc = emptyDocument(clean.id)
    const on = plan(ios, store, clean, doc)
    const off = plan(ios, store, clean, { ...doc, devices: false })
    const jobs = (p: typeof on) => p.artifacts.flatMap((a) => a.scenes.map((s) => s.job))
    expect(jobs(off).map(({ bare, ...rest }) => rest)).toEqual(jobs(on))
    expect(jobs(off).every((j) => j.bare)).toBe(true)
    expect(off.issues.map((i) => i.rule)).not.toContain('device-frames')
    const files = (p: typeof on) => p.artifacts.flatMap((a) => a.scenes.flatMap((s) => s.frames.map((f) => f.file)))
    expect(files(off)).toEqual(files(on))
  })
  it('a mockup keeps its devices whatever its record says', () => {
    const t = templatesFor(MOCKUPS.id)[0]!
    const { artifacts } = plan(ios, MOCKUPS, t, { ...emptyDocument(t.id), devices: false })
    expect(artifacts.some((a) => a.scenes.some((s) => s.job.bare))).toBe(false)
  })
  it('says once what Apple asks for, and not where no device is drawn', () => {
    const notes = (id: string) => {
      const t = templatesFor(store.id).find((x) => x.id === id)!
      return plan(ios, store, t, emptyDocument(id)).issues.filter((i) => i.rule === 'device-frames')
    }
    expect(notes('clean')).toHaveLength(1)
    expect(notes('no-device')).toHaveLength(0)
    // An empty iPhone is on the canvas too.
    const none = { ...ios, assets: [] }
    expect(plan(none, store, clean, emptyDocument(clean.id)).issues.map((i) => i.rule)).toContain('device-frames')
  })
})

describe('a capture that no such device could have made', () => {
  const square = eight({ width: 1000, height: 1000, orientation: 'square', platform: 'ios' })
  const rules = <T extends { rule: string }>(issues: T[]) => issues.filter((i) => i.rule === 'screen-shape')
  const film = films.find((f) => f.devices.some((d) => d.slot === 'phone.1'))!
  const chosen = (p: Product) => ({ ...p.cinematics, slots: { [inFilm(film, 'phone.1')]: 'a1' } })
  it('is told about in a film, with the size of the real screen', () => {
    const p = product(['ios'], square)
    const [said] = planFilm(p, film, chosen(p)).issues.filter((i) => i.rule === 'screen-shape')
    expect(said!.message).toContain('1000 × 1000')
    expect(said!.message).toContain('1320 × 2868')
  })
  it('is told about once for each picture of a kit, and not on a laptop, which shows windows of any shape', () => {
    // Too short for a phone, a square capture from iOS lands on iPads.
    const p = product(['ios'], square.slice(0, 1))
    const said = templatesFor(MOCKUPS.id).flatMap((t) =>
      rules(plan(p, MOCKUPS, t, emptyDocument(t.id)).issues).map((i) => `${t.id} ${i.artifactId}`),
    )
    expect(said.length).toBeGreaterThan(0)
    expect(new Set(said).size).toBe(said.length)
    const desk = product(['web'], eight({ width: 400, height: 900 }))
    const store = kit('chrome-web-store')
    for (const t of templatesFor(store.id)) expect(rules(plan(desk, store, t, emptyDocument(t.id)).issues)).toEqual([])
  })
  it('says nothing of an ordinary phone screenshot, new or old', () => {
    for (const size of [
      { width: 1206, height: 2622 },
      { width: 1080, height: 2400 },
      { width: 1080, height: 1920 },
      { width: 2622, height: 1206, orientation: 'landscape' as const },
    ])
      for (const f of films) {
        const p = product(['ios'], eight({ ...size, platform: 'ios' }))
        expect(rules(planFilm(p, f, p.cinematics).issues), `${f.id} ${size.width}`).toEqual([])
      }
  })
})
