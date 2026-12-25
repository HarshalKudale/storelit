import { allFilms, bothMoved, type Film, NOT_MOVED, scenes } from '@storelit/films'
import { MOCKUPS } from '@storelit/kits'
import { type Asset, type Product, parseProduct, SCHEMA_VERSION } from '@storelit/schema'
import { templatesFor } from '@storelit/templates'
import { describe, expect, it } from 'vitest'
import {
  applyChange,
  asItCame,
  describeScene,
  emptyDocument,
  type Fault,
  filmOf,
  inFilm,
  isFilmChanged,
  isOwn,
  listFilms,
  listScenes,
  mergedProduct,
  movedOn,
  plan,
  planScene,
  readFilm,
  type Standing,
  savedFilm,
  sceneOf,
  skippedIn,
  standOf,
  studioDocument,
  templateOf,
  toldToAgent,
  toldToPeople,
  twinOf,
  withFilmKept,
  withMoved,
  withoutAngles,
  withoutFilmChanges,
  withSkipped,
  withStudioDocument,
} from './index'

const file = (n: number, name: string, width = 1080, height = 2340, platform?: 'ios' | 'android'): Asset => ({
  id: `a${n}`,
  kind: name.endsWith('.mp4') ? 'recording' : 'screenshot',
  orientation: width > height ? 'landscape' : 'portrait',
  hash: String(n).repeat(64),
  file: `${String(n).repeat(64)}.${name.split('.')[1]}`,
  name,
  mime: name.endsWith('.mp4') ? 'video/mp4' : 'image/png',
  width,
  height,
  ...(platform ? { platform } : {}),
})
const product = (assets: Asset[], types = ['android']): Product =>
  parseProduct({
    id: 'p',
    schemaVersion: SCHEMA_VERSION,
    revision: 0,
    name: 'Loam',
    tagline: '',
    types,
    brand: { primary: '#112233', accent: '#445566' },
    assets,
    documents: {},
    cinematics: {},
  })
const phones = product([file(1, 'tour.mp4'), file(2, 'home.png'), file(3, 'plan.png')])
const byId = (id: string) => scenes.find((s) => s.id === id)!

describe('a studio picture', () => {
  it('shows screenshots before recordings, and is written in three sizes', () => {
    const planned = planScene(phones, byId('leaf-shade'))
    expect(planned.media['phone.1']?.name).toBe('home.png')
    expect(describeScene(planned).files).toEqual([
      'leaf-shade-wide.png (3840×2160)',
      'leaf-shade-square.png (2880×2880)',
      'leaf-shade-tall.png (2400×3000)',
    ])
  })
  it('says what is missing, and comes after those that miss nothing', () => {
    expect(planScene(phones, byId('plinth')).missing).toBe('needs a screenshot for “Dell XPS Style”, 2880 × 1800')
    const missing = listScenes(phones).map((s) => !!s.missing)
    expect(missing).toEqual([...missing].sort())
    // A product is shown a simple one until someone chooses.
    expect(sceneOf(phones)).toBeUndefined()
  })
  it('has the devices of the platform its captures came from', () => {
    const planned = planScene(product([file(1, 'home.png')], ['ios']), byId('night-edge'))
    expect(planned.job.film.devices[0]!.device).toMatch(/^iphone/)
    expect(planned.issues[0]!.message).toContain('this picture')
  })
})

