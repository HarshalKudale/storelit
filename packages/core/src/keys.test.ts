/** Keyframes that someone changed: what they do to a film, and what they leave alone. */
import { allFilms, canLean, type Film, offsetAt, runsOn, type Shot } from '@storelit/films'
import { type Asset, type Product, parseProduct, SCHEMA_VERSION } from '@storelit/schema'
import { describe, expect, it } from 'vitest'
import {
  addedEnd,
  applyChangeAt,
  CAMERA,
  carriedTo,
  ENDS,
  type End,
  filmDocument,
  framingIn,
  groundOf,
  hasMove,
  heldBy,
  inside,
  type Kept,
  keptFraming,
  keptStance,
  keyOf,
  keysIn,
  laidOut,
  planFilm,
  type Stance,
  savedFilm,
  stanceIn,
  stanceRanges,
  whereIs,
  withFilmDocument,
  withKeys,
  withoutFilmChanges,
} from './index'

const file = (n: number, width: number, height: number): Asset => ({
  id: `a${n}`,
  kind: 'screenshot',
  orientation: width > height ? 'landscape' : 'portrait',
  hash: String(n).padStart(64, '0'),
  file: `${String(n).padStart(64, '0')}.png`,
  name: `${n}`,
  mime: 'image/png',
  width,
  height,
  headline: `About ${n}`,
})
const product = (assets: Asset[]): Product =>
  parseProduct({
    id: 'p',
    schemaVersion: SCHEMA_VERSION,
    revision: 0,
    name: 'N',
    tagline: 'T',
    types: ['ios', 'web'],
    brand: { primary: '#112233', accent: '#445566' },
    assets,
    documents: {},
    cinematics: {},
  })
const phones = [1, 2, 3, 4, 5].map((n) => file(n, 1206, 2622))
const full = product([
  ...phones,
  file(11, 1398, 2034),
  file(12, 2853, 2007),
  file(20, 1600, 1000),
  file(21, 2064, 2752),
])
const place = (film: Film) => film.shots.map((s) => s.id)
const withKept = (p: Product, keys: Record<string, Kept>) => withFilmDocument(p, { ...filmDocument(p), keys })
/** Where something is at one end of a scene, as the film says it. */
const at = (shot: Shot, what: string, end: End) =>
  what === CAMERA ? (end === 'end' ? (shot.to ?? shot.from) : shot.from) : offsetAt(shot, what, end === 'end' ? 1 : 0)
/** Everything in a film that has keyframes: by the scene, what moves and which end of it. */
const all = (film: Film) =>
  film.shots.flatMap((shot, nth) =>
    [CAMERA, ...film.devices.filter((d) => !shot.hide.includes(d.id)).map((d) => d.id)].flatMap((what) =>
      ENDS.map((end) => ({ nth, what, end })),
    ),
  )
const read = (keys: Record<string, Kept>, film: Film) => keysIn(film, { keys })
/** Every film as its captures make it, where a story has put its scenes together. */
const told = allFilms.map((film) => planFilm(full, film, filmDocument(full)).made)

