/** Movements by command: what `show` tells of them, and what a change makes of that. */
import { allFilms, type Film } from '@storelit/films'
import { type Asset, hingeOf, type Product, parseProduct, SCHEMA_VERSION } from '@storelit/schema'
import { describe, expect, it } from 'vitest'
import {
  type At,
  addressOf,
  applyChangeAt,
  describeAt,
  devicesOf,
  filmDocument,
  inside,
  type Kept,
  laidOut,
  planFilm,
  readAddress,
  SETS,
} from './index'

const file = (n: number, width: number, height: number): Asset => ({
  id: `a${n}`,
  kind: 'screenshot',
  orientation: width > height ? 'landscape' : 'portrait',
  hash: String(n).padStart(64, '0'),
  file: `${String(n).padStart(64, '0')}.png`,
  name: `${n}.png`,
  mime: 'image/png',
  width,
  height,
  headline: `About ${n}`,
})
const product: Product = parseProduct({
  id: 'p',
  schemaVersion: SCHEMA_VERSION,
  revision: 0,
  name: 'N',
  tagline: 'T',
  types: ['ios', 'web'],
  brand: { primary: '#112233', accent: '#445566' },
  assets: [
    ...[1, 2, 3, 4, 5].map((n) => file(n, 1206, 2622)),
    file(11, 1398, 2034),
    file(12, 2853, 2007),
    file(20, 1600, 1000),
    file(21, 2064, 2752),
  ],
  documents: {},
  cinematics: {},
})
/** Every film once, on a device that can show it. */
const ats = allFilms
  .filter((f) => !f.otherScreen || f.id < f.otherScreen)
  .map((made): At => ({ kit: 'cinematics', device: devicesOf(made)[0] ?? SETS, made }))
type Keys = Record<string, Record<string, Record<string, number | string>>>
const told = (p: Product, at: At, scene?: string) =>
  describeAt(p, at, { scene }) as unknown as {
    keys: Keys
    limits: Record<string, Record<string, Record<string, [number, number]>>>
  }
const planOf = (p: Product, asked: At) => {
  const at = laidOut(p, asked)
  const there = inside(p, at)
  return planFilm(there, at.made as Film, filmDocument(there))
}
const filmOf = (p: Product, at: At) => planOf(p, at).job.film
const keptIn = (p: Product, asked: At) => {
  const at = laidOut(p, asked)
  return (filmDocument(inside(p, at)).keys ?? {}) as Record<string, Kept>
}
const at = (address: string) => laidOut(product, readAddress(address) as At)

