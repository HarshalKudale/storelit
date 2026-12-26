/** What a film shows scene by scene, and choosing it for one scene or for all of them: in the editor and by command. */
import { allFilms, type Film, secondsOf } from '@storelit/films'
import { type Asset, DEVICES, type DeviceId, type Product, parseProduct, SCHEMA_VERSION } from '@storelit/schema'
import { describe, expect, it } from 'vitest'
import {
  type At,
  applyChange,
  applyChangeAt,
  describeAt,
  type FilmChanges,
  filmDocument,
  planFilm,
  readAddress,
  type SceneShown,
  type Screen,
  scenesIn,
  withScreenIn,
  withScreenInAll,
} from './index'

let made = 0
const file = (device: DeviceId, more: Partial<Asset> = {}): Asset => {
  const { screen = [1600, 1000] } = DEVICES[device] as { screen?: readonly [number, number] }
  const hash = String(++made).padStart(64, '0')
  return {
    id: `a${made}`,
    kind: 'screenshot',
    orientation: 'portrait',
    hash,
    file: `${hash}.png`,
    name: `${device} ${made}`,
    mime: 'image/png',
    width: screen[0],
    height: screen[1],
    device,
    headline: `About ${made}`,
    ...more,
  }
}
const clip = { kind: 'recording', mime: 'video/mp4' } as const
const product = (...assets: Asset[]): Product =>
  parseProduct({
    id: 'p',
    schemaVersion: SCHEMA_VERSION,
    revision: 0,
    name: 'N',
    tagline: 'T',
    types: ['ios', 'web'],
    brand: { primary: '#112233', accent: '#445566' },
    assets,
    documents: {},
    cinematics: {},
  })
const phones = [1, 2, 3].map(() => file('iphone'))
const [outer, outer2, inner, inner2] = [
  file('android-fold'),
  file('android-fold'),
  file('android-fold-open'),
  file('android-fold-open'),
]
const others = [file('macbook-air'), file('macbook-air'), file('ipad'), file('ipad')]
const full = product(...phones, outer, outer2, inner, inner2, ...others)
const film = (id: string) => allFilms.find((f) => f.id === id)!
const rows = (p: Product, f: Film, doc: FilmChanges = filmDocument(p)) => scenesIn(f, doc, planFilm(p, f, doc))
/** Every screen by its name, with the capture that is on it. */
const shows = (scenes: SceneShown[]) =>
  Object.fromEntries(
    scenes.flatMap((s) =>
      s.screens.map((x) => [[x.scene, x.device, ...(x.side ? [x.side] : [])].join('.'), x.asset?.id ?? null]),
    ),
  )
const screensOf = (scenes: SceneShown[]) => scenes.flatMap((s) => s.screens)
/** Another capture for the same screen. */
const another = (p: Product, s: Screen) =>
  p.assets.find((a) => a.id !== s.asset?.id && a.device === s.asset?.device && a.mime === s.asset?.mime)

