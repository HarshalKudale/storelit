/** Captures for one scene of a film alone. */
import { allFilms, aloneIn, type Film, runsOn } from '@storelit/films'
import { type Asset, FilmDocument, type Product, parseProduct, SCHEMA_VERSION } from '@storelit/schema'
import { describe, expect, it } from 'vitest'
import { type FilmChanges, planFilm, screenKey } from './index'

const file = (n: number, width: number, height: number, mime = 'image/png'): Asset => ({
  id: `a${n}`,
  kind: mime === 'image/png' ? 'screenshot' : 'recording',
  orientation: width > height ? 'landscape' : 'portrait',
  hash: String(n).padStart(64, '0'),
  file: `${String(n).padStart(64, '0')}.${mime.split('/')[1]}`,
  name: `${n}`,
  mime,
  width,
  height,
  ...(mime === 'image/png' ? { headline: `About ${n}` } : {}),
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
const [clip, other] = [file(8, 1206, 2622, 'video/mp4'), file(9, 1206, 2622, 'video/mp4')]
const [outer, inner, inner2] = [file(11, 1398, 2034), file(12, 2853, 2007), file(13, 2853, 2007)]
const film = (id: string) => allFilms.find((f) => f.id === id)!
/** What each scene shows on each device, by the names of the files. */
const shown = (p: Product, made: Film, slots: Record<string, string | null>, starts: FilmDocument['starts'] = {}) => {
  const planned = planFilm(p, made, FilmDocument.parse({ slots, starts }) as FilmChanges)
  return Object.fromEntries(
    planned.job.film.shots.map((s) => [
      s.id,
      Object.fromEntries(
        planned.job.film.devices
          .filter((d) => !s.hide.includes(d.id))
          .map((d) => [d.id, planned.media[s.slots[d.id] ?? d.slot]?.name ?? null]),
      ),
    ]),
  )
}
const on = (id: string, scene: string, device: string) => screenKey(film(id), scene, device)

describe('a capture for one scene', () => {
  it('leaves every film as it was that has none', () => {
    const p = product([...phones, clip, outer, inner, file(20, 1600, 1000), file(21, 2064, 2752)])
    for (const made of allFilms) {
      const { job } = planFilm(p, made, FilmDocument.parse({}) as FilmChanges)
      expect(Object.keys(job.slots).filter((slot) => aloneIn(slot))).toEqual([])
    }
  })
  it('can be given to every screen of every scene of every film, and changes no other', () => {
    const [desk, desk2] = [file(20, 1600, 1000), file(22, 1600, 1000)]
    const [pad, pad2] = [file(21, 2064, 2752), file(23, 2064, 2752)]
    const own: Record<string, Asset> = { phone: file(30, 1206, 2622), desktop: desk2, tablet: pad2 }
    const p = product([...phones, desk, pad, outer, inner, ...Object.values(own), inner2])
    let tried = 0
    for (const made of allFilms) {
      const before = shown(p, made, {})
      for (const [nth, shot] of made.shots.entries())
        for (const d of made.devices) {
          if (shot.hide.includes(d.id)) continue
          const shape = d.slot.split('.')[0]!
          const [side, to] =
            shape === 'cover'
              ? ['cover' as const, outer]
              : [shape === 'inner' ? ('inner' as const) : undefined, own[shape] ?? inner2]
          const after = shown(p, made, { [screenKey(made, shot.id, d.id, side)]: to!.id })
          tried++
          expect(after[shot.id]?.[d.id], `${made.id} ${shot.id} ${d.id}`).toBe(to!.name)
          for (const [other, s] of made.shots.entries()) {
            // What goes on without a cut and has no capture of its own shows the same.
            let from = other
            while (
              from > nth &&
              runsOn(made, from) &&
              (made.shots[from]!.slots[d.id] ?? d.slot) === (made.shots[from - 1]!.slots[d.id] ?? d.slot)
            )
              from--
            if (from === nth || (made.story && s.follows && !s.slots[d.id] && nth === other - 1)) continue
            expect(after[s.id], `${made.id}: ${s.id} after ${shot.id}`).toEqual(before[s.id])
          }
        }
    }
    expect(tried).toBeGreaterThan(140)
  })
  it('lies over the one for the whole film, which old projects have', () => {
    const p = product(phones)
    expect(shown(p, film('hero'), { 'phone.1@hero': 'a3' })).toEqual({
      turn: { phone: '3' },
      close: { phone: '3' },
      rest: { phone: '3' },
    })
    expect(shown(p, film('hero'), { 'phone.1@hero': 'a3', [on('hero', 'close', 'phone')]: 'a4' })).toEqual({
      turn: { phone: '3' },
      close: { phone: '4' },
      rest: { phone: '3' },
    })
  })
  it('can be left empty', () => {
    const p = product(phones)
    expect(shown(p, film('hero'), { [on('hero', 'close', 'phone')]: null })).toMatchObject({
      turn: { phone: '1' },
      close: { phone: null },
    })
  })
  it('goes on where a film runs on without a cut', () => {
    const p = product(phones)
    expect(shown(p, film('glide'), { [on('glide', 'glide', 'phone')]: 'a4' })).toEqual({
      glide: { phone: '4' },
      settle: { phone: '4' },
    })
    expect(shown(p, film('glide'), { [on('glide', 'settle', 'phone')]: 'a4' })).toEqual({
      glide: { phone: '1' },
      settle: { phone: '4' },
    })
  })
  it('says how the phone is held where it is the first', () => {
    const wide = file(40, 2622, 1206)
    const p = product([...phones, wide])
    const { job } = planFilm(
      p,
      film('hero'),
      FilmDocument.parse({ slots: { [on('hero', 'turn', 'phone')]: 'a40' } }) as FilmChanges,
    )
    expect(job.slots[job.film.devices[0]!.slot]).toBe(wide.hash)
  })
  it('starts a recording with its scene, and lets it run on where the next one shows it too', () => {
    const p = product([...phones, clip, other])
    const plan = (slots: Record<string, string>, starts = {}) =>
      planFilm(p, film('hero'), FilmDocument.parse({ slots, starts }) as FilmChanges).job
    const slotsIn = (job: ReturnType<typeof plan>) => job.film.shots.map((s) => s.slots.phone)
    const [close, rest] = [on('hero', 'close', 'phone'), on('hero', 'rest', 'phone')]
    // The film's own choice is the first recording.
    expect(slotsIn(plan({ [close]: 'a9' }))).toEqual(['phone.1', 'phone.1:close/phone', 'phone.1'])
    expect(slotsIn(plan({ [close]: 'a9', [rest]: 'a9' }))).toEqual([
      'phone.1',
      'phone.1:close/phone',
      'phone.1:close/phone',
    ])
    expect(slotsIn(plan({ [close]: 'a8' }))).toEqual(['phone.1', 'phone.1', 'phone.1'])
    const later = plan({ [close]: 'a8' }, { [close]: { asset: 'a8', at: 4 } })
    expect(slotsIn(later)).toEqual(['phone.1', 'phone.1:close/phone', 'phone.1'])
    expect(later.starts).toEqual({ 'phone.1:close/phone': 4 })
  })
  it('is one for each screen of a folding phone, which both of its layouts share', () => {
    const p = product([outer, inner, inner2])
    const [shut, open] = [film('fold-revolve'), film('fold-revolve-open')]
    expect(screenKey(shut, 'turn', 'phone', 'inner')).toBe(screenKey(open, 'turn', 'phone', 'inner'))
    const slots = { [screenKey(open, 'turn', 'phone', 'inner')]: 'a13' }
    expect(shown(p, open, slots)).toEqual({ edge: { phone: '12' }, turn: { phone: '13' } })
    expect(shown(p, shut, slots)).toEqual({ edge: { phone: '11' }, turn: { phone: '11' } })
  })
})
describe('in a story', () => {
  const story = film('story')
  const p = product(phones.slice(0, 3))
  it('goes with its capture, also once another scene is left out', () => {
    const slots = { [on('story', 'three', 'phone')]: 'a1' }
    expect(shown(p, story, slots)).toMatchObject({ one: { phone: '1' }, two: { phone: '2' }, three: { phone: '1' } })
    const less = shown(p, story, { ...slots, [on('story', 'two', 'phone')]: null })
    expect(Object.keys(less)).toEqual(['open', 'one', 'three', 'end'])
    expect(less).toMatchObject({ one: { phone: '1' }, three: { phone: '1' } })
  })
  it('brings back a scene that had no capture left', () => {
    expect(Object.keys(shown(p, story, {}))).toEqual(['open', 'one', 'two', 'three', 'end'])
    const more = shown(p, story, { [on('story', 'five', 'phone')]: 'a2' })
    expect(Object.keys(more)).toEqual(['open', 'one', 'two', 'three', 'five', 'end'])
    expect(more).toMatchObject({ five: { phone: '2' }, end: { phone: '2' } })
  })
  it('can be another one at the end than in the scene before', () => {
    const more = shown(p, story, { [on('story', 'end', 'phone')]: 'a1' })
    expect(more).toMatchObject({ three: { phone: '3' }, end: { phone: '1' } })
    expect(Object.keys(more)).toEqual(['open', 'one', 'two', 'three', 'end'])
  })
})
