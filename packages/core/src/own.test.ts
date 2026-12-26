/** Every device shows its own captures first in mockups and films, and shares those mockups and films with others of its size. */
import { allFilms, FilmSchema, films, scenes } from '@storelit/films'
import { MOCKUPS } from '@storelit/kits'
import {
  type Asset,
  DEVICE_IDS,
  DEVICES,
  type DeviceId,
  emptyOn,
  foldingOf,
  isHidden,
  type Product,
  parseProduct,
  SCHEMA_VERSION,
  shapeOf,
} from '@storelit/schema'
import { templatesFor } from '@storelit/templates'
import { describe, expect, it } from 'vitest'
import {
  applyChange,
  capturesLent,
  capturesOf,
  choicesAt,
  emptyDocument,
  filmDocument,
  filmOf,
  filmOnDevice,
  inFilm,
  isFor,
  isForEither,
  madeForDevice,
  mockupOnDevice,
  placeOfSlot,
  plan,
  planFilm,
  planScene,
  savedFilm,
  shapeOfAsset,
  withAsset,
  withDevice,
  withDropped,
  withPlatform,
} from './index'

let made = 0
const file = (name: string, [width, height]: readonly [number, number], more: Partial<Asset> = {}): Asset => {
  const hash = String(++made).padStart(64, '0')
  return {
    id: `a${made}`,
    kind: 'screenshot',
    orientation: width > height ? 'landscape' : 'portrait',
    hash,
    file: `${hash}.png`,
    name,
    mime: 'image/png',
    width,
    height,
    ...more,
  }
}
const empty = (...types: string[]): Product =>
  parseProduct({
    id: 'p',
    schemaVersion: SCHEMA_VERSION,
    revision: 0,
    name: 'N',
    tagline: 'T',
    types,
    brand: { primary: '#112233', accent: '#445566' },
    assets: [],
    documents: {},
    cinematics: {},
  })
/** As the editor and the command line bring files in. */
const bring = (p: Product, ...files: Asset[]) => files.reduce((now, f) => withAsset(now, f).product, p)
const film = (id: string) => allFilms.find((f) => f.id === id)!
const devicesIn = (p: Product, on = p) => p.assets.map((a) => [a.name, on.assets.find((b) => b.id === a.id)?.device])
const shows = (p: Product, id: string, doc = filmDocument(p)) => {
  const { media, job, missing } = planFilm(p, film(id), doc)
  return { on: job.film.devices.map((d) => d.device), files: Object.values(media).map((a) => a?.name), missing }
}
const size = (id: DeviceId) => (DEVICES[id] as { screen: readonly [number, number] }).screen