describe('movements by command', () => {
  it.each(ats.map((a) => [addressOf(a), a] as const))('%s takes back everything that is told of it', (_, at) => {
    const { keys } = told(product, at)
    expect(Object.keys(keys).length).toBeGreaterThan(0)
    const same = applyChangeAt(product, at, { keys })
    expect(filmOf(same, at)).toEqual(filmOf(product, at))
    expect(keptIn(same, at)).toEqual({})
    // And so it does once every number of it was changed.
    const other = structuredClone(keys)
    const { places } = planOf(product, at)
    for (const scene of places) {
      const { limits } = told(product, at, scene)
      for (const [name, all] of Object.entries(limits))
        for (const [what, parts] of Object.entries(all))
          for (const [part, [least, most]] of Object.entries(parts)) {
            // Phones stay on the side of the hinge that this layout is for.
            if (part === 'fold') continue
            const now = other[name]![what]![part] as number
            other[name]![what]![part] = Math.round((now + 3 <= most ? now + 3 : Math.max(least, now - 3)) * 100) / 100
          }
    }
    const changed = applyChangeAt(product, at, { keys: other })
    const now = told(changed, at).keys
    for (const [name, all] of Object.entries(other))
      for (const [what, parts] of Object.entries(all))
        for (const [part, value] of Object.entries(parts))
          if (typeof value === 'number')
            expect(now[name]?.[what]?.[part], `${name}/${what}.${part}`).toBeCloseTo(value, 1)
    const again = applyChangeAt(changed, at, { keys: now })
    expect(filmOf(again, at)).toEqual(filmOf(changed, at))
    expect(filmOf(applyChangeAt(changed, at, { keys: null }), at)).toEqual(filmOf(product, at))
  })
  it('are given for one end, for both, and back again', () => {
    const hero = at('cinematics/iphone-pro/hero')
    const [first] = (hero.made as Film).shots
    const id = (hero.made as Film).devices[0]!.id
    const both = applyChangeAt(product, hero, { keys: { [first!.id]: { [id]: { turn: 30 } } } })
    const keys = told(both, hero).keys
    expect(keys[`${first!.id}.start`]?.[id]?.turn ?? keys[first!.id]?.[id]?.turn).toBe(30)
    const back = applyChangeAt(both, hero, { keys: { [first!.id]: { [id]: null } } })
    expect(filmOf(back, hero)).toEqual(filmOf(product, hero))
    expect(keptIn(back, hero)).toEqual({})
  })
  it('make something move that stood still, once its end is named', () => {
    let tried = 0
    for (const at of ats)
      for (const [name, all] of Object.entries(told(product, at).keys))
        for (const what of Object.keys(all)) {
          // Without an end it is there for the whole scene.
          if (name.includes('.') || what === 'camera') continue
          tried += 1
          const { turn } = all[what]! as { turn: number }
          const next = applyChangeAt(product, at, {
            keys: { [`${name}.end`]: { [what]: { turn: turn + 20, at: 0.5, ease: 'settle' } } },
          })
          const now = told(next, at).keys
          expect(now[`${name}.start`]?.[what]?.turn).toBe(turn)
          expect(now[`${name}.end`]?.[what]).toMatchObject({ turn: turn + 20, at: 0.5, ease: 'settle' })
          const back = applyChangeAt(next, at, { keys: { [`${name}.end`]: { [what]: null } } })
          expect(keptIn(back, at)).toEqual({})
        }
    expect(tried).toBeGreaterThan(5)
  })
  it('say what cannot be, and why', () => {
    const trio = ats.find((a) => a.made.id === 'trio')!
    const film = trio.made as Film
    const nth = film.shots.findIndex((s) => s.hide.length)
    const [scene, hidden] = [film.shots[nth]!, film.shots[nth]!.hide[0]!]
    const seen = film.devices.find((d) => !scene.hide.includes(d.id))!.id
    const change =
      (keys: unknown, more = {}) =>
      () =>
        applyChangeAt(product, trio, { keys, ...more })
    expect(change({ nowhere: {} })).toThrow(/There is no keyframe "nowhere".*\.start/)
    expect(change({ [`${scene.id}.middle`]: {} })).toThrow(/There is no keyframe/)
    expect(change({ [scene.id]: { [hidden]: { turn: 1 } } })).toThrow(/Switch it on with "seen"/)
    expect(change({ [scene.id]: { lamp: { turn: 1 } } })).toThrow(/There is no thing that moves.*camera/)
    expect(change({ [scene.id]: { camera: { turn: 1 } } })).toThrow(/orbit, height, zoom, roll, ease/)
    expect(change({ [scene.id]: { [seen]: { turn: 9999 } } })).toThrow(/turn goes from .* degrees here, not 9999/)
    expect(change({ [scene.id]: { camera: { zoom: 9999 } } })).toThrow(/zoom goes from 10 to 800 percent/)
    expect(change({ [scene.id]: { camera: { orbit: 'left' } } })).toThrow(/camera\.orbit/)
    expect(change({ [scene.id]: { [seen]: { at: 1 } } })).toThrow(/Say of which end/)
    expect(change({ [scene.id]: { [seen]: { fold: 90 } } })).toThrow(/does not fold/)
    expect(() => applyChangeAt(product, at('mockups/iphone/leaf-shade'), { keys: {} })).toThrow(/Only films/)
  })
  it('switch devices on and off in one scene, but never all of them', () => {
    const trio = ats.find((a) => a.made.id === 'trio')!
    const film = trio.made as Film
    const nth = film.shots.findIndex((s) => s.hide.length === film.devices.length - 1)
    const scene = film.shots[nth]!
    const only = film.devices.find((d) => !scene.hide.includes(d.id))!.id
    const on = applyChangeAt(product, trio, { seen: { [`${scene.id}.${scene.hide[0]}`]: true } })
    expect(filmOf(on, trio).shots[nth]!.hide).toEqual(scene.hide.slice(1))
    expect(() => applyChangeAt(product, trio, { seen: { [`${scene.id}.${only}`]: false } })).toThrow(/one stays/)
    const back = applyChangeAt(on, trio, { seen: { [`${scene.id}.${scene.hide[0]}`]: null } })
    expect(filmOf(back, trio)).toEqual(filmOf(product, trio))
    // Keyframes go back without what is switched.
    const both = applyChangeAt(on, trio, { keys: { [scene.id]: { camera: { roll: 5 } } } })
    expect(filmOf(applyChangeAt(both, trio, { keys: null }), trio)).toEqual(filmOf(on, trio))
  })
  it('of a phone that opens put the film in its other layout, and back', () => {
    const pairs = ats.filter((a) => (a.made as Film).otherScreen)
    expect(pairs.length).toBeGreaterThan(3)
    for (const at of pairs) {
      const laid = laidOut(product, at)
      const film = laid.made as Film
      const { places } = planOf(product, at)
      const id = film.devices[0]!.id
      const scene = places.find((p) => !film.shots.find((s) => s.id === p)!.hide.includes(id))!
      const next = applyChangeAt(product, laid, { keys: { [`${scene}.end`]: { [id]: { fold: 150 } } } })
      const now = laidOut(next, at).made
      const open = [film.id, film.otherScreen].find((x) => x!.endsWith('-open'))
      expect(now.id).toBe(open)
      const keys = told(next, at).keys
      expect(keys[`${scene}.end`]?.[id]?.fold, addressOf(at)).toBe(150)
      const back = applyChangeAt(next, at, { keys: { [`${scene}.end`]: { [id]: null } } })
      // How far it is open where it rests is written down by now, and is what it was.
      const rests = (f: Film) => ({ ...f, devices: f.devices.map((d) => ({ ...d, fold: hingeOf(d.device, d.fold) })) })
      expect(rests(filmOf(back, at))).toEqual(rests(filmOf(product, at)))
    }
  })
})
