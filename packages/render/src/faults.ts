/**
 * What is wrong with a studio picture, measured on the set itself: a screen that is hidden or cut off, devices that
 * stand inside something, and things that float. A person sees these at a glance; an agent that wrote the scene may not.
 */
import { type Fault, type Faults, type Room, type Seen, toldToAgent } from '@storelit/core'
import { type Film, type FormatId, floorAxes, isMoved, type Moved, movedTo, viewFor } from '@storelit/films'
import * as THREE from 'three'
import { acceleratedRaycast, MeshBVH } from 'three-mesh-bvh'
import { areaFor, isWithin, nearest, span } from './footing'
import type { Point } from './geometry'
import { type Aspects, type Built, createSets, faceOf } from './sets'

/** Points along a side of a screen or a body. */
const N = 14
/** How deep things may be in each other before it counts: 4 mm. */
const TOUCH = 0.04
/** What hangs higher than this over what is under it floats. */
const FLOAT = 0.06
/** Steps in which a way is tried for what stands in it. Less than any device is thick. */
const STEP = 0.04
/** One millimetre. */
const MM = 0.01
/** How far a device is from where its scene has it. */
export type Spot = Pick<Moved, 'right' | 'near'>

/** Looks at one scene after another. It keeps the last one, so that moving a device in it is looked at quickly. */
export function createExaminer() {
  const nothing = new THREE.Texture()
  const sets = createSets(() => nothing, 1)
  const quick = (mesh: THREE.Mesh) => {
    if (!mesh.geometry.boundsTree) mesh.geometry.boundsTree = new MeshBVH(mesh.geometry)
    mesh.raycast = acceleratedRaycast
    return mesh
  }
  const partsOf = (film: Film, set: Built) => {
    // The same points and the same rule as for the fault, or a device could stop where it is already in something.
    const known = new Map<THREE.Mesh, THREE.Vector3[]>()
    return {
      solid(m: THREE.Mesh) {
        const points = known.get(m) ?? pointsOf(m, TOUCH * 0.8)
        known.set(m, points)
        return points
      },
      bodies: set.devices.map((standing) => {
        const { spec, group } = standing
        const solids: THREE.Mesh[] = []
        group.traverse((o) => {
          if (!(o instanceof THREE.Mesh)) return
          if (o.userData.solid) solids.push(quick(o))
        })
        return { id: spec.id, solids, screen: faceOf(standing).plate }
      }),
      props: set.props.map((mesh, i) => ({ id: film.props[i]!.id, shape: film.props[i]!.shape, mesh: quick(mesh) })),
    }
  }

  function look(film: Film, aspects: Aspects, sizes: { format: FormatId; ratio: number }[]) {
    const seen: Seen[] = []
    const found: Fault[] = []
    const { set } = sets.pose(film, aspects, 0, sizes[0]!.ratio, {})
    set.scene.updateMatrixWorld(true)
    const { bodies, props, solid } = partsOf(film, set)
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
      const close = body.solids.flatMap(solid)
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

  /** Where one device of a set stands, where it can be, and what is in its way there. */
  function groundOf(film: Film, set: Built, id: string, { bodies, props, solid }: ReturnType<typeof partsOf>) {
    const { nth, right, near } = whereIs(film, set, id)
    const { group, spec } = set.devices[nth]!
    const foot = sets.footAt(set.devices[nth]!, movedTo(film, film.devices[nth]!))
    const area = areaFor(film, sets.footing(film, set, nth), spec.place, foot)
    const worldOf = (m: THREE.Mesh) => boxOf(m).applyMatrix4(m.matrixWorld)
    const own = bodies.find((b) => b.id === id)!.solids
    const all = own.flatMap(solid)
    const tests = [
      ...bodies
        .filter((b) => b.id !== id)
        .flatMap((b) => b.solids)
        .flatMap((o) => [
          { points: all, box: worldOf(o), is: within(o), side: 1 },
          ...own.map((s) => ({ points: solid(o), box: worldOf(s), is: within(s), side: -1 })),
        ]),
      ...props.map(({ mesh, shape }) => ({
        points: all,
        box: worldOf(mesh),
        is: shape === 'box' ? within(mesh) : enclosed(mesh),
        side: 1,
      })),
    ]
    const at = new THREE.Vector3()
    /**
     * Whether they meet at some part of the way between two places, both seen from where it stands. Most points never
     * come near, so those go first.
     */
    const meeting = (from: Point, to: Point) => {
      const close = tests.flatMap(({ points, box, is, side }) => {
        const back = (p: Point) => box.clone().translate(at.set(-p[0] * side, 0, -p[1] * side))
        const passed = back(from).union(back(to))
        const left = points.filter((p) => passed.containsPoint(p))
        return left.length ? [{ left, box, is, side }] : []
      })
      return (part: number) => {
        const x = from[0] + (to[0] - from[0]) * part
        const z = from[1] + (to[1] - from[1]) * part
        return close.some(({ left, box, is, side }) =>
          left.some((p) => {
            at.set(p.x + x * side, p.y, p.z + z * side)
            return box.containsPoint(at) && is(at)
          }),
        )
      }
    }
    // What stands in something already may leave it any way.
    const free = !tests.length || meeting([0, 0], [0, 0])(0)
    const isClear = (at: Point) => free || !meeting(at, at)(0)
    /** The last place on a straight way that nothing is in. */
    const until = (from: Point, to: Point): Point => {
      const long = Math.hypot(to[0] - from[0], to[1] - from[1])
      if (free || !long) return to
      const meets = meeting(from, to)
      let [clear, far] = [0, STEP]
      while (far < long && !meets(far / long)) [clear, far] = [far, far + STEP]
      far = Math.min(far, long)
      if (far === long && !meets(1)) return to
      for (let n = 0; n < 5; n++) {
        const half = (clear + far) / 2
        if (meets(half / long)) far = half
        else clear = half
      }
      return [from[0] + ((to[0] - from[0]) * clear) / long, from[1] + ((to[1] - from[1]) * clear) / long]
    }
    return { right, near, at: [group.position.x, group.position.z] as Point, area, until, isClear }
  }

  /** How far every device can go. */
  function room(film: Film, aspects: Aspects): Record<string, Room> {
    const { set } = sets.pose(film, aspects, 0, 1, {})
    set.scene.updateMatrixWorld(true)
    const parts = partsOf(film, set)
    const axes = floorAxes(film)
    return Object.fromEntries(
      film.devices.map(({ id }) => {
        const { right, near, at, area, until } = groundOf(film, set, id, parts)
        const ways = (way: Point, now: number) => {
          const [least, most] = span(area, at, way)
          const reach = (end: number) => {
            const [x, z] = until([0, 0], [way[0] * end, way[1] * end])
            return now + x * way[0] + z * way[1]
          }
          return [reach(least), reach(most)] as const
        }
        return [id, { right, near, across: ways(axes.right, right), along: ways(axes.near, near) }]
      }),
    )
  }

  /**
   * Where a device comes to stand that is moved to some place, `right` and `near` of where the scene has it. It goes
   * there straight from where it is now and stops before what is in the way. With `slide` it goes on along that, and
   * along the end of what it stands on, as something does that is pushed by hand.
   */
  function go(film: Film, aspects: Aspects, id: string, to: Spot, slide: boolean): Spot {
    const { set } = sets.pose(film, aspects, 0, 1, {})
    set.scene.updateMatrixWorld(true)
    const { right, near, at, area, until, isClear } = groundOf(film, set, id, partsOf(film, set))
    const axes = floorAxes(film)
    /** From where it stands now. */
    const put = (r: number, n: number): Point => [
      r * axes.right[0] + n * axes.near[0],
      r * axes.right[1] + n * axes.near[1],
    ]
    /** Straight to a place, as far as what it stands on reaches and nothing is in the way. */
    const straight = (from: Point, end: Point): Point => {
      const way: Point = [end[0] - from[0], end[1] - from[1]]
      const [, most] = span(area, [at[0] + from[0], at[1] + from[1]], way)
      const part = Math.min(1, most)
      return until(from, [from[0] + way[0] * part, from[1] + way[1] * part])
    }
    const wish = put(to.right - right, to.near - near)
    /** On from a place along each of these ways in turn, as far as that brings it closer. */
    const along = (from: Point, end: Point, ways: readonly Point[]) =>
      ways.reduce((now, way) => {
        const left = (end[0] - now[0]) * way[0] + (end[1] - now[1]) * way[1]
        return Math.abs(left) > 1e-6 ? straight(now, [now[0] + way[0] * left, now[1] + way[1] * left]) : now
      }, from)
    let now: Point
    if (slide) {
      const [x, z] = nearest(area, [at[0] + wish[0], at[1] + wish[1]])
      const end: Point = [x - at[0], z - at[1]]
      const { right: r, near: n } = axes
      const far = (p: Point) => Math.hypot(p[0] - wish[0], p[1] - wish[1])
      // Round what is in the way, one side may lead on where the other does not.
      now = [
        along(straight([0, 0], end), end, [r, n, r]),
        along([0, 0], wish, [r, n]),
        along([0, 0], wish, [n, r]),
      ].reduce((best, p) => (far(p) < far(best) - 1e-6 ? p : best))
    } else now = straight([0, 0], wish)
    const came = {
      right: right + now[0] * axes.right[0] + now[1] * axes.right[1],
      near: near + now[0] * axes.near[0] + now[1] * axes.near[1],
    }
    // Whole millimetres, the nearest that it can stand at. What was not to change stays as it is to the last digit.
    const whole = (value: number, was: number, asked: number) =>
      Math.abs(asked - was) < 1e-9 && Math.abs(value - was) < 1e-6
        ? [tidy(was)]
        : [Math.floor(value / MM + 1e-6) * MM, Math.ceil(value / MM - 1e-6) * MM]
    const spots = whole(came.right, right, to.right).flatMap((r) =>
      whole(came.near, near, to.near).map((n) => ({
        spot: { right: tidy(r), near: tidy(n) },
        far: Math.hypot(r - came.right, n - came.near),
      })),
    )
    for (const { spot } of spots.sort((a, b) => a.far - b.far)) {
      const there = put(spot.right - right, spot.near - near)
      if (isWithin(area.limits, [at[0] + there[0], at[1] + there[1]]) && isClear(there)) return spot
    }
    return { right: tidy(came.right), near: tidy(came.near) }
  }
  return { look, room, go, clear: () => sets.clear() }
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
/** Without the noise of sums, and without a zero below zero. */
const tidy = (n: number) => Math.round(n * 1e4) / 1e4 || 0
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
