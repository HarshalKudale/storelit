/** Folding phones: two screens on one device, each with a capture of its own, in pictures, mockups and films. */
import { type Film, films, scenes, stories } from '@storelit/films'
import { type Kit, kitById, MOCKUPS } from '@storelit/kits'
import {
  type Asset,
  type DeviceId,
  familyOf,
  type KitDocument,
  NO_EDIT,
  type Product,
  parseProduct,
  SCHEMA_VERSION,
  SCREENS,
  type Shape,
  shapeOf,
} from '@storelit/schema'
import { type Template, templatesFor } from '@storelit/templates'
import { describe, expect, it } from 'vitest'
import {
  applyChange,
  choicesAt,
  describeFilm,
  describePlan,
  emptyDocument,
  filmOf,
  filmOnOther,
  hasScreen,
  inCommon,
  inFilm,
  isFilmChanged,
  isFor,
  listFilms,
  listScenes,
  mockupOnOther,
  onePerPair,
  placedIn,
  placesOf,
  plan,
  planFilm,
  savedFilm,
  savedTemplate,
  shapeOfAsset,
  studioDocument,
  templateOf,
  templatesOf,
  withDevices,
  withFile,
  withFilmKept,
  withPlacesOf,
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

const SWAPS: Record<Shape, DeviceId> = {
  phone: 'iphone-notch',
  tablet: 'ipad',
  desktop: 'macbook-pro',
  cover: 'iphone-duo',
  inner: 'iphone-duo-open',
}
describe('devices of a kit', () => {
  const clean = template(appStore, 'clean')
  const doc = emptyDocument(clean.id)
  const placed = (d: KitDocument, t = clean, p = duo, kit = appStore) => placedIn(p, kit, t, d)
  it('are known by what each place was made for, whatever stands there now', () => {
    const before = placed(doc)
    expect(new Set(before.map((p) => p.kind))).toEqual(new Set(['phone', 'tablet', 'cover', 'inner']))
    const next = withDevices(duo, appStore, clean, doc, 'phone', { device: 'iphone-notch' })
    const after = placed(next)
    expect(after.map((p) => [p.own, p.kind])).toEqual(before.map((p) => [p.own, p.kind]))
    for (const p of after) expect(p.device).toBe(p.kind === 'phone' ? 'iphone-notch' : p.own)
    const back = withDevices(duo, appStore, clean, next, 'phone', { device: null })
    expect(plan(duo, appStore, clean, back)).toEqual(plan(duo, appStore, clean, doc))
  })
  it('open as far as asked for, and a template saved from it keeps that', () => {
    const open = withDevices(duo, appStore, clean, doc, 'inner', { fold: 120 })
    const folds = placed(open).filter((p) => p.kind === 'inner')
    expect(inCommon(folds)).toMatchObject({ device: 'iphone-duo-open', fold: 120, shape: 'inner' })
    const mine = savedTemplate(appStore, clean, open, { id: 'my-open', name: 'Open' })
    const kept = mine.artifacts['duo-inner']!.flatMap((s) => s.layers.filter((l) => l.type === 'screen' && l.pose))
    expect(kept.length).toBeGreaterThan(0)
    for (const l of kept) expect(l).toMatchObject({ device: 'iphone-duo-open', fold: 120 })
  })
  it('swapped for another category by an earlier version stay as they were', () => {
    // 0.1.0 let a tablet stand where a phone was made for. It had no foldables.
    for (const [kit, t, p] of [
      [appStore, clean, duo],
      [play, template(play), android],
      [MOCKUPS, template(MOCKUPS, 'solo'), duo],
    ] as const) {
      const base = emptyDocument(t.id)
      const before = placedIn(p, kit, t, base).filter((x) => x.kind === 'phone')
      expect(before.length).toBeGreaterThan(0)
      const old = {
        ...base,
        layers: { [t.id]: Object.fromEntries(before.map((x) => [x.key, { ...NO_EDIT, device: 'ipad' as const }])) },
      }
      const now = placedIn(p, kit, t, old).filter((x) => x.kind === 'phone')
      for (const [i, x] of now.entries()) {
        const { device, ...rest } = x.layer
        // An iPad never stood in Google's pictures: the Android tablet does for it.
        expect(device).toBe(kit === play ? 'android-tablet' : 'ipad')
        const { device: _, ...was } = before[i]!.layer
        expect(rest).toEqual(was)
      }
      const shows = (d: KitDocument) => plan(p, kit, t, d).artifacts.flatMap((a) => a.scenes.map((s) => s.job.screens))
      // Another change to the project leaves them alone, and refuses nothing.
      const saved = parseProduct({ ...p, documents: { [kit.id]: old } })
      const next = applyChange(saved, { name: 'Other', kits: { [kit.id]: { theme: { ground: '#102030' } } } })
      expect(next.documents[kit.id]!.layers).toEqual(old.layers)
      // A mockup of a tablet always asked for a tablet's captures.
      if (kit !== MOCKUPS) expect(shows(old)).toEqual(shows(base))
    }
  })
})

describe('a mockup and a film for each screen of a foldable', () => {
  const pairs = [...films, ...stories, ...scenes, ...templatesFor('mockups')].filter((m) => m.otherScreen)
  const everything = [...films, ...stories, ...scenes, ...templatesFor('mockups')]
  const places = (m: (typeof everything)[number]) =>
    'shots' in m
      ? [m.devices.map((d) => d.id), m.shots.map((s) => s.id)]
      : Object.entries(m.artifacts).map(([id, all]) => [id, all.map((s) => s.layers.map((l) => l.id))])
  it('come in pairs that hold the same places under the same names', () => {
    expect(pairs.length).toBe(30)
    for (const m of pairs) {
      const other = everything.find((o) => o.id === m.otherScreen)!
      expect(other?.otherScreen, m.id).toBe(m.id)
      expect(other.name).toBe(m.name)
      expect(places(other), m.id).toEqual(places(m))
      expect(new Set(placesOf(m).flat()), m.id).toEqual(
        new Set(m.id.endsWith('-open') ? ['iphone-duo-open', 'android-fold-open'] : ['iphone-duo', 'android-fold']),
      )
    }
  })
  it('are the only ones with foldables, and hold nothing else', () => {
    for (const m of everything) {
      const folds = hasScreen(m, 'cover') || hasScreen(m, 'inner')
      expect(
        placesOf(m)
          .flat()
          .every((id) => id.includes('fold') || id.includes('duo')),
        m.id,
      ).toBe(folds)
      expect(m.id.startsWith('fold-'), m.id).toBe(folds)
    }
  })
  it('are one thing on a list: the chosen one, or else the one that has its captures', () => {
    const list = films.filter((f) => f.id.startsWith('fold-cascade'))
    const ids = (chosen: string | undefined, lacking: string[]) =>
      onePerPair(
        list,
        (f) => f,
        chosen,
        (f) => lacking.includes(f.id),
      ).map((f) => f.id)
    expect(ids(undefined, [])).toEqual(['fold-cascade'])
    expect(ids(undefined, ['fold-cascade'])).toEqual(['fold-cascade-open'])
    expect(ids('fold-cascade', ['fold-cascade'])).toEqual(['fold-cascade'])
    expect(ids('fold-cascade-open', [])).toEqual(['fold-cascade-open'])
    const unfold = films.filter((f) => f.id === 'fold-open')
    expect(
      onePerPair(
        unfold,
        (f) => f,
        undefined,
        () => true,
      ),
    ).toEqual(unfold)
  })
  it('take colours, light, words and phones along to the other screen, and leave captures and angles', () => {
    const [from, to] = ['fold-story', 'fold-story-open'].map((id) => stories.find((f) => f.id === id)!) as [Film, Film]
    const key = (f: Film, name: string) => inFilm(f, name)
    const doc = {
      ...duo.cinematics,
      filmId: from.id,
      theme: { [from.id]: { accent: '#ff0000' } },
      looks: { [from.id]: 'soft' },
      words: { [key(from, 'title.one')]: 'Hello', [key(to, 'title.two')]: 'Old' },
      slots: { [key(from, 'cover.1')]: 'a11' },
      devices: { [key(from, 'phone')]: { device: 'iphone-duo' as const, body: '#aabbcc', fold: 90 } },
    }
    const next = filmOnOther(doc, from, to)
    expect(next).toMatchObject({
      filmId: to.id,
      theme: { [to.id]: { accent: '#ff0000' } },
      looks: { [to.id]: 'soft' },
      slots: doc.slots,
    })
    expect(next.words).toEqual({ [key(from, 'title.one')]: 'Hello', [key(to, 'title.one')]: 'Hello' })
    expect(next.devices[key(to, 'phone')]).toEqual({ device: 'iphone-duo-open', body: '#aabbcc' })
    expect(next.devices[key(from, 'phone')]).toEqual(doc.devices[key(from, 'phone')])
    const [solo, open] = ['fold-one', 'fold-one-open'].map((id) => template(MOCKUPS, id)) as [Template, Template]
    const chosen = withDevices(duo, MOCKUPS, solo, emptyDocument(solo.id), 'cover', { device: 'iphone-duo', fold: 60 })
    const over = mockupOnOther(chosen, solo, open)
    expect(over.templateId).toBe(open.id)
    expect(placedIn(duo, MOCKUPS, open, over).map((p) => [p.device, p.layer.fold])).toEqual(
      Array(3).fill(['iphone-duo-open', undefined]),
    )
    expect(mockupOnOther(over, open, solo).layers[solo.id]).toEqual(
      Object.fromEntries(Object.entries(chosen.layers[solo.id]!).map(([k, { fold: _, ...edit }]) => [k, edit])),
    )
  })
  it('show only the captures of the screens that are on, and say which are missing', () => {
    for (const f of [...films, ...stories, ...scenes].filter((x) => x.id.startsWith('fold-'))) {
      const doc = f.kit ? studioDocument(duo) : duo.cinematics
      const opens = f.shots.some((s) => Object.values(s.moves).some((m) => m.from?.fold))
      expect(opens, f.id).toBe(['fold-open', 'fold-story-open'].includes(f.id))
      const own = opens ? ['outer.png', 'inner.png'] : [hasScreen(f, 'cover') ? 'outer.png' : 'inner.png']
      const media = Object.values(planFilm(duo, f, doc).media).flatMap((a) => (a ? [a.name] : []))
      expect(new Set(media), f.id).toEqual(new Set(own))
      const phones = product(['ios'], [phone(1), phone(2)])
      expect(planFilm(phones, f, doc).missing, f.id).toMatch(
        /screenshot from a foldable’s (outer|inner) screen, ideally/,
      )
    }
  })
  it('change nothing of what a product without a foldable opens on', () => {
    const plain = product(['android'], [phone(1), phone(2), phone(3)])
    expect(isFor(filmOf(plain), 'phone')).toBe(true)
    expect(isFor(templatesOf(plain, MOCKUPS, [])[0]!, 'phone')).toBe(true)
    const lists = [listFilms(plain, []).map((x) => x.film), listScenes(plain, []).map((x) => x.film)]
    for (const list of lists) {
      const at = list.findIndex((f) => f.id.startsWith('fold-'))
      expect(list.slice(0, at).some((f) => isFor(f, 'phone'))).toBe(true)
    }
  })
})

describe('changes by an agent', () => {
  const kits = (change: unknown, p = duo, kit = 'app-store') => applyChange(p, { kits: { [kit]: change } })
  const devices = (p: Product, id: string) => {
    const kit = kitById(id)!
    const planned = plan(p, kit, templateOf(p, kit)!, p.documents[id]!)
    return describePlan(p, planned).flatMap((a) => a.pictures.flatMap((x) => Object.values(x.screens)))
  }
  it('open the folding phones of a kit', () => {
    const next = kits({ fold: 130 })
    const all = devices(next, 'app-store').filter((s) => s.device === 'apple-duo' && s.fold !== 0)
    expect(all.length).toBeGreaterThan(1)
    expect(new Set(all.map((s) => s.fold))).toEqual(new Set([130]))
    expect(kits({ fold: 130 }, next)).toEqual(next)
  })
  it('swap a device for another of its size only', () => {
    const film = (id: string, cinematics: object) => () =>
      applyChange(duo, { cinematics: { film: id, ...cinematics } }).cinematics
    const mockup = (template: string, change: object) => () => kits({ template, ...change }, duo, 'mockups')
    const mixed: Record<string, Shape[]> = {}
    for (const f of [...films, ...stories])
      for (const own of SCREENS)
        for (const to of SCREENS) {
          const use = { [own]: SWAPS[to] }
          if (own === to && hasScreen(f, own)) {
            // A window on a desk is no laptop either.
            const alike = f.devices.some((d) => familyOf(d.device) === familyOf(SWAPS[to]))
            if (alike) expect(film(f.id, { use }), `${f.id} ${own}`).not.toThrow()
          } else if (f.devices.some((d) => shapeOf(d.device) === own && choicesAt(d).includes(SWAPS[to])))
            // One that was tried there.
            expect(film(f.id, { use }), `${f.id} ${own} ${to}`).not.toThrow()
          else if (hasScreen(f, own))
            expect(film(f.id, { use }), `${f.id} ${own} ${to}`).toThrow(/cannot stand where|Invalid option/)
          else if (own === 'cover' || own === 'inner')
            expect(film(f.id, { use }), `${f.id} ${own}`).toThrow(/has no place for|cannot stand|Invalid option/)
          mixed[f.id] = SCREENS.filter((s) => hasScreen(f, s))
        }
    expect(mixed['fold-cascade']).toEqual(['cover'])
    expect(film('turntable', { use: { phone: 'iphone-duo-open' } })).toThrow(/fold-revolve-open/)
    expect(film('fold-revolve', { use: { cover: 'iphone-duo-open' } })).toThrow(/fold-revolve-open/)
    expect(film('glide', { devices: { phone: { device: 'ipad' } } })).toThrow(/cannot stand where a phone does/)
    expect(film('fold-revolve', { devices: { phone: { device: 'iphone' } } })).toThrow(/a shut foldable/)
    expect(mockup('solo', { use: { phone: 'iphone-duo' } })).toThrow(/fold-one/)
    expect(mockup('solo', { layers: { 'wide/main/phone': { device: 'ipad' } } })).toThrow(/cannot stand/)
    expect(mockup('fold-one', { use: { cover: 'iphone-duo' }, fold: 60 })).not.toThrow()
    expect(mockup('fold-one', { layers: { 'wide/main/phone': { device: 'iphone' } } })).toThrow(/cannot stand/)
    expect(() => kits({ use: { phone: 'ipad' } })).toThrow(/cannot stand where a phone does/)
    expect(() => kits({ use: { watch: 'ipad' } })).toThrow(
      /no "watch" here. There are: phone, tablet, desktop, cover, inner/,
    )
  })
  it('are refused with what is possible', () => {
    expect(() => kits({ use: { cover: 'android-fold' } })).toThrow(/apple-duo/)
    expect(() => kits({ fold: 120 }, product(['ios'], [phone(1)]))).toThrow(/no picture of .* shows a folding phone/)
    expect(() => kits({ use: { inner: 'iphone-duo-open' }, fold: 200 })).toThrow()
    // Only a store's pictures keep each half to the angles at which its own screen is on.
    expect(() => kits({ use: { inner: 'iphone-duo-open' }, fold: 10 })).toThrow(/40.*180/)
    expect(() => applyChange(duo, { captures: { 'outer.png': { screen: 'watch' } } })).toThrow(/cover/)
  })
  it('go to the layout for the angle, by either of its names', () => {
    const chosen = (p: Product, kit: string) => p.documents[kit]!.templateId
    for (const [from, fold, to] of [
      ['fold-one-open', 10, 'fold-one'],
      ['fold-one', 90, 'fold-one'],
      ['fold-one', 91, 'fold-one-open'],
      ['fold-night', 120, 'fold-night-open'],
      ['fold-night-open', 0, 'fold-night'],
    ] as const) {
      const next = kits({ template: from, fold }, duo, 'mockups')
      expect(chosen(next, 'mockups'), `${from} ${fold}`).toBe(to)
      if (!to.startsWith('fold-one')) continue
      const planned = plan(next, MOCKUPS, template(MOCKUPS, to), next.documents.mockups!)
      const shown = describePlan(next, planned).flatMap((a) => a.pictures.flatMap((x) => Object.values(x.screens)))
      const capture = fold > 90 ? 'inner.png' : 'outer.png'
      expect(shown).toEqual(Array(3).fill({ shows: capture, device: 'apple-duo', fold }))
    }
    const film = (cinematics: object) => applyChange(duo, { cinematics }).cinematics.filmId
    expect(film({ film: 'fold-revolve', use: { cover: 'apple-duo' }, fold: 120 })).toBe('fold-revolve-open')
    expect(film({ film: 'fold-revolve-open', devices: { phone: { fold: 40 } } })).toBe('fold-revolve')
    expect(film({ film: 'fold-open', fold: 40 })).toBe('fold-open')
  })
  it('say which screen a file came from', () => {
    const next = applyChange(duo, { captures: { 'phone-1.png': { screen: 'cover' } } })
    expect(next.assets[1]!.screen).toBe('cover')
    expect(applyChange(next, { captures: { 'phone-1.png': { screen: null } } })).toEqual(duo)
  })
})

describe('a preset saved from an open or a shut one', () => {
  it('keeps the angles of all its phones, and the captures of both screens', () => {
    const more = { ...duo, assets: [...duo.assets, file(31, 'outer-2.png', 1398, 2034)] }
    const from = films.find((f) => f.id === 'fold-cascade-open')!
    const [first] = from.devices
    const p = applyChange(more, {
      cinematics: { film: from.id, devices: { [first!.id]: { fold: 20 } }, screens: { 'cover.1': 'outer-2.png' } },
    })
    // The other two are open, so the layout for open ones stays.
    expect(p.cinematics.filmId).toBe(from.id)
    const shownIn = (f: Film, doc: typeof p.cinematics) => {
      const { job, media } = planFilm(p, f, doc)
      return job.film.devices.map((d) => [d.device, d.fold, media[d.slot]?.name])
    }
    const was = shownIn(from, p.cinematics)
    expect(was[0]).toEqual(['iphone-duo', 20, 'outer-2.png'])
    expect(was.slice(1).every(([device, , name]) => device === 'iphone-duo-open' && name === 'inner.png')).toBe(true)
    const mine = savedFilm(from, p.cinematics, { id: 'my-cascade', name: 'Mine' })
    expect(shownIn(mine, withFilmKept(p.cinematics, from, mine))).toEqual(was)
    const two = template(MOCKUPS, 'fold-two-open')
    const q = applyChange(more, {
      kits: {
        mockups: {
          template: two.id,
          layers: { 'wide/main/front': { fold: 0 } },
          screens: { 'wide/main/front': 'outer-2.png' },
        },
      },
    })
    const doc = q.documents.mockups!
    expect(doc.templateId).toBe(two.id)
    const copy = savedTemplate(MOCKUPS, two, doc, { id: 'my-two', name: 'Mine' })
    const pictures = (t: Template, d: KitDocument) =>
      describePlan(q, plan(q, MOCKUPS, t, d)).map((a) => a.pictures.map((x) => x.screens))
    expect(pictures(two, doc)[0]![0]).toMatchObject({
      'wide/main/front': { shows: 'outer-2.png', device: 'apple-duo', fold: 0 },
      'wide/main/back': { shows: 'inner.png', device: 'apple-duo', fold: 180 },
    })
    expect(pictures(copy, { ...withPlacesOf(doc, two, copy.id), templateId: copy.id })).toEqual(pictures(two, doc))
  })
})

describe('a folding phone in a film', () => {
  const film = films.find((f) => f.id === 'fold-revolve-open')!
  it('opens as far as asked for, and a film saved from it keeps the device and the angle', () => {
    const p = applyChange(duo, {
      cinematics: {
        film: film.id,
        use: { inner: 'iphone-duo-open' },
        fold: 100,
        screens: { 'inner.1': 'phone-2.png' },
      },
    })
    const planned = planFilm(p, filmOf(p), p.cinematics)
    expect(describeFilm(planned).screens['inner.1']).toBe('phone-2.png')
    expect(planned.job.film.devices[0]).toMatchObject({ device: 'iphone-duo-open', fold: 100 })
    const mine = savedFilm(film, p.cinematics, { id: 'my-open', name: 'Open' })
    expect(mine.devices[0]).toMatchObject({ device: 'iphone-duo-open', fold: 100 })
    // It stands for itself: only the film it was made from has one for the other screen.
    expect(mine.otherScreen).toBeUndefined()
    expect(isFilmChanged(film, p.cinematics)).toBe(true)
  })
})
