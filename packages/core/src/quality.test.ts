import { films, scenes, stories } from '@storelit/films'
import { FilmDocument, Product } from '@storelit/schema'
import { describe, expect, it } from 'vitest'
import {
  applyChange,
  filmDocument,
  type Kind,
  PRESET_IDS,
  PRESETS,
  planFilm,
  planScene,
  presetOf,
  qualityOf,
  RESOLUTION_IDS,
  sizeOf,
  studioDocument,
  withFilmDocument,
  withoutTracing,
  withStudioDocument,
} from './index'

const product = (cinematics: object = {}, documents: object = {}): Product =>
  Product.parse({
    id: 'p',
    schemaVersion: 3,
    revision: 0,
    name: 'P',
    tagline: '',
    types: ['android'],
    brand: { primary: '#112233', accent: '#445566' },
    assets: [],
    documents,
    cinematics,
  })
const hero = films.find((f) => f.id === 'hero')!
const names = (p: Product, film = hero) => planFilm(p, film, filmDocument(p)).files.map((f) => f.name)
const film = (p: Product, cinematics: object) => applyChange(p, { cinematics: { film: 'hero', ...cinematics } })
/** What the first released version reads. It refuses a project with anything else in it. */
const inOld = (p: Product) => {
  expect(Object.keys(p.cinematics).sort()).toEqual(Object.keys(FilmDocument.parse({})).sort())
  const { quality, resolution, fps } = FilmDocument.parse(p.cinematics)
  return [quality, resolution, fps]
}

describe('the presets', () => {
  it('get better one after the other, and are never below what films and mockups had', () => {
    for (const kind of ['film', 'mockup'] as Kind[]) {
      const lit = [PRESETS[kind].standard, PRESETS[kind].high, PRESETS[kind].best]
      const work = lit.map((p) => p.samples * sizeOf(kind, 'wide', p.resolution).width ** 2)
      expect(work).toEqual([...work].sort((a, b) => a - b))
      expect(new Set(work).size).toBe(3)
      expect(PRESETS[kind].quick.light).toBe('quick')
    }
    expect(PRESETS.film.standard.samples).toBeGreaterThan(32)
    expect(PRESETS.mockup.standard).toMatchObject({ samples: 128, resolution: '4k' })
  })
  it('have sizes that a film can be written in and light can be traced in', () => {
    for (const kind of ['film', 'mockup'] as Kind[])
      for (const resolution of RESOLUTION_IDS)
        for (const format of ['wide', 'square', 'tall'] as const) {
          const { width, height } = sizeOf(kind, format, resolution)
          expect([width % 2, height % 2], `${kind} ${resolution} ${format}`).toEqual([0, 0])
          // Four numbers of four bytes for each pixel in one buffer, of which WebGPU promises 128 MiB.
          expect(width * height * 16).toBeLessThanOrEqual(128 * 1024 ** 2)
        }
    expect(sizeOf('film', 'tall', '1440p')).toEqual({ width: 1440, height: 2560 })
    expect(sizeOf('mockup', 'tall', '4k')).toEqual({ width: 2400, height: 3000 })
  })
})