describe('changing it', () => {
  it('leaves the film on show and the settings of films alone', () => {
    const before = applyChange(phones, { cinematics: { film: 'hero', resolution: '4k', formats: ['wide'] } })
    const after = applyChange(before, {
      kits: {
        mockups: { template: 'night-edge', look: 'dark', formats: ['square'], theme: { ground: '#101014' } },
      },
    })
    expect(sceneOf(after)!.id).toBe('night-edge')
    expect(filmOf(after).id).toBe('hero')
    expect(after.cinematics).toMatchObject({ filmId: 'hero', resolution: '4k', skip: before.cinematics.skip })
    const planned = planScene(after, sceneOf(after)!)
    expect(planned.files.map((f) => f.name)).toEqual(['edge-of-night-square.png'])
    expect(planned.job.film.stage.look).toBe('dark')
    expect(planned.job.film.theme.ground).toBe('#101014')
    // It is still a project that can be read, also by an app that knows only the simple ones.
    expect(parseProduct(JSON.parse(JSON.stringify(after)))).toEqual(after)
  })
  it('is for the mockup on show when it names none', () => {
    const chosen = applyChange(phones, { kits: { mockups: { template: 'marble' } } })
    const next = applyChange(chosen, {
      kits: { mockups: { screens: { 'phone.1': 'plan.png' }, use: { phone: 'android-square' } } },
    })
    const { media, job } = planScene(next, sceneOf(next)!)
    expect([sceneOf(next)!.id, media['phone.1']?.name]).toEqual(['marble', 'plan.png'])
    expect(job.film.devices[0]!.device).toBe('android-square')
  })
  it('refuses names that are not there, and looks that are not for it', () => {
    const no = (change: unknown) => () => applyChange(phones, change)
    const mockup = (change: object) => no({ kits: { mockups: { template: 'marble', ...change } } })
    expect(mockup({ template: 'hero' })).toThrow(/no mockup "hero".*plinth.*solo/)
    expect(no({ cinematics: { film: 'plinth' } })).toThrow(/no film "plinth"/)
    expect(mockup({ look: 'flat' })).toThrow(/clean/)
    expect(mockup({ look: 'nice' })).toThrow(/^kits\.mockups\.look: .*clean/)
    expect(mockup({ devices: { phone: { device: 'brick' } } })).toThrow(
      /^kits\.mockups\.devices\.phone\.device: .*samsung/,
    )
    expect(no({ cinematics: { film: 'hero', look: 'clean' } })).toThrow(/soft/)
    // Each kind takes its own changes, and says which.
    expect(mockup({ layers: {} })).toThrow(/no "layers" here.*template, look/)
    expect(mockup({ template: 'solo', look: 'dark' })).toThrow(/no "look" here.*layers/)
    expect(no({ kits: { 'play-store': { look: 'dark' } } })).toThrow(/no "look" here.*layers/)
  })
  it('goes to a simple one and back without losing what was changed', () => {
    const changed = applyChange(phones, { kits: { mockups: { template: 'marble', theme: { ground: '#101014' } } } })
    const simple = applyChange(changed, { kits: { mockups: { template: 'solo', theme: { ground: '#ff0000' } } } })
    expect(sceneOf(simple)).toBeUndefined()
    expect(templateOf(simple, MOCKUPS)!.id).toBe('solo')
    const back = applyChange(simple, { kits: { mockups: { template: 'marble' } } })
    expect(planScene(back, sceneOf(back)!).job.film.theme.ground).toBe('#101014')
    expect(back.documents.mockups!.theme.solo).toMatchObject({ ground: '#ff0000' })
  })
  it('knows the choice of a project from when scenes had a place of their own', () => {
    const own = { ...emptyDocument('marble') }
    expect(sceneOf({ ...phones, documents: { studio: own } })!.id).toBe('marble')
    // A simple mockup that was chosen since, or before, is the one on show.
    expect(sceneOf({ ...phones, documents: { studio: own, mockups: emptyDocument('solo') } })).toBeUndefined()
  })
  it('has no name twice among all mockups', () => {
    const ids = [...scenes, ...templatesFor(MOCKUPS.id)].map((m) => m.id)
    expect(new Set(ids).size).toBe(ids.length)
  })
})

