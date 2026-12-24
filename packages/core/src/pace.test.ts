import { drawnFrames, films, framesOf, scenes, stories } from '@storelit/films'
import { Product } from '@storelit/schema'
import { describe, expect, it } from 'vitest'
import {
  applyChange,
  filmDocument,
  follow,
  lasting,
  paceOf,
  planFilm,
  planScene,
  type Step,
  stepsOf,
  wholeTime,
} from './index'

const product = Product.parse({
  id: 'p',
  schemaVersion: 3,
  revision: 0,
  name: 'Loam',
  tagline: 'Know your soil',
  types: ['android'],
  brand: { primary: '#112233', accent: '#445566' },
  assets: ['a', 'b'].map((id) => ({
    id,
    kind: 'screenshot',
    orientation: 'portrait',
    hash: id.repeat(64),
    file: `${id.repeat(64)}.png`,
    name: `${id}.png`,
    mime: 'image/png',
    width: 1080,
    height: 2400,
    headline: `Screen ${id}`,
  })),
  documents: {},
  cinematics: {},
})
const planned = (id: string, change: object = {}) => {
  const p = applyChange(product, { cinematics: { film: id, ...change } })
  return planFilm(p, [...films, ...stories].find((f) => f.id === id)!, filmDocument(p))
}
const alike = (n: number, size = 1): Step[] => Array.from({ length: n }, () => ({ size, drawn: true }))

describe('the time left', () => {
  it('is said once a second picture was timed, and leaves the first out, which loads', () => {
    const pace = paceOf(alike(100))
    pace.tell(0, 0)
    expect(pace.left()).toBeUndefined()
    pace.tell(1, 9)
    expect(pace.left()).toBeUndefined()
    pace.tell(2, 11)
    expect(pace.left()).toBeCloseTo(98 * 2)
    pace.tell(3, 15)
    // Two and four seconds so far.
    expect(pace.left()).toBeCloseTo(97 * 3)
    pace.tell(100, 300)
    expect([pace.left(), pace.part()]).toEqual([0, 1])
  })
  it('goes down within a picture', () => {
    const pace = paceOf(alike(20))
    pace.tell(1, 20)
    pace.tell(2, 30)
    pace.tell(2.5, 35)
    expect(pace.left()).toBeCloseTo(175)
    expect(pace.part()).toBeCloseTo(0.125)
  })
  it('is guessed from the first picture where there are only a few', () => {
    const pace = paceOf(alike(3))
    pace.tell(0.05, 1)
    expect(pace.left()).toBeUndefined()
    pace.tell(0.5, 10)
    expect(pace.left()).toBeCloseTo(50)
    pace.tell(1, 22)
    expect(pace.left()).toBeCloseTo(44)
  })
  it('counts pixels, as a square picture takes less time than a wide one', () => {
    const pace = paceOf([...alike(10, 2), ...alike(10, 1)])
    pace.tell(1, 5)
    pace.tell(2, 7)
    expect(pace.left()).toBeCloseTo(8 * 2 + 10 * 1)
    expect(pace.part()).toBeCloseTo(4 / 30)
  })
  it('is not led astray by pictures that are only used again', () => {
    // As a promo film begins: words over a picture that rests, for a second and a half.
    const resting = Array.from({ length: 45 }, (_, i): Step => ({ size: 1, drawn: i === 0 }))
    const pace = paceOf([...resting, ...alike(200)])
    pace.tell(1, 6)
    for (let i = 2; i <= 45; i++) pace.tell(i, 6 + (i - 1) * 0.03)
    expect(pace.left()).toBeUndefined()
    expect(pace.part()).toBeLessThan(0.02)
    pace.tell(46, 9.32)
    expect(pace.left()).toBeCloseTo(199 * 2, 0)
  })
  it('hears of several pictures at once', () => {
    const pace = paceOf(alike(60))
    pace.tell(5, 3)
    pace.tell(10, 4)
    expect(pace.left()).toBeCloseTo(10)
  })
})

describe('an export', () => {
  it('has every frame of every shape', () => {
    const film = planned('hero', { fps: 24, formats: ['wide', 'square'] })
    const frames = framesOf(film.job.film, 24)
    expect(stepsOf(film)).toHaveLength(frames * 2)
    expect(stepsOf(film).every((s) => s.drawn)).toBe(true)
    const at = follow(film)
    expect(at(0, 0, 0)).toEqual({ file: 1, files: 2, format: 'wide', frame: 0, frames: frames * 2, part: 0, gone: 0 })
    at(0, 1, 5)
    at(0, 2, 7)
    const later = at(1, 3.5, 7 + (frames - 2) * 2 + 4)
    expect(later).toMatchObject({ file: 2, format: 'square', frame: frames + 3 })
    expect(later.part).toBeGreaterThan(0.6)
    expect(later.left).toBeGreaterThan(0)
  })
  it('draws the ground of a promo film once while only words move over it', () => {
    const { film } = planned('story').job
    const drawn = drawnFrames(film)
    expect(drawn).toHaveLength(framesOf(film))
    expect(drawn[0]).toBe(true)
    expect(drawn.slice(1, 20)).toEqual(Array(19).fill(false))
    expect(drawn.filter(Boolean).length).toBeGreaterThan(60)
  })
  it('of a mockup has one picture for each shape', () => {
    const scene = planScene(product, scenes.find((f) => f.id === 'plinth')!)
    expect(stepsOf(scene).map((s) => s.size)).toEqual([3840 * 2160, 2880 * 2880, 2400 * 3000])
  })
  it('is timed by one frame, also for other settings', () => {
    const [hd, sharp, large] = [
      planned('hero', { formats: ['wide'] }),
      planned('hero', { formats: ['wide'], samples: 128 }),
      planned('hero', { formats: ['wide'], resolution: '4k' }),
    ]
    const one = { size: 1920 * 1080, samples: 64, seconds: 2 }
    const usual = wholeTime(hd!, one)
    expect(usual).toBeCloseTo(framesOf(hd!.job.film) * 2)
    expect(wholeTime(large!, one)).toBeCloseTo(usual * 4)
    // Not twice as long: taking the noise out takes the same time.
    expect(wholeTime(sharp!, one) / usual).toBeCloseTo(136 / 72)
  })
})

it('says times as people do', () => {
  expect([0, 3, 12, 89, 100, 600, 3600, 5000, 7300].map(lasting)).toEqual([
    '5 s',
    '5 s',
    '15 s',
    '90 s',
    '2 min',
    '10 min',
    '1 h',
    '1 h 23 min',
    '2 h 2 min',
  ])
})
