import { DEVICES, shapeOf } from '@storelit/schema'
import { describe, expect, it } from 'vitest'
import {
  axes,
  cameraFor,
  eased,
  FILM_LOOKS,
  FORMATS,
  films,
  framesOf,
  parseFilm,
  reach,
  scenes,
  secondsOf,
  shotAt,
  type Vec,
  View,
  viewFor,
} from './index'

const box: Vec[] = [-1, 1].flatMap((x) => [0, 3].flatMap((y) => [-0.1, 0.1].map((z): Vec => [x, y, z])))
/** Where a point lands in the picture, from -1 to 1 each way. */
function seen(p: Vec, c: ReturnType<typeof cameraFor>, aspect: number) {
  const { right, up, back } = axes(c.yaw, c.pitch)
  const d = p.map((v, i) => v - c.target[i]!)
  const along = (a: Vec) => a[0] * d[0]! + a[1] * d[1]! + a[2] * d[2]!
  const [rx, ry] = reach(c.lens, aspect)
  const far = c.distance - along(back)
  return [along(right) / far / rx, along(up) / far / ry] as const
}

describe('camera', () => {
  for (const { name, width, height } of Object.values(FORMATS))
    for (const yaw of [0, 35, -60])
      it(`shows the whole subject in ${name} from ${yaw}`, () => {
        const c = cameraFor(View.parse({ yaw, pitch: 12, fill: 0.8 }), box, width / height)
        const at = box.flatMap((p) => seen(p, c, width / height).map(Math.abs))
        expect(Math.max(...at)).toBeLessThanOrEqual(0.801)
        expect(Math.max(...at)).toBeGreaterThan(0.6)
      })
  it('takes the values meant for a format', () => {
    const view = View.parse({ yaw: 10, fill: 0.5, tall: { fill: 0.9 }, square: { yaw: 0 } })
    expect(viewFor(view, 16 / 9)).toBe(view)
    expect(viewFor(view, 1)).toMatchObject({ yaw: 0, fill: 0.5 })
    expect(viewFor(view, 9 / 16)).toMatchObject({ yaw: 10, fill: 0.9 })
  })
  it('eases from start to end', () => {
    for (const ease of ['linear', 'in', 'out', 'inOut'] as const) {
      expect(eased(ease, 0)).toBe(0)
      expect(eased(ease, 1)).toBe(1)
    }
  })
})

describe.each([...films, ...scenes].map((f) => [f.id, f] as const))('%s', (_, film) => {
  const ids = film.devices.map((d) => d.id)
  it('reads its own output unchanged', () => expect(parseFilm(JSON.parse(JSON.stringify(film)))).toEqual(film))
  it.skipIf(film.kit)('lasts between 5 and 15 seconds, in whole frames', () => {
    expect(secondsOf(film)).toBeGreaterThanOrEqual(5)
    expect(secondsOf(film)).toBeLessThanOrEqual(15)
    expect(secondsOf(film) * 30).toBeCloseTo(framesOf(film), 6)
  })
  it('has every shot on screen', () => {
    const found = new Set(Array.from({ length: framesOf(film) }, (_, i) => shotAt(film, i / 30).index))
    expect(found.size).toBe(film.shots.length)
    expect(new Set(film.shots.map((s) => s.id)).size).toBe(film.shots.length)
  })
  it('uses devices that exist and none in Apple style', () => {
    expect(new Set(ids).size).toBe(ids.length)
    for (const d of film.devices) {
      expect(DEVICES[d.device].of).not.toBe('apple')
      expect(d.slot.split('.')[0]).toBe(shapeOf(d.device))
    }
    for (const s of film.shots) {
      for (const v of [s.from, s.to ?? s.from])
        for (const on of [v.on, v.square?.on, v.tall?.on]) expect(['all', undefined, ...ids]).toContain(on)
      for (const id of [...Object.keys(s.moves), ...Object.keys(s.slots), ...s.hide]) expect(ids).toContain(id)
      expect(s.hide.length).toBeLessThan(ids.length)
    }
  })
  it('stays in front of the screens', () => {
    for (const s of film.shots)
      for (const v of [s.from, s.to ?? s.from].flatMap((v) => [16 / 9, 1, 9 / 16].map((a) => viewFor(v, a)))) {
        expect(Math.abs(v.yaw)).toBeLessThanOrEqual(75)
        expect(v.pitch).toBeGreaterThanOrEqual(0)
      }
  })
})

describe('studio scenes', () => {
  const [scene] = scenes
  it('are kept apart from films, and no two have the same id', () => {
    expect(scenes.length).toBeGreaterThanOrEqual(8)
    for (const s of scenes) expect([s.kit, !!s.about]).toEqual(['studio', true])
    for (const f of films) expect([f.kit, FILM_LOOKS.includes(f.stage.look)]).toEqual([undefined, true])
    // A project keeps the changes to both by these.
    const ids = [...films, ...scenes].map((f) => f.id)
    expect(new Set(ids).size).toBe(ids.length)
  })
  it('stand still, in one shot and in real light', () => {
    const { from } = scene!.shots[0]!
    const no = (change: object) => () => parseFilm({ ...scene, ...change })
    expect(no({ shots: [scene!.shots[0], { id: 'two', seconds: 1, from }] })).toThrow()
    expect(no({ shots: [{ id: 'still', seconds: 1, from, to: from }] })).toThrow()
    expect(no({ stage: { ...scene!.stage, look: 'flat' } })).toThrow(/A studio scene cannot have the look/)
  })
  it('have looks that films do not', () => {
    expect(() => parseFilm({ ...films[0], stage: { ...films[0]!.stage, look: 'clean' } })).toThrow(/A film cannot/)
  })
})
