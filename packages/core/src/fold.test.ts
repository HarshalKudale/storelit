/** Folding phones: two screens on one device, each with a capture of its own, in pictures, mockups and films. */
import { films, scenes, stories } from '@storelit/films'
import { type Kit, kitById, MOCKUPS } from '@storelit/kits'
import {
  type Asset,
  type DeviceId,
  foldingOf,
  type KitDocument,
  type Product,
  parseProduct,
  SCHEMA_VERSION,
  screenOf,
} from '@storelit/schema'
import { type Template, templatesFor } from '@storelit/templates'
import { describe, expect, it } from 'vitest'
import {
  applyChange,
  assetForLayer,
  describeFilm,
  describePlan,
  emptyDocument,
  filmOf,
  inCommon,
  inFilm,
  isFilmChanged,
  placedIn,
  placeInFilm,
  placeOf,
  plan,
  planFilm,
  savedFilm,
  savedTemplate,
  shapeOfAsset,
  studioDocument,
  templateOf,
  withDevices,
  withFile,
  withScreen,
  withScreenKind,
} from './index'

const file = (n: number, name: string, width: number, height: number, extra: Partial<Asset> = {}): Asset => ({
  id: `a${n}`,
  kind: 'screenshot',
  orientation: width > height ? 'landscape' : width === height ? 'square' : 'portrait',
  hash: String(n).padStart(64, '0'),
  file: `${String(n).padStart(64, '0')}.png`,
  name,
  mime: 'image/png',
  width,
  height,
  ...extra,
})
const product = (types: string[], assets: Asset[]): Product =>
  parseProduct({
    id: 'p',
    schemaVersion: SCHEMA_VERSION,
    revision: 0,
    name: 'N',
    tagline: 'T',
    types,
    brand: { primary: '#112233', accent: '#445566', logoAssetId: 'logo' },
    assets: [{ ...file(99, 'logo.png', 1024, 1024), id: 'logo', kind: 'logo' }, ...assets],
    documents: {},
    cinematics: {},
  })
const [appStore, play] = [kitById('app-store')!, kitById('play-store')!]
const phone = (n: number) => file(n, `phone-${n}.png`, 1206, 2622)
const [outer, inner] = [file(11, 'outer.png', 1398, 2034), file(12, 'inner.png', 2853, 2007)]
const duo = product(['ios'], [phone(1), phone(2), phone(3), outer, inner])
const android = product(
  ['android'],
  [
    ...[1, 2, 3].map((n) => file(n, `phone-${n}.png`, 1080, 2340)),
    file(21, 'cover.png', 1248, 1972),
    file(22, 'open.png', 2448, 1848),
    file(23, 'square.png', 2106, 2106),
  ],
)
const template = (kit: Kit, id?: string) => {
  const all = templatesFor(kit.id)
  return id ? all.find((t) => t.id === id)! : all[0]!
}
const names = (p: Product, kit: Kit, t: Template, doc: KitDocument = emptyDocument(t.id)) =>
  Object.fromEntries(
    describePlan(p, plan(p, kit, t, doc)).map((a) => [
      a.id,
      a.pictures.map((x) => Object.values(x.screens).map((s) => s.shows)),
    ]),
  )
const filesOf = (p: Product, kit: Kit, id?: string) => {
  const t = template(kit, id)
  return plan(p, kit, t, emptyDocument(t.id)).artifacts.flatMap((a) =>
    a.scenes.flatMap((s) => s.frames.flatMap((f) => f.file ?? [])),
  )
}

describe('a capture from a folding phone', () => {
  it('is told by its size, and by nothing else can a tablet’s be taken for one', () => {
    const kinds = (p: Product) => p.assets.slice(1).map((a) => shapeOfAsset(p, a))
    expect(kinds(duo)).toEqual(['phone', 'phone', 'phone', 'cover', 'inner'])
    expect(kinds(android)).toEqual(['phone', 'phone', 'phone', 'cover', 'inner', 'inner'])
    expect(kinds(product(['ios'], [file(1, 'ipad.png', 2064, 2752)]))).toEqual(['tablet'])
    // A square window of a browser is no phone.
    expect(kinds(product(['web'], [file(1, 'page.png', 2000, 2000)]))).toEqual(['desktop'])
  })
  it('can be put right by hand, which another file in its place keeps', () => {
    const wrong = product(['android'], [file(1, 'mine.png', 1840, 2208)])
    const right = withScreenKind(wrong, 'a1', 'cover')
    expect(shapeOfAsset(right, right.assets[1]!)).toBe('cover')
    const next = withFile(right, 'a1', file(5, 'new.png', 1840, 2208))
    expect(shapeOfAsset(next, next.assets[1]!)).toBe('cover')
    expect(withScreenKind(right, 'a1', undefined)).toEqual(wrong)
  })
})