describe('moving a device', () => {
  const move = (p: Product, moved: object | null, template = 'leaf-shade', id = 'phone') =>
    applyChange(p, { kits: { mockups: { template, devices: { [id]: { moved } } } } })
  const movedIn = (p: Product, mine: Film[] = []) => planScene(p, sceneOf(p, mine)!).job.film.devices[0]!.moved
  const twice = { right: 1.2, near: -0.4, turn: -30, lean: 12 }

  it('is kept with the kits, where an app that knows nothing of it can read it', () => {
    const next = move(phones, twice)
    expect(movedIn(next)).toEqual(twice)
    expect(next.cinematics).toEqual(phones.cinematics)
    const { dx, dy, pose } = next.documents.studio!.layers['leaf-shade']!.phone!
    expect({ dx, dy, pose }).toEqual({ dx: 1.2, dy: -0.4, pose: { yaw: -30, pitch: 12, spin: 0 } })
    expect(parseProduct(JSON.parse(JSON.stringify(next)))).toEqual(next)
    expect(describeScene(planScene(next, sceneOf(next)!))).toMatchObject({ moved: { phone: twice } })
  })
  it('leaves the scene, its other devices, other scenes and films as they are', () => {
    const next = move(phones, twice)
    const { place } = byId('leaf-shade').devices[0]!
    expect(planScene(next, byId('leaf-shade')).job.film.devices[0]!.place).toEqual(place)
    expect(planScene(next, byId('night-edge')).job).toEqual(planScene(phones, byId('night-edge')).job)
    const filmed = applyChange(next, { cinematics: { film: 'hero', look: 'dark' } })
    expect(movedIn(filmed)).toEqual(twice)
    expect(parseProduct(JSON.parse(JSON.stringify(filmed)))).toEqual(filmed)
    // Something else that changes in the scene does not put it back.
    const lit = applyChange(next, {
      kits: { mockups: { look: 'dark', devices: { phone: { device: 'android-square' } } } },
    })
    expect(movedIn(lit)).toEqual(twice)
  })
  it('takes the place of an earlier move, and null puts the device back', () => {
    expect(movedIn(move(move(phones, twice), { right: 0.5 }))).toEqual({ right: 0.5, near: 0, turn: 0, lean: 0 })
    const back = move(move(phones, twice), null)
    expect(movedIn(back)).toBeUndefined()
    expect(isFilmChanged(byId('leaf-shade'), studioDocument(back))).toBe(false)
  })
  it('refuses what cannot be', () => {
    expect(() => move(phones, { up: 1 })).toThrow(/no "up" here.*right, near, turn, lean/)
    expect(() => move(phones, { lean: 5 }, 'plinth', 'laptop')).toThrow(/"laptop" stands flat in plinth/)
    expect(() =>
      applyChange(phones, { cinematics: { film: 'hero', devices: { phone: { moved: { right: 1 } } } } }),
    ).toThrow(/no "moved" here/)
  })
  it('goes along into a scene of one’s own, which can be moved further and set back', () => {
    const scene = byId('leaf-shade')
    const changed = move(phones, twice)
    const saved = readFilm(
      JSON.parse(JSON.stringify(savedFilm(scene, studioDocument(changed), { id: 'my-shade', name: 'Shade' }))),
    )
    expect(saved.devices[0]).toMatchObject({ place: scene.devices[0]!.place, moved: twice })
    const next = withStudioDocument(changed, withFilmKept(studioDocument(changed), scene, saved))
    // It looks as before, and the one it was made from is as it came.
    expect(movedIn(next, [saved])).toEqual(twice)
    expect(isFilmChanged(scene, studioDocument(next))).toBe(false)
    expect(isFilmChanged(saved, studioDocument(next))).toBe(false)
    const further = applyChange(
      next,
      { kits: { mockups: { template: 'my-shade', devices: { phone: { moved: { right: 0.1, turn: 5 } } } } } },
      { scenes: [saved] },
    )
    expect(movedIn(further, [saved])).toEqual({ right: 1.3, near: -0.4, turn: -25, lean: 12 })
    const discarded = withStudioDocument(further, withoutFilmChanges(studioDocument(further), saved))
    expect(movedIn(discarded, [saved])).toEqual(twice)
  })
  it('is joined with what someone else changes meanwhile', () => {
    const base = move(phones, { right: 1 })
    const { value, clash } = mergedProduct(base, move(base, { right: 1, turn: 20 }), move(base, { right: 2 }))
    expect(clash).toBe(false)
    expect(movedIn(value)).toEqual({ right: 2, near: 0, turn: 20, lean: 0 })
  })
  it('is spoken of to people in their words, once for all sizes', () => {
    const found: Fault[] = [
      { is: 'cut', format: 'tall', device: 'phone', part: 0.4 },
      { is: 'cut', format: 'square', device: 'phone', part: 0.2 },
      { is: 'stuck', device: 'left-phone', other: 'block' },
      { is: 'held', device: 'phone', on: 'block', right: 1, near: 0 },
    ]
    const all = ['wide', 'square', 'tall'] as const
    expect(toldToPeople(found, all)).toEqual([
      'Phone: a part of its screen is outside the picture. (Portrait, Square)',
      'Left phone: stands partly inside “block”.',
    ])
    expect(toldToPeople(found, ['square', 'tall'])[0]).toBe('Phone: a part of its screen is outside the picture.')
    expect(toldToAgent(found[3]!)).toContain('"phone" stays on "block", so it was moved less far: "right" 1, "near" 0')
  })
})