describe('a new capture', () => {
  it('is for the device whose screen has its size, either way up', () => {
    const type = (id: DeviceId) =>
      DEVICES[id].of === 'android' ? 'android' : id.startsWith('ip') ? 'ios' : id === 'phone' ? 'android' : 'desktop'
    for (const id of DEVICE_IDS.filter((d) => d !== 'window' && !isHidden(d))) {
      const [w, h] = size(id)
      const p = bring(empty(type(id)), file('a.png', [w, h]), file('b.png', [h, w]))
      expect(p.assets[0]!.device, id).toBe(id)
      if (type(id) !== 'desktop') expect(p.assets[1]!.device, id).toBe(id)
    }
  })
  it('of another size is for the usual device of its kind, and one more of that size goes with it', () => {
    const p = bring(empty('android'), file('a.png', [1080, 2400]))
    expect(p.assets[0]!.device).toBe('android-round')
    const next = bring(withDevice(p, p.assets[0]!.id, 'android-square'), file('b.png', [1080, 2400]))
    expect(next.assets.map((a) => a.device)).toEqual(['android-square', 'android-square'])
    const desk = bring(
      empty('web'),
      file('a.png', [1440, 900]),
      file('b.png', [1920, 1080]),
      file('c.png', [1300, 1000]),
    )
    expect(desk.assets.map((a) => a.device)).toEqual(['laptop', 'monitor', 'window'])
  })
  it('never lands on a device of another platform', () => {
    // An iPhone 13 mini and a Galaxy S26 both have 1080 × 2340.
    const same = [1080, 2340] as const
    expect(bring(empty('ios'), file('a.png', same)).assets[0]!.device).toBe('iphone-notch')
    expect(bring(empty('android'), file('a.png', same)).assets[0]!.device).toBe('samsung-base')
    const both = bring(
      empty('android', 'ios'),
      file('a.png', same, { platform: 'android' }),
      file('b.png', same, { platform: 'ios' }),
    )
    expect(both.assets.map((a) => a.device)).toEqual(['samsung-base', 'iphone-notch'])
  })
  it('of an older iPhone fills the one with a notch', () => {
    for (const [w, h] of [
      [1170, 2532],
      [1284, 2778],
      [1242, 2688],
      [1125, 2436],
      [1080, 2340],
      [828, 1792],
    ] as const) {
      expect(bring(empty('ios'), file('a.png', [w, h])).assets[0]!.device, `${w}×${h}`).toBe('iphone-notch')
      expect(emptyOn('iphone-notch', w / h), `${w}×${h}`).toBeLessThan(0.005)
    }
  })
  it('is never for a device that is no longer offered', () => {
    for (const id of DEVICE_IDS.filter((d) => isHidden(d) && size(d)))
      for (const type of ['android', 'ios', 'web'])
        expect(isHidden(bring(empty(type), file('a.png', size(id))).assets[0]!.device!), `${id} ${type}`).toBe(false)
    expect(bring(empty('android'), file('a.png', size('phone'))).assets[0]!.device).toBe('android-round')
  })
  it('goes with those of its size where all of them are for another device', () => {
    // As 0.2.0 saved them: there was no device with a notch, and none of this size.
    for (const wh of [size('iphone-notch'), size('iphone-air')]) {
      const saved = ['a.png', 'b.png'].map((name) => file(name, wh, { device: 'iphone' }))
      const next = bring({ ...empty('ios'), assets: saved }, file('c.png', wh))
      expect(next.assets.map((a) => a.device)).toEqual(['iphone', 'iphone', 'iphone'])
    }
    // Nobody moved the whole set here, so the size decides as before.
    const wh = size('iphone-air')
    const some = [file('a.png', wh, { device: 'iphone' }), file('b.png', wh, { device: 'iphone-air' })]
    expect(bring({ ...empty('ios'), assets: some }, file('c.png', wh)).assets[2]!.device).toBe('iphone-air')
    // Nor where it was dropped on that very device.
    const saved = { ...empty('ios'), assets: [some[0]!] }
    expect(withAsset(saved, file('c.png', wh), saved.assets, 'iphone-air').product.assets[1]!.device).toBe('iphone-air')
  })
  it('keeps its kind of screen, so stores get what they got before', () => {
    for (const types of [['ios'], ['android'], ['web'], ['android', 'web'], ['web', 'ios']])
      for (const wh of [...DEVICE_IDS.filter((d) => d !== 'window').map(size), [1080, 2400], [1440, 900], [2800, 1752]])
        for (const turned of [false, true]) {
          const f = file('a.png', (turned ? [wh[1], wh[0]] : wh) as [number, number])
          const p = bring(empty(...types), f)
          expect(shapeOfAsset(p, p.assets[0]!), `${types} ${f.width}×${f.height}`).toBe(shapeOfAsset(p, f))
        }
  })
  it('gets another device once it is said to be from another platform', () => {
    const p = bring(empty('android', 'ios', 'web'), file('wide.png', [1280, 800]), file('tall.png', [1080, 2400]))
    const [wide, tall] = p.assets
    const after = (id: string, ...to: ('android' | 'ios' | undefined)[]) =>
      to.reduce((now, platform) => withPlatform(now, id, platform), p).assets.find((a) => a.id === id)!.device
    expect(wide!.device).toBe('laptop')
    expect(after(wide!.id, 'android')).toBe('android-tablet')
    expect(after(wide!.id, 'ios')).toBe('ipad')
    expect(after(wide!.id, 'ios', undefined)).toBe('laptop')
    expect(after(tall!.id, 'ios')).toBe('iphone-pro')
    // One that someone chose stays where it can be from there.
    const square = withDevice(p, tall!.id, 'android-square')
    expect(withPlatform(square, tall!.id, 'android').assets[1]!.device).toBe('android-square')
  })
  it('is for the device it is dropped on, unless it has the size of another, and is shown there if its screen takes it', () => {
    const p = empty('ios')
    const hero = film('hero')
    const doc = { ...p.cinematics, devices: { [inFilm(hero, 'phone')]: { device: 'iphone' as const } } }
    const target = { on: 'film' as const, film: hero, slot: 'phone.1', place: placeOfSlot(hero, doc, 'phone.1') }
    const odd = withDropped({ ...p, cinematics: doc }, file('odd.png', [886, 1920]), [], target)
    expect(odd.why).toBeUndefined()
    expect(odd.product.assets[0]!.device).toBe('iphone')
    const pro = withDropped({ ...p, cinematics: doc }, file('pro.png', size('iphone-pro')), [], target)
    expect([pro.why, pro.product.assets[0]!.device]).toEqual([undefined, 'iphone-pro'])
    expect(shows(pro.product, 'hero')).toMatchObject({ on: ['iphone'], files: ['pro.png'] })
    const pad = withDropped({ ...p, cinematics: doc }, file('pad.png', size('ipad')), [], target)
    expect(pad.why).toMatch(
      /is 2064 × 2752, which is not the shape of the screen of “iPhone Base Model” \(1206 × 2622\)/,
    )
    expect(pad.product.assets).toHaveLength(1)
    expect(pad.product.cinematics.slots).toEqual({})
  })
  it('stays without a device beside files from before they had one', () => {
    const p = { ...empty('ios'), assets: [file('old.png', size('iphone'))] }
    expect(devicesIn(bring(p, file('new.png', size('iphone'))))).toEqual([
      ['old.png', undefined],
      ['new.png', undefined],
    ])
  })
  it('takes the device along when a newer version replaces it', () => {
    const p = bring(empty('android'), file('a.png', [1080, 2400]))
    const moved = withDevice(p, p.assets[0]!.id, 'phone')
    const { product: next, replaced } = withAsset(moved, file('a.png', [1080, 2400]))
    expect([replaced, next.assets.map((a) => a.device)]).toEqual([true, ['phone']])
  })
})