describe('keyframes', () => {
  it('leave a film as it is that nobody changed', () => {
    for (const film of allFilms) expect(withKeys(film, read({}, film))).toBe(film)
  })
  it.each(told.map((f) => [f.id, f] as const))('in %s move what they are for, there and nowhere else', (_, film) => {
    const places = place(film)
    for (const { nth, what, end } of all(film)) {
      const owner = heldBy(film, read({}, film), places, nth, what, end)
      const key = keyOf(film, places[owner.nth]!, what, owner.end)
      const next = withKeys(film, read({ [key]: { yaw: 7 } }, film))
      const said = `${places[nth]}.${end}/${what}`
      expect(at(next.shots[nth]!, what, end).yaw, said).toBeCloseTo(at(film.shots[nth]!, what, end).yaw + 7)
      for (const other of all(film)) {
        const held = heldBy(film, read({}, film), places, other.nth, other.what, other.end)
        const isIts = other.what === what && held.nth === owner.nth && held.end === owner.end
        if (isIts) continue
        const [now, was] = [next, film].map((f) => at(f.shots[other.nth]!, other.what, other.end))
        // A device stays as it was left until the next cut.
        const isLater =
          other.nth > owner.nth ||
          (other.nth === owner.nth && other.end === 'end' && !film.shots[other.nth]!.moves[what])
        const isLeft =
          other.what === what &&
          what !== CAMERA &&
          isLater &&
          // Where a movement starts says nothing of where it ends.
          !(owner.end === 'start' && film.shots[owner.nth]!.moves[what]) &&
          film.shots
            .slice(owner.nth + 1, other.nth + 1)
            .every((s, i) => runsOn(film, owner.nth + 1 + i) && !s.hide.includes(what))
        if (isLeft) {
          expect(now!.yaw, said).toBeCloseTo(was!.yaw + 7)
          continue
        }
        expect(now, `${said} at ${places[other.nth]}.${other.end}/${other.what}`).toEqual(was)
      }
    }
  })
  it('never tear a scene off from the one that it goes on from', () => {
    for (const film of told) {
      const keys = Object.fromEntries(
        all(film).map(({ nth, what, end }, i): [string, Kept] => [
          keyOf(film, film.shots[nth]!.id, what, end),
          what === CAMERA
            ? { yaw: 1 + ((i * 7) % 20), pitch: (i * 3) % 9, zoom: 1 + (i % 5) / 10 }
            : { yaw: (i * 11) % 30, y: (i % 4) / 10 },
        ]),
      )
      const next = withKeys(film, read(keys, film))
      for (const [nth, shot] of next.shots.entries()) {
        if (!runsOn(film, nth)) continue
        const before = next.shots[nth - 1]!
        expect(shot.from, `${film.id} ${shot.id}`).toEqual(before.to ?? before.from)
        for (const d of film.devices)
          if (!shot.hide.includes(d.id) && !before.hide.includes(d.id))
            for (const [part, n] of Object.entries(at(before, d.id, 'end')))
              expect(
                (at(shot, d.id, 'start') as Record<string, unknown>)[part],
                `${film.id} ${shot.id} ${d.id} ${part}`,
              ).toBeCloseTo(n as number)
      }
    }
  })
  it('give what stands still a movement, with a start and an end', () => {
    let tried = 0
    for (const film of told)
      for (const [nth, shot] of film.shots.entries())
        for (const { id } of film.devices) {
          if (shot.hide.includes(id) || shot.moves[id]) continue
          tried += 1
          const added = { [keyOf(film, shot.id, id, 'end')]: { at: 1 } }
          expect(hasMove(film, read({}, film), place(film), nth, id)).toBe(false)
          expect(hasMove(film, read(added, film), place(film), nth, id)).toBe(true)
          const turned = { [keyOf(film, shot.id, id, 'end')]: { at: 0.5, yaw: 30 } }
          const move = withKeys(film, read(turned, film)).shots[nth]!.moves[id]!
          expect(move.end).toBe(0.5)
          expect(move.to!.yaw).toBe(30)
          expect(move.from?.yaw ?? 0).toBe(0)
        }
    expect(tried).toBeGreaterThan(50)
  })
  it('hold what is read back in the numbers of people', () => {
    for (const film of told)
      for (const { nth, what, end } of all(film)) {
        const { id } = film.shots[nth]!
        const held = heldBy(film, read({}, film), place(film), nth, what, end)
        const key = keyOf(film, film.shots[held.nth]!.id, what, held.end)
        const said = `${film.id} ${id}.${end}/${what}`
        if (what === CAMERA) {
          const to = { orbit: 12, height: 9, zoom: 55, roll: 2 }
          const next = withKeys(film, read({ [key]: keptFraming(film, held.nth, held.end, {}, to) }, film))
          const now = framingIn(next, nth, end)
          for (const part of ['orbit', 'height', 'zoom', 'roll'] as const)
            expect(now[part], said).toBeCloseTo(to[part], 1)
          continue
        }
        // What stands on something can only be moved about there.
        const parts = Object.keys(stanceRanges(film, held.nth, what, held.end)) as (keyof Stance)[]
        expect(parts.length, said).toBeGreaterThan(2)
        const all: Omit<Stance, 'fold'> = { turn: -12, lean: 6, spin: 3, right: 4, near: -5, up: 2 }
        const to: Partial<Stance> = Object.fromEntries(Object.entries(all).filter(([p]) => parts.includes(p as 'turn')))
        const kept = keptStance(film, held.nth, what, held.end, {}, to)
        const next = withKeys(film, read({ [key]: kept }, film))
        // Right and near are those of the scene that the keyframe is in.
        const now = stanceIn(next, film, held.nth, what, held.end)
        for (const part of parts) expect(now[part], `${said} ${part}`).toBeCloseTo(to[part]!, 1)
        // Back where it was, nothing is kept.
        const back = stanceIn(film, film, held.nth, what, held.end)
        const { fold: _, ...rest } = back
        for (const n of Object.values(keptStance(film, held.nth, what, held.end, kept, rest)))
          expect(Math.abs(n as number)).toBeLessThan(0.002)
      }
  })
  it('of an added movement stand each for itself, and nothing is seen of it until one is changed', () => {
    let tried = 0
    for (const film of told)
      for (const [nth, shot] of film.shots.entries())
        for (const what of [CAMERA, ...film.devices.map((d) => d.id)]) {
          const places = place(film)
          if (shot.hide.includes(what) || hasMove(film, read({}, film), places, nth, what)) continue
          tried += 1
          const held = heldBy(film, read({}, film), places, nth, what, 'start')
          const start = { [keyOf(film, places[held.nth]!, what, held.end)]: { yaw: 10 } as Kept }
          const end = keyOf(film, shot.id, what, 'end')
          const still = withKeys(film, read(start, film))
          const all = { ...start, [end]: addedEnd(film, read(start, film), places, nth, what) }
          const added = withKeys(film, read(all, film))
          const turn = (f: Film, at_: End) => at(f.shots[nth]!, what, at_).yaw
          const said = `${film.id} ${shot.id} ${what}`
          const usual = turn(film, 'end')
          expect([turn(added, 'start'), turn(added, 'end')], said).toEqual([turn(still, 'start'), turn(still, 'end')])
          expect(turn(added, 'end'), said).toBeCloseTo(usual + 10)
          // Back to where the film has it, at the end alone.
          const carried = what === CAMERA ? {} : carriedTo(film, read(all, film), places, nth, what, 'end')
          const to = what === CAMERA ? { orbit: usual } : { turn: stanceIn(film, film, nth, what, 'end').turn }
          const kept =
            what === CAMERA
              ? keptFraming(film, nth, 'end', all[end]!, to)
              : keptStance(film, nth, what, 'end', all[end]!, to, carried)
          const back = withKeys(film, read({ ...all, [end]: kept }, film))
          expect(turn(back, 'start'), said).toBeCloseTo(usual + 10)
          expect(turn(back, 'end'), said).toBeCloseTo(usual)
          // The start of one that is not carried is changed alone.
          if (held.nth !== nth) continue
          const later = withKeys(film, read({ ...all, ...{ [Object.keys(start)[0]!]: { yaw: 25 } } }, film))
          expect(turn(later, 'start'), said).toBeCloseTo(usual + 25)
          expect(turn(later, 'end'), said).toBeCloseTo(usual + 10)
        }
    expect(tried).toBeGreaterThan(60)
  })
  it('keep the foot down of what stands on something, and leave free what is in the air', () => {
    const seen = { stands: 0, floats: 0 }
    for (const film of told)
      for (const { nth, what, end } of all(film)) {
        if (what === CAMERA) continue
        const held = heldBy(film, read({}, film), place(film), nth, what, end)
        const own = film.devices.find((d) => d.id === what)!
        const ground = groundOf(film, held.nth, what, held.end)
        const ranges = stanceRanges(film, held.nth, what, held.end)
        const usual = stanceIn(film, film, held.nth, what, held.end)
        for (const [part, [least, most]] of Object.entries(ranges)) {
          expect(usual[part as 'turn']).toBeGreaterThanOrEqual(least)
          expect(usual[part as 'turn']).toBeLessThanOrEqual(most)
        }
        seen[ground ? 'stands' : 'floats'] += 1
        expect(Object.keys(ranges).sort()).toEqual(
          (ground
            ? ['turn', 'right', 'near', ...(canLean(own) ? ['lean'] : [])]
            : ['turn', 'lean', 'spin', 'right', 'near', 'up']
          ).sort(),
        )
        const key = keyOf(film, film.shots[held.nth]!.id, what, held.end)
        const next = withKeys(film, read({ [key]: { y: 1, spin: 20, pitch: 10 } }, film)).shots[held.nth]!
        const [now, was] = [next, film.shots[held.nth]!].map((s) => offsetAt(s, what, held.end === 'end' ? 1 : 0))
        const by = (part: 'y' | 'spin' | 'pitch' | 'stood') => now![part] - was![part]
        const said = `${film.id} ${key}`
        expect(by('y'), said).toBeCloseTo(ground ? 0 : 1)
        expect(by('spin'), said).toBeCloseTo(ground ? 0 : 20)
        expect(by('pitch'), said).toBeCloseTo(ground && !canLean(own) ? 0 : 10)
        expect(by('stood'), said).toBeCloseTo(ground && canLean(own) ? 10 : 0)
      }
    expect(seen.stands).toBeGreaterThan(50)
    expect(seen.floats).toBeGreaterThan(50)
  })
  it('bring along how the film was made, once something was moved or switched on', () => {
    const film = allFilms.find((f) => f.devices.length > 1 && f.shots.some((s) => s.hide.length))!
    const nth = film.shots.findIndex((s) => s.hide.length)
    const shot = film.shots[nth]!
    const planOf = (keys: Record<string, Kept>) =>
      planFilm(withKept(full, keys), film, filmDocument(withKept(full, keys)))
    const plain = planOf({})
    expect(plain.job.base).toBeUndefined()
    const there = film.devices.find((d) => !shot.hide.includes(d.id))!.id
    expect(planOf({ [keyOf(film, shot.id, there, 'start')]: { yaw: 5 } }).job.base).toEqual(plain.job.film)
    expect(planOf({ [keyOf(film, shot.id, shot.hide[0]!)]: { off: 0 } }).job.base).toEqual(plain.job.film)
    expect(planOf({ [keyOf(film, shot.id, there)]: { off: 1 } }).job.base).toBeUndefined()
  })
  it('are in the film that is drawn, also under the names that a story gives its scenes', () => {
    const story = allFilms.find((f) => f.story && f.shots.length > 4)!
    // Two captures only, so scenes are left out.
    const p = product(phones.slice(0, 2))
    const plain = planFilm(p, story, filmDocument(p))
    expect(plain.places.length).toBeLessThan(story.shots.length)
    const nth = plain.places.length - 2
    const id = story.devices.find((d) => !plain.made.shots[nth]!.hide.includes(d.id))!.id
    const held = heldBy(plain.made, read({}, story), plain.places, nth, id, 'end')
    const next = withKept(p, { [keyOf(story, plain.places[held.nth]!, id, held.end)]: { yaw: 9 } })
    const planned = planFilm(next, story, filmDocument(next))
    const turn = (film: Film) => at(film.shots[nth]!, id, 'end').yaw
    expect(turn(planned.job.film)).toBeCloseTo(turn(plain.job.film) + 9)
    expect(planned.job.film.shots.map((s) => s.id)).toEqual(plain.job.film.shots.map((s) => s.id))
  })
  it('are part of a film that is saved as one of the user, and go when it is reset', () => {
    const film = allFilms.find((f) => f.id === 'hero')!
    const id = film.devices[0]!.id
    const next = withKept(full, { [keyOf(film, film.shots[0]!.id, id, 'end')]: { yaw: 9 } })
    const doc = filmDocument(next)
    const saved = savedFilm(film, doc, { id: 'my-hero', name: 'Mine' })
    expect(at(saved.shots[0]!, id, 'end').yaw).toBeCloseTo(at(film.shots[0]!, id, 'end').yaw + 9)
    expect(withoutFilmChanges(doc, film).keys).toEqual({})
  })
  it('switch a device off in one scene, and one on that the preset leaves out', () => {
    const film = allFilms.find((f) => f.devices.length > 1 && f.shots.some((s) => s.hide.length))!
    const nth = film.shots.findIndex((s) => s.hide.length)
    const shot = film.shots[nth]!
    const [off, on] = [film.devices.find((d) => !shot.hide.includes(d.id))!.id, shot.hide[0]!]
    const next = withKept(full, {
      [keyOf(film, shot.id, off)]: { off: 1 },
      [keyOf(film, shot.id, on)]: { off: 0 },
    })
    const planned = planFilm(next, film, filmDocument(next))
    expect(planned.job.film.shots[nth]!.hide).toContain(off)
    expect(planned.job.film.shots[nth]!.hide).not.toContain(on)
    for (const [i, s] of planned.job.film.shots.entries()) if (i !== nth) expect(s.hide).toEqual(film.shots[i]!.hide)
  })
})

