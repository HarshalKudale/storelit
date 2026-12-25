/** For `limits.*.test.ts`: what someone changes of a film's movements never makes anything go through anything. */
import {
  asFar,
  CAMERA,
  ENDS,
  type End,
  eachKey,
  type FilmChanges,
  filmDocument,
  framingIn,
  framingRanges,
  groundOf,
  type Kept,
  type Keys,
  keptFraming,
  keptStance,
  planFilm,
  stanceIn,
  stanceRanges,
  withKeys,
  withPose,
} from '@storelit/core'
import { type Film, startsOf } from '@storelit/films'
import { parseProduct, SCHEMA_VERSION, screenOf } from '@storelit/schema'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { createLimits } from './limits'
import { createSets } from './sets'
import { NONE, touchesIn } from './spacing'
import './spacing.casts'

const aspectsOf = (film: Film) => Object.fromEntries(film.devices.map((d) => [d.id, screenOf(d.device)]))
/** Chance that is the same every time. */
function chance(seed: number) {
  let a = seed
  return (from: number, to: number) => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return from + (((t ^ (t >>> 14)) >>> 0) / 4294967296) * (to - from)
  }
}
/** Keyframes by scene, what they are of, and end. */
const keysOf =
  (all: Record<string, Kept>): Keys =>
  (scene, what, end) =>
    all[[scene, what, end].filter(Boolean).join('.')]
/** The film with some keyframes put anywhere. */
function shaken(base: Film, seed: number): Film {
  const n = chance(seed)
  const all: Record<string, Kept> = {}
  for (const [nth, shot] of base.shots.entries())
    for (const end of ENDS) {
      for (const d of base.devices) {
        if (shot.hide.includes(d.id) || n(0, 1) < 0.5) continue
        const to = {
          turn: d.place.yaw + n(-180, 180),
          lean: d.place.pitch + n(-10, 60),
          spin: n(-90, 90),
          right: n(-25, 25),
          near: n(-25, 25),
          up: n(-20, 30),
          ...(d.fold === undefined && !base.otherScreen ? {} : { fold: Math.round(n(0, 180)) }),
        }
        all[`${shot.id}.${d.id}.${end}`] = keptStance(base, nth, d.id, end, {}, to)
      }
      if (n(0, 1) < 0.5)
        all[`${shot.id}.${CAMERA}.${end}`] = keptFraming(
          base,
          nth,
          end as End,
          {},
          {
            orbit: n(-120, 120),
            height: n(-40, 80),
            zoom: n(30, 400),
          },
        )
    }
  return withKeys(base, keysOf(all))
}

const product = parseProduct({
  id: 'p',
  schemaVersion: SCHEMA_VERSION,
  revision: 0,
  name: 'N',
  tagline: 'T',
  types: ['ios'],
  brand: { primary: '#112233', accent: '#445566' },
  assets: [],
  documents: {},
  cinematics: {},
})

/** Tests of these films. They are spread over files, which run side by side. */
export const staysClear = (some: readonly Film[]) =>
  describe.each(some.map((f) => [f.id, f] as const))('in %s', (_, base) => {
    const aspects = aspectsOf(base)
    it('what is said to stand on something really touches it', () => {
      const sets = createSets(() => new THREE.Texture(), 1)
      for (const [nth, shot] of base.shots.entries())
        for (const end of ENDS) {
          const at = startsOf(base)[nth]! + (end === 'end' ? shot.seconds - 1e-5 : 0)
          const { set } = sets.pose(base, aspects, at, 16 / 9, {})
          set.scene.updateMatrixWorld(true)
          for (const { spec, group, hull } of set.devices) {
            const on = shot.hide.includes(spec.id) ? undefined : groundOf(base, nth, spec.id, end)
            if (!on) continue
            const prop = base.props.find((p) => p.id === on)
            const low = Math.min(...hull.map((h) => h.clone().applyMatrix4(group.matrixWorld).y))
            const said = `${shot.id}.${end}/${spec.id} on ${on}`
            expect(Math.abs(low - (prop ? prop.at[1] + prop.size[1] : 0)), said).toBeLessThan(0.07)
          }
        }
      sets.clear()
    })
    it('a film that nobody changed stays as it is', () => {
      const limits = createLimits()
      expect(limits.settle({ film: base, base }, aspects)).toEqual({ film: base, held: [], stuck: [] })
    })
    it('keyframes put anywhere are brought back to where they fit', { timeout: 60_000 }, () => {
      const limits = createLimits()
      for (const seed of [1, 2]) {
        const wild = shaken(base, seed)
        const { film: tame, held, stuck } = limits.settle({ film: wild, base }, aspects)
        expect(stuck).toEqual([])
        const deep = touchesIn(tame, aspects).filter((t) => t.deep > NONE + 0.02)
        expect({ seed, deep }).toEqual({ seed, deep: [] })
        // Once there it stays there.
        expect(limits.settle({ film: tame, base }, aspects).held).toEqual([])
        for (const h of held) expect(h.part).toBeLessThan(1)
      }
    })
    it('what a hand leaves behind stays where it is', { timeout: 60_000 }, () => {
      // The same steps as in the editor: asked for, brought as far as it gets, and kept in the numbers of people.
      const limits = createLimits()
      const n = chance(7)
      let doc: FilmChanges = filmDocument(product)
      let planned = planFilm(product, base, doc)
      const on = planned.made
      const keyframes: [number, string, End][] = []
      eachKey(base, doc, planned, (nth, what, end) => keyframes.push([nth, what, end]))
      for (let i = 0; i < 8; i++) {
        const [nth, what, end] = keyframes[Math.floor(n(0, keyframes.length))]!
        const read = (f: Film) => (what === CAMERA ? framingIn(f, nth, end) : stanceIn(f, on, nth, what, end))
        const ranges = what === CAMERA ? framingRanges(on, nth, end) : stanceRanges(on, nth, what, end)
        const asked = Object.fromEntries(
          Object.entries(ranges)
            .filter(() => n(0, 1) < 0.6)
            .map(([part, [least, most]]) => [part, Math.round(n(least, most) * 10) / 10]),
        ) as Record<string, number>
        const next = planFilm(product, base, withPose(base, doc, planned, nth, what, end, asked))
        const came = read(limits.reach(planned.job.film, next.job.film, on, aspects, what, i % 2 === 0))
        const { kept } = asFar(asked, { ...came }, { ...read(planned.job.film) })
        doc = withPose(base, doc, planned, nth, what, end, kept)
        planned = planFilm(product, base, doc)
        const { held, stuck } = limits.settle({ film: planned.job.film, base: planned.job.base ?? on }, aspects)
        expect({ i, what, nth, end, held, stuck }).toEqual({ i, what, nth, end, held: [], stuck: [] })
      }
    })
  })
