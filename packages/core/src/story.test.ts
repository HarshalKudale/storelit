import { allFilms, type Film, films, parseFilm, stories } from '@storelit/films'
import { type Asset, contrast, hexToRgb, type Product, parseProduct } from '@storelit/schema'
import { describe, expect, it } from 'vitest'
import {
  applyChange,
  brandColours,
  describeFilm,
  filmDocument,
  filmOf,
  isFilmChanged,
  planFilm,
  savedFilm,
  withFilmKept,
  withoutAsset,
} from './index'

const picture = (id: string, more: Partial<Asset> = {}): Asset => ({
  id,
  kind: 'screenshot',
  orientation: 'portrait',
  hash: [...id]
    .map((c) => c.charCodeAt(0).toString(16))
    .join('')
    .padStart(64, '0'),
  file: `${[...id]
    .map((c) => c.charCodeAt(0).toString(16))
    .join('')
    .padStart(64, '0')}.png`,
  name: `${id}.png`,
  mime: 'image/png',
  width: 1080,
  height: 2400,
  ...more,
})
const logo = picture('logo', { kind: 'logo', orientation: 'square', width: 512, height: 512 })
const product = (assets: Asset[], more: Partial<Product> = {}): Product =>
  parseProduct({
    id: 'p',
    schemaVersion: 3,
    revision: 0,
    name: 'Loam',
    tagline: 'House plants, kept alive',
    types: ['android'],
    brand: { primary: '#2f6b4a', accent: '#d9764a', logoAssetId: 'logo' },
    assets: [logo, ...assets],
    documents: {},
    cinematics: {},
    ...more,
  })
const three = [
  picture('a', { headline: 'First', subline: 'Below' }),
  picture('b', { headline: 'Second' }),
  picture('c', { headline: 'Third' }),
]
const film = (id: string) => allFilms.find((f) => f.id === id)!
const story = film('story')
const planned = (p: Product, f: Film = story) => planFilm(p, f, filmDocument(p))
const set = (p: Product, cinematics: object) => applyChange(p, { cinematics: { film: 'story', ...cinematics } })

describe('a film that tells about a product', () => {
  it('says what the project and its captures say, and shows the logo', () => {
    const { job, logo: shown, missing, issues } = planned(product(three))
    expect(missing).toBeUndefined()
    expect(issues).toEqual([])
    expect(shown?.id).toBe('logo')
    expect(job.logo).toBe(logo.hash)
    expect(job.say).toEqual({
      open: { title: 'House plants, kept alive' },
      one: { title: 'First', line: 'Below' },
      two: { title: 'Second' },
      three: { title: 'Third' },
      end: { title: 'Loam', line: 'House plants, kept alive', logo: true },
    })
  })
  it('names what is missing and makes nothing up', () => {
    const bare = planned(
      product([picture('a'), three[1]!], { tagline: '', brand: { primary: '#111111', accent: '#222222' } }),
    )
    expect(bare.job.film.shots.map((s) => s.id)).toEqual(['one', 'two', 'end'])
    expect(bare.job.say).toEqual({ one: {}, two: { title: 'Second' }, end: { title: 'Loam' } })
    expect(bare.issues.map((i) => i.message).join()).toContain('“one” (a.png)')
    expect(bare.logo).toBeUndefined()
    expect(planned(product([])).missing).toBe(
      'needs a recording or screenshot for “Android phone, round corners”, 1280 × 2856',
    )
  })
  it('keeps the words of a capture with it when one before it is left out', () => {
    let p = set(product(three), { words: { 'title.three': 'My own' } })
    p = set(p, { screens: { 'phone.2': null } })
    const { job } = planned(p)
    expect(job.film.shots.map((s) => s.id)).toEqual(['open', 'one', 'three', 'end'])
    expect(job.say!.three).toEqual({ title: 'My own' })
    // It stands where the second one would have, so the camera goes on without a jump.
    const whole = planned(product(three)).job.film
    expect(job.film.shots[2]!.to).toEqual(whole.shots[2]!.to)
    expect(job.film.shots[2]!.slots).toEqual({ phone: 'phone.3' })
  })
  it('gives long words more time, and lets them come later by as much', () => {
    const short = planned(product(three)).job.film.shots[2]!
    const long = planned(product([three[0]!, { ...three[1]!, headline: `${'word '.repeat(14)}end` }, three[2]!])).job
      .film.shots[2]!
    expect(long.seconds).toBeGreaterThan(short.seconds)
    expect(long.words!.after / long.seconds).toBeCloseTo(short.words!.after / short.seconds)
  })
  it('shows one platform, that of the device someone chose', () => {
    const both = product(
      [picture('a', { platform: 'android' }), picture('i', { platform: 'ios' }), picture('j', { platform: 'ios' })],
      { types: ['android', 'ios'] },
    )
    const shown = (p: Product) => Object.values(planned(p).media).map((a) => a?.id)
    const device = (p: Product) => planned(p).job.film.devices[0]!.device
    // Of the first capture, until then.
    expect([shown(both), device(both)]).toEqual([['a'], 'android-round'])
    const apple = set(both, { use: { phone: 'iphone' } })
    expect([shown(apple), device(apple)]).toEqual([['i', 'j'], 'iphone'])
    // The first one left out, the next is still an iPhone’s.
    const ios = product([picture('i', { platform: 'ios' }), picture('j', { platform: 'ios' })], {
      types: ['ios', 'android'],
    })
    expect(device(set(ios, { screens: { 'phone.1': null } }))).toBe('iphone-pro')
  })
})

