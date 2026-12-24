import { canLean, type Film, FORMAT_IDS, isMoved, type Moved, PICTURES, parseFilm, scenes } from '@storelit/films'
import { shapeOf } from '@storelit/schema'
import * as THREE from 'three'
import { acceleratedRaycast, MeshBVH } from 'three-mesh-bvh'
import { describe, expect, it, vi } from 'vitest'
import { modelsFromDisk } from '../../../scripts/models/read'
import { outliner } from './clash'
import { createExaminer } from './faults'
import { around, centreOf } from './geometry'
import { createSets, type Posed } from './sets'

await modelsFromDisk()

// Painting real ones takes seconds, and what a thing is made of changes nothing here.
vi.mock('./surfaces', async (original) => {
  const paper = { map: null, roughnessMap: null, bumpScale: 1, metalness: 0, mean: 1, tile: 1, edge: 0.03 }
  return { ...(await original<object>()), surfaceOf: () => paper }
})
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
const sizes = FORMAT_IDS.map((format) => ({ format, ratio: PICTURES[format].width / PICTURES[format].height }))
const ASPECT = { phone: 0.46, tablet: 0.75, desktop: 1.6, cover: 0.67, inner: 1.31 }
const aspectsOf = (film: Film) => Object.fromEntries(film.devices.map((d) => [d.id, ASPECT[shapeOf(d.device)]]))
const apple = {
  phone: 'iphone-pro',
  tablet: 'ipad',
  desktop: 'macbook-pro',
  cover: 'iphone-duo',
  inner: 'iphone-duo-open',
} as const
const onApple = (scene: Film): Film => ({
  ...scene,
  devices: scene.devices.map((d) => (d.device === 'monitor' ? d : { ...d, device: apple[shapeOf(d.device)] })),
})
const withMove = (scene: Film, id: string, moved: Partial<Moved>): Film =>
  parseFilm({ ...scene, devices: scene.devices.map((d) => (d.id === id ? { ...d, moved } : d)) })
const byId = (id: string) => scenes.find((s) => s.id === id)!
const sets = createSets(() => new THREE.Texture(), 1)
const pose = (film: Film, ratio = 16 / 9): Posed => sets.pose(film, aspectsOf(film), 0, ratio, {})

/** Looks at the shapes themselves: how much of what touches has its surface right below, and what is behind the wall. */
function standing({ set }: Posed, film: Film, id: string) {
  set.scene.updateMatrixWorld(true)
  const nth = film.devices.findIndex((d) => d.id === id)
  const { group, hull } = set.devices[nth]!
  const points = hull.map((h) => h.clone().applyMatrix4(group.matrixWorld))
  const low = Math.min(...points.map((p) => p.y))
  const foot = around(points.flatMap((p) => (p.y < low + 0.03 ? [[p.x, p.z] as const] : [])))
  const middle = centreOf(foot)
  for (const mesh of set.props) {
    mesh.geometry.boundsTree ??= new MeshBVH(mesh.geometry)
    mesh.raycast = acceleratedRaycast
  }
  const down = new THREE.Raycaster()
  const held = ([x, z]: readonly [number, number]) => {
    if (Math.abs(low) < 0.02) return true
    down.set(new THREE.Vector3(x, low + 0.1, z), new THREE.Vector3(0, -1, 0))
    const hit = down.intersectObjects(set.props, false)[0]
    return !!hit && Math.abs(hit.point.y - low) < 0.06
  }
  // Rings from its middle to its edge, each counted for the part of the foot that it stands for.
  let [all, over] = [0, 0]
  for (const [i, a] of foot.entries()) {
    const b = foot[(i + 1) % foot.length]!
    const wide = Math.hypot(b[0] - a[0], b[1] - a[1])
    for (const along of [0.25, 0.75])
      for (const out of [0.2, 0.4, 0.6, 0.8, 0.98]) {
        const at = [0, 1].map((k) => middle[k]! + (a[k]! + (b[k]! - a[k]!) * along - middle[k]!) * out) as [
          number,
          number,
        ]
        all += wide * out
        if (held(at)) over += wide * out
      }
  }
  return { low, over: over / all, middle: held(middle), back: Math.min(...points.map((p) => p.z)), behind: set.behind }
}