describe('a device in a film or mockup', () => {
  const p = bring(
    empty('ios'),
    file('pro-1.png', size('iphone-pro')),
    file('pro-2.png', size('iphone-pro')),
    file('small.png', size('iphone')),
  )
  const on = (id: string, device: DeviceId) => shows(p, id, filmOnDevice(p, film(id), filmDocument(p), device))
  it('shows its own captures, and those of another one of its kind only where it has none', () => {
    expect(on('trio', 'iphone')).toEqual({ on: Array(3).fill('iphone'), files: Array(3).fill('small.png') })
    expect(on('trio', 'iphone-pro').files).toEqual(['pro-1.png', 'pro-2.png', 'pro-1.png'])
    expect(on('trio', 'iphone-notch')).toEqual({
      on: Array(3).fill('iphone-notch'),
      files: ['pro-1.png', 'pro-2.png', 'pro-1.png'],
    })
    expect(on('hero', 'ipad')).toMatchObject({
      files: [undefined],
      missing: 'needs a tablet recording or screenshot, ideally 2064 × 2752',
    })
    for (const f of [...allFilms, ...scenes])
      for (const device of DEVICE_IDS.filter((d) => isFor(f, d))) {
        const doc = filmOnDevice(p, f, filmDocument(p), device)
        const { media, job } = planFilm(p, f, doc)
        for (const d of job.film.devices) {
          const shown = media[d.slot]
          const own = capturesOf(p, d.device)
          if (own.length) expect(own, `${f.id} with ${device}`).toContain(shown)
          else expect(shown && shapeOf(shown.device!), `${f.id} with ${device}`).toBe(shown && shapeOf(d.device))
        }
      }
  })
  it('is by itself the one that has captures', () => {
    const only = bring(empty('ios'), file('small.png', size('iphone')))
    expect(shows(only, 'hero')).toEqual({ on: ['iphone'], files: ['small.png'], missing: undefined })
    // Nothing has to be written for that, so it goes on following them.
    expect(filmOnDevice(only, film('hero'), filmDocument(only), 'iphone')).toEqual(filmDocument(only))
  })
  it('is the same in a simple mockup', () => {
    const t = templatesFor(MOCKUPS.id).find((m) => m.id === 'solo')!
    const look = (device?: DeviceId) => {
      const doc = emptyDocument(t.id)
      const { artifacts } = plan(p, MOCKUPS, t, device ? mockupOnDevice(p, MOCKUPS, t, doc, device) : doc)
      const { job, frames } = artifacts[0]!.scenes[0]!
      const shown = p.assets.find((a) => Object.values(job.screens).includes(a.hash))?.name
      return [job.scene.layers.flatMap((l) => (l.type === 'screen' ? [l.device] : [])), shown, frames[0]!.missing]
    }
    expect(look()).toEqual([['iphone-pro'], 'pro-1.png', undefined])
    expect(look('iphone')).toEqual([['iphone'], 'small.png', undefined])
    expect(look('phone')).toEqual([['phone'], 'small.png', undefined])
  })
  it('keeps a chosen capture on every screen that takes it, and for when one comes back', () => {
    const chosen = applyChange(p, {
      cinematics: { film: 'hero', use: { phone: 'iphone-pro' }, screens: { 'phone.1': 'pro-2.png' } },
    })
    expect(shows(chosen, 'hero').files).toEqual(['pro-2.png'])
    const small = applyChange(chosen, { cinematics: { use: { phone: 'iphone' } } })
    expect(shows(small, 'hero')).toMatchObject({ on: ['iphone'], files: ['pro-2.png'] })
    const other = applyChange(chosen, { cinematics: { use: { phone: 'ipad' } } })
    expect(shows(other, 'hero')).toMatchObject({ on: ['ipad'], files: [undefined] })
    const back = applyChange(other, { cinematics: { use: { phone: 'iphone-pro' } } })
    expect(shows(back, 'hero').files).toEqual(['pro-2.png'])
  })
  it('counts as its own only captures that fill its screen to the pixel, and is lent others', () => {
    const desk = bring(empty('web'), file('page.png', size('laptop-dark')))
    const n = (id: DeviceId) => capturesOf(desk, id).length
    expect(['laptop', 'laptop-dark', 'macbook-air', 'monitor', 'window'].map((id) => n(id as DeviceId))).toEqual([
      1, 1, 0, 0, 1,
    ])
    const lent = (id: DeviceId) => capturesLent(desk, id).map((a) => a.name)
    expect(['laptop', 'macbook-air', 'monitor', 'ipad'].map((id) => lent(id as DeviceId))).toEqual([
      [],
      ['page.png'],
      ['page.png'],
      [],
    ])
    // The one it was made with stays, as nothing is wrong with it.
    expect(shows(desk, 'desk').on).toEqual(['laptop'])
  })
  it('shows its own before those that it could share', () => {
    const desk = bring(
      empty('web'),
      file('silver.png', size('laptop')),
      file('mac.png', size('imac')),
      file('black.png', size('laptop-dark')),
      file('big.png', size('monitor')),
      file('page.png', [1600, 1200]),
    )
    const names = (id: DeviceId) => capturesOf(desk, id).map((a) => a.name)
    expect(['laptop', 'laptop-dark', 'imac', 'monitor', 'window'].map((id) => names(id as DeviceId))).toEqual([
      ['silver.png'],
      ['black.png'],
      ['mac.png'],
      ['big.png'],
      ['page.png'],
    ])
  })
  it('refuses a capture of another shape, and says what to do', () => {
    const p = bring(empty('ios'), file('phone.png', size('iphone')), file('pad.png', size('ipad')))
    const set = (cinematics: object) => () => applyChange(p, { cinematics })
    expect(set({ film: 'hero', use: { phone: 'iphone' }, screens: { 'phone.1': 'pad.png' } })).toThrow(
      /"pad.png" is 2064 × 2752, which is not the shape.*“iPhone Base Model”.*captures.*"iphone"/,
    )
    const given = applyChange(p, {
      captures: { 'pad.png': { device: 'iphone' } },
      cinematics: { film: 'hero', use: { phone: 'iphone' }, screens: { 'phone.1': 'pad.png' } },
    })
    expect(shows(given, 'hero').files).toEqual(['pad.png'])
    expect(applyChange(given, { captures: { 'pad.png': { device: null } } }).assets).toEqual(p.assets)
    expect(() =>
      applyChange(p, {
        kits: { mockups: { template: 'solo', use: { phone: 'iphone' }, screens: { 'wide/main/phone': 'pad.png' } } },
      }),
    ).toThrow(/is not the shape of the screen/)
  })
})