describe('pictures of a folding phone in the stores', () => {
  it('stay out of the way until there is a capture from one', () => {
    const plain = product(['ios'], [phone(1), phone(2)])
    expect(filesOf(plain, appStore).filter((f) => f.startsWith('duo'))).toEqual([])
    expect(filesOf(product(['android'], [phone(1), phone(2)]), play).filter((f) => f.startsWith('fold'))).toEqual([])
  })
  it('say what would bring them', () => {
    const t = template(appStore, 'clean')
    const needs = (p: Product, from: Template) =>
      Object.fromEntries(describePlan(p, plan(p, appStore, from, emptyDocument(t.id))).map((a) => [a.id, a.needs]))
    const plain = needs(product(['ios'], [phone(1)]), t)
    expect(plain['duo-outer']).toBe('a screenshot from the outer screen of a folding phone')
    expect(plain['duo-inner']).toBe('a screenshot from the inner screen of a folding phone')
    expect(plain['iphone-large']).toBeUndefined()
    // One made before there were such pictures has none to show the captures in.
    const old = { ...t, artifacts: { ...t.artifacts, 'duo-outer': [] } }
    expect(needs(duo, old)['duo-outer']).toBe('a template that has them')
    expect(needs(duo, t)['duo-outer']).toBeUndefined()
  })
  it('take the captures of their own screen, and leave the phone pictures theirs', () => {
    const shown = names(duo, appStore, template(appStore, 'clean'))
    const seen = (id: string) => new Set(shown[id]!.flat())
    expect(seen('iphone-large')).toEqual(new Set(['phone-1.png', 'phone-2.png', 'phone-3.png', null]))
    expect(seen('duo-outer')).toEqual(new Set(['outer.png', null]))
    expect(seen('duo-inner')).toEqual(new Set(['inner.png', null]))
  })
  it.each(templatesFor('play-store').map((t) => [t.id, t] as const))('are complete for Google in %s', (_, t) => {
    const planned = plan(android, play, t, emptyDocument(t.id))
    const files = planned.artifacts.flatMap((a) => a.scenes.flatMap((s) => s.frames.flatMap((f) => f.file ?? [])))
    for (const of of ['fold-square', 'fold-wide', 'fold-outer'])
      expect(
        files.some((f) => f.startsWith(of)),
        of,
      ).toBe(true)
    expect(planned.issues.filter((i) => i.rule === 'set')).toEqual([])
  })
  it('say what is missing, since Google takes them only together', () => {
    const half = { ...android, assets: android.assets.filter((a) => a.name !== 'cover.png') }
    const t = template(play)
    const [issue] = plan(half, play, t, emptyDocument(t.id)).issues.filter((i) => i.rule === 'set')
    expect(issue?.message).toMatch(/10:16|outer/i)
  })
})