describe('a scene of one’s own', () => {
  const mine = { ...byId('plinth'), id: 'my-block', name: 'Block' }
  it('is read like a film and offered beside ours, never among films', () => {
    expect(readFilm(JSON.parse(JSON.stringify(mine)))).toEqual(mine)
    expect(listScenes(phones, [mine]).map((s) => s.film.id)).toContain('my-block')
    const chosen = applyChange(phones, { kits: { mockups: { template: 'my-block' } } }, { scenes: [mine] })
    expect(sceneOf(chosen, [mine])!.id).toBe('my-block')
    expect(
      listFilms(phones)
        .map((f) => f.film.id)
        .sort(),
    ).toEqual(allFilms.map((f) => f.id).sort())
  })
  it('keeps what was changed, and the first one goes back to how it came', () => {
    const scene = byId('night-edge')
    const changed = applyChange(phones, {
      kits: { mockups: { template: scene.id, look: 'glow', theme: { accent: '#ff0000' } } },
    })
    const doc = studioDocument(changed)
    const saved = savedFilm(scene, doc, { id: 'my-red', name: 'Red' })
    expect(saved).toMatchObject({ kit: 'studio', stage: { look: 'glow' }, theme: { accent: '#ff0000' } })
    const next = withStudioDocument(changed, withFilmKept(doc, scene, saved))
    expect(sceneOf(next, [saved])!.id).toBe('my-red')
    expect(isFilmChanged(scene, studioDocument(next))).toBe(false)
  })
})