describe('what is chosen', () => {
  it('is standard at first, and what an older project says', () => {
    expect(qualityOf(product(), 'film')).toEqual(presetOf('film', 'standard'))
    expect(qualityOf(product(), 'mockup')).toEqual(presetOf('mockup', 'standard'))
    expect(qualityOf(product({ quality: 'quick' }), 'film').id).toBe('quick')
    expect(qualityOf(product({ resolution: '4k', fps: 60 }), 'film')).toEqual({
      id: 'custom',
      light: 'traced',
      resolution: '4k',
      samples: 64,
      fps: 60,
    })
  })
  it('leaves nothing behind in a project where nothing was chosen', () => {
    const p = product()
    expect(withFilmDocument(p, { ...filmDocument(p), filmId: 'hero' })).toEqual(product({ filmId: 'hero' }))
    expect(film(film(p, { quality: 'best' }), { quality: 'standard' })).toEqual(product({ filmId: 'hero' }))
  })
  it.each([
    [{ quality: 'high' }, presetOf('film', 'high'), ['traced', '1080p', 30]],
    [{ quality: 'best' }, presetOf('film', 'best'), ['traced', '4k', 30]],
    [{ quality: 'quick' }, presetOf('film', 'quick'), ['quick', '1080p', 30]],
    [{ quality: 'traced' }, presetOf('film', 'standard'), ['traced', '1080p', 30]],
    [{ samples: 128 }, presetOf('film', 'high'), ['traced', '1080p', 30]],
    [
      { quality: 'custom', resolution: '1440p', samples: 200, fps: 24 },
      { id: 'custom', light: 'traced', resolution: '1440p', samples: 200, fps: 24 },
      ['traced', '1080p', 30],
    ],
    [
      { quality: 'best', fps: 60 },
      { id: 'custom', light: 'traced', resolution: '4k', samples: 128, fps: 60 },
      ['traced', '4k', 60],
    ],
  ])('is kept, and the first released version can still open it: %j', (change, wanted, old) => {
    const next = film(product(), change)
    expect(filmDocument(next).export).toEqual(wanted)
    expect(inOld(next)).toEqual(old)
    // Other changes leave it alone.
    const later = film(next, { look: 'dark' })
    expect(filmDocument(later).export).toEqual(wanted)
    // As it is after it was saved and opened.
    expect(qualityOf(Product.parse(JSON.parse(JSON.stringify(later))), 'film')).toEqual(wanted)
  })
  it('gives way to what was chosen since in a version that knows less', () => {
    const best = film(product(), { quality: 'best' })
    const later = {
      ...best,
      cinematics: { ...best.cinematics, quality: 'quick' as const, resolution: '1080p' as const },
    }
    expect(qualityOf(later, 'film').id).toBe('quick')
  })
  it('stays custom while someone tries values, even those of a preset', () => {
    const p = product()
    const own = { ...presetOf('film', 'high'), id: 'custom' as const }
    expect(filmDocument(withFilmDocument(p, { ...filmDocument(p), export: own })).export).toEqual(own)
  })
  it('is apart for films and for mockups', () => {
    const plinth = scenes.find((f) => f.id === 'plinth')!
    const p = applyChange(film(product(), { quality: 'high' }), {
      kits: { mockups: { template: 'plinth', quality: 'best', samples: 300, resolution: '1080p' } },
    })
    expect(qualityOf(p, 'film').id).toBe('high')
    const planned = planScene(p, plinth)
    expect(planned.quality).toMatchObject({ id: 'custom', samples: 300, resolution: '1080p' })
    expect(planned.files[0]).toEqual({
      format: 'wide',
      name: 'concrete-plinth-wide-1080p.png',
      width: 1920,
      height: 1080,
    })
    const back = withStudioDocument(p, { ...studioDocument(p), export: presetOf('mockup', 'standard') })
    expect(planScene(back, plinth).files[1]).toMatchObject({
      name: 'concrete-plinth-square.png',
      width: 2880,
      height: 2880,
    })
    expect(qualityOf(back, 'film').id).toBe('high')
  })
  it('names files by size and speed, and as before where both are usual', () => {
    expect(names(product())[0]).toBe('hero-wide.mp4')
    expect(names(film(product(), { quality: 'high' }))[0]).toBe('hero-wide.mp4')
    expect(names(film(product(), { quality: 'best', fps: 60 }))[2]).toBe('hero-tall-4k-60fps.mp4')
    expect(names(film(product(), { resolution: '1440p', fps: 24 }))[1]).toBe('hero-square-1440p-24fps.mp4')
  })
  it('is refused where it makes no sense, with what does', () => {
    const no = (change: object) => () => film(product(), change)
    expect(no({ quality: 'ultra' })).toThrow(/standard/)
    expect(no({ quality: 'quick', samples: 64 })).toThrow(/no samples/)
    expect(no({ samples: 4 })).toThrow(/8/)
    expect(no({ samples: 5000 })).toThrow(/1024/)
    expect(no({ fps: 25 })).toThrow(/24/)
    expect(() => applyChange(product(), { cinematics: { film: 'poster', samples: 100 } })).toThrow(/plain colours/)
  })
  it('is quick for a film in plain colours, whatever was chosen', () => {
    const poster = stories.find((f) => f.id === 'poster')!
    const p = film(product(), { quality: 'best' })
    expect(planFilm(p, poster, filmDocument(p)).quality).toMatchObject({ light: 'quick', resolution: '4k' })
  })
  it('falls back to quick light where light cannot be traced', () => {
    for (const id of PRESET_IDS) expect(withoutTracing('film', presetOf('film', id)).id).toBe('quick')
    const own = { ...presetOf('film', 'best'), id: 'custom' as const }
    expect(withoutTracing('film', own)).toEqual({ ...own, light: 'quick' })
  })
})