describe('a folding phone in place of another device', () => {
  const clean = template(appStore, 'clean')
  const doc = emptyDocument(clean.id)
  const at = (d: KitDocument) => {
    const { artifact, scenes: all } = plan(duo, appStore, clean, d).artifacts.find(
      (a) => a.artifact.id === 'iphone-large',
    )!
    const { job } = all[0]!
    const layer = job.scene.layers.find((l) => l.type === 'screen')!
    if (layer.type !== 'screen') throw new Error('no screen')
    const place = placeOf(clean, artifact, job.scene.id, layer)
    return { artifact, layer, place, shows: assetForLayer(appStore, duo, artifact, d, layer, place)?.name }
  }
  const on = (device: DeviceId, d = doc) => withDevices(duo, appStore, clean, d, 'phone', { device })
  it('takes every picture of a kind, shows the capture of the screen that is on, and gives the old one back', () => {
    expect(at(doc).shows).toBe('phone-1.png')
    expect(at(on('iphone-duo')).shows).toBe('outer.png')
    expect(at(on('iphone-duo-open')).shows).toBe('inner.png')
    const phones = placedIn(plan(duo, appStore, clean, on('iphone-duo-open'))).filter((p) => p.kind === 'phone')
    expect(phones.length).toBeGreaterThan(1)
    expect(inCommon(phones)).toMatchObject({ device: 'iphone-duo-open', fold: 180, shape: 'inner' })
    const back = withDevices(duo, appStore, clean, on('iphone-duo'), 'phone', { device: null })
    expect(plan(duo, appStore, clean, back)).toEqual(plan(duo, appStore, clean, doc))
  })
  it('keeps a choice for each screen', () => {
    let d = doc
    const choose = (id: string) => {
      const { artifact, layer, place } = at(d)
      d = withScreen(appStore, d, artifact, layer.slot, place, id)
    }
    choose('a3')
    d = on('iphone-duo', d)
    choose('a1')
    expect(at(d).shows).toBe('phone-1.png')
    d = on('iphone-duo-open', d)
    expect(at(d).shows).toBe('inner.png')
    expect(at(on('iphone-duo', d)).shows).toBe('phone-1.png')
    expect(at(on('iphone-pro', d)).shows).toBe('phone-3.png')
  })
  it('warns where a store asks for pictures of another device', () => {
    const rules = (d: KitDocument) => plan(duo, appStore, clean, d).issues.map((i) => i.rule)
    expect(rules(doc)).not.toContain('other-device')
    expect(rules(on('iphone-duo-open'))).toContain('other-device')
  })
  it('stays whole in the picture, whatever stood there', () => {
    for (const kit of [appStore, play])
      for (const t of templatesFor(kit.id)) {
        const p = kit === play ? android : duo
        for (const device of kit === play
          ? (['android-fold', 'android-fold-open'] as const)
          : (['iphone-duo', 'iphone-duo-open'] as const)) {
          const swapped = withDevices(p, kit, t, emptyDocument(t.id), 'phone', { device })
          for (const { key, artifact, layer } of placedIn(plan(p, kit, t, swapped)).filter((x) => x.kind === 'phone')) {
            if (artifact.screen !== 'phone' || layer.device !== device) continue
            expect(layer.h, key).toBeGreaterThan(0.09)
            expect(layer.y, key).toBeGreaterThanOrEqual(0)
            expect(layer.y + layer.h!, key).toBeLessThanOrEqual(1)
          }
        }
      }
  })
  it('opens as far as asked for, and a template saved from it keeps that', () => {
    const open = withDevices(duo, appStore, clean, on('iphone-duo-open'), 'phone', { fold: 120 })
    expect(at(open).layer.fold).toBe(120)
    // Another screen starts as it comes: how far the last one was open says nothing about it.
    expect(at(on('iphone-duo', open)).layer.fold).toBeUndefined()
    const mine = savedTemplate(appStore, clean, open, { id: 'my-open', name: 'Open' })
    const [scene] = mine.artifacts['iphone-large']!
    expect(scene!.layers.find((l) => l.type === 'screen')).toMatchObject({ device: 'iphone-duo-open', fold: 120 })
  })
  it('takes up as much room in a mockup as the device before, and gives it back', () => {
    const t = template(MOCKUPS, 'solo')
    const first = (d: KitDocument) => placedIn(plan(duo, MOCKUPS, t, d))[0]!
    const swapped = withDevices(duo, MOCKUPS, t, emptyDocument(t.id), 'phone', { device: 'iphone-duo-open' })
    expect(first(swapped).device).toBe('iphone-duo-open')
    expect(first(swapped).layer.w).toBeGreaterThan(first(emptyDocument(t.id)).layer.w)
    const back = withDevices(duo, MOCKUPS, t, swapped, 'phone', { device: null })
    expect(first(back).layer.w).toBeCloseTo(first(emptyDocument(t.id)).layer.w)
  })
})

