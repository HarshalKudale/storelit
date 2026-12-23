import { kitById } from '@assetkit/kits'
import { type Asset, type Product, parseProduct, SCHEMA_VERSION } from '@assetkit/schema'
import { expect, test } from 'vitest'
import { applyChange, describePlan, filmOf, plan, planFilm, readFilm, templateOf } from './index'

const file = (n: number, name: string, width = 1080, height = 2340): Asset => ({
  id: `a${n}`,
  kind: 'screenshot',
  orientation: width > height ? 'landscape' : 'portrait',
  hash: String(n).repeat(64),
  file: `${String(n).repeat(64)}.png`,
  name,
  mime: 'image/png',
  width,
  height,
})
const product: Product = parseProduct({
  id: 'p',
  schemaVersion: SCHEMA_VERSION,
  revision: 0,
  name: 'Loam',
  tagline: '',
  types: ['android'],
  brand: { primary: '#112233', accent: '#445566' },
  assets: [file(1, 'home.png'), file(2, 'plan.png'), file(3, 'twice.png'), file(4, 'twice.png')],
  documents: {},
  cinematics: {},
})
const planned = (p: Product, id: string) => {
  const kit = kitById(id)!
  const template = templateOf(p, kit)!
  return describePlan(p, plan(p, kit, template, p.documents[id]!))
}

test('words and screens use the names that the description gives', () => {
  const first = applyChange(product, { kits: { 'play-store': {} } })
  const shot = planned(first, 'play-store').find((a) => a.id.includes('phone'))!.pictures[0]!
  const [word] = Object.keys(shot.words).filter((k) => k.startsWith('head.'))
  const [screen] = Object.keys(shot.screens)
  const next = applyChange(first, {
    kits: { 'play-store': { words: { [word!]: 'Grow more' }, screens: { [screen!]: 'plan.png' } } },
  })
  const after = planned(next, 'play-store').find((a) => a.id.includes('phone'))!.pictures[0]!
  expect(after.words[word!]).toBe('Grow more')
  expect(after.screens[screen!]!.shows).toBe('plan.png')
  // The change is all there is: applying it twice gives the same project.
  expect(applyChange(next, { kits: { 'play-store': { words: { [word!]: 'Grow more' } } } })).toEqual(next)
})

test('wrong names say what there is', () => {
  const no = (change: unknown) => () => applyChange(product, change)
  expect(no({ kits: { nope: {} } })).toThrow(/no kit "nope".*play-store/)
  expect(no({ kits: { 'play-store': { template: 'nope' } } })).toThrow(/There are: /)
  expect(no({ kits: { 'play-store': { words: { nope: '' } } } })).toThrow(/head\.1/)
  expect(no({ kits: { 'play-store': { words: { name: 'x' } } } })).toThrow(/whole project/)
  expect(no({ cinematics: { film: 'nope' } })).toThrow(/turntable/)
  expect(no({ logo: 'twice.png' })).toThrow(/2 files are called/)
  expect(no({ colour: 1 })).toThrow(/colour/)
})

test('a store takes only the devices that belong in it, a mockup takes any', () => {
  const at = (id: string, p = product) => {
    const made = applyChange(p, { kits: { [id]: {} } })
    return planned(made, id).flatMap((a) => a.pictures.flatMap((x) => Object.entries(x.screens)))
  }
  const put = (p: Product, id: string, key: string, device: string) =>
    applyChange(p, { kits: { [id]: { layers: { [key]: { device } } } } })
  const [play] = at('play-store').find(([, s]) => s.device)!
  expect(() => put(product, 'play-store', play, 'iphone')).toThrow(/"iphone" does not belong in .*android-round/)
  const ios: Product = { ...product, types: ['ios'] }
  const [apple] = at('app-store', ios).find(([, s]) => s.device)!
  expect(() => put(ios, 'app-store', apple, 'android-round')).toThrow(/does not belong in .*iphone-pro/)
  const [mock] = at('mockups')[0]!
  const next = put(product, 'mockups', mock, 'iphone')
  expect(planned(next, 'mockups')[0]!.pictures[0]!.screens[mock]!.device).toBe('iphone')
  expect(applyChange(next, { kits: { mockups: { layers: { [mock]: null } } } }).documents.mockups!.layers).not.toEqual(
    next.documents.mockups!.layers,
  )
})