describe('mockups and films', () => {
  it('are there for every device', () => {
    for (const id of DEVICE_IDS) {
      expect(
        films.some((f) => isFor(f, id)),
        `film for ${id}`,
      ).toBe(true)
      expect(
        [...scenes, ...templatesFor(MOCKUPS.id)].some((m) => isFor(m, id)),
        `mockup for ${id}`,
      ).toBe(true)
    }
  })
  it('are all on the list, and with a device only its own, those for it alone first', () => {
    const on = (id: DeviceId) => madeForDevice(films, (f) => f, id).map((f) => f.id)
    expect(on('ipad')).toEqual(expect.arrayContaining(['tablet', 'hero', 'turntable']))
    expect(on('ipad').at(-1)).toBe('family')
    for (const id of DEVICE_IDS)
      expect(new Set(on(id))).toEqual(new Set(films.filter((f) => isForEither(f, id)).map((f) => f.id)))
    // A foldable stands for both of its screens.
    expect(on('android-fold')).toEqual(expect.arrayContaining(['fold-podium', 'fold-podium-open', 'fold-open']))
    expect(on('android-fold').every((id) => id.startsWith('fold-'))).toBe(true)
  })
  it('made with a phone and shown with a tablet can be saved, and still take both', () => {
    const p = bring(empty('ios'), file('pad.png', size('ipad')))
    const doc = filmOnDevice(p, film('hero'), filmDocument(p), 'ipad')
    expect(shows(p, 'hero', doc)).toMatchObject({ on: ['ipad'], files: ['pad.png'], missing: undefined })
    const mine = savedFilm(film('hero'), doc, { id: 'my-hero', name: 'Mine' })
    expect(FilmSchema.safeParse(mine).success).toBe(true)
    expect(new Set(choicesAt(mine.devices[0]!))).toEqual(new Set(choicesAt(film('hero').devices[0]!)))
  })
  it('made with a phone take a tablet by `use`, where one was tried', () => {
    const p = bring(empty('ios'), file('pad.png', size('ipad')))
    const on = (id: string, use: object) => shows(applyChange(p, { cinematics: { film: id, use } }), id)
    for (const use of [{ phone: 'ipad' }, { tablet: 'ipad' }])
      expect(on('hero', use)).toMatchObject({ on: ['ipad'], files: ['pad.png'], missing: undefined })
    const marble = applyChange(p, { kits: { mockups: { template: 'marble', use: { phone: 'ipad' } } } })
    expect(planScene(marble, scenes.find((s) => s.id === 'marble')!).job.film.devices[0]!.device).toBe('ipad')
    expect(() => on('glide', { phone: 'ipad' })).toThrow(/cannot stand where a phone does.*films for a tablet:.*hero/)
  })
  it('need no store: a product of any type has them, once it has captures', () => {
    for (const type of ['android', 'ios', 'web', 'desktop']) {
      const p = bring(empty(type), file('pad.png', [1000, 1400]))
      const at = withDevice(p, p.assets[0]!.id, 'ipad')
      expect(planScene(at, scenes.find((s) => s.id === 'stone-steps')!).missing, type).toBeUndefined()
      expect(planFilm(at, filmOf(at), filmDocument(at)).missing, type).toBeUndefined()
    }
  })
  it('of a foldable go by the screen a capture is for', () => {
    const p = bring(empty('android'), file('in.png', size('android-fold-open')))
    expect(p.assets[0]!.device && foldingOf(p.assets[0]!.device)?.isOpen).toBe(true)
    const doc = filmDocument(p)
    expect(planFilm(p, film('fold-podium-open'), doc).missing).toBeUndefined()
    expect(planFilm(p, film('fold-podium'), doc).missing).toBe(
      'needs a recording or screenshot from a foldable’s outer screen, ideally 1248 × 1972',
    )
  })
})
