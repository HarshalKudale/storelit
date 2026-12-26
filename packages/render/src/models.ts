/**
 * The 3D models of real devices in `packages/render/models`, drawn by `scripts/models`. Whoever draws devices loads
 * them once beforehand, from wherever the files are, so that drawing itself waits for nothing.
 */
import { DEVICE_IDS, type DeviceId, type DrawingId, type FoldingId, foldingOf, recordOf } from '@storelit/schema'
import * as THREE from 'three'
import { ConvexGeometry } from 'three/examples/jsm/geometries/ConvexGeometry.js'
import { type DeviceShape, SHAPES } from './shapes'

/** Every drawing that a device names has its measures, and one of a folding phone those of the open phone as well. */
const MEASURES: Record<DrawingId | `${Extract<DrawingId, FoldingId>}-open`, DeviceShape> = SHAPES
export const MODEL_IDS = [...new Set(DEVICE_IDS.flatMap((id) => recordOf(id).drawing ?? []))]
/** Measures of a device that has a model: all but the browser window. */
export function shapeOfModel(id: DeviceId): DeviceShape | undefined {
  const { drawing } = recordOf(id)
  if (!drawing) return undefined
  return MEASURES[foldingOf(id)?.isOpen ? (`${drawing}-open` as keyof typeof MEASURES) : drawing]
}

/** What a part is made of. */
export type MadeOf =
  | 'body'
  | 'deep'
  | 'back'
  | 'seam'
  | 'ring'
  | 'lens'
  | 'coat'
  | 'iris'
  | 'flash'
  | 'lamp'
  | 'dark'
  | 'chrome'
  | 'front'
  | 'key'
  | 'print'
  | 'well'
export interface Model {
  /** In millimetres. The matrix places the piece that the part belongs to: a lid, a base, a foot. */
  parts: { of: MadeOf; geometry: THREE.BufferGeometry; matrix: THREE.Matrix4; piece: number }[]
  /** The room that each piece takes: few corners, for measuring. One for each piece, in their order. */
  hulls: { geometry: THREE.BufferGeometry; points: THREE.Vector3[]; matrix: THREE.Matrix4 }[]
}

interface Head {
  scenes: [{ extras: { hulls: number[][] } }]
  nodes: {
    mesh: number
    scale: [number, number, number]
    rotation: [number, number, number, number]
    translation: [number, number, number]
    extras: { piece: number }
  }[]
  meshes: { name: string; primitives: [{ attributes: { POSITION: number; NORMAL: number }; indices: number }] }[]
  accessors: { bufferView: number; componentType: number; count: number }[]
  bufferViews: { byteOffset: number }[]
}
/** Reads only what `scripts/models/draw.py` writes. */
function parse(file: ArrayBuffer): Model {
  const view = new DataView(file)
  if (file.byteLength < 28 || view.getUint32(0, true) !== 0x46546c67) throw new Error('This is not a device model.')
  const long = view.getUint32(12, true)
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 20, long))) as Head
  const start = 28 + long
  /** Three of every four 16 bit numbers, as fractions of `most`. */
  const vectors = (index: number, most: number) => {
    const { bufferView, count } = head.accessors[index]!
    const from = new Int16Array(file, start + head.bufferViews[bufferView]!.byteOffset, count * 4)
    const to = new Float32Array(count * 3)
    for (let i = 0; i < count; i++)
      for (let axis = 0; axis < 3; axis++) to[i * 3 + axis] = (from[i * 4 + axis]! / 32767) * most
    return new THREE.BufferAttribute(to, 3)
  }
  const places: THREE.Matrix4[] = []
  const parts = head.nodes.map(({ mesh, scale, rotation, translation, extras }) => {
    const { name, primitives } = head.meshes[mesh]!
    const { attributes, indices } = primitives[0]
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', vectors(attributes.POSITION, scale[0]))
    geometry.setAttribute('normal', vectors(attributes.NORMAL, 1))
    const { bufferView, componentType, count } = head.accessors[indices]!
    const Kind = componentType === 5123 ? Uint16Array : Uint32Array
    const index = new Kind(file, start + head.bufferViews[bufferView]!.byteOffset, count)
    geometry.setIndex(new THREE.BufferAttribute(index, 1))
    const matrix = new THREE.Matrix4().compose(
      new THREE.Vector3(...translation),
      new THREE.Quaternion(...rotation),
      new THREE.Vector3(1, 1, 1),
    )
    places[extras.piece] = matrix
    return { of: name as MadeOf, geometry, matrix, piece: extras.piece }
  })
  const { hulls } = head.scenes[0].extras
  const pieces = places.filter(Boolean)
  return {
    parts,
    hulls: hulls.map((numbers, i) => {
      const points: THREE.Vector3[] = []
      for (let n = 0; n < numbers.length; n += 3)
        points.push(new THREE.Vector3(numbers[n], numbers[n + 1], numbers[n + 2]))
      return { geometry: new ConvexGeometry(points), points, matrix: pieces[i]! }
    }),
  }
}

const models = new Map<DrawingId, Model>()
let loading: Promise<void> | undefined
/** Loads every model that is not here yet. `read` gives the bytes of `models/<id>.glb`. */
export function loadModels(read: (id: DrawingId) => Promise<ArrayBuffer>): Promise<void> {
  loading ??= Promise.all(
    MODEL_IDS.filter((id) => !models.has(id)).map(async (id) => void models.set(id, parse(await read(id)))),
  ).then(
    () => undefined,
    (e) => {
      // The next one who asks tries again.
      loading = undefined
      throw e
    },
  )
  return loading
}
export function modelOf(id: DrawingId): Model {
  const found = models.get(id)
  if (!found) throw new Error('The device models are not loaded. Call loadModels() before drawing.')
  return found
}