describe.each(scenes.map((s) => [s.id, s] as const))('devices of %s', (_, plain) => {
  it.each([
    ['ours', plain],
    ['Apple style', onApple(plain)],
  ])('stay on what they stand on, however far they are moved (%s)', (_, scene) => {
    for (const d of scene.devices) {
      const home = standing(pose(scene), scene, d.id)
      for (const [right, near] of [
        [99, 0],
        [-99, 0],
        [0, 99],
        [0, -99],
        [99, 99],
        [-99, -99],
      ] as const)
        for (const turn of [0, 40, -65])
          for (const lean of canLean(d) ? [0, 35] : [0]) {
            const at = `${d.id} ${JSON.stringify({ right, near, turn, lean })}`
            const film = withMove(scene, d.id, { right, near, turn, lean })
            const now = standing(pose(film), film, d.id)
            expect(now.low, at).toBeCloseTo(home.low, 3)
            // The laptops stick out a little over their block and their rock in the scene itself. Turned across it, a
            // corner may do so further, but never most of one.
            expect(now.middle, at).toBe(true)
            expect(now.over, at).toBeGreaterThan(turn ? 0.55 : Math.min(0.97, home.over - 0.15))
            if (scene.stage.wall) expect(now.back, at).toBeGreaterThan(now.behind)
          }
    }
  })
  it('have room to move, and nothing is wrong at the ends of it that the picture’s edge is not the reason for', () => {
    const examiner = createExaminer()
    for (const d of plain.devices) {
      const { across, along, right, near } = examiner.room(plain, aspectsOf(plain))[d.id]!
      expect([right, near].map(Math.abs)).toEqual([0, 0])
      expect(across[1] - across[0]).toBeGreaterThan(0.6)
      expect(along[1] - along[0]).toBeGreaterThan(0.6)
      for (const moved of [{ right: across[0] }, { right: across[1] }, { near: along[0] }, { near: along[1] }]) {
        const film = withMove(plain, d.id, moved)
        const { found } = examiner.look(film, aspectsOf(film), sizes)
        const bad = found.filter((f) => f.is === 'stuck' || f.is === 'floats' || f.is === 'held')
        expect(bad, `${d.id} ${JSON.stringify(moved)}`).toEqual([])
      }
    }
    examiner.clear()
  })
  it('are seen moving, as the camera and the lamps stay', () => {
    const at = ({ set, camera }: Posed) => {
      const { position } = set.devices[0]!.group
      return {
        spot: position.clone().project(camera),
        camera: [...camera.matrix.elements, ...camera.position.toArray(), ...camera.projectionMatrix.elements],
        lamps: set.shadows.map((l) => l.position.toArray()),
      }
    }
    const { id } = plain.devices[0]!
    const room = createExaminer().room(plain, aspectsOf(plain))[id]!
    const [least, most] = room.across
    const right = most > 0.3 ? most : least
    for (const { ratio } of sizes) {
      const before = at(pose(plain, ratio))
      const after = at(pose(withMove(plain, id, { right }), ratio))
      expect(after.camera).toEqual(before.camera)
      expect(after.lamps).toEqual(before.lamps)
      expect(Math.sign(after.spot.x - before.spot.x)).toBe(Math.sign(right))
      expect(Math.abs(after.spot.x - before.spot.x)).toBeGreaterThan(0.03)
    }
  })
})

