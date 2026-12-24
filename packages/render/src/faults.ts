/**
 * What is wrong with a studio picture, measured on the set itself: a screen that is hidden or cut off, devices that
 * stand inside something, and things that float. A person sees these at a glance; an agent that wrote the scene may not.
 */
import { type Fault, type Faults, type Room, type Seen, toldToAgent } from '@storelit/core'
import { type Film, type FormatId, floorAxes, isMoved, movedTo, viewFor } from '@storelit/films'
import * as THREE from 'three'
import { acceleratedRaycast, MeshBVH } from 'three-mesh-bvh'
import { areaFor, span } from './footing'
import { type Aspects, type Built, createSets } from './sets'

/** Points along a side of a screen or a body. */
const N = 14
/** How deep things may be in each other before it counts: 4 mm. */
const TOUCH = 0.04
/** What hangs higher than this over what is under it floats. */
const FLOAT = 0.06
/** Steps in which a way is tried for what stands in it. Less than any device is thick. */
const STEP = 0.04

/** Looks at one scene after another. It keeps the last one, so that moving a device in it is looked at quickly. */
export function createExaminer() {
  const nothing = new THREE.Texture()
  const sets = createSets(() => nothing, 1)
  const quick = (mesh: THREE.Mesh) => {
    if (!mesh.geometry.boundsTree) mesh.geometry.boundsTree = new MeshBVH(mesh.geometry)
    mesh.raycast = acceleratedRaycast
    return mesh
  }
  const partsOf = (film: Film, set: Built) => ({
    bodies: set.devices.map(({ spec, group, screen }) => {
      const solids: THREE.Mesh[] = []
      let glass: THREE.Mesh | undefined
      group.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return
        if (o.material === screen) glass = o
        if (o.userData.solid) solids.push(quick(o))
      })
      return { id: spec.id, solids, screen: glass! }
    }),
    props: set.props.map((mesh, i) => ({ id: film.props[i]!.id, shape: film.props[i]!.shape, mesh: quick(mesh) })),
  })

  function look(film: Film, aspects: Aspects, sizes: { format: FormatId; ratio: number }[]) {
    const seen: Seen[] = []
    const found: Fault[] = []
    const { set } = sets.pose(film, aspects, 0, sizes[0]!.ratio, {})
    set.scene.updateMatrixWorld(true)
    const { bodies, props } = partsOf(film, set)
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

    // A close-up is meant to cut off its screen, so that alone is no fault.
    for (const { format, ratio } of sizes) {
      const here = seen.filter((s) => s.format === format)
      const largest = Math.max(...here.map((s) => s.size))
      const all = here.reduce((n, s) => n + (s.turned < 80 ? s.size : 0), 0)
      const whole = viewFor(film.shots[0]!.from, ratio).fill <= 1
      for (const { device, turned, inside, hidden, size } of here) {
        if (turned >= 80) found.push({ is: 'away', format, device })
        else if (inside < 0.05) found.push({ is: 'outside', format, device })
        else if (hidden > 0.2) found.push({ is: 'hidden', format, device, part: hidden })
        else if (turned > 62) found.push({ is: 'turned', format, device, degrees: turned })
        else if (inside < 0.9 && (whole || (here.length > 1 && size < largest)))
          found.push({ is: 'cut', format, device, part: 1 - inside })
      }
      // What is cut off or turned away takes up little of the picture, but a larger picture of it is no help.
      const gone = found.some((f) => f.format === format && (f.is === 'cut' || f.is === 'outside' || f.is === 'away'))
      if (all < 0.07 && !gone) found.push({ is: 'small', format, part: all })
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
        found.push({ is: 'stuck', device: body.id, other: what })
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
      if (gap > FLOAT && Number.isFinite(gap)) found.push({ is: 'floats', device: body.id, gap })
    }
    for (const d of film.devices) {
      if (!isMoved(d.moved)) continue
      const { on, right, near } = whereIs(film, set, d.id)
      const least = Math.hypot(right - d.moved.right, near - d.moved.near)
      if (least > 0.02)
        found.push({ is: 'held', device: d.id, ...(on ? { on } : {}), right: round(right), near: round(near) })
    }
    return { seen, found }
  }

  /** Where a device stands, as far as it was moved. */
  function whereIs(film: Film, set: Built, id: string) {
    const nth = film.devices.findIndex((d) => d.id === id)
    const { place } = film.devices[nth]!
    const { x, z } = set.devices[nth]!.group.position
    const { right, near } = floorAxes(film)
    const [dx, dz] = [x - place.x, z - place.z]
    return {
      nth,
      on: sets.footing(film, set, nth).on,
      right: dx * right[0] + dz * right[1],
      near: dx * near[0] + dz * near[1],
    }
  }

  /** How far every device can go. */
  function room(film: Film, aspects: Aspects): Record<string, Room> {
    const { set } = sets.pose(film, aspects, 0, 1, {})
    set.scene.updateMatrixWorld(true)
    const { bodies, props } = partsOf(film, set)
    const axes = floorAxes(film)
    const known = new Map<THREE.Mesh, THREE.Vector3[]>()
    const solid = (meshes: THREE.Mesh[]) =>
      meshes.flatMap((m) => {
        const points = known.get(m) ?? pointsOf(m, TOUCH * 0.8)
        known.set(m, points)
        return points
      })
    const worldOf = (m: THREE.Mesh) => boxOf(m).applyMatrix4(m.matrixWorld)
    return Object.fromEntries(
      bodies.map((body) => {
        const { nth, right, near } = whereIs(film, set, body.id)
        const { group, spec } = set.devices[nth]!
        const foot = sets.footAt(set.devices[nth]!, movedTo(film, film.devices[nth]!))
        const area = areaFor(film, sets.footing(film, set, nth), spec.place, foot)
        // The same points and the same rule as for the fault, or a device could stop where it is already in something.
        const others = bodies.filter((b) => b !== body).flatMap((b) => b.solids)
        const tests = [
          ...others.flatMap((o) => [
            { points: solid(body.solids), box: worldOf(o), is: within(o), side: 1 },
            ...body.solids.map((s) => ({ points: solid([o]), box: worldOf(s), is: within(s), side: -1 })),
          ]),
          ...props.map(({ mesh, shape }) => ({
            points: solid(body.solids),
            box: worldOf(mesh),
            is: shape === 'box' ? within(mesh) : enclosed(mesh),
            side: 1,
          })),
        ]
        const at = new THREE.Vector3()
        /** Whether they meet somewhere on the way to `x` and `z`. Most points never come near, so those go first. */
        const meeting = (x: number, z: number) => {
          const close = tests.flatMap(({ points, box, is, side }) => {
            const passed = box.clone().union(box.clone().translate(at.set(-x * side, 0, -z * side)))
            const left = points.filter((p) => passed.containsPoint(p))
            return left.length ? [{ left, box, is, side }] : []
          })
          return (part: number) =>
            close.some(({ left, box, is, side }) =>
              left.some((p) => {
                at.set(p.x + x * part * side, p.y, p.z + z * part * side)
                return box.containsPoint(at) && is(at)
              }),
            )
        }
        // What stands in something already may leave it any way.
        const free = !tests.length || meeting(0, 0)(0)
        const ways = (way: readonly [number, number], now: number) => {
          const until = (end: number) => {
            if (free || !end) return end
            const meets = meeting(way[0] * end, way[1] * end)
            const side = Math.sign(end)
            for (let far = STEP; far < Math.abs(end); far += STEP)
              if (meets(far / Math.abs(end))) return (far - STEP) * side
            return end
          }
          const [least, most] = span(area, [group.position.x, group.position.z], way)
          return [now + until(least), now + until(most)] as const
        }
        return [body.id, { right, near, across: ways(axes.right, right), along: ways(axes.near, near) }]
      }),
    )
  }
  return { look, room, clear: () => sets.clear() }
}
export type Examiner = ReturnType<typeof createExaminer>

export function faultsOf(film: Film, aspects: Aspects, sizes: { format: FormatId; ratio: number }[]): Faults {
  const examiner = createExaminer()
  try {
    const { seen, found } = examiner.look(film, aspects, sizes)
    return { seen, problems: found.map(toldToAgent) }
  } finally {
    examiner.clear()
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
