import { readFileSync } from 'node:fs'
import { Box3 } from 'three'
import { describe, expect, it } from 'vitest'
import { modelsFromDisk } from '../../../scripts/models/read'
import { MODEL_IDS, modelOf } from './models'
import { SHAPES } from './shapes'

await modelsFromDisk()
const folder = new URL('../models/', import.meta.url)
const credits = readFileSync(new URL('CREDITS.md', folder), 'utf8')

describe.each(MODEL_IDS)('the model of %s', (id) => {
  const file = readFileSync(new URL(`${id}.glb`, folder))
  const head = JSON.parse(file.subarray(20, 20 + file.readUInt32LE(12)).toString())
  it('has only shapes in it: no pictures, and nothing under the name of a logo', () => {
    expect(head.images ?? head.textures).toBeUndefined()
    expect(JSON.stringify([head.nodes, head.meshes, head.materials])).not.toMatch(/logo|wallpaper|apple|samsung|dell/i)
  })
  it('names whose work it is, in the file and in the list', () => {
    const [, link] = /(https:\/\/sketchfab\.com\/3d-models\/\w{32}), CC BY 4\.0/.exec(head.asset.copyright)!
    expect(credits).toContain(`\`${id}.glb\``)
    expect(credits).toContain(link)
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
    const [w, h] = SHAPES[id].size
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