describe('words of a film alone', () => {
  it('are set, left empty on purpose, and given back', () => {
    const own = set(product(three), { words: { 'title.one': 'Mine', 'line.one': '' } })
    expect(planned(own).job.say!.one).toEqual({ title: 'Mine' })
    expect(own.assets).toEqual(product(three).assets)
    expect(planned(own, film('poster')).job.say!.one).toEqual({ title: 'First', line: 'Below' })
    expect(planned(set(own, { words: { 'title.one': null, 'line.one': null } })).job.say!.one).toEqual({
      title: 'First',
      line: 'Below',
    })
  })
  it('go into the kept documents, so that an earlier version still opens the project', () => {
    const own = set(product(three), { words: { 'title.one': 'Mine' }, font: 'nunito', taps: { one: [0.5, 0.2] } })
    expect(Object.keys(own.cinematics)).toEqual(Object.keys(product([]).cinematics))
    expect(parseProduct(JSON.parse(JSON.stringify(own)))).toEqual(own)
    expect(filmDocument(own)).toMatchObject({
      words: { 'title.one@story': 'Mine' },
      fonts: { story: 'nunito' },
      points: { 'one@story': { x: 0.5, y: 0.2 } },
    })
    expect(set(product(three), { look: 'soft' }).documents).toEqual({})
    // Both keep to themselves: a file that is taken out leaves the words alone.
    expect(filmDocument(withoutAsset(own, 'b')).words).toEqual({ 'title.one@story': 'Mine' })
  })
  it('are named wrongly with an answer that helps', () => {
    expect(() => set(product(three), { words: { headline: 'x' } })).toThrow(/no text in story "headline".*title\.open/)
    expect(() =>
      applyChange(product(three), { cinematics: { film: 'turntable', words: { 'title.one': 'x' } } }),
    ).toThrow(/"turntable" is a film without words. These have some: story/)
    expect(() => set(product(three), { taps: { open: [0, 0] } })).toThrow(/no shot about a capture/)
    expect(() => set(product(three), { font: 'arial' })).toThrow(/font/)
  })
  it('stand in what an agent reads, under the names it changes them by', () => {
    const { words, seconds, logo: shown, notes } = describeFilm(planned(product(three)))
    expect(words).toMatchObject({ 'title.open': 'House plants, kept alive', 'line.one': 'Below', 'title.end': 'Loam' })
    expect(shown).toBe('logo.png')
    expect(seconds).toBeGreaterThan(8)
    expect(notes).toEqual([])
    for (const key of Object.keys(words!)) expect(() => set(product(three), { words: { [key]: 'x' } })).not.toThrow()
    expect(describeFilm(planned(product(three), film('turntable')))).not.toHaveProperty('words')
  })
  it('go along when a film is kept as one’s own', () => {
    const own = set(product(three), { words: { 'title.one': 'Mine' }, theme: { ground: '#123456' } })
    const doc = filmDocument(own)
    const mine = savedFilm(story, doc, { id: 'my-story', name: 'Mine' }, own.brand)
    const now = withFilmKept(doc, story, mine)
    const { say, film: made } = planFilm(own, mine, now).job
    expect(say!.one!.title).toBe('Mine')
    // The colours are as they were, though they no longer follow the brand.
    expect(made.theme).toEqual(planned(own).job.film.theme)
    expect(mine.story).toEqual({})
    expect(isFilmChanged(mine, now)).toBe(false)
  })
})

