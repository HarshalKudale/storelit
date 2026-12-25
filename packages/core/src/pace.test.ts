import { drawnFrames, films, framesOf, scenes, stories } from '@storelit/films'
import { Product } from '@storelit/schema'
import { describe, expect, it } from 'vitest'
import {
  applyChange,
  filmDocument,
  follow,
  lasting,
  leftOf,
  type PlannedFilm,
  paceOf,
  planFilm,
  planScene,
  probeKey,
  probeOf,
  type Rate,
  rateOf,
  roughly,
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
})

describe('how long an export takes', () => {
  /** What pictures take on a computer that needs `drawn` seconds for a million pixels, and `sample` for each path of light. */
  const timed = (planned: PlannedFilm, { drawn, sample, again }: Rate) => {
    const { width, height, frames, passes } = probeOf(planned)!
    const size = (width * height) / 1e6
    const isDrawn = drawnFrames(planned.job.film, planned.quality.fps)
    const traced = planned.quality.light === 'traced'
    return passes.map((samples) =>
      frames.map((n) => size * (traced ? drawn + sample * samples : isDrawn[n] ? drawn : again)),
    )
  }
  const own = { drawn: 0.05, sample: 0.014, again: 0.004 }
  const guessed = (planned: PlannedFilm) => rateOf(planned, probeOf(planned)!, timed(planned, own))!
  const really = (planned: PlannedFilm, samples: number) =>
    stepsOf(planned).reduce((n, s) => n + (s.size / 1e6) * (s.drawn ? own.drawn + own.sample * samples : own.again), 0)

  it('follows from a few small pictures, for any size, canvas and number of samples', () => {
    const hd = planned('hero', { formats: ['wide'] })
    const rate = guessed(hd)
    expect(probeOf(hd)).toMatchObject({ width: 1280, height: 720, passes: [8, 24] })
    for (const [change, samples] of [
      [{ formats: ['wide'] }, 64],
      [{ formats: ['wide', 'square', 'tall'], samples: 128 }, 128],
      [{ formats: ['tall'], resolution: '4k', samples: 300, fps: 60 }, 300],
    ] as const) {
      const other = planned('hero', change)
      expect(probeKey(other) === probeKey(hd)).toBe(!('fps' in change))
      expect(wholeTime(other, rate)).toBeCloseTo(really(other, samples), 3)
    }
  })
  it('in quick light counts what is used again for what it takes', () => {
    const film = planned('poster', { formats: ['wide'], quality: 'quick' })
    const probe = probeOf(film)!
    expect(probe).toMatchObject({ width: 1920, height: 1080 })
    expect(Math.max(...probe.frames)).toBeLessThan(framesOf(film.job.film))
    const isDrawn = drawnFrames(film.job.film)
    expect(new Set(probe.frames.map((n) => isDrawn[n]))).toEqual(new Set([true, false]))
    expect(wholeTime(film, guessed(film)) / really(film, 0)).toBeCloseTo(1, 1)
  })
  it('leaves out what is only slow because it is the first', () => {
    const film = planned('hero', { formats: ['wide'], quality: 'quick' })
    const [took] = timed(film, own)
    const slow = took!.map((t, i) => (i < 7 || i % 7 < 2 ? t * 5 : t))
    expect(rateOf(film, probeOf(film)!, [slow])!.drawn).toBeCloseTo(own.drawn)
  })
  it('can be told from fewer pictures where a computer is slow, and from none not at all', () => {
    const film = planned('hero', { formats: ['wide'] })
    const [few, more] = timed(film, own)
    expect(rateOf(film, probeOf(film)!, [few!, more!.slice(0, 2)])!.sample).toBeCloseTo(own.sample)
    expect(rateOf(film, probeOf(film)!, [few!])).toBeUndefined()
    expect(rateOf(film, probeOf(film)!, [])).toBeUndefined()
    const quick = planned('hero', { formats: ['wide'], quality: 'quick' })
    expect(rateOf(quick, probeOf(quick)!, [timed(quick, own)[0]!.slice(0, 4)])!.drawn).toBeCloseTo(own.drawn)
  })
  it('of a mockup is told by one that is half as large', () => {
    const scene = planScene(product, scenes.find((f) => f.id === 'plinth')!)
    expect(probeOf(scene)).toMatchObject({ width: 1920, height: 1080, frames: [0, 0] })
    expect(wholeTime(scene, guessed(scene))).toBeCloseTo(really(scene, 128), 3)
    expect(probeOf({ ...scene, files: [] })).toBeUndefined()
  })
})

it('says times as people do, and never more than a tenth off', () => {
  expect([0, 3, 12, 43, 89, 100, 200, 600, 3600, 5000, 7300].map(lasting)).toEqual([
    '0 s',
    '3 s',
    '12 s',
    '45 s',
    '1 min 30 s',
    '1 min 40 s',
    '3 min 30 s',
    '10 min',
    '1 h',
    '1 h 23 min',
    '2 h 2 min',
  ])
  for (let s = 10; s < 9000; s += 0.7) {
    const n = (unit: string) => Number(new RegExp(`(\\d+) ${unit}\\b`).exec(lasting(s))?.[1] ?? 0)
    expect(Math.abs((n('h') * 3600 + n('min') * 60 + n('s')) / s - 1), lasting(s)).toBeLessThan(0.1)
  }
  expect([4, 14, 700].map(roughly)).toEqual(['less than 10 s', 'about 14 s', 'about 12 min'])
})

it('counts what was found out before for more until a fifth is done', () => {
  // The first pictures took long, as something was loaded: by them alone it would be 80 seconds.
  expect(leftOf({ part: 0.05, left: 80 }, 40)).toBeCloseTo(48.5)
  expect(leftOf({ part: 0.5, left: 21 }, 40)).toBe(21)
  expect(leftOf({ part: 0 }, 40)).toBe(40)
  expect(leftOf({ part: 0.1 })).toBeUndefined()
  expect(leftOf({ part: 0.1, left: 30 })).toBe(30)
})
