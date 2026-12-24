import { type Film, FORMAT_IDS, films, PICTURES, parseFilm, scenes } from '@storelit/films'
import { anglesOf, foldingOf, screenOf, shapeOf } from '@storelit/schema'
import { Texture } from 'three'
import { describe, expect, it, vi } from 'vitest'
import { modelsFromDisk } from '../../../scripts/models/read'
import { faultsOf } from './faults'
import { lensOf } from './lamps'
import { createSets } from './sets'

// Painting real ones takes seconds, and what a thing is made of changes nothing here.
vi.mock('./surfaces', async (original) => {
  const paper = { map: null, roughnessMap: null, bumpScale: 1, metalness: 0, mean: 1, tile: 1, edge: 0.03 }
  return { ...(await original<object>()), surfaceOf: () => paper }
})
// Node has no canvas. What is painted on one counts nothing here: only where things stand does.
vi.stubGlobal(
  'OffscreenCanvas',
  class {
    constructor(
      public width: number,
      public height: number,
    ) {}
    getContext = () => ({ createLinearGradient: () => ({ addColorStop() {} }), fillRect() {}, drawImage() {} })
  },
)
await modelsFromDisk()

const sizes = FORMAT_IDS.map((format) => ({ format, ratio: PICTURES[format].width / PICTURES[format].height }))
const ASPECT = { phone: 0.46, tablet: 0.75, desktop: 1.6, cover: 0.67, inner: 1.31 }
const faults = (film: Film) =>
  faultsOf(film, Object.fromEntries(film.devices.map((d) => [d.id, ASPECT[shapeOf(d.device)]])), sizes)

const apple = {
  phone: 'iphone-pro',
  tablet: 'ipad',
  desktop: 'macbook-pro',
  cover: 'iphone-duo',
  inner: 'iphone-duo-open',
} as const
describe.each(scenes.map((s) => [s.id, s] as const))('scene %s', (_, scene) => {
  it('has nothing wrong in any size, with either platform’s devices', () => {
    expect(faults(scene).problems).toEqual([])
    const devices = scene.devices.map((d) => (d.device === 'monitor' ? d : { ...d, device: apple[shapeOf(d.device)] }))
    expect(faults({ ...scene, devices }).problems).toEqual([])
  })
})
/** At every angle. A nearly shut phone turns its inner screen away and shows little of it, which is no fault of the scene. */
const BY_ITSELF = /is turned \d+° away|take up only/
describe.each(scenes.filter((s) => s.otherScreen).map((s) => [s.id, s] as const))('scene %s', (_, scene) => {
  it('keeps foldables whole and clear of each other, however far they are open and turned', () => {
    const { isOpen } = foldingOf(scene.devices[0]!.device)!
    const wrong: string[] = []
    for (const device of isOpen
      ? (['android-fold-open', 'iphone-duo-open'] as const)
      : (['android-fold', 'iphone-duo'] as const)) {
      const [least, most] = anglesOf(device)!
      for (const part of [0, 1 / 3, 2 / 3, 1])
        for (const turned of [false, true]) {
          const fold = Math.round(least + (most - least) * part)
          const devices = scene.devices.map((d) => ({ ...d, device, fold }))
          const aspect = turned ? 1 / screenOf(device) : screenOf(device)
          const { problems } = faultsOf(
            { ...scene, devices },
            Object.fromEntries(devices.map((d) => [d.id, aspect])),
            sizes,
          )
          wrong.push(
            ...problems
              .filter((p) => !BY_ITSELF.test(p))
              .map((p) => `${device} ${fold}°${turned ? ', turned' : ''}: ${p}`),
          )
        }
    }
    expect(wrong).toEqual([])
  })
})

