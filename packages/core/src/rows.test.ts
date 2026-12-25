/** The rows of what moves: nothing in a film moves without a bar that says so. */
import { allFilms, eased, type Film, FPS, framesOf, offsetAt, shotAt } from '@storelit/films'
import { parseProduct, SCHEMA_VERSION } from '@storelit/schema'
import { describe, expect, it } from 'vitest'
import {
  asDrawn,
  CAMERA,
  endAt,
  type FilmChanges,
  filmDocument,
  frameOfEnd,
  nearestEnd,
  planFilm,
  rowsOf,
  stanceIn,
  withMovement,
  withPose,
  withSeen,
} from './index'

const product = parseProduct({
  id: 'p',
  schemaVersion: SCHEMA_VERSION,
  revision: 0,
  name: 'N',
  tagline: 'T',
  types: ['ios', 'web'],
  brand: { primary: '#112233', accent: '#445566' },
  assets: [],
  documents: {},
  cinematics: {},
})
const doc: FilmChanges = filmDocument(product)
const rowIn = (film: Film, what: string, d = doc) => {
  const planned = planFilm(product, film, d)
  return { ...planned, planned, spans: rowsOf(film, d, planned).find((r) => r.what === what)!.spans }
}
const viewOf = (film: Film, time: number) => {
  const { shot, part } = shotAt(film, time)
  const [a, b, t] = [shot.from, shot.to ?? shot.from, eased(shot.ease, part)]
  return JSON.stringify([a, b].map((v, i) => (JSON.stringify(a) === JSON.stringify(b) ? v : [v, i ? t : 1 - t])))
}

describe.each(allFilms.map((f) => [f.id, f] as const))('the rows of %s', (_, film) => {
  const planned = planFilm(product, film, doc)
  const { film: drawn } = planned.job
  const rows = rowsOf(film, doc, planned)
  it('have a bar wherever something moves', () => {
    expect(rows.map((r) => r.what)).toEqual([CAMERA, ...film.devices.map((d) => d.id)])
    for (let n = 1; n < framesOf(drawn); n++) {
      const [was, now] = [shotAt(drawn, (n - 1) / FPS), shotAt(drawn, n / FPS)]
      if (was.index !== now.index) continue
      const covers = (what: string) => {
        const span = rows.find((r) => r.what === what)!.spans[now.index]!
        const [a, b] = [frameOfEnd(drawn, span, 'start'), frameOfEnd(drawn, span, 'end')]
        return span.moves && a <= n && b >= n - 1
      }
      if (viewOf(drawn, (n - 1) / FPS) !== viewOf(drawn, n / FPS)) expect(covers(CAMERA), `camera at ${n}`).toBe(true)
      for (const { id } of film.devices)
        if (JSON.stringify(offsetAt(was.shot, id, was.part)) !== JSON.stringify(offsetAt(now.shot, id, now.part)))
          expect(covers(id), `${id} at ${n}`).toBe(true)
    }
  })
  it('say what each movement does, and which frame shows its ends', () => {
    for (const { what, spans } of rows)
      for (const span of spans.filter((s) => s.moves)) {
        const [start, end] = [frameOfEnd(drawn, span, 'start'), frameOfEnd(drawn, span, 'end')]
        expect(start).toBeLessThan(end)
        for (const n of [start, end]) expect(shotAt(drawn, n / FPS).index).toBe(span.nth)
        expect(endAt(drawn, span, start, 'start') && endAt(drawn, span, end, 'end')).toBe(true)
        expect(endAt(drawn, span, start + 1, 'start') || endAt(drawn, span, end - 1, 'end')).toBe(false)
        expect([nearestEnd(drawn, span, start + 1), nearestEnd(drawn, span, end - 1)]).toEqual(['start', 'end'])
        expect(span.changed).toEqual({ start: false, end: false })
        expect(span.does.length, `${what} in ${span.scene}`).toBeGreaterThan(0)
      }
  })
})

const hero = allFilms.find((f) => f.id === 'hero')!
const id = hero.devices[0]!.id
it('know a movement that was added, and a device that is not there', () => {
  const planned = planFilm(product, hero, doc)
  const still = rowsOf(hero, doc, planned)[1]!.spans.findIndex((s) => !s.moves)
  expect(still).toBeGreaterThan(-1)
  const added = withMovement(hero, doc, planned, still, id)
  const span = rowIn(hero, id, added).spans[still]!
  expect(span).toMatchObject({ moves: true, isAdded: true, does: [], start: 0, end: 1 })
  const turned = withPose(hero, added, planned, still, id, 'end', {
    turn: stanceIn(planned.made, planned.made, still, id, 'end').turn + 30,
    right: 1,
  })
  expect(rowIn(hero, id, turned).spans[still]!.does).toEqual(['Turn', 'Move'])
  const gone = withSeen(hero, doc, hero.shots[0]!.id, id, false)
  expect(rowIn(hero, id, gone).spans.map((s) => s.isThere)).toEqual(hero.shots.map((_, i) => i > 0))
})
it('a keyframe that had to go back can be kept as it is drawn', () => {
  const planned = planFilm(product, hero, doc)
  const { turn } = stanceIn(planned.made, planned.made, 0, id, 'end')
  const [asked, less] = [90, 40].map((by) => withPose(hero, doc, planned, 0, id, 'end', { turn: turn + by, right: 3 }))
  const [film, drawn] = [asked!, less!].map((d) => planFilm(product, hero, d).job.film)
  const kept = asDrawn(hero, asked!, planFilm(product, hero, asked!), drawn!)
  expect(planFilm(product, hero, kept).job.film).toEqual(drawn)
  expect(asDrawn(hero, asked!, planFilm(product, hero, asked!), film!)).toEqual(asked)
})
