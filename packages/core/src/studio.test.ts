import { films, scenes } from '@storelit/films'
import { type Asset, type Product, parseProduct, SCHEMA_VERSION } from '@storelit/schema'
import { describe, expect, it } from 'vitest'
import {
  applyChange,
  describeScene,
  filmOf,
  isFilmChanged,
  listFilms,
  listScenes,
  planScene,
  readFilm,
  savedFilm,
  sceneOf,
  studioDocument,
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
    expect(sceneOf(phones).devices.every((d) => d.slot.startsWith('phone'))).toBe(true)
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
      studio: { scene: 'night-edge', look: 'dark', formats: ['square'], theme: { ground: '#101014' } },
    })
    expect(sceneOf(after).id).toBe('night-edge')
    expect(filmOf(after).id).toBe('hero')
    expect(after.cinematics).toMatchObject({ filmId: 'hero', resolution: '4k', skip: before.cinematics.skip })
    const planned = planScene(after, sceneOf(after))
    expect(planned.files.map((f) => f.name)).toEqual(['night-edge-square.png'])
    expect(planned.job.film.stage.look).toBe('dark')
    expect(planned.job.film.theme.ground).toBe('#101014')
    // It is still a project that can be read, also by an app that knows no studio.
    expect(parseProduct(JSON.parse(JSON.stringify(after)))).toEqual(after)
  })
  it('is for the scene on show when it names none', () => {
    const chosen = applyChange(phones, { studio: { scene: 'marble' } })
    const next = applyChange(chosen, {
      studio: { screens: { 'phone.1': 'plan.png' }, use: { phone: 'android-square' } },
    })
    const { media, job } = planScene(next, sceneOf(next))
    expect([sceneOf(next).id, media['phone.1']?.name]).toEqual(['marble', 'plan.png'])
    expect(job.film.devices[0]!.device).toBe('android-square')
  })
  it('refuses names that are not there, and looks that are not for it', () => {
    const no = (change: unknown) => () => applyChange(phones, change)
    expect(no({ studio: { scene: 'hero' } })).toThrow(/no studio scene "hero".*plinth/)
    expect(no({ cinematics: { film: 'plinth' } })).toThrow(/no film "plinth"/)
    expect(no({ studio: { look: 'flat' } })).toThrow(/clean/)
    expect(no({ cinematics: { film: 'hero', look: 'clean' } })).toThrow(/soft/)
    expect(no({ kits: { studio: {} } })).toThrow(/studio/)
  })
})

describe('a scene of one’s own', () => {
  const mine = { ...byId('plinth'), id: 'my-block', name: 'Block' }
  it('is read like a film and offered beside ours, never among films', () => {
    expect(readFilm(JSON.parse(JSON.stringify(mine)))).toEqual(mine)
    expect(listScenes(phones, [mine]).map((s) => s.film.id)).toContain('my-block')
    expect(applyChange(phones, { studio: { scene: 'my-block' } }, { scenes: [mine] }).documents.studio).toMatchObject({
      templateId: 'my-block',
    })
    expect(
      listFilms(phones)
        .map((f) => f.film.id)
        .sort(),
    ).toEqual(films.map((f) => f.id).sort())
  })
  it('keeps what was changed, and the first one goes back to how it came', () => {
    const scene = byId('night-edge')
    const changed = applyChange(phones, { studio: { scene: scene.id, look: 'glow', theme: { accent: '#ff0000' } } })
    const doc = studioDocument(changed)
    const saved = savedFilm(scene, doc, { id: 'my-red', name: 'Red' })
    expect(saved).toMatchObject({ kit: 'studio', stage: { look: 'glow' }, theme: { accent: '#ff0000' } })
    const next = withStudioDocument(changed, withFilmKept(doc, scene, saved))
    expect(sceneOf(next, [saved]).id).toBe('my-red')
    expect(isFilmChanged(scene, studioDocument(next))).toBe(false)
  })
})
