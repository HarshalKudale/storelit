/**
 * What is wrong with a studio picture, measured on the set itself: a screen that is hidden or cut off, devices that
 * stand inside something, and things that float. A person sees these at a glance; an agent that wrote the scene may not.
 */
import type { Faults, Seen } from '@storelit/core'
import type { Film, FormatId } from '@storelit/films'
import * as THREE from 'three'
import { acceleratedRaycast, MeshBVH } from 'three-mesh-bvh'
import { type Aspects, createSets } from './sets'

/** Points along a side of a screen or a body. */
const N = 14
/** How deep things may be in each other before it counts: 4 mm. */
const TOUCH = 0.04
/** What hangs higher than this over what is under it floats. */
const FLOAT = 0.06
const percent = (n: number) => `${Math.round(n * 100)}%`

export function faultsOf(film: Film, aspects: Aspects, sizes: { format: FormatId; ratio: number }[]): Faults {
  const nothing = new THREE.Texture()
  const sets = createSets(() => nothing, 1)
  const seen: Seen[] = []
  const problems: string[] = []
  const trees: THREE.BufferGeometry[] = []
  try {
    const { set } = sets.pose(film, aspects, 0, sizes[0]!.ratio, {})
    set.scene.updateMatrixWorld(true)
    const quick = (mesh: THREE.Mesh) => {
      if (!mesh.geometry.boundsTree) {
        mesh.geometry.boundsTree = new MeshBVH(mesh.geometry)
        trees.push(mesh.geometry)
      }
      mesh.raycast = acceleratedRaycast
      return mesh
    }
    const bodies = set.devices.map(({ spec, group, screen }) => {
      const solids: THREE.Mesh[] = []
      let glass: THREE.Mesh | undefined
      group.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return
        if (o.material === screen) glass = o
        if (o.userData.solid) solids.push(quick(o))
      })
      return { id: spec.id, solids, screen: glass! }
    })
    const props = set.props.map((mesh, i) => ({
      id: film.props[i]!.id,
      shape: film.props[i]!.shape,
      mesh: quick(mesh),
    }))
    const ray = new THREE.Raycaster()
    ray.firstHitOnly = true

    for (const { format, ratio } of sizes) {
      const { camera } = sets.pose(film, aspects, 0, ratio, {})
      camera.updateMatrixWorld(true)
      const eye = camera.position
      for (const { id, screen } of bodies) {
        const others = [...bodies.filter((b) => b.id !== id).flatMap((b) => b.solids), ...props.map((p) => p.mesh)]
        const box = boxOf(screen)
        let [inside, hidden] = [0, 0]
        const corners: THREE.Vector3[] = []
        for (let i = 0; i < N; i++)
          for (let j = 0; j < N; j++) {
            const p = new THREE.Vector3(
              box.min.x + ((i + 0.5) / N) * (box.max.x - box.min.x),
              box.min.y + ((j + 0.5) / N) * (box.max.y - box.min.y),
              box.max.z,
            ).applyMatrix4(screen.matrixWorld)
            const on = p.clone().project(camera)
            if (Math.abs(on.x) > 1 || Math.abs(on.y) > 1) continue
            inside++
            const far = p.distanceTo(eye)
            ray.set(eye, p.clone().sub(eye).normalize())
            ray.near = 0
            ray.far = far - 0.02
            if (ray.intersectObjects(others, false).length) hidden++
          }
        for (const [x, y] of [
          [box.min.x, box.min.y],
          [box.max.x, box.min.y],
          [box.max.x, box.max.y],
          [box.min.x, box.max.y],
        ] as const)
          corners.push(new THREE.Vector3(x, y, box.max.z).applyMatrix4(screen.matrixWorld).project(camera))
        const area = Math.abs(
          corners.reduce((n, a, i) => {
            const b = corners[(i + 1) % 4]!
            return n + a.x * b.y - b.x * a.y
          }, 0) / 8,
        )
        const middle = box.getCenter(new THREE.Vector3()).applyMatrix4(screen.matrixWorld)
        const faces = new THREE.Vector3(0, 0, 1).transformDirection(screen.matrixWorld)
        const turned = (faces.angleTo(eye.clone().sub(middle)) * 180) / Math.PI
        seen.push({
          format,
          device: id,
          inside: round(inside / (N * N)),
          hidden: round(inside ? hidden / inside : 0),
          size: round((area * inside) / (N * N)),
          turned: Math.round(turned),
        })
      }
    }

    // In words. A close-up is meant to cut off its screen, so that alone is no fault.
    for (const { format } of sizes) {
      const here = seen.filter((s) => s.format === format)
      const largest = Math.max(...here.map((s) => s.size))
      const all = here.reduce((n, s) => n + (s.turned < 80 ? s.size : 0), 0)
      if (all < 0.07) problems.push(`${format}: the screens take up only ${percent(all)} of the picture. Raise "fill".`)
      for (const s of here) {
        if (s.turned >= 80)
          problems.push(`${format}: "${s.device}" shows its back or its edge. Its screen is turned away.`)
        else if (s.inside < 0.05) problems.push(`${format}: "${s.device}" is outside the picture.`)
        else if (s.hidden > 0.2)
          problems.push(`${format}: something hides ${percent(s.hidden)} of the screen of "${s.device}".`)
        else if (s.turned > 62)
          problems.push(`${format}: "${s.device}" is turned ${s.turned}° away, so its screen is hard to read.`)
        else if (s.inside < 0.9 && here.length > 1 && s.size < largest)
          problems.push(`${format}: ${percent(1 - s.inside)} of the screen of "${s.device}" is outside the picture.`)
      }
    }

    const names = new Set<string>()
    for (const body of bodies) {
      const points = body.solids.flatMap((s) => pointsOf(s))
      // Close together: a phone that stands in the base of a laptop is only a centimetre deep in it.
      const close = body.solids.flatMap((s) => pointsOf(s, TOUCH * 0.8))
      const stuck = (what: string) => {
        const both = [body.id, what].sort().join()
        if (names.has(both)) return
        names.add(both)
        problems.push(`"${body.id}" stands partly inside "${what}". Move one of them.`)
      }
      for (const other of bodies) if (other !== body && other.solids.some((s) => close.some(within(s)))) stuck(other.id)
      for (const { id, mesh, shape } of props)
        if (close.some(shape === 'box' ? within(mesh) : enclosed(mesh))) stuck(id)

      const under = [...bodies.filter((b) => b !== body).flatMap((b) => b.solids), ...props.map((p) => p.mesh)]
      let gap = Number.POSITIVE_INFINITY
      for (const p of points) {
        if (film.stage.floor !== null) gap = Math.min(gap, Math.abs(p.y))
        ray.set(new THREE.Vector3(p.x, p.y + TOUCH * 1.5, p.z), new THREE.Vector3(0, -1, 0))
        ray.near = 0
        ray.far = Number.POSITIVE_INFINITY
        const hit = ray.intersectObjects(under, false)[0]
        if (hit) gap = Math.min(gap, Math.max(0, hit.distance - TOUCH * 1.5))
      }
      if (gap > FLOAT && Number.isFinite(gap))
        problems.push(`"${body.id}" hangs ${gap.toFixed(2)} above what is under it. Lower its "y".`)
    }
    return { seen, problems }
  } finally {
    for (const g of trees) g.boundsTree = undefined
    sets.clear()
  }
}