describe('the scenes of a film', () => {
  it('follow each other without a gap, each with every screen that is seen in it', () => {
    for (const f of allFilms) {
      const { film: drawn } = planFilm(full, f, filmDocument(full)).job
      const scenes = rows(full, f)
      expect(scenes.map((s) => s.id)).toEqual(f.shots.map((s) => s.id))
      let at = 0
      for (const s of scenes) {
        expect(s.at, `${f.id} ${s.id}`).toBeCloseTo(at)
        at += s.seconds
        const shot = drawn.shots.find((x) => x.id === s.id)
        expect(!!shot, `${f.id} ${s.id}`).toBe(s.seconds > 0)
        const seen = drawn.devices.filter((d) => !(shot ?? f.shots.find((x) => x.id === s.id)!).hide.includes(d.id))
        expect(new Set(s.screens.map((x) => x.device))).toEqual(new Set(seen.map((d) => d.id)))
        if (shot) for (const x of s.screens) expect(x.asset, `${f.id} ${s.id} ${x.device}`).toBeDefined()
      }
      expect(at).toBeCloseTo(secondsOf(drawn))
    }
  })
  it('have both screens of a phone that opens there', () => {
    const [unfold, near, rest] = rows(full, film('fold-open'))
    expect(unfold!.screens.map((s) => s.side)).toEqual(['cover', 'inner'])
    expect([near, rest].map((s) => s!.screens.map((x) => x.side))).toEqual([['inner'], ['inner']])
  })
  it('stand where they would come in where a story leaves them out', () => {
    const p = product(...phones.slice(0, 2))
    const scenes = rows(p, film('story'))
    expect(scenes.filter((s) => !s.seconds).map((s) => s.id)).toEqual(['three', 'four', 'five'])
    expect(scenes[3]).toMatchObject({ at: scenes[2]!.at + scenes[2]!.seconds, screens: [{ by: 'itself' }] })
    expect(scenes[3]!.screens[0]!.asset).toBeUndefined()
    const next = rows(p, film('story'), withScreenIn(film('story'), filmDocument(p), scenes[4]!.screens[0]!, 'a1'))
    expect(next[4]).toMatchObject({ screens: [{ by: 'scene' }] })
    expect(next[4]!.seconds).toBeGreaterThan(0)
  })
  it('say where a recording is when each begins', () => {
    const p = product(file('iphone', clip))
    const [turn, close, rest] = rows(p, film('hero')).map((s) => s.screens[0]!)
    expect([turn!.start, close!.start, rest!.start]).toEqual([0, 3.2, 5])
    expect([turn!.runs, close!.runs, rest!.runs]).toEqual([undefined, true, true])
  })
})

describe('choosing a capture', () => {
  const cases = allFilms.map((f) => [f.id, f] as const)
  it.each(cases)('for one scene of %s changes that screen, and what goes on from it', (_, f) => {
    const before = rows(full, f)
    for (const [nth, scene] of before.entries())
      for (const s of scene.screens) {
        const to = another(full, s)
        if (!to) continue
        const doc = withScreenIn(f, filmDocument(full), s, to.id)
        const after = rows(full, f, doc)
        const now = after[nth]!.screens.find((x) => x.device === s.device && x.side === s.side)!
        expect(now, `${f.id} ${scene.id}`).toMatchObject({ by: 'scene', asset: { id: to.id } })
        expect(shows(after.slice(0, nth))).toEqual(shows(before.slice(0, nth)))
        // Back again it is as it was.
        const back = withScreenIn(f, doc, s, undefined)
        expect(back).toEqual(filmDocument(full))
      }
  })
  it.each(cases.filter(([, f]) => !f.story))('for all scenes of %s changes that device in every one', (_, f) => {
    const before = rows(full, f)
    for (const s of screensOf(before)) {
      const to = another(full, s)
      if (!to) continue
      // One scene has something else already, which goes too.
      const own = withScreenIn(f, filmDocument(full), s, s.asset!.id)
      const doc = withScreenInAll(f, own, s, to.id)
      for (const x of screensOf(rows(full, f, doc))) {
        const was = screensOf(before).find((y) => y.scene === x.scene && y.device === x.device && y.side === x.side)!
        const isIts = x.device === s.device && x.side === s.side
        expect(x.asset!.id, `${f.id} ${x.scene} ${x.device}`).toBe(isIts ? to.id : was.asset!.id)
        expect(x.by).toBe(isIts ? 'film' : 'itself')
      }
      expect(withScreenInAll(f, doc, s, undefined)).toEqual(filmDocument(full))
    }
  })
  it('gives one scene back to the film, and leaves the others what was chosen for all of them', () => {
    const f = film('hero')
    const [turn, close] = rows(full, f).map((s) => s.screens[0]!)
    const all = withScreenInAll(f, filmDocument(full), turn!, 'a3')
    const doc = withScreenIn(f, all, close!, undefined)
    expect(shows(rows(full, f, doc))).toEqual({ 'turn.phone': 'a3', 'close.phone': 'a1', 'rest.phone': 'a3' })
    expect(rows(full, f, doc).map((s) => s.screens[0]!.by)).toEqual(['scene', 'itself', 'scene'])
  })
})

