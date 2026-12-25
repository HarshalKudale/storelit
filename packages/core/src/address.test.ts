/** Mockups and films are kept for each device, under one address that people, agents and folders share. */
import { allFilms, scenes } from '@storelit/films'
import { MOCKUPS } from '@storelit/kits'
import {
  type Asset,
  DEVICE_IDS,
  DEVICES,
  type DeviceId,
  LISTED,
  type Product,
  parseProduct,
  publicId,
  SCHEMA_VERSION,
} from '@storelit/schema'
import { templatesFor } from '@storelit/templates'
import { describe, expect, it } from 'vitest'
import {
  type At,
  addressOf,
  applyChange,
  applyChangeAt,
  comesAs,
  describeAt,
  devicesOf,
  emptyDocument,
  filmDocument,
  hasOwn,
  inForce,
  inside,
  isChangedAt,
  laidOut,
  type Made,
  mockupOnDevice,
  outside,
  plan,
  planFilm,
  planScene,
  presetsAt,
  presetsOf,
  readAddress,
  SETS,
  STAGES,
  slugOf,
  stemOf,
  twinOf,
} from './index'

// biome-ignore lint/suspicious/noExplicitAny: what an agent gets back has a shape of its own for each kind
type Any = any
let made = 0
const file = (device: DeviceId, more: Partial<Asset> = {}): Asset => {
  const { screen = [1600, 1200] } = DEVICES[device] as { screen?: readonly [number, number] }
  const hash = String(++made).padStart(64, '0')
  return {
    id: `a${made}`,
    kind: 'screenshot',
    orientation: 'portrait',
    hash,
    file: `${hash}.png`,
    name: `${device}-${made}.png`,
    mime: 'image/png',
    width: screen[0],
    height: screen[1],
    device,
    ...more,
  }
}
const project = (...assets: Asset[]): Product =>
  parseProduct({
    id: 'p',
    schemaVersion: SCHEMA_VERSION,
    revision: 0,
    name: 'N',
    tagline: 'T',
    types: ['android', 'ios', 'web'],
    brand: { primary: '#112233', accent: '#445566' },
    assets,
    documents: {},
    cinematics: {},
  })
/** One capture for every device. */
const full = project(...DEVICE_IDS.map((id) => file(id)))
const at = (text: string): At => readAddress(text) as At
const film = (id: string) => allFilms.find((f) => f.id === id)!
const themeAt = (p: Product, a: At) => {
  const there = inside(p, a)
  if (a.kit === 'cinematics') return planFilm(there, a.made as never, filmDocument(there)).job.film.theme
  return planScene(there, a.made as never).job.film.theme
}
const paint = (p: Product, a: At, ground: string) =>
  outside(
    p,
    a,
    applyChange(
      inside(p, a),
      a.kit === 'cinematics' ? { cinematics: { theme: { ground } } } : { kits: { mockups: { theme: { ground } } } },
    ),
  )
const asSaved = (p: Product) => parseProduct(JSON.parse(JSON.stringify(p)))