const round = (n: number) => Math.round(n * 100) / 100
function boxOf(mesh: THREE.Mesh) {
  mesh.geometry.computeBoundingBox()
  return mesh.geometry.boundingBox!.clone()
}
/** Points over a body, in the world: a few, or no further apart than `step`. */
function pointsOf(mesh: THREE.Mesh, step?: number) {
  const box = boxOf(mesh)
  const size = box.getSize(new THREE.Vector3())
  const list: THREE.Vector3[] = []
  // A plate has points over its two large sides and between them.
  const scale = new THREE.Vector3().setFromMatrixScale(mesh.matrixWorld)
  const steps = (['x', 'y', 'z'] as const).map((a) =>
    step
      ? Math.max(2, Math.ceil((size[a] * scale[a]) / step))
      : size[a] < Math.max(size.x, size.y, size.z) * 0.15
        ? 2
        : N - 1,
  )
  for (let i = 0; i <= steps[0]!; i++)
    for (let j = 0; j <= steps[1]!; j++)
      for (let k = 0; k <= steps[2]!; k++)
        list.push(
          new THREE.Vector3(i / steps[0]!, j / steps[1]!, k / steps[2]!)
            .multiply(size)
            .add(box.min)
            .applyMatrix4(mesh.matrixWorld),
        )
  return list
}
/** Whether a point is well inside the box that a mesh fills. */
function within(mesh: THREE.Mesh) {
  const box = boxOf(mesh)
  const scale = new THREE.Vector3().setFromMatrixScale(mesh.matrixWorld)
  const size = box.getSize(new THREE.Vector3())
  const less = new THREE.Vector3(...(['x', 'y', 'z'] as const).map((a) => Math.min(TOUCH / scale[a], size[a] / 4)))
  box.min.add(less)
  box.max.sub(less)
  const back = mesh.matrixWorld.clone().invert()
  const p = new THREE.Vector3()
  return (at: THREE.Vector3) => box.containsPoint(p.copy(at).applyMatrix4(back))
}
/** The same for any closed shape: from inside, every way out goes through it once more than from outside. */
function enclosed(mesh: THREE.Mesh) {
  const near = within(mesh)
  const back = mesh.matrixWorld.clone().invert()
  const tree = mesh.geometry.boundsTree as MeshBVH
  const ray = new THREE.Ray()
  const up = new THREE.Vector3(0, 1, 0).transformDirection(back)
  return (at: THREE.Vector3) => {
    if (!near(at)) return false
    ray.origin.copy(at).applyMatrix4(back)
    ray.direction.copy(up)
    const hits = tree.raycast(ray, THREE.DoubleSide)
    // Under its surface by more than a touch.
    return hits.length % 2 === 1 && Math.min(...hits.map((h) => h.distance)) > TOUCH
  }
}
