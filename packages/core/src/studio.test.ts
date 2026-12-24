import { allFilms, scenes } from '@storelit/films'
import { MOCKUPS } from '@storelit/kits'
import { type Asset, type Product, parseProduct, SCHEMA_VERSION } from '@storelit/schema'
import { templatesFor } from '@storelit/templates'
import { describe, expect, it } from 'vitest'
import {
  applyChange,
  describeScene,
  emptyDocument,
  filmOf,
  isFilmChanged,
  listFilms,
  listScenes,
  planScene,
  readFilm,
  savedFilm,
  sceneOf,
  studioDocument,
  templateOf,
  withFilmKept,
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
    expect(planScene(phones, byId('plinth')).missing).toBe('needs a desktop screenshot')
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
    expect(planned.files.map((f) => f.name)).toEqual(['night-edge-square.png'])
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
      /^kits\.mockups\.devices\.phone\.device: .*android/,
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