describe('changes by an agent', () => {
  const kits = (change: unknown, p = duo, kit = 'app-store') => applyChange(p, { kits: { [kit]: change } })
  const devices = (p: Product, id: string) => {
    const kit = kitById(id)!
    const planned = plan(p, kit, templateOf(p, kit)!, p.documents[id]!)
    return describePlan(p, planned).flatMap((a) => a.pictures.flatMap((x) => Object.values(x.screens)))
  }
  it('put a folding phone in all pictures of a kind and open it', () => {
    const next = kits({ use: { phone: 'iphone-duo-open' }, fold: 130 })
    const all = devices(next, 'app-store').filter((s) => s.device === 'iphone-duo-open')
    expect(all.length).toBeGreaterThan(5)
    expect(new Set(all.map((s) => s.fold))).toEqual(new Set([130]))
    expect(kits({ use: { phone: 'iphone-duo-open' }, fold: 130 }, next)).toEqual(next)
  })
  it('are refused with what is possible', () => {
    expect(() => kits({ use: { phone: 'android-fold' } })).toThrow(/does not belong/)
    expect(() => kits({ fold: 120 }, product(['ios'], [phone(1)]))).toThrow(/no picture of .* shows a folding phone/)
    expect(() => kits({ use: { phone: 'iphone-duo-open' }, fold: 10 })).toThrow(/40.*180/)
    expect(() => kits({ fold: 200 })).toThrow()
    expect(() => applyChange(duo, { captures: { 'outer.png': { screen: 'watch' } } })).toThrow(/cover/)
  })
  it('say which screen a file came from', () => {
    const next = applyChange(duo, { captures: { 'phone-1.png': { screen: 'cover' } } })
    expect(next.assets[1]!.screen).toBe('cover')
    expect(applyChange(next, { captures: { 'phone-1.png': { screen: null } } })).toEqual(duo)
  })
})