describe('the middle of what touches', () => {
  it('is that of the area, not of its corners', () => {
    const round = Array.from({ length: 50 }, (_, i) => [2 - i * 0.001, 1] as const)
    const [x, y] = centreOf([[0, 0], [2, 0], ...round, [0, 1]])
    expect([x, y]).toEqual([expect.closeTo(1, 2), expect.closeTo(0.5, 2)])
    expect(
      centreOf([
        [1, 1],
        [3, 1],
      ]),
    ).toEqual([2, 1])
  })
})
describe('a moved device', () => {
  it('is drawn on the set there is, and one that is not moved stands exactly where it did', () => {
    const scene = byId('leaf-shade')
    const first = pose(scene)
    const before = first.set.devices[0]!.group.matrix.toArray()
    expect(pose(withMove(scene, 'phone', { right: 1, turn: 20 })).set).toBe(first.set)
    expect(first.set.devices[0]!.group.matrix.toArray()).not.toEqual(before)
    pose(withMove(scene, 'phone', {}))
    expect(first.set.devices[0]!.group.matrix.toArray()).toEqual(before)
  })
  it('stays in focus', () => {
    const scene = byId('night-screen')
    const before = pose(scene)
    const spot = (p: Posed) => p.set.devices[0]!.group.position.clone()
    const ahead = before.camera.getWorldDirection(new THREE.Vector3())
    const from = spot(before)
    const after = pose(withMove(scene, 'laptop', { near: 1 }))
    expect(after.distance - before.distance).toBeCloseTo(spot(after).sub(from).dot(ahead), 5)
    expect(after.distance).toBeLessThan(before.distance - 0.8)
    expect(after.blur).toBe(before.blur)
    // Also where the look decides how shallow the focus is.
    const [shot] = scene.shots
    const plain = { ...scene, shots: [{ ...shot!, from: { ...shot!.from, blur: undefined } }] }
    const nearer = pose(withMove(plain, 'laptop', { near: 1 })).distance - pose(plain).distance
    expect(nearer).toBeCloseTo(after.distance - before.distance, 5)
  })
  it('goes to the right of the picture and towards the camera, wherever that stands', () => {
    const scene = byId('night-screen')
    const eyes = (p: Posed) => p.set.devices[0]!.group.position.clone().applyMatrix4(p.camera.matrixWorldInverse)
    const at = (moved: Partial<Moved>) => {
      const posed = pose(withMove(scene, 'laptop', moved))
      posed.camera.updateMatrixWorld(true)
      return eyes(posed)
    }
    const [home, right, near] = [at({}), at({ right: 1 }), at({ near: 1 })]
    // The picture is tilted by five degrees.
    expect(Math.abs(right.z - home.z)).toBeLessThan(1e-6)
    expect(right.x - home.x).toBeGreaterThan(0.99)
    expect(near.z - home.z).toBeGreaterThan(0.9)
  })
  it('is found under the pointer where it stands now, for a file that is dropped on it', () => {
    const middleOf = (film: Film) => {
      const devices = outliner(film, aspectsOf(film))
      const { outline } = devices.at(16 / 9, 0, [])[0]!
      devices.clear()
      return outline.reduce((n, p) => n + p[0], 0) / outline.length
    }
    const scene = byId('leaf-shade')
    expect(middleOf(withMove(scene, 'phone', { right: 1 })) - middleOf(scene)).toBeGreaterThan(0.15)
  })
  it('is held back by its block, and an agent hears of it', () => {
    const examiner = createExaminer()
    const film = withMove(byId('stone-steps'), 'tablet', { right: 9 })
    const { found } = examiner.look(film, aspectsOf(film), sizes)
    expect(found).toContainEqual(expect.objectContaining({ is: 'held', device: 'tablet', on: 'low' }))
    const little = withMove(byId('stone-steps'), 'tablet', { right: 0.3 })
    expect(examiner.look(little, aspectsOf(little), sizes).found).toEqual([])
  })
  it('stops before what is in its way, and can always leave it', () => {
    const examiner = createExaminer()
    const desk = byId('white-desk')
    const { laptop, phone } = examiner.room(desk, aspectsOf(desk))
    expect(phone!.across[0]).toBeGreaterThan(-1.5)
    expect(laptop!.across[1]).toBeLessThan(1.5)
    const into = withMove(desk, 'phone', { right: phone!.across[0] - 0.4 })
    expect(examiner.look(into, aspectsOf(into), sizes).found.some((f) => f.is === 'stuck')).toBe(true)
    const [least, most] = examiner.room(into, aspectsOf(into)).phone!.across
    expect([least, most]).toEqual([-3, 3].map((n) => expect.closeTo(n, 5)))
  })
  it('that is partly out of the picture is named, also when it is alone', () => {
    const examiner = createExaminer()
    const film = withMove(byId('leaf-shade'), 'phone', { right: 1 })
    const { found } = examiner.look(film, aspectsOf(film), sizes)
    expect(found.map((f) => `${f.format} ${f.is}`)).toEqual(['square cut', 'tall cut'])
    // Small only for that reason, so nobody is told to show it larger.
    const gone = withMove(byId('leaf-shade'), 'phone', { right: 3 })
    const names = examiner.look(gone, aspectsOf(gone), sizes).found.map((f) => f.is)
    expect(names).toContain('outside')
    expect(names).not.toContain('small')
  })
  it('is for scenes, and only what can lean does', () => {
    const wrong = (film: Film, id: string, moved: Partial<Moved>) => () => withMove(film, id, moved)
    expect(wrong(byId('plinth'), 'laptop', { lean: 10 })).toThrow(/stands flat/)
    expect(wrong(byId('marble'), 'phone', { lean: -10 })).toThrow(/stands flat/)
    expect(wrong({ ...byId('night-edge'), kit: undefined }, 'phone', { right: 1 })).toThrow(/Only a studio scene/)
    expect(isMoved(withMove(byId('marble'), 'phone', {}).devices[0]!.moved)).toBe(false)
  })
})