describe('what is wrong with a scene', () => {
  const made = (more: { devices?: object[]; props?: object[]; from?: object }) =>
    parseFilm({
      id: 'my-test',
      name: 'Test',
      kit: 'studio',
      theme: { ground: '#dddddd', ink: '#111111', accent: '#888888', alt: '#666666' },
      stage: { look: 'clean', sky: 'ground', floor: 'ground' },
      props: more.props ?? [],
      devices: more.devices ?? [phone('a', {})],
      shots: [{ id: 'still', seconds: 1, from: { pitch: 6, fill: 0.7, ...more.from } }],
    })
  const phone = (id: string, place: object) => ({ id, device: 'android-round', slot: 'phone.1', place })
  const block = (at: number[], size = [1.2, 1, 1.2], shape = 'box') => ({ id: 'block', shape, size, at, color: 'alt' })
  const said = (more: Parameters<typeof made>[0]) => faults(made(more)).problems.join('\n')

  it('is nothing for a phone that simply stands there', () => {
    const { seen, problems } = faults(made({}))
    expect(problems).toEqual([])
    expect(seen.map((s) => s.format)).toEqual(['wide', 'square', 'tall'])
    for (const s of seen) expect(s).toMatchObject({ device: 'a', inside: 1, hidden: 0 })
  })
  it('names a screen that something hides', () => {
    expect(said({ props: [block([0, 0, 1])] })).toMatch(/wide: something hides \d+% of the screen of "a"/)
  })
  it('names a screen that is turned away or shows its back', () => {
    expect(said({ devices: [phone('a', { yaw: 70 })] })).toMatch(/"a" is turned \d+° away/)
    expect(said({ devices: [phone('a', { yaw: 180 })] })).toContain('"a" shows its back')
  })
  it('names a device outside the picture, and screens that are too small', () => {
    const devices = [phone('a', {}), phone('b', { x: 9 })]
    expect(said({ devices, from: { on: 'a' } })).toContain('"b" is outside the picture')
    expect(said({ from: { fill: 0.15 } })).toMatch(/the screens take up only \d% .*Raise "fill"/)
  })
  it('names a device that floats, but not one that stands on something', () => {
    expect(said({ devices: [phone('a', { y: 0.5 })] })).toContain('"a" hangs 0.50 above')
    expect(said({ devices: [phone('a', { y: 1 })], props: [block([0, 0, 0])] })).toBe('')
  })
  it('names things that stand in each other, once', () => {
    const both = said({ devices: [phone('a', {}), phone('b', { x: 0.4, z: 0.02 })] })
    expect(both.match(/stands partly inside/g)).toHaveLength(1)
    expect(said({ props: [block([0, 0, 0])] })).toContain('"a" stands partly inside "block"')
    // Beside a round block, in the corner of the box around it, there is room.
    const beside = [phone('a', { x: 0.93, z: 0.93, yaw: 45 })]
    expect(said({ devices: beside, props: [block([0, 0, 0], [2, 1, 2], 'cylinder')] })).not.toContain('inside "block"')
  })
})

describe('focus', () => {
  const sets = createSets(() => new Texture(), 1)
  const scene = scenes.find((s) => s.id === 'night-screen')!
  const pose = (from: object) => {
    const [shot] = scene.shots
    const film = { ...scene, shots: [{ ...shot!, from: { ...shot!.from, ...from } }] }
    return sets.pose(film, { laptop: 1.6 }, 0, 16 / 9, {})
  }
  it('is on the point of the picture that the scene names', () => {
    const [left, right] = [pose({ sharp: [-0.4, 0] }), pose({ sharp: [0.4, 0] })]
    // The screen is seen from one side, so one half of it is nearer.
    expect(Math.abs(left.distance - right.distance)).toBeGreaterThan(0.2)
    expect([left.blur, right.blur]).toEqual([scene.shots[0]!.from.blur, scene.shots[0]!.from.blur])
  })
  it('is as shallow as asked, and films have none of their own', () => {
    expect(lensOf(0)).toBeLessThan(lensOf(0.2))
    expect(lensOf(0.2)).toBeLessThan(lensOf(1))
    const film = films[0]!
    const aspects = Object.fromEntries(film.devices.map((d) => [d.id, 1.6]))
    expect(sets.pose(film, aspects, 0, 16 / 9, {}).blur).toBeUndefined()
  })
})