describe('what is tapped', () => {
  it('is marked where the whole screen is seen, until it is taken out', () => {
    const p = set(product(three), { taps: { one: [0.5, 0.2] } })
    const [, one, two] = planned(p).job.film.shots
    expect([one!.tap, two!.tap]).toEqual([[0.5, 0.2], undefined])
    expect(planned(set(p, { taps: { one: null } })).job.film.shots[1]!.tap).toBeUndefined()
    expect(() => set(p, { taps: { two: [0.5, 0.2] } })).toThrow(/"two" goes close.*Use one, three, four/)
  })
})

describe('colours', () => {
  it('follow the brand until someone changes one, and the others go on following it', () => {
    const theme = (p: Product) => planned(p).job.film.theme
    const green = product(three)
    const blue = applyChange(green, { brand: { primary: '#1144cc' } })
    expect(theme(blue)).not.toEqual(theme(green))
    const own = set(green, { theme: { accent: '#ff00ff' } })
    expect(theme(own)).toEqual({ ...theme(green), accent: '#ff00ff' })
    expect(theme(applyChange(own, { brand: { primary: '#1144cc' } }))).toEqual({ ...theme(blue), accent: '#ff00ff' })
  })
  it('are readable with any brand', () => {
    const brands = ['#ffffff', '#000000', '#808080', '#ffd95a', '#ff6a2b', '#1f2a44', '#0000ff', '#00ff00', '#7f1d1d']
    for (const primary of brands)
      for (const accent of brands)
        for (const how of ['deep', 'pale', 'bold'] as const) {
          const { ground, ink } = brandColours({ primary, accent }, how)
          expect(contrast(hexToRgb(ground), hexToRgb(ink)), `${how} ${primary} ${accent}`).toBeGreaterThan(4.2)
        }
  })
  it('make three grounds that are told apart, also from two dark or two equal colours', () => {
    const rgb = (c: string) => hexToRgb(c)
    const brands = ['#ffffff', '#000000', '#808080', '#ffd95a', '#ff6a2b', '#1f2a44', '#4e2a1d', '#0000ff', '#7f1d1d']
    for (const primary of brands)
      for (const accent of brands) {
        const { ground, accent: a, alt } = brandColours({ primary, accent }, 'bold')
        for (const [x, y] of [
          [ground, a],
          [ground, alt],
          [a, alt],
        ] as const) {
          const [p, q] = [rgb(x), rgb(y)]
          expect(Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]), `${primary} ${accent}: ${x} ${y}`).toBeGreaterThan(
            70,
          )
        }
      }
  })
  it('of a scene stay as they are: no light darkens them under the words', () => {
    expect(() => applyChange(product(three), { cinematics: { film: 'poster', look: 'dark' } })).toThrow(
      /look for poster "dark".*flat/,
    )
    // Also where a project holds one from elsewhere.
    const p = product(three)
    const lit = planFilm(p, film('poster'), { ...filmDocument(p), looks: { poster: 'glow' } })
    expect(lit.job.film.stage.look).toBe('flat')
    expect(() => parseFilm({ ...film('poster'), stage: { ...film('poster').stage, look: 'dark' } })).toThrow(
      /colours of their own/,
    )
    expect(planned(set(p, { look: 'soft' })).job.film.stage.look).toBe('soft')
  })
  it('are named when they make words hard to read', () => {
    const p = set(product(three), { theme: { ink: '#1a1a1a' } })
    expect(planned(p).issues.map((i) => i.rule)).toEqual(['faint-words'])
  })
})

describe('the films there were before', () => {
  it('are what a project opens on until someone chooses, and none has words', () => {
    expect(films).toHaveLength(22)
    expect(films).toContain(filmOf(product(three)))
    for (const f of films)
      expect([f.story, f.type, f.shots.some((s) => s.words || s.enter || s.tap || s.sky)]).toEqual([
        undefined,
        undefined,
        false,
      ])
    expect(stories.map((f) => f.id)).toEqual([
      'story',
      'story-laptop',
      'poster',
      'poster-window',
      'fold-story',
      'fold-story-open',
      'fold-poster',
      'fold-poster-open',
    ])
  })
})