test('device frames can be switched off for a kit, not for mockups', () => {
  const off = applyChange(product, { kits: { 'play-store': { devices: false } } })
  const devices = planned(off, 'play-store').flatMap((a) =>
    a.pictures.flatMap((p) => Object.values(p.screens).map((s) => s.device)),
  )
  expect(devices.length).toBeGreaterThan(3)
  expect(devices.every((d) => d === null)).toBe(true)
  expect(applyChange(off, { kits: { 'play-store': { devices: true } } }).documents['play-store']!.devices).toBe(true)
  expect(() => applyChange(product, { kits: { mockups: { devices: false } } })).toThrow(/devices stay/)
})

test('a chosen device is drawn as one, also where the template draws the screen flat', () => {
  const all = (p: Product, id: string) =>
    planned(p, id).flatMap((a) => a.pictures.flatMap((x) => Object.entries(x.screens)))
  for (const [id, template] of [
    ['play-store', 'groove'],
    ['product-hunt', 'orbit'],
  ] as const) {
    const start = applyChange(product, { kits: { [id]: { template } } })
    const screens = all(start, id).filter(([, s]) => s.device && s.shows)
    expect(screens.length).toBeGreaterThan(3)
    const used = applyChange(start, { kits: { [id]: { use: { phone: 'phone' } } } })
    const layers = Object.fromEntries(screens.map(([key]) => [key, { device: 'phone' }]))
    const single = applyChange(start, { kits: { [id]: { layers } } })
    for (const next of [used, single])
      for (const [key] of screens) expect(Object.fromEntries(all(next, id))[key]!.device, key).toBe('phone')
    // Flat on purpose stays possible, and is said.
    const [key] = screens[0]!
    const flat = applyChange(used, { kits: { [id]: { layers: { [key]: { pose: null } } } } })
    expect(Object.fromEntries(all(flat, id))[key]!.device).toMatch(/^flat /)
  }
})

test('films: formats, look and device', () => {
  const next = applyChange(product, {
    cinematics: {
      film: 'turntable',
      formats: ['tall'],
      look: 'glow',
      resolution: '4k',
      devices: { phone: { device: 'iphone' } },
    },
  })
  const film = planFilm(next, filmOf(next), next.cinematics)
  expect(film.files.map((f) => f.name)).toEqual(['turntable-tall-4k.mp4'])
  expect(film.job.film.stage.look).toBe('glow')
  expect(film.job.film.devices[0]!.device).toBe('iphone')
  expect(() => applyChange(next, { cinematics: { devices: { phone: { device: 'laptop' } } } })).toThrow(/These can/)
})

test('taking the logo out of a project leaves no trace of it', () => {
  const withLogo = applyChange(product, { logo: 'home.png' })
  expect(withLogo.brand.logoAssetId).toBe('a1')
  const without = applyChange(withLogo, { remove: ['home.png'] })
  expect(without.brand).not.toHaveProperty('logoAssetId')
  expect(without.assets).toHaveLength(3)
})

test('a film of one’s own is read, held to the same rules as ours, and can be chosen', () => {
  const data = {
    id: 'my-push',
    name: 'Push',
    theme: { ground: '#ffffff', ink: '#000000', accent: '#ff0000', alt: '#00ff00' },
    stage: {},
    devices: [{ id: 'one', device: 'phone', slot: 'phone.1', place: {} }],
    shots: [{ id: 'in', seconds: 3, from: { fill: 0.6 }, to: { fill: 1.4 } }],
  }
  const film = readFilm(data)
  const next = applyChange(product, { cinematics: { film: 'my-push', look: 'dark' } }, { films: [film] })
  expect(filmOf(next, [film]).name).toBe('Push')
  expect(next.cinematics.looks).toEqual({ 'my-push': 'dark' })
  expect(() => applyChange(product, { cinematics: { film: 'my-push' } })).toThrow(/There are: /)

  const wrong = (patch: object) => () => readFilm({ ...data, ...patch })
  expect(wrong({ id: 'push' })).toThrow(/must start with "my-"/)
  expect(wrong({ id: `my-${'a'.repeat(60)}` })).toThrow(/60 characters/)
  expect(wrong({ shots: [{ id: 'in', seconds: 3, from: { on: 'two' } }] })).toThrow(/There is no device "two"/)
  expect(wrong({ shots: [{ id: 'in', seconds: 3, from: {}, hide: ['one'] }] })).toThrow(/nothing is left/)
  expect(wrong({ devices: [{ ...data.devices[0], slot: 'desktop.1' }] })).toThrow(/has a phone screen/)
  expect(wrong({ shots: [{ id: 'in', seconds: 3, from: {}, slots: { one: 'tablet.1' } }] })).toThrow(
    /has a phone screen/,
  )
})
