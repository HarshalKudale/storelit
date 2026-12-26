/** How large captures are in a film or a scene, measured on the set itself. */
import { type Film, type Shot, secondsOf, shotAt, sidesIn, slotBy } from '@storelit/films'
import { deviceBy, type Fit, type Side, stripOf } from '@storelit/schema'
import * as THREE from 'three'
import { type Aspects, createSets } from './sets'
import { placeOn } from './whole'

export interface Large {
  slot: string
  /** How many pixels long one of the capture is where it is largest, on the average of all that is seen of it. */
  by: number
}
/** Points along a side of a screen. */
const N = 7

/** The slot whose capture is on a screen: that of the shot, or else its own. */
export const slotOn = (
  shot: Shot,
  { id, slot }: Film['devices'][number],
  side: Side | undefined,
  has: (slot: string) => boolean,
) => [shot.slots[id] ?? slot, slot].map((s) => (side ? slotBy(s, side) : s)).find(has)

/** What is in each slot at its largest, in pictures of these sizes, looking `every` so many seconds. */
export function largest(
  film: Film,
  aspects: Aspects,
  shown: (slot: string) => { width: number; height: number; fit?: Fit | undefined } | undefined,
  sizes: readonly { width: number; height: number }[],
  every = 0.25,
): Large[] {
  const nothing = new THREE.Texture()
  // Plain things in plain light are where they would be, and are there at once.
  const plain: Film = {
    ...film,
    stage: { ...film.stage, look: 'flat' },
    props: film.props.map((p) => ({ ...p, surface: 'matte' })),
  }
  const sets = createSets(() => nothing, 1)
  // A scene stands still, so one look is enough.
  const until = film.kit ? every : secondsOf(film)
  const found = new Map<string, number>()
  const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]
  try {
    for (const { width, height } of sizes)
      for (let time = 0; time < until; time += every) {
        const { shot } = shotAt(film, time)
        const { set, camera } = sets.pose(plain, aspects, time, width / height, {})
        set.scene.updateMatrixWorld(true)
        camera.updateMatrixWorld(true)
        const inPixels = (p: THREE.Vector3, plate: THREE.Mesh) => {
          p.applyMatrix4(plate.matrixWorld).project(camera)
          return p.set((p.x * width) / 2, (p.y * height) / 2, p.z)
        }
        for (const { spec, screens } of set.devices) {
          if (shot.hide.includes(spec.id)) continue
          const sides = sidesIn(shot, spec)
          for (const { side, plate, aspect } of screens) {
            if (side && sides && !sides.includes(side)) continue
            const slot = slotOn(shot, spec, sides && side, (s) => !!shown(s))
            if (!slot || !plate.layers.mask) continue
            const capture = shown(slot)!
            plate.geometry.computeBoundingBox()
            const { min, max } = plate.geometry.boundingBox!
            const [w, h] = [max.x - min.x, max.y - min.y]
            const strip = stripOf(side ? deviceBy(spec.device, side) : spec.device)
            const { at } = placeOn(capture.width, capture.height, { x: 0, y: 0, w: aspect, h: 1 }, strip, capture.fit)
            // The plate of a folding phone stays upright when the phone lies on its side.
            const high = aspect > 1 === w > h ? h : w
            const step = w * 1e-3
            let [sum, seen] = [0, 0]
            for (let i = 0; i < N * N; i++) {
              const [x, y] = [min.x + (((i % N) + 0.5) / N) * w, min.y + ((Math.floor(i / N) + 0.5) / N) * h]
              inPixels(a.set(x, y, max.z), plate)
              if (a.z > 1 || Math.abs(a.x) > width / 2 || Math.abs(a.y) > height / 2) continue
              inPixels(b.set(x + step, y, max.z), plate).sub(a)
              inPixels(c.set(x, y + step, max.z), plate).sub(a)
              // Of a screen that is turned away nothing is seen.
              if (b.x * c.y - b.y * c.x <= 0) continue
              sum += Math.max(Math.hypot(b.x, b.y), Math.hypot(c.x, c.y))
              seen++
            }
            if (!seen) continue
            const by = (sum / seen / step) * ((at.w * high) / capture.width)
            found.set(slot, Math.max(found.get(slot) ?? 0, by))
          }
        }
      }
    return [...found].map(([slot, by]) => ({ slot, by }))
  } finally {
    sets.clear()
  }
}