describe('a folding phone in a film', () => {
  const film = films.find((f) => f.id === 'turntable')!
  const change = (p: Product, cinematics: object) => applyChange(p, { cinematics: { film: film.id, ...cinematics } })
  const shown = (p: Product) => describeFilm(planFilm(p, filmOf(p), p.cinematics))
  const [slot] = Object.keys(shown(change(duo, {})).screens)
  it('shows the capture of the screen that is on', () => {
    expect(shown(change(duo, {})).screens[slot!]).toBe('phone-1.png')
    expect(shown(change(duo, { use: { phone: 'iphone-duo' } })).screens[slot!]).toBe('outer.png')
    const open = change(duo, { use: { phone: 'iphone-duo-open' }, fold: 100 })
    expect(shown(open).screens[slot!]).toBe('inner.png')
    const [device] = planFilm(open, filmOf(open), open.cinematics).job.film.devices
    expect(device).toMatchObject({ device: 'iphone-duo-open', fold: 100 })
  })
  it('keeps a choice for each screen, and a film saved from it keeps the device and the angle', () => {
    let p = change(duo, { use: { phone: 'iphone-duo-open' }, fold: 100 })
    p = change(p, { screens: { [slot!]: 'phone-2.png' } })
    expect(shown(p).screens[slot!]).toBe('phone-2.png')
    const key = placeInFilm(film, p.cinematics, slot!)
    expect(key).toBe(`${slot}~inner@${film.id}`)
    expect(inFilm(film, slot!)).toBe(`${slot}@${film.id}`)
    expect(shown(change(p, { use: { phone: 'iphone-duo' } })).screens[slot!]).toBe('outer.png')
    const mine = savedFilm(film, p.cinematics, { id: 'my-open', name: 'Open' })
    expect(mine.devices[0]).toMatchObject({ device: 'iphone-duo-open', fold: 100 })
    expect(isFilmChanged(film, p.cinematics)).toBe(true)
  })
  it('stands where the phone of a mockup stood, and lies where that lay', () => {
    const foot = (t: Template, device?: DeviceId) => {
      const kit = MOCKUPS
      const base = emptyDocument(t.id)
      const doc = device ? withDevices(duo, kit, t, base, 'phone', { device }) : base
      const { artifact, scenes } = plan(duo, kit, t, doc).artifacts[0]!
      const { width, height } = artifact.size
      return scenes[0]!.job.scene.layers.flatMap((l) => {
        if (l.type !== 'screen' || !l.h || !l.id.includes('phone')) return []
        const tall = Math.min(l.h, (l.w * width) / screenOf(l.device!) / height)
        return [{ middle: l.y + l.h / 2, foot: l.y + l.h / 2 + tall / 2 }]
      })
    }
    for (const id of ['tablet-phone', 'solo']) {
      const t = template(MOCKUPS, id)
      const [phoneFoot] = foot(t)
      for (const device of ['iphone-duo', 'iphone-duo-open'] as const) {
        const [now] = foot(t, device)
        expect(now!.foot, `${id} ${device}`).toBeCloseTo(phoneFoot!.foot, 2)
        expect(now!.middle).toBeGreaterThan(phoneFoot!.middle)
      }
    }
    // Phones that lie or float at an angle keep their middle.
    const lying = template(MOCKUPS, 'flat-lay')
    const middles = (doc: KitDocument) =>
      placedIn(plan(duo, MOCKUPS, lying, doc)).map(({ layer: l }) => Math.round((l.y + l.h! / 2) * 1e6))
    const base = emptyDocument(lying.id)
    expect(middles(withDevices(duo, MOCKUPS, lying, base, 'phone', { device: 'iphone-duo-open' }))).toEqual(
      middles(base),
    )
  })
  it('gets room beside the words of a film, and no other device changes the camera', () => {
    const story = stories.find((s) => s.id === 'story')!
    const id = story.devices[0]!.id
    // As many captures from each screen, since a film has a scene for each.
    const said = { headline: 'Said' }
    const told = product(
      ['ios'],
      [1, 2, 3].flatMap((n) => [
        { ...phone(n), ...said },
        file(n + 10, `outer-${n}.png`, 1398, 2034, said),
        file(n + 20, `inner-${n}.png`, 2853, 2007, said),
      ]),
    )
    const shots = (device: DeviceId, fold?: number) =>
      planFilm(told, story, { ...duo.cinematics, devices: { [inFilm(story, id)]: { device, fold } } }).job.film.shots
    const fill = (all: ReturnType<typeof shots>) => all.map((s) => s.from.fill)
    const [plain, shut, open] = [shots('iphone'), shots('iphone-duo'), shots('iphone-duo-open')]
    for (const [i, s] of plain.entries()) {
      expect(fill(shut)[i]!).toBeLessThan(s.from.fill)
      expect(fill(open)[i]!).toBeLessThan(fill(shut)[i]!)
    }
    // A scene still goes on where the one before it ended.
    for (const all of [plain, shut, open])
      for (const [i, s] of all.entries())
        if (s.id === 'two' || s.id === 'three' || s.id === 'four') expect(s.from).toEqual(all[i - 1]!.to)
    // Kept as a film of one's own, it is the same film, and does not step back twice.
    const doc = { ...duo.cinematics, devices: { [inFilm(story, id)]: { device: 'iphone-duo-open' as const } } }
    const mine = savedFilm(story, doc, { id: 'my-wide', name: 'Wide' })
    expect(planFilm(told, mine, duo.cinematics).job.film.shots.map((s) => [s.from, s.to])).toEqual(
      open.map((s) => [s.from, s.to]),
    )
    // Films without words are framed by the device as it is.
    const turntable = films.find((f) => f.id === 'turntable')!
    expect(
      savedFilm(
        turntable,
        { ...duo.cinematics, devices: { [inFilm(turntable, 'phone')]: { device: 'iphone-duo-open' } } },
        turntable,
      ).shots,
    ).toEqual(turntable.shots)
  })
  it('stands in every film and scene that has a phone', () => {
    for (const f of [...films, ...scenes]) {
      if (!f.devices.some((d) => d.slot.startsWith('phone'))) continue
      for (const device of ['iphone-duo', 'iphone-duo-open'] as const) {
        const base = f.kit ? studioDocument(duo) : duo.cinematics
        const changes = Object.fromEntries(
          f.devices.filter((d) => d.slot.startsWith('phone')).map((d) => [inFilm(f, d.id), { device }]),
        )
        const planned = planFilm(duo, f, { ...base, devices: changes })
        const cast = planned.job.film.devices.filter((d) => foldingOf(d.device))
        expect(
          cast.map((d) => d.device),
          f.id,
        ).toContain(device)
        // Only the captures of its own screen, or none at all.
        for (const d of cast) {
          const asset = planned.media[d.slot]
          if (asset) expect(asset.name, `${f.id} ${d.slot}`).toBe(device === 'iphone-duo' ? 'outer.png' : 'inner.png')
        }
      }
    }
  })
})
