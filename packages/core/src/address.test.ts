/** Mockups and films are kept for each device, under one address that people, agents and folders share. */
import { allFilms, scenes } from '@storelit/films'
import { MOCKUPS } from '@storelit/kits'
import {
  type Asset,
  DEVICE_IDS,
  DEVICES,
  type DeviceId,
  LISTED,
  NO_EDIT,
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
  isFor,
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
  screensOf,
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
  it('from before keep a picked capture on every device that has none of its own, and give way where one has', () => {
    const show = (p: Product, address: string) => {
      const a = at(address)
      return planScene(inside(p, a), a.made as never).media['phone.1']?.name
    }
    const p = project(
      ...(['iphone', 'iphone-pro', 'iphone-pro'] as const).map((id, n) => file(id, { name: `${id} ${n}` })),
    )
    const leaf = 'mockups/iphone-pro/leaf-shade'
    const old = applyChange(p, {
      kits: {
        mockups: { template: 'leaf-shade', use: { phone: 'iphone-pro' }, screens: { 'phone.1': 'iphone-pro 2' } },
      },
    })
    expect([show(p, leaf), show(old, leaf)]).toEqual(['iphone-pro 1', 'iphone-pro 2'])
    // It never was on this one, which has its own.
    expect(show(old, 'mockups/iphone/leaf-shade')).toBe('iphone 0')
    expect(show(old, 'mockups/samsung-ultra/leaf-shade')).toBe('iphone-pro 2')
    // Looking at it writes nothing, and what is changed there leaves the others as they are.
    const small = at('mockups/iphone/leaf-shade')
    expect(outside(old, small, inside(old, small))).toEqual(old)
    expect(show(paint(old, small, '#123456'), leaf)).toBe('iphone-pro 2')
    // One with exactly the same proportions is as good as its own, and always was seen there.
    const desk = project(
      ...(['laptop', 'laptop-dark', 'laptop-dark'] as const).map((id, n) => file(id, { name: `${id} ${n}` })),
    )
    const [night] = scenes.filter((x) => isFor(x, 'laptop') && isFor(x, 'laptop-dark'))
    const slot = screensOf(night!)[0]!
    const picked = applyChange(desk, {
      kits: { mockups: { template: night!.id, screens: { [slot]: 'laptop-dark 2' } } },
    })
    for (const device of ['laptop', 'laptop-dark'] as const) {
      const a: At = { kit: 'mockups', device, made: night! }
      expect(
        Object.values(planScene(inside(picked, a), night!).media).map((x) => x?.name),
        device,
      ).toEqual(['laptop-dark 2'])
    }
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
    expect(shown(said, a)).toMatchObject({ layout: 'for shut phones', devices: { phone: { fold: { now: 40 } } } })
    const open = set(said, a, { phone: { fold: 130 } })
    expect(shown(open, a)).toMatchObject({
      layout: 'for open phones',
      devices: {
        phone: { fold: { now: 130, least: 0, most: 180 }, screen: expect.stringMatching(/^android-fold-open/) },
      },
      theme: { accent: '#ff0000' },
      words: { 'title.one': 'Hello' },
    })
    expect(shown(set(open, a, { fold: 20 }), a)).toMatchObject({ layout: 'for shut phones' })
    expect(shown(open, 'cinematics/apple-duo/story')).toEqual(shown(full, 'cinematics/apple-duo/story'))
    // Three of them, of which one is named.
    const steps = 'mockups/apple-duo/clay-steps'
    const [first, second] = Object.keys(shown(full, steps).devices) as [string, string]
    const flat = set(full, steps, { fold: 180 })
    expect(shown(flat, steps).layout).toBe('for open phones')
    // The one that is shut has its outer screen on, beside the others with their inner ones.
    const mixed = set(flat, steps, { [second]: { fold: 10 } })
    expect(shown(mixed, steps)).toMatchObject({
      layout: 'for open phones',
      devices: {
        [first]: { is: 'apple-duo', fold: { now: 180 }, screen: expect.stringMatching(/^iphone-duo-open/) },
        [second]: { is: 'apple-duo', fold: { now: 10 }, screen: expect.stringMatching(/^iphone-duo-\d/) },
      },
    })
    expect(shown(set(mixed, steps, { fold: 0 }), steps).layout).toBe('for shut phones')
  })
  it('opens one phone of several, and leaves the others as they are', () => {
    for (const a of [
      'mockups/samsung-fold/clay-steps',
      'mockups/samsung-fold/in-a-row',
      'cinematics/samsung-fold/cascade',
    ]) {
      const angles = (p: Product) =>
        Object.values(shown(p, a).devices as Record<string, { fold: { now: number } }>).map((d) => d.fold.now)
      const [first, ...others] = Object.keys(shown(full, a).devices)
      const count = others.length + 1
      const all = (one: number) => [one, ...Array(count - 1).fill(0)]
      expect(count, a).toBeGreaterThan(1)
      expect([shown(full, a).layout, angles(full)], a).toEqual(['for shut phones', all(0)])
      const open = set(full, a, { [first!]: { fold: 120 } })
      expect([shown(open, a).layout, angles(open)], a).toEqual(['for open phones', all(120)])
      const again = set(open, a, { [first!]: { fold: 30 } })
      expect([shown(again, a).layout, angles(again)], a).toEqual(['for shut phones', all(30)])
      // Up to 90 degrees the outer screen is on, and from just past it the inner one.
      expect(shown(set(full, a, { [first!]: { fold: 90 } }), a).layout, a).toBe('for shut phones')
      expect(shown(set(full, a, { [first!]: { fold: 91 } }), a).layout, a).toBe('for open phones')
      expect(asSaved(open), a).toEqual(open)
    }
  })
  it('opens a phone no further than it has captures for, and says which to bring', () => {
    const [outer, inner] = [project(file('android-fold')), project(file('android-fold-open'))]
    for (const a of [
      'mockups/samsung-fold/night-fold',
      'mockups/samsung-fold/single',
      'cinematics/samsung-fold/revolve',
    ]) {
      const fold = (p: Product) => (Object.values(shown(p, a).devices)[0] as Any).fold
      const [w, h] = (DEVICES['android-fold-open'] as Any).screen
      expect(fold(outer), a).toMatchObject({
        now: 0,
        least: 0,
        most: 90,
        needs: expect.stringContaining(`${w} × ${h}`),
      })
      expect(fold(inner), a).toMatchObject({ least: 91, most: 180 })
      expect(fold(inner).now, a).toBeGreaterThan(90)
      expect(shown(inner, a).layout, a).toBe('for open phones')
      expect(() => set(outer, a, { fold: 91 }), a).toThrow(new RegExp(`from 0 to 90 .*needs a .*${w} × ${h}`))
      expect(() => set(inner, a, { fold: 90 }), a).toThrow(/from 91 to 180 .*needs a /)
      expect(fold(set(outer, a, { fold: 90 })).now, a).toBe(90)
      expect(fold(set(inner, a, { fold: 91 })).now, a).toBe(91)
    }
  })
  it('keeps the place of a phone when the other layout comes, and the turn as the same number', () => {
    const a = 'mockups/samsung-fold/night-fold'
    const [shut, open] = [shown(full, a).devices.phone, shown(set(full, a, { fold: 140 }), a).devices.phone]
    // Nobody touched it, so each layout has it its own way.
    expect([shut.turn.now, open.turn.now]).toEqual([-30, -16])
    const both = (p: Product) =>
      [0, 140].map((fold) => {
        const { turn, lean, right, near } = shown(set(p, a, { fold }), a).devices.phone
        return { turn: turn.now, lean: lean?.now, right: right.now, near: near.now }
      })
    const moved = both(set(full, a, { phone: { right: 4, near: -2 } }))
    expect(moved).toMatchObject([
      { turn: -30, right: 4, near: -2 },
      { turn: -16, right: 4, near: -2 },
    ])
    for (const fold of [0, 140]) {
      const turned = both(set(set(full, a, { fold }), a, { phone: { turn: 5, right: 1 } }))
      expect(turned, `${fold}`).toMatchObject([
        { turn: 5, right: 1 },
        { turn: 5, right: 1 },
      ])
      // Taken back, each layout has it as it came.
      const back = set(set(full, a, { phone: { turn: 5 }, fold }), a, { phone: { moved: null } })
      expect(
        both(back).map((x) => x.turn),
        `${fold}`,
      ).toEqual([-30, -16])
    }
    const simple = 'mockups/samsung-fold/single'
    const at90 = (p: Product, fold: number) => shown(set(p, simple, { fold }), simple).devices.phone
    const leaned = set(full, simple, { phone: { turn: 12 } })
    expect([at90(leaned, 0), at90(leaned, 150)].map((d) => [d.turn.now, d.lean.now])).toEqual([
      [12, 8],
      [12, 8],
    ])
  })
  it('leaves what an older project has in each layout until that phone is moved', () => {
    const a = 'mockups/samsung-fold/night-fold'
    const old = asSaved({
      ...full,
      documents: {
        studio: {
          ...emptyDocument('fold-night'),
          layers: {
            'fold-night-open': { phone: { ...NO_EDIT, dx: 0.3, dy: 0, pose: { yaw: 10, pitch: 0, spin: 0 } } },
          },
        },
      },
    })
    const spot = (p: Product, fold: number) => {
      const { turn, right } = shown(set(p, a, { fold }), a).devices.phone
      return [turn.now, right.now]
    }
    expect([spot(old, 0), spot(old, 140)]).toEqual([
      [-30, 0],
      [-6, 3],
    ])
    const next = set(old, a, { phone: { right: 1 } })
    expect([spot(next, 0), spot(next, 140)]).toEqual([
      [-30, 1],
      [-6, 1],
    ])
  })
  it('keeps a capture for each screen of a phone, whichever layout is on show', () => {
    const more = project(
      ...(['android-fold', 'android-fold-open'] as const).flatMap((id) =>
        [1, 2].map((n) => file(id, { name: `${id} ${n}` })),
      ),
    )
    for (const a of [
      'mockups/samsung-fold/night-fold',
      'mockups/samsung-fold/single',
      'cinematics/samsung-fold/unfold',
    ]) {
      const captures = (p: Product) => (Object.values(shown(p, a).devices)[0] as Any).captures
      expect(captures(more), a).toEqual({ outer: 'android-fold 1', inner: 'android-fold-open 1' })
      const name = Object.keys(shown(more, a).devices)[0]!
      let next = set(more, a, { [name]: { screen: 'android-fold 2' } })
      expect(captures(next), a).toEqual({ outer: 'android-fold 2', inner: 'android-fold-open 1' })
      next = set(next, a, { [name]: { screen: 'android-fold-open 2' } })
      for (const fold of [0, 150]) {
        const there = shown(set(next, a, { fold }), a)
        expect(captures(set(next, a, { fold })), a).toEqual({ outer: 'android-fold 2', inner: 'android-fold-open 2' })
        expect(there.devices[name].screen, a).toBe(fold ? 'android-fold-open 2' : 'android-fold 2')
      }
    }
  })
  it('opens a phone from any angle in a film that does so on camera', () => {
    const a = 'cinematics/samsung-fold/unfold'
    const ends = (p: Product) => {
      const there = inside(p, laidOut(p, at(a)))
      const { job, issues } = planFilm(there, film('fold-open'), filmDocument(there))
      const [shot] = job.film.shots
      const rest = job.film.devices[0]!.fold ?? 180
      const { from, to } = shot!.moves.phone!
      return { ends: [rest + (from?.fold ?? 0), rest + (to?.fold ?? 0)], slots: Object.keys(job.slots), issues }
    }
    expect(ends(full)).toMatchObject({ ends: [0, 180], slots: ['inner.1', 'inner.2', 'cover.1'] })
    expect(ends(set(full, a, { fold: 120 })).ends).toEqual([0, 120])
    // With only its inner screen to show it sets out where that comes on, and says what is missing.
    const [w, h] = (DEVICES['android-fold'] as Any).screen
    const inner = ends(project(file('android-fold-open')))
    expect(inner).toMatchObject({ ends: [91, 180], slots: ['inner.1', 'inner.2'] })
    expect(inner.issues.map((i) => i.message).join()).toMatch(new RegExp(`starts at 91°.*${w} × ${h}`))
  })
  it('works in simple mockups too', () => {
    const a = 'mockups/samsung-fold/single'
    const next = set(full, a, { phone: { fold: 120, turn: -30 }, theme: { ground: '#aa0000' } })
    expect(shown(next, a)).toMatchObject({
      kind: 'simple',
      layout: 'for open phones',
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
    expect(no(clip, { phone: { turn: 5 } })).toThrow(
      /moves along the scenes.*"keys": \{"turn\.end": \{"phone": \{"turn": 20/,
    )
    expect(no(scene, { keys: {} })).toThrow(/Only films have keyframes/)
    expect(no(scene, { seen: {} })).toThrow(/Only films have scenes/)
    expect(no(clip, { phone: { screen: { first: 'a.png' } } })).toThrow(/screens.*turn\.phone/)
    expect(no(clip, { phone: { fold: 90 } })).toThrow(/"iphone" does not fold.*apple-duo, samsung-fold/)
    expect(no(plain, { phone: { right: 3 } })).toThrow(/"layers" moves it/)
    expect(no(scene, { phone: { wobble: 1 } })).toThrow(/no "wobble" here.*turn, lean/)
    expect(no(scene, { phone: { screen: 'nobody.png' } })).toThrow(/no file "nobody.png"/)
    expect(no(scene, { phone: { screen: full.assets.find((x) => x.device === 'ipad')!.name } })).toThrow(
      /is 2064 × 2752, which is not the shape of the screen of “iPhone Base Model” \(1206 × 2622\)\..*captures.*"iphone"/,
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