describe('a phone that a keyframe opens', () => {
  const pair = allFilms.filter((f) => f.otherScreen && f.id < f.otherScreen)
  it('puts the whole film in the layout for open phones, and back again without it', () => {
    expect(pair.length).toBeGreaterThan(0)
    for (const film of pair) {
      const id = film.devices.find((d) => d.fold !== undefined || /fold|flip/.test(d.device))?.id ?? film.devices[0]!.id
      const where = whereIs(full, 'cinematics', film)
      const key = keyOf(film, film.shots[0]!.id, id, 'end')
      expect(laidOut(withKept(full, { [key]: { fold: 60 } }), where).made.id).toBe(laidOut(full, where).made.id)
      expect(laidOut(withKept(full, { [key]: { fold: 160 } }), where).made.id).toBe(film.otherScreen)
    }
  })
  it('counts on the device it was set for, and for no other', () => {
    const film = pair[0]!
    const where = whereIs(full, 'cinematics', film)
    const own = applyChangeAt(full, where, { theme: { ground: '#101010' } })
    expect(filmDocument(inside(own, where)).theme[film.id]?.ground).toBe('#101010')
    const id = film.devices[0]!.id
    const key = keyOf(film, film.shots[0]!.id, id, 'end')
    const there = withKept(inside(own, where), { [key]: { yaw: 9 } })
    expect(filmDocument(there).keys).toEqual({ [key]: { yaw: 9 } })
  })
})