describe('a device that is turned, leaned or moved by hand', () => {
  const scene = scenes.find((s) => s.id === 'leaf-shade')!
  const [phone] = scene.devices
  const own = { ...phone!, moved: { right: 0.2, near: 0, turn: -4, lean: 9 } }
  const mine = { ...scene, devices: [own] }
  const doc = studioDocument(phones)
  const key = inFilm(mine, 'phone')
  /** Where it is asked to stand, as a planned film has it. */
  const asked = (d: typeof doc) => bothMoved(own.moved, d.moved?.[key] ?? NOT_MOVED)
  const step = (d: typeof doc, to: Standing) => withMoved(d, mine, own, movedOn(mine, own, asked(d), to))

  it('is told as it stands, and only what is further than the scene has it is kept', () => {
    expect(standOf(mine, own, asked(doc))).toEqual({
      turn: 10,
      turns: [-84, 76],
      lean: 9,
      leans: [0, 60],
      right: 0.2,
      near: 0,
    })
    const turned = step(doc, { turn: 30 })
    expect(turned.moved![key]).toEqual({ right: 0, near: 0, turn: 20, lean: 0 })
    const moved = step(turned, { right: 0.35, near: -0.1 })
    expect(moved.moved![key]).toEqual({ right: 0.15, near: -0.1, turn: 20, lean: 0 })
    expect(standOf(mine, own, asked(moved))).toMatchObject({ turn: 30, right: 0.35, near: -0.1 })
    // Back where the scene has it, nothing is left of it.
    const back = step(step(moved, { turn: 10 }), { right: 0.2, near: 0 })
    expect(back.moved![key]).toEqual(NOT_MOVED)
    expect(withStudioDocument(phones, { ...back, filmId: scene.id }).documents.studio?.layers).toEqual({})
  })
  it('is given back as it came in both layouts of a foldable, and the others keep theirs', () => {
    const shut = byId('fold-clay')
    const layouts = [shut, twinOf(shut) as Film]
    const [one, other] = shut.devices
    const turned = { ...NOT_MOVED, turn: 20 }
    const all = { ...doc, devices: {}, moved: {}, slots: {}, starts: {} } as typeof doc
    expect(isOwn(all, layouts, one!.id)).toBe(false)
    const own = {
      ...all,
      devices: { [inFilm(shut, one!.id)]: { fold: 30, body: 'ink' }, [inFilm(shut, other!.id)]: { fold: 40 } },
      moved: Object.fromEntries(layouts.flatMap((f) => [one, other].map((d) => [inFilm(f, d!.id), turned]))),
      slots: Object.fromEntries(layouts.map((f) => [inFilm(f, f.devices.find((d) => d.id === one!.id)!.slot), 'a2'])),
    } as typeof doc
    // Also when only the layout that is not on show was changed.
    expect(isOwn({ ...all, moved: { [inFilm(layouts[1]!, one!.id)]: turned } }, layouts, one!.id)).toBe(true)
    const back = asItCame(own, layouts, one!.id)
    expect(isOwn(back, layouts, one!.id)).toBe(false)
    expect(back.slots).toEqual({})
    expect(back.devices).toEqual({ [inFilm(shut, one!.id)]: { body: 'ink' }, [inFilm(shut, other!.id)]: { fold: 40 } })
    expect(Object.keys(back.moved!)).toEqual(layouts.map((f) => inFilm(f, other!.id)))
    // While another phone keeps the picture in the layout for open ones, this one is held at the angle that it comes with.
    const held = asItCame(own, layouts, one!.id, 0)
    for (const f of layouts) expect(held.devices[inFilm(f, one!.id)]?.fold).toBe(0)
    // Once all are as they come, no angle is left. Anything else that was chosen for a phone stays.
    expect(withoutAngles(held, layouts).devices).toEqual({ [inFilm(shut, one!.id)]: { body: 'ink' } })
  })
  it('goes no further than it may, and comes back to where it was after a turn that pushed it', () => {
    expect(standOf(mine, own, asked(step(doc, { turn: 300 }))).turn).toBe(76)
    expect(standOf(mine, own, asked(step(doc, { lean: 300 }))).lean).toBe(60)
    expect(standOf(mine, own, asked(step(doc, { lean: -5 }))).lean).toBe(0)
    // What it stands on holds it at 1.1. The next turn starts from what was asked for, a push from where it is.
    const far = step(doc, { right: 2, near: 0 })
    expect(standOf(mine, own, asked(far), { right: 1.1, near: 0 }).right).toBe(1.1)
    expect(asked(step(far, { turn: 0 })).right).toBe(2)
  })
  it('leans only where it does not lie or stand on a base', () => {
    const [flat] = scenes.find((s) => s.id === 'marble')!.devices
    const marble = scenes.find((s) => s.id === 'marble')!
    expect(standOf(marble, flat!, NOT_MOVED)).toMatchObject({ turn: -18, turns: [-180, 180] })
    expect(standOf(marble, flat!, NOT_MOVED).lean).toBeUndefined()
    expect(movedOn(marble, flat!, NOT_MOVED, { lean: 20 }).lean).toBe(0)
  })
})

describe('the canvases that are left out', () => {
  const shot = file(1, 'a.png')
  it('are one choice for all mockups, in whatever light they stand', () => {
    const before = withStudioDocument(product([shot]), { ...studioDocument(product([shot])), filmId: 'leaf-shade' })
    const after = withSkipped(before, 'mockups', ['square', 'tall'])
    expect([skippedIn(after, 'mockups'), skippedIn(after, 'mockups', true)]).toEqual([
      ['square', 'tall'],
      ['square', 'tall'],
    ])
    expect(skippedIn(after, 'cinematics')).toEqual([])
    expect(planScene(after, scenes.find((f) => f.id === 'leaf-shade')!).files.map((f) => f.format)).toEqual(['wide'])
    const solo = templatesFor('mockups').find((t) => t.id === 'solo')!
    const { artifacts } = plan(after, MOCKUPS, solo, { ...after.documents.mockups!, templateId: 'solo' })
    expect(artifacts.map((a) => a.scenes[0]!.frames[0]!.enabled)).toEqual([true, false, false])
    // The mockup on show stays the same.
    expect(sceneOf(after)?.id).toBe('leaf-shade')
    expect(skippedIn(withSkipped(after, 'mockups', []), 'mockups', true)).toEqual([])
  })
  it('of films are kept apart from those of mockups', () => {
    const after = withSkipped(product([shot]), 'cinematics', ['wide'])
    expect([skippedIn(after, 'cinematics'), skippedIn(after, 'mockups')]).toEqual([['wide'], []])
  })
})