describe('an address', () => {
  it('names every preset on every device that it is for, and nothing twice', () => {
    for (const kit of STAGES)
      for (const device of [...LISTED, SETS] as At['device'][]) {
        const all = presetsAt(kit, device)
        expect(new Set(all.map(slugOf)).size, `${kit}/${device}`).toBe(all.length)
        expect(new Set(all.map(stemOf)).size, `${kit}/${device}`).toBe(all.length)
        for (const m of all) expect(readAddress(addressOf({ kit, device, made: m }))).toEqual({ kit, device, made: m })
      }
  })
  it('leaves no preset out', () => {
    for (const kit of STAGES)
      for (const m of presetsOf(kit)) {
        const on = [...LISTED, SETS].filter((d) => presetsAt(kit, d as At['device']).includes(m))
        expect(on.length, m.id).toBeGreaterThan(0)
        expect(on.includes(SETS), m.id).toBe(!devicesOf(m).length)
      }
    expect(presetsAt('mockups', SETS).map((m) => m.id)).toEqual(
      expect.arrayContaining(['white-desk', 'every-screen', 'laptop-phone', 'tablet-phone']),
    )
    expect(presetsAt('cinematics', SETS).map((m) => m.id)).toEqual(['pair', 'family'])
  })
  it('has the user’s own beside ours, by their id', () => {
    const [scene] = scenes.filter((x) => x.id === 'marble')
    const [solo] = templatesFor(MOCKUPS.id).filter((t) => t.id === 'solo')
    const mine = {
      films: [{ ...film('hero'), id: 'my-hero', name: 'Hero, mine' }],
      scenes: [{ ...scene!, id: 'my-marble' }],
      templates: [{ ...solo!, id: 'my-solo' }],
    }
    for (const kit of STAGES) {
      const [none, some] = [{ films: [], scenes: [], templates: [] }, mine].map((own) =>
        presetsAt(kit, 'iphone', own).map((m) => m.id),
      )
      expect(none).toEqual(presetsAt(kit, 'iphone').map((m) => m.id))
      expect(some!.filter((id) => !none!.includes(id))).toEqual(
        kit === 'mockups' ? ['my-marble', 'my-solo'] : ['my-hero'],
      )
    }
    expect(readAddress('cinematics/iphone/my-hero', mine).made).toBe(mine.films[0])
  })
  it('takes names of today and those from before', () => {
    expect(at('mockups/samsung-fold/under-leaves').made.id).toBe('fold-leaves')
    expect(at('mockups/android-fold/fold-leaves-open').made.id).toBe('fold-leaves-open')
    expect(at('mockups/android-fold-open/under-leaves')).toEqual(at('mockups/samsung-fold/under-leaves'))
    expect(at('cinematics/macbook-pro/story').made.id).toBe('story-laptop')
    expect(at('cinematics/samsung-ultra/story').made.id).toBe('story')
    expect(readAddress('cinematics/google-pixel/')).toEqual({ kit: 'cinematics', device: 'android-round' })
  })
  it('answers a wrong name with the right ones', () => {
    expect(() => readAddress('posters/iphone')).toThrow(/is no address.*mockups or cinematics/)
    expect(() => readAddress('mockups/nokia')).toThrow(/no device "nokia".*samsung-ultra.*sets/)
    expect(() => readAddress('mockups/nokia')).not.toThrow(/iphone-notch|android-round/)
    expect(() => readAddress('mockups/iphone/plinth')).toThrow(/no preset "plinth".*leaf-shade.*It is at mockups\//)
  })
})

describe('changes to a preset', () => {
  it('are for one device, whatever is changed', () => {
    for (const [one, other] of [
      ['mockups/samsung-ultra/leaf-shade', 'mockups/ipad/leaf-shade'],
      ['cinematics/samsung-ultra/hero', 'cinematics/iphone-pro/hero'],
      ['mockups/samsung-fold/under-leaves', 'mockups/apple-duo/under-leaves'],
    ].map((pair) => pair.map(at)) as [At, At][]) {
      const before = themeAt(full, other)
      const first = asSaved(paint(full, one, '#aa0000'))
      expect(themeAt(first, one).ground).toBe('#aa0000')
      expect(themeAt(first, other)).toEqual(before)
      const both = asSaved(paint(first, other, '#00bb00'))
      expect([themeAt(both, one).ground, themeAt(both, other).ground]).toEqual(['#aa0000', '#00bb00'])
      expect([hasOwn(both, one.device as DeviceId, one.made), isChangedAt(both, one)]).toEqual([true, true])
    }
  })
  it('of a simple mockup are for one device too', () => {
    const [one, other] = [at('mockups/iphone/solo'), at('mockups/iphone-pro/solo')]
    const change = { kits: { mockups: { layers: { 'wide/main/phone': { dx: 0.1 } }, theme: { ground: '#aa0000' } } } }
    const next = asSaved(outside(full, one, applyChange(inside(full, one), change)))
    const layer = (a: At) => {
      const there = inside(next, a)
      const { job } = plan(there, MOCKUPS, a.made as never, there.documents.mockups!).artifacts[0]!.scenes[0]!
      return [job.theme.ground, job.scene.layers.find((l) => l.id === 'phone')!.x]
    }
    expect(layer(one)[0]).toBe('#aa0000')
    expect(layer(other)[0]).not.toBe('#aa0000')
    expect(layer(one)[1]).not.toBe(layer(other)[1])
  })
  it('from before count for every device until it has its own', () => {
    const [ultra, pro, pad] = ['samsung-ultra', 'iphone-pro', 'ipad'].map((d) => at(`mockups/${d}/leaf-shade`)) as [
      At,
      At,
      At,
    ]
    // As a released version has it: one set, and a device chosen in it.
    const old = applyChange(full, {
      kits: { mockups: { template: 'leaf-shade', theme: { ground: '#123456' }, use: { phone: 'android-square' } } },
    })
    for (const a of [ultra, pro, pad]) expect(themeAt(old, a).ground).toBe('#123456')
    expect(planScene(inside(old, pro), pro.made as never).job.film.devices[0]!.device).toBe('iphone-pro')
    const next = paint(old, pro, '#654321')
    expect([ultra, pro, pad].map((a) => themeAt(next, a).ground)).toEqual(['#123456', '#654321', '#123456'])
    // What a released version reads is as it was.
    expect(planScene(next, scenes.find((s) => s.id === 'leaf-shade')!)).toEqual(
      planScene(old, scenes.find((s) => s.id === 'leaf-shade')!),
    )
  })
  it('can be taken back to nothing, also over those from before', () => {
    const a = at('mockups/iphone-pro/leaf-shade')
    const old = applyChange(full, { kits: { mockups: { template: 'leaf-shade', theme: { ground: '#123456' } } } })
    const { theme: _, ...rest } = inside(old, a).cinematics
    const next = asSaved(outside(old, a, { ...inside(old, a), cinematics: { ...rest, theme: {} } }))
    expect(themeAt(next, a)).toEqual((a.made as (typeof scenes)[number]).theme)
    expect([hasOwn(next, 'iphone-pro', a.made), isChangedAt(next, a)]).toEqual([true, false])
    // Where nothing is from before, nothing is left behind.
    const painted = paint(full, a, '#aa0000')
    const back = outside(painted, a, { ...inside(painted, a), cinematics: { ...rest, theme: {} } })
    expect(hasOwn(back, 'iphone-pro', a.made)).toBe(false)
  })
  it('write nothing when nothing was changed, and leave the choices of the project', () => {
    const start = applyChange(full, { cinematics: { film: 'trio' }, kits: { mockups: { template: 'marble' } } })
    for (const kit of STAGES)
      for (const device of LISTED)
        for (const m of presetsAt(kit, device)) {
          const a = { kit, device, made: m }
          const next = outside(start, a, inside(start, a))
          expect(next.cinematics, addressOf(a)).toEqual(start.cinematics)
          expect(next.documents.mockups, addressOf(a)).toEqual(start.documents.mockups)
          expect(next.documents.studio, addressOf(a)).toEqual(start.documents.studio)
        }
  })
})

describe('a preset at an address', () => {
  it('has its device in every place, with the captures of that one', () => {
    for (const kit of STAGES)
      for (const device of LISTED)
        for (const base of presetsAt(kit, device))
          for (const m of [base, twinOf(base)].filter((x): x is Made => !!x)) {
            const there = inside(full, { kit, device, made: m })
            const name = `${kit}/${publicId(device)}/${m.id}`
            if (!('shots' in m)) {
              const doc = there.documents.mockups!
              const chosen = mockupOnDevice(full, MOCKUPS, m, emptyDocument(m.id), device)
              const scenesOf = (d: typeof doc) => plan(full, MOCKUPS, m, d).artifacts.map((a) => a.scenes)
              expect(scenesOf(doc), name).toEqual(scenesOf(chosen))
              continue
            }
            const planned = kit === 'cinematics' ? planFilm(there, m, filmDocument(there)) : planScene(there, m)
            for (const d of planned.job.film.devices) expect(publicId(d.device), name).toBe(publicId(device))
            for (const shown of Object.values(planned.media)) expect(shown?.device, name).toMatch(new RegExp(device))
            expect(planned.missing, name).toBeUndefined()
          }
  })
  it('of a foldable shows the layout that has a capture, or the one for its angle', () => {
    const a = at('mockups/samsung-fold/under-leaves')
    expect(laidOut(full, a).made.id).toBe('fold-leaves')
    expect(laidOut(project(file('android-fold-open')), a).made.id).toBe('fold-leaves-open')
    const opened = inside(full, a)
    const devices = { ...opened.cinematics.devices }
    devices['phone@fold-leaves'] = { ...devices['phone@fold-leaves'], fold: 130 }
    const next = outside(full, a, { ...opened, cinematics: { ...opened.cinematics, devices } })
    expect(laidOut(next, a).made.id).toBe('fold-leaves-open')
    // How it came is still known.
    expect(comesAs(next, a).made.id).toBe('fold-leaves')
    expect(laidOut(next, at('mockups/apple-duo/under-leaves')).made.id).toBe('fold-leaves')
  })
  it('without an address has the changes of the device that is in it', () => {
    const p = applyChange(full, { cinematics: { film: 'hero', use: { phone: 'iphone' } } })
    const painted = paint(p, at('cinematics/iphone/hero'), '#aa0000')
    const theme = (q: Product) => {
      const there = inForce(q, 'cinematics', film('hero'))
      return planFilm(there, film('hero'), filmDocument(there)).job.film.theme.ground
    }
    expect(theme(painted)).toBe('#aa0000')
    expect(theme(applyChange(painted, { cinematics: { use: { phone: 'iphone-pro' } } }))).not.toBe('#aa0000')
  })
  it('keeps its simple mockups apart from films of the same name', () => {
    const ids = new Set(allFilms.map((f) => f.id))
    expect(templatesFor(MOCKUPS.id).some((t) => ids.has(t.id))).toBe(true)
    const a = at('mockups/ipad/tablet')
    const next = outside(full, a, applyChange(inside(full, a), { kits: { mockups: { theme: { ground: '#aa0000' } } } }))
    expect(next.cinematics).toEqual(full.cinematics)
  })
})

describe('a change at an address', () => {
  const set = (p: Product, address: string, change: object) => asSaved(applyChangeAt(p, at(address), change))
  const shown = (p: Product, address: string) => describeAt(p, at(address)) as Any
  it('sets what the panel shows, on that device alone', () => {
    const [ultra, pixel] = ['mockups/samsung-ultra/leaf-shade', 'mockups/google-pixel/leaf-shade']
    const next = set(full, ultra, { phone: { turn: -12, lean: 5, right: 4.2, near: 1 }, look: 'black' })
    expect(shown(next, ultra).devices.phone).toMatchObject({
      is: 'samsung-ultra',
      turn: { now: -12 },
      lean: { now: 5 },
      right: { now: 4.2 },
      near: { now: 1 },
    })
    expect(shown(next, ultra)).toMatchObject({ look: { now: 'black' }, changed: true })
    expect(shown(next, pixel)).toEqual(shown(full, pixel))
    // What is left out stays.
    expect(shown(set(next, ultra, { phone: { turn: 10 } }), ultra).devices.phone).toMatchObject({
      turn: { now: 10 },
      right: { now: 4.2 },
    })
    expect(shown(set(next, ultra, { phone: { moved: null } }), ultra).devices.phone.right.now).toBe(0)
  })
  it('gives every value as it takes it', () => {
    for (const kit of STAGES)
      for (const device of LISTED)
        for (const m of presetsAt(kit, device)) {
          const a = { kit, device, made: m }
          const { devices } = describeAt(full, a) as Any
          const change = Object.fromEntries(
            Object.entries(devices as Record<string, Any>).map(([id, d]) => [
              id,
              Object.fromEntries(
                ['turn', 'lean', 'right', 'near', 'fold'].flatMap((k) => (d[k] ? [[k, d[k].now]] : [])),
              ),
            ]),
          )
          const after = describeAt(applyChangeAt(full, a, change), a) as Any
          expect(after.devices, addressOf(a)).toEqual(devices)
        }
  })
  it('picks the screen of a foldable by its angle, and takes colours and words along', () => {
    const a = 'cinematics/samsung-fold/story'
    const said = set(full, a, { theme: { accent: '#ff0000' }, words: { 'title.one': 'Hello' }, phone: { fold: 40 } })
    expect(shown(said, a)).toMatchObject({ layout: 'for the outer screen', devices: { phone: { fold: { now: 40 } } } })
    const open = set(said, a, { phone: { fold: 130 } })
    expect(shown(open, a)).toMatchObject({
      layout: 'for the inner screen',
      devices: {
        phone: { fold: { now: 130, least: 0, most: 180 }, screen: expect.stringMatching(/^android-fold-open/) },
      },
      theme: { accent: '#ff0000' },
      words: { 'title.one': 'Hello' },
    })
    expect(shown(set(open, a, { fold: 20 }), a)).toMatchObject({ layout: 'for the outer screen' })
    expect(shown(open, 'cinematics/apple-duo/story')).toEqual(shown(full, 'cinematics/apple-duo/story'))
    // Three of them, of which one is named.
    const steps = 'mockups/apple-duo/clay-steps'
    const [first, second] = Object.keys(shown(full, steps).devices) as [string, string]
    const flat = set(full, steps, { fold: 180 })
    expect(shown(flat, steps).layout).toBe('for the inner screen')
    expect(shown(set(flat, steps, { [second]: { fold: 10 } }), steps).layout).toBe('for the outer screen')
    expect(() => set(full, steps, { [first]: { fold: 10 }, [second]: { fold: 170 } })).toThrow(/different screens/)
  })
  it('works in simple mockups too', () => {
    const a = 'mockups/samsung-fold/single'
    const next = set(full, a, { phone: { fold: 120, turn: -30 }, theme: { ground: '#aa0000' } })
    expect(shown(next, a)).toMatchObject({
      kind: 'simple',
      layout: 'for the inner screen',
      devices: { phone: { turn: { now: -30 }, fold: { now: 120 } } },
      theme: { ground: '#aa0000' },
      files: expect.arrayContaining([expect.stringMatching(/^single-open-wide\.png/)]),
      folder: 'exports/mockups/samsung-fold',
    })
    expect(shown(next, 'mockups/apple-duo/single').changed).toBe(false)
  })
  it('is refused with the reason and with what is possible', () => {
    const no = (address: string, change: unknown) => () => applyChangeAt(full, at(address), change)
    const [scene, clip, plain] = ['mockups/iphone/leaf-shade', 'cinematics/iphone/hero', 'mockups/iphone/solo']
    expect(no(scene, { use: { phone: 'ipad' } })).toThrow(/address says the device/)
    expect(no(scene, { phone: { device: 'ipad' } })).toThrow(/phone\.device: The address says/)
    expect(no(scene, { laptop: { turn: 1 } })).toThrow(/no "laptop" at mockups\/iphone\/leaf-shade.*phone, look, theme/)
    expect(no(clip, { phone: { turn: 5 } })).toThrow(/cannot be moved in a film yet/)
    expect(no(clip, { keys: {} })).toThrow(/Keyframes cannot be set yet/)
    expect(no(clip, { phone: { screen: { first: 'a.png' } } })).toThrow(/one capture for the whole film yet/)
    expect(no(clip, { phone: { fold: 90 } })).toThrow(/"iphone" does not fold.*apple-duo, samsung-fold/)
    expect(no(plain, { phone: { right: 3 } })).toThrow(/"layers" moves it/)
    expect(no(scene, { phone: { wobble: 1 } })).toThrow(/no "wobble" here.*turn, lean/)
    expect(no(scene, { phone: { screen: 'nobody.png' } })).toThrow(/no file "nobody.png"/)
    expect(no(scene, { phone: { screen: full.assets.find((x) => x.device === 'ipad')!.name } })).toThrow(
      /is for "ipad", not for "iphone"/,
    )
  })
  it('gives two devices of one preset two folders, and each its own files', () => {
    const files = (address: string) => {
      const { folder, files } = shown(full, address)
      return files.map((f: string) => `${folder}/${f.split(' ')[0]}`)
    }
    expect(files('cinematics/iphone/hero')[0]).toBe('exports/cinematics/iphone/hero-wide.mp4')
    expect(files('cinematics/samsung-ultra/hero')[0]).toBe('exports/cinematics/samsung-ultra/hero-wide.mp4')
    expect(files('mockups/samsung-fold/under-leaves')[0]).toBe('exports/mockups/samsung-fold/under-leaves-wide.png')
    expect(shown(full, 'mockups/sets/white-desk').folder).toBe('exports/mockups/sets')
  })
})
