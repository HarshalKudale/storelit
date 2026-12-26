/** All there is to know about a device stands in its record, so that a new one needs nothing else. */
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  DEVICE_IDS,
  DEVICES,
  type DeviceId,
  deviceNamed,
  deviceOfFrame,
  devicesOfSize,
  familyOf,
  foldingCapture,
  foldingOf,
  isHidden,
  isWindow,
  LISTED,
  publicId,
  recordOf,
  type Shape,
  screenOf,
  shapeOf,
  stands,
  takesShape,
} from './devices'

describe('the record of a device', () => {
  it('has a place of its own on the list, unless it is no longer offered or the open half of a phone', () => {
    for (const id of DEVICE_IDS)
      expect(LISTED.filter((l) => l === id).length, id).toBe(isHidden(id) || foldingOf(id)?.isOpen ? 0 : 1)
    const places = DEVICE_IDS.flatMap((id) => (recordOf(id).list ? [recordOf(id).list!.join(' ')] : []))
    expect(new Set(places).size).toBe(places.length)
  })
  it('has a name and an address that no other one has', () => {
    const shut = DEVICE_IDS.filter((id) => !foldingOf(id)?.isOpen)
    expect(new Set(shut.map(publicId)).size).toBe(shut.length)
    expect(new Set(DEVICE_IDS.map((id) => DEVICES[id].name)).size).toBe(DEVICE_IDS.length)
    for (const id of shut) expect(deviceNamed(publicId(id)), id).toBe(id)
    // A name of today is never the key of another one, which projects from before may ask for.
    for (const id of DEVICE_IDS)
      expect(DEVICE_IDS.filter((d) => d === publicId(id) && d !== id && d in DEVICES)).toEqual([])
  })
  it('has a screen and a model, or is a window and has the measures to draw it', () => {
    for (const id of DEVICE_IDS) {
      const { screen, drawing, drawn } = recordOf(id)
      expect([!!screen, !!drawing, !!drawn], id).toEqual(isWindow(id) ? [false, false, true] : [true, true, false])
      // Phones and tablets are held upright, and what stands on a desk is wide.
      if (screen && !foldingOf(id)?.isOpen) expect(screen[0] > screen[1], id).toBe(stands(id))
    }
  })
  it('says which shapes its screen takes, among them its own and every size known to come from it', () => {
    for (const id of DEVICE_IDS) {
      const { screen, sizes = [], takes } = recordOf(id)
      expect(!!takes, id).toBe(!isWindow(id))
      if (takes) expect(takes[0] < takes[1], id).toBe(true)
      for (const [w, h] of [...(screen ? [screen] : []), ...sizes])
        for (const aspect of stands(id) ? [w / h] : [w / h, h / w])
          expect(takesShape(id, aspect), `${id} ${w} × ${h}`).toBe(true)
    }
    expect([0.2, 1, 5].map((aspect) => takesShape('window', aspect))).toEqual([true, true, true])
  })
  it('of a folding phone agrees with that of its other half', () => {
    const folding = DEVICE_IDS.filter((id) => recordOf(id).opens)
    expect(folding.length).toBeGreaterThan(1)
    for (const id of folding) {
      const [one, two] = [recordOf(id), recordOf(foldingOf(id)!.open)]
      expect([shapeOf(id), shapeOf(foldingOf(id)!.open)]).toEqual(['cover', 'inner'])
      for (const part of ['is', 'of', 'drawing', 'usual'] as const) expect(one[part], `${id} ${part}`).toBe(two[part])
      expect(one.look.body).toBe(two.look.body)
    }
    // Each half is that of one phone.
    expect(DEVICE_IDS.filter((id) => shapeOf(id) === 'inner').every((id) => foldingOf(id)?.isOpen)).toBe(true)
    expect(DEVICE_IDS.filter((id) => shapeOf(id) === 'cover').every((id) => recordOf(id).opens)).toBe(true)
  })
})

describe('what stands for others', () => {
  const usual = DEVICE_IDS.filter((id) => recordOf(id).usual)
  it('is one device of each kind for Android and for iOS, which can still be chosen', () => {
    for (const shape of ['phone', 'tablet', 'cover', 'inner'] as Shape[])
      expect(
        usual
          .filter((id) => shapeOf(id) === shape)
          .map((id) => DEVICES[id].of)
          .sort(),
        shape,
      ).toEqual(['android', 'apple'])
    expect(usual.filter(isHidden)).toEqual([])
  })
  it('is a computer for each usual shape, and a window for all others', () => {
    const desks = usual.filter((id) => shapeOf(id) === 'desktop')
    expect(desks.filter(isWindow).length).toBe(1)
    const shapes = desks.filter(stands).map((id) => screenOf(id))
    expect(shapes.map((s) => s.toFixed(2)).sort()).toEqual(['1.60', '1.78'])
  })
  it('is one device for each word of a template', () => {
    expect([deviceOfFrame('phone'), deviceOfFrame('window')].map(familyOf)).toEqual(['phone', 'window'])
    expect(DEVICE_IDS.filter((id) => recordOf(id).frame).length).toBe(2)
  })
})

it('a size that stores ask for says which screen it is from, but not against where it is put', () => {
  for (const id of DEVICE_IDS)
    for (const [w, h] of recordOf(id).asked ?? []) {
      expect([foldingCapture(w, h), foldingCapture(h, w)], id).toEqual([shapeOf(id), shapeOf(id)])
      expect(devicesOfSize(w, h), id).toEqual([])
    }
})

it('no rule names a device: whoever needs to know something asks its record', () => {
  const root = join(import.meta.dirname, '../../..')
  // Those that are also the word for a kind of screen, a frame or a place in a film cannot be told apart here.
  const words = ['phone', 'window', 'laptop', 'monitor', 'iphone', 'ipad']
  const ids = DEVICE_IDS.filter((id: DeviceId) => !words.includes(id))
  const named = new RegExp(`['"\`](${ids.join('|')})['"\`]`)
  const mayName = ['packages/schema/src/devices.ts', 'packages/render/src/shapes.ts']
  const files = ['packages', 'apps'].flatMap((top) =>
    readdirSync(join(root, top)).flatMap((name) => {
      const src = join(top, name, 'src')
      return readdirSync(join(root, src), { recursive: true, encoding: 'utf8' }).map((f) =>
        join(src, f).replaceAll('\\', '/'),
      )
    }),
  )
  const code = files.filter((f) => /\.tsx?$/.test(f) && !/\.test\.ts$/.test(f) && !mayName.includes(f))
  expect(code.length).toBeGreaterThan(80)
  expect(code.filter((f) => named.test(readFileSync(join(root, f), 'utf8')))).toEqual([])
})