describe('by command', () => {
  const at = (address: string) => readAddress(address) as At
  const set = (p: Product, address: string, change: unknown) => applyChangeAt(p, at(address), change)
  // biome-ignore lint/suspicious/noExplicitAny: what an agent gets back has a shape of its own for each kind
  const scenes = (p: Product, address: string): any[] => (describeAt(p, at(address)) as any).scenes
  const screens = (p: Product, address: string) => scenes(p, address).map((s) => s.screens)
  const name = (n: number) => full.assets.find((a) => a.id === `a${n}`)!.name
  const hero = 'cinematics/iphone/hero'

  it('names a scene and a device, a device alone for all scenes, or a slot as before', () => {
    const one = set(full, hero, { screens: { 'close.phone': name(2) } })
    expect(screens(one, hero)).toEqual([{ phone: name(1) }, { phone: name(2) }, { phone: name(1) }])
    expect(scenes(one, hero)[1]).toEqual({
      id: 'close',
      at: 3.2,
      seconds: 1.8,
      screens: { phone: name(2) },
      own: ['phone'],
    })
    for (const change of [{ phone: { screen: name(3) } }, { screens: { phone: name(3) } }])
      expect(screens(set(one, hero, change), hero)).toEqual([1, 2, 3].map(() => ({ phone: name(3) })))
    // The slot is that of the whole film, which the choice for a scene lies over.
    expect(screens(set(one, hero, { screens: { 'phone.1': name(3) } }), hero)).toEqual(
      [3, 2, 3].map((n) => ({ phone: name(n) })),
    )
    expect(screens(set(one, hero, { screens: { 'close.phone': 'auto' } }), hero)).toEqual(screens(full, hero))
    // The same without an address.
    const plain = applyChange(product(...phones), { cinematics: { film: 'hero', screens: { 'close.phone': name(2) } } })
    expect(shows(rows(plain, film('hero')))).toMatchObject({ 'turn.phone': 'a1', 'close.phone': 'a2' })
  })
  it('stays on the device of its address', () => {
    const more = product(...phones, file('android-round'), file('android-round'))
    const next = set(more, hero, { screens: { 'close.phone': name(2) } })
    const [there, other] = ['cinematics/google-pixel/hero', hero].map((a) => scenes(next, a)[1].own)
    expect([there, other]).toEqual([undefined, ['phone']])
  })
  it('takes back every screen as it is shown', () => {
    for (const [device, id] of [
      ['iphone', 'hero'],
      ['iphone', 'story'],
      ['iphone', 'glide'],
      ['iphone', 'poster'],
      ['samsung-fold', 'unfold'],
      ['samsung-fold', 'story'],
      ['sets', 'family'],
    ]) {
      const address = `cinematics/${device}/${id}`
      const before = scenes(full, address)
      const change = Object.fromEntries(
        before.flatMap((s) => Object.entries(s.screens).flatMap(([d, n]) => (n ? [[`${s.id}.${d}`, n]] : []))),
      )
      const after = scenes(set(full, address, { screens: change }), address)
      expect(after.map((s) => s.screens)).toEqual(before.map((s) => s.screens))
    }
  })
  it('tells scenes and devices of the same name apart', () => {
    const address = 'cinematics/iphone/steps'
    const next = set(full, address, { screens: { 'low.low': name(3) } })
    expect(screens(next, address)[0]).toMatchObject({ low: name(3) })
    expect(screens(next, address).slice(1)).toEqual(screens(full, address).slice(1))
    const all = set(full, address, { screens: { low: name(3) } })
    expect(screens(all, address).map((s) => s.low)).toEqual([1, 2, 3].map(() => name(3)))
  })
  it('puts a capture of a folding phone on the screen that it is from', () => {
    const address = 'cinematics/samsung-fold/unfold'
    const next = set(full, address, { screens: { 'unfold.phone': outer2!.name, 'unfold.phone.inner': inner2!.name } })
    expect(screens(next, address)[0]).toEqual({ 'phone.outer': outer2!.name, 'phone.inner': inner2!.name })
    expect(screens(next, address)[1]).toEqual({ 'phone.inner': inner!.name })
    const back = set(next, address, { screens: { 'unfold.phone': 'auto' } })
    expect(screens(back, address)).toEqual(screens(full, address))
  })
  it('fills a scene that a story leaves out, and leaves one out', () => {
    const address = 'cinematics/iphone/story'
    expect(
      scenes(full, address)
        .filter((s) => s.leftOut)
        .map((s) => s.id),
    ).toEqual(['four', 'five'])
    const more = set(full, address, { screens: { 'five.phone': name(1) } })
    expect(
      scenes(more, address)
        .filter((s) => s.leftOut)
        .map((s) => s.id),
    ).toEqual(['four'])
    const less = set(full, address, { screens: { 'two.phone': null } })
    expect(
      scenes(less, address)
        .filter((s) => s.leftOut)
        .map((s) => s.id),
    ).toEqual(['two', 'four', 'five'])
  })
  it('takes the later choice in a story, whether it names the scene or the capture', () => {
    const address = 'cinematics/iphone/story'
    const two = (p: Product) => scenes(p, address).find((s) => s.id === 'two').screens.phone
    const own = set(full, address, { screens: { 'two.phone': name(3) } })
    expect(two(set(own, address, { screens: { 'phone.2': null } }))).toBeNull()
    expect(two(set(own, address, { screens: { 'phone.2': name(1) } }))).toBe(name(1))
    expect(two(set(own, address, { screens: { 'phone.2': 'auto' } }))).toBe(name(2))
    const whole = set(full, address, { screens: { 'phone.2': null } })
    expect(two(set(whole, address, { screens: { 'two.phone': name(3) } }))).toBe(name(3))
    expect(two(set(whole, address, { screens: { 'two.phone': 'auto' } }))).toBe(name(2))
    // The other scenes are left as they are.
    const both = set(own, address, { screens: { 'three.phone': name(1), 'phone.2': name(2) } })
    expect(screens(both, address).map((s) => s.phone)).toMatchObject({ 1: name(1), 2: name(2), 3: name(1) })
    const moving = product(file('iphone', clip), file('iphone', clip))
    const chosen = set(moving, address, { screens: { 'two.phone': moving.assets[0]!.name } })
    const later = set(chosen, address, { starts: { 'phone.2': 3 } })
    expect(scenes(later, address).find((s) => s.id === 'two').starts.phone).toBe(3)
  })
  it('names every screen as a change takes it', () => {
    for (const [address, change] of [
      [hero, { 'close.phone': name(2) }],
      ['cinematics/iphone/story', { 'two.phone': name(3) }],
      ['cinematics/samsung-fold/unfold', { 'unfold.phone': outer2!.name, 'near.phone': inner2!.name }],
    ] as const) {
      const next = set(full, address, { screens: change })
      // biome-ignore lint/suspicious/noExplicitAny: as above
      const { screens: named } = describeAt(next, at(address)) as any
      expect(Object.keys(named).some((slot) => /[:/@]/.test(slot))).toBe(false)
      expect(screens(set(next, address, { screens: named }), address)).toEqual(screens(next, address))
    }
  })
  it('starts a recording with its scene, or with the film', () => {
    const [a, b] = [file('iphone', clip), file('iphone', clip)]
    const p = product(a, b)
    const starts = (next: Product) => scenes(next, hero).map((s) => s.starts?.phone)
    const own = set(p, hero, { screens: { 'close.phone': b.name }, starts: { 'close.phone': 4 } })
    expect(starts(own)).toEqual([0, 4, 5])
    expect(starts(set(p, hero, { phone: { start: 2 } }))).toEqual([2, 5.2, 7])
    expect(() => set(full, hero, { starts: { 'close.phone': 1 } })).toThrow(/shows no recording/)
  })
  it('is refused with what there is', () => {
    const no = (address: string, screens: Record<string, string | null>) => () => set(full, address, { screens })
    expect(no(hero, { 'nowhere.phone': name(1) })).toThrow(/no screen "nowhere.phone" in hero.*phone\.1, turn\.phone/)
    expect(no(hero, { 'close.phone.inner': name(1) })).toThrow(/no screen "close.phone.inner"/)
    expect(no(hero, { 'close.phone': others[0]!.name })).toThrow(
      /close.phone: "macbook.* is not the shape of the screen/,
    )
    expect(no('cinematics/iphone/trio', { 'one.third': name(1) })).toThrow(/"third" is not seen in "one".*three, group/)
    expect(no('cinematics/iphone/story', { phone: name(1) })).toThrow(/Name the scene, as in "one.phone"/)
    expect(no('mockups/iphone/leaf-shade', { 'in.phone': name(1) })).toThrow(/no screen in leaf-shade/)
  })
})
