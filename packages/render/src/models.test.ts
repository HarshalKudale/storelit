import { readdirSync, readFileSync } from 'node:fs'
import { foldingOf } from '@storelit/schema'
import { Box3, type BufferAttribute, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { modelsFromDisk } from '../../../scripts/models/read'
import { MODEL_IDS, modelOf } from './models'
import { SHAPES } from './shapes'

await modelsFromDisk()
const folder = new URL('../models/', import.meta.url)

it('every file in the folder is a device of ours', () => {
  expect(readdirSync(folder).sort()).toEqual(MODEL_IDS.map((id) => `${id}.glb`).sort())
})

describe.each(MODEL_IDS)('the model of %s', (id) => {
  const file = readFileSync(new URL(`${id}.glb`, folder))
  const head = JSON.parse(file.subarray(20, 20 + file.readUInt32LE(12)).toString())
  it('has only shapes in it: no pictures, and nothing under the name of a logo', () => {
    expect(head.images ?? head.textures).toBeUndefined()
    expect(JSON.stringify([head.nodes, head.meshes, head.materials])).not.toMatch(/logo|wallpaper|apple|samsung|dell/i)
  })
  it('is our own drawing, so that no picture needs a credit', () => {
    expect(head.asset).toMatchObject({
      generator: 'Storelit scripts/models/draw.py',
      copyright: 'Drawn for Storelit, MIT licence',
    })
  })
  it('has normals of length one that face the way its corners turn, or light would run unevenly', () => {
    const [a, b, c, n, one] = Array.from({ length: 5 }, () => new Vector3()) as [
      Vector3,
      Vector3,
      Vector3,
      Vector3,
      Vector3,
    ]
    let wrong = 0
    let all = 0
    for (const { geometry } of modelOf(id).parts) {
      const { position, normal } = geometry.attributes as Record<string, BufferAttribute>
      const index = geometry.index!
      for (let i = 0; i < index.count; i += 3) {
        const at = [index.getX(i), index.getX(i + 1), index.getX(i + 2)] as const
        a.fromBufferAttribute(position!, at[0])
        b.fromBufferAttribute(position!, at[1]).sub(a)
        c.fromBufferAttribute(position!, at[2]).sub(a)
        n.set(0, 0, 0)
        for (const k of at) {
          one.fromBufferAttribute(normal!, k)
          if (Math.abs(one.length() - 1) > 0.001) wrong++
          n.add(one)
        }
        all++
        if (b.cross(c).dot(n) < 0) wrong++
      }
    }
    // Slivers thinner than the file's own steps may turn over.
    expect(wrong / all).toBeLessThan(0.002)
  })
  it('is as large as it says, in few enough triangles to draw quickly', () => {
    const { parts, hulls } = modelOf(id)
    const front = new Box3()
    let triangles = 0
    for (const { geometry, matrix } of parts) {
      triangles += (geometry.index ?? geometry.getAttribute('position')).count / 3
      if (!matrix.elements[12] && !matrix.elements[13] && !matrix.elements[14])
        front.union(new Box3().setFromBufferAttribute(geometry.getAttribute('position') as never))
    }
    expect(triangles).toBeLessThan(50_000)
    // A folding phone is drawn open.
    const own = foldingOf(id)
    const [w, h] = SHAPES[(own?.open ?? id) as typeof id].size
    // Buttons and stands reach a little further.
    expect(front.max.x - front.min.x).toBeGreaterThan(w * 0.99)
    expect(front.max.x - front.min.x).toBeLessThan(w * 1.03)
    expect(front.max.y - front.min.y).toBeGreaterThan(h * 0.97)
    // Every piece has its room, and nothing sticks out of it.
    for (const [i, { points }] of hulls.entries()) {
      const room = new Box3().setFromPoints(points).expandByScalar(0.6)
      for (const { geometry, matrix } of parts)
        if (matrix.equals(hulls[i]!.matrix) && hulls.filter((other) => other.matrix.equals(matrix)).length === 1)
          expect(room.containsBox(new Box3().setFromBufferAttribute(geometry.getAttribute('position') as never))).toBe(
            true,
          )
    }
  })
})
