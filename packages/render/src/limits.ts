/**
 * Keeps what someone changed of a film's movements clear of everything: no device goes into another one, a prop, the floor
 * or the wall, none leaves what it stands on, and the camera stays above the floor, before the backdrop and out of things.
 * Each scene is followed along its whole way, in steps by how far something gets. What the film does by itself is
 * never held against it.
 */
import { CAMERA, type Fitted, type Held, type Meeting } from '@storelit/core'
import {
  axes,
  cameraIn,
  type Film,
  FORMATS,
  floorAxes,
  groundAt,
  type Offset,
  offsetAt,
  type Place,
  plus,
  runsOn,
  type Shot,
  startsOf,
  type View,
} from '@storelit/films'
import * as THREE from 'three'
import { bendOf, type Footing, footingOf, stickOut } from './footing'
import { type Aspects, type Built, createSets, type Standing } from './sets'
import { type Between, type Body, blocksOf, createBodies, depthOf, NONE } from './spacing'

/** A film as someone changed it, and the same before that. Both have the same scenes, devices and set. */
export interface Changed {
  film: Film
  base: Film
}
/** One movement: all that has to change together, as a film that runs on has one keyframe where two scenes meet. */
interface Unit {
  what: string
  scenes: number[]
  /** The two ways along the floor that its places are told by: those of the preset, however its camera was turned since. */
  ways: ReturnType<typeof floorAxes>
}
/** How much of a change is made, for each of its parts from 0 to 1. */
interface Share {
  right: number
  near: number
  up: number
  /** Angles, and the hinge. */
  turned: number
}
const WHOLE: Share = { right: 1, near: 1, up: 1, turned: 1 }
const parted = (t: number): Share => ({ right: t, near: t, up: t, turned: t })

/** No device gets further than this between two looks. Every device is thicker. */
const STEP = 0.05
/** How far the camera gets between two looks. */
const GLANCE = 0.15
/** A change goes this deep at most, and what was measured once may be this much deeper when it is measured again. */
const [LEAST, AGAIN] = [0.004, 0.016]
/** How far the camera stays from everything, at least. */
const EYE = 0.15
/** Halvings on the way to where something fits. */
const HALVES = 7
const rad = Math.PI / 180
const ASPECTS = Object.values(FORMATS).map((f) => f.width / f.height)
const REST: Offset & { fold: number } = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, spin: 0, fold: 0 }
const CORNERS = [
  [1, 0, 0],
  [-1, 0, 0],
  [0, 1, 0],
  [0, -1, 0],
  [0, 0, 1],
  [0, 0, -1],
] as const
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

/** From 0 to 1, the ends first and then the middles, so that what goes wrong is found early. */
function inTurn(parts: readonly number[]) {
  const all = [...parts]
  const next: number[] = []
  for (let step = all.length - 1; step >= 1; step = Math.floor(step / 2))
    for (let i = all.length - 1; i >= 0; i -= step) next.push(all[i]!)
  return [...new Set([...next, ...all])]
}
/** Parts of a scene between which nothing gets further than a step. `far` says how far between two of them. */
function stepsOf(far: (from: number, to: number) => boolean, few = 1) {
  const parts = [0]
  const go = (from: number, to: number, deep: number) => {
    if (deep < 12 && far(from, to)) {
      const middle = (from + to) / 2
      go(from, middle, deep + 1)
      go(middle, to, deep + 1)
    } else parts.push(to)
  }
  for (let i = 0; i < few; i++) go(i / few, (i + 1) / few, 0)
  return parts
}

const isChangedIn = (film: Film, base: Film, what: string, nth: number) => {
  const [now, was] = [film.shots[nth]!, base.shots[nth]!]
  return what === CAMERA
    ? !same([now.from, now.to, now.ease], [was.from, was.to, was.ease])
    : now.hide.includes(what) !== was.hide.includes(what) || !same(now.moves[what], was.moves[what])
}
/** The movements of a device or of the camera, each with the scenes it goes through without a cut. */
function unitsOf({ film, base }: Changed, what: string, preset = base): Unit[] {
  const units: Unit[] = []
  for (const [nth, shot] of film.shots.entries()) {
    if (what !== CAMERA && shot.hide.includes(what)) continue
    const last = units.at(-1)
    if (last?.scenes.at(-1) === nth - 1 && runsOn(base, nth)) last.scenes.push(nth)
    else units.push({ what, scenes: [nth], ways: floorAxes({ shots: [preset.shots[nth]!] }) })
  }
  return units.filter((u) => u.scenes.some((nth) => isChangedIn(film, base, what, nth)))
}

/** Between two ends of a movement. `ways` are the two along the floor that its parts are told by. */
function mixed(
  a: Offset | undefined,
  b: Offset | undefined,
  share: Share,
  { right, near }: ReturnType<typeof floorAxes>,
): Offset {
  const [from, to] = [
    { ...REST, ...a },
    { ...REST, ...b },
  ]
  const [dx, dz] = [to.x - from.x, to.z - from.z]
  const [r, n] = [(dx * right[0] + dz * right[1]) * share.right, (dx * near[0] + dz * near[1]) * share.near]
  const turned = (key: 'yaw' | 'pitch' | 'spin' | 'fold') => from[key] + (to[key] - from[key]) * share.turned
  return {
    x: from.x + r * right[0] + n * near[0],
    y: from.y + (to.y - from.y) * share.up,
    z: from.z + r * right[1] + n * near[1],
    yaw: turned('yaw'),
    pitch: turned('pitch'),
    spin: turned('spin'),
    ...(a?.fold === undefined && b?.fold === undefined ? {} : { fold: turned('fold') }),
  }
}
function viewBetween(a: View, b: View, t: number): View {
  const mix = <T extends Partial<Record<'yaw' | 'pitch' | 'roll' | 'fill', number>>>(p: T, q: T): T => {
    const next = { ...q }
    for (const key of ['yaw', 'pitch', 'roll', 'fill'] as const)
      if (p[key] !== undefined && q[key] !== undefined) next[key] = (p[key]! + (q[key]! - p[key]!) * t) as T[typeof key]
    return next
  }
  return {
    ...mix(a, b),
    ...(a.square && b.square ? { square: mix(a.square, b.square) } : {}),
    ...(a.tall && b.tall ? { tall: mix(a.tall, b.tall) } : {}),
  }
}
/**
 * The film `a` with a part of what `b` does otherwise in one movement. How a movement goes in time cannot be made in
 * part: it is that of `b`, or with `timed` false that of `a`.
 */
function blended(a: Film, b: Film, { what, scenes, ways }: Unit, share: Share, timed = true): Film {
  const shots = a.shots.map((shot, nth): Shot => {
    const to = b.shots[nth]!
    if (!scenes.includes(nth)) return shot
    if (what === CAMERA) {
      const t = share.turned
      if (t >= 1) return { ...shot, from: to.from, ...(to.to ? { to: to.to } : {}), ease: to.ease }
      const end = shot.to || to.to ? viewBetween(shot.to ?? shot.from, to.to ?? to.from, t) : undefined
      return {
        ...shot,
        from: viewBetween(shot.from, to.from, t),
        ...(end ? { to: end } : {}),
        ease: timed ? to.ease : shot.ease,
      }
    }
    const [was, now] = [shot.moves[what], to.moves[what]]
    const hide = to.hide.includes(what) ? [...new Set([...shot.hide, what])] : shot.hide.filter((id) => id !== what)
    if (same(was, now)) return { ...shot, hide }
    const { [what]: _, ...others } = shot.moves
    if (share === WHOLE) return { ...shot, hide, moves: now ? { ...others, [what]: now } : others }
    const how = (timed ? now : was) ?? now ?? was!
    const [s, e] = [0, 1].map((i) => {
      const [p, q] = [was?.stood?.[i] ?? 0, now?.stood?.[i] ?? 0]
      return p + (q - p) * share.turned
    }) as [number, number]
    const { stood: __, ...plain } = how
    const move = {
      ...plain,
      from: mixed(was?.from, now?.from, share, ways),
      to: mixed(was?.to, now?.to, share, ways),
      ...(s || e ? { stood: [s, e] as [number, number] } : {}),
    }
    return { ...shot, hide, moves: { ...others, [what]: move } }
  })
  return { ...a, shots }
}

/** The parts of a change in which something is asked for. */
function waysIn(a: Film, b: Film, { what, scenes, ways: { right, near } }: Unit): (keyof Share)[] {
  if (what === CAMERA) return ['turned']
  const asks = (by: (o: Offset & { fold: number }) => number) =>
    scenes.some((nth) =>
      (['from', 'to'] as const).some((end) => {
        const [was, now] = [a, b].map((f) => by({ ...REST, ...f.shots[nth]!.moves[what]?.[end] }))
        return Math.abs(now! - was!) > 1e-4
      }),
    )
  const ways: (keyof Share)[] = [
    ...(asks((o) => o.x * right[0] + o.z * right[1]) ? (['right'] as const) : []),
    ...(asks((o) => o.x * near[0] + o.z * near[1]) ? (['near'] as const) : []),
    ...(asks((o) => o.y) ? (['up'] as const) : []),
    ...(asks((o) => o.yaw + o.pitch * 1e3 + o.spin * 1e6 + o.fold * 1e9) ? (['turned'] as const) : []),
  ]
  return ways.length ? ways : ['turned']
}

export function createLimits() {
  const nothing = new THREE.Texture()
  const sets = createSets(() => nothing, 1, true)
  const measure = createBodies()
  const footings = new WeakMap<Standing, Map<string, Footing>>()
  /** How deep things are in each other in a film as it is, by the film. */
  let usual: { key: string; depths: Map<string, number> } = { key: '', depths: new Map() }

  function footingAt(film: Film, set: Built, d: Standing, place: Place) {
    const known = footings.get(d) ?? new Map<string, Footing>()
    footings.set(d, known)
    const key = `${JSON.stringify(place)}/${d.bent}`
    const found = known.get(key) ?? footingOf(film, set, place, d.hull)
    known.set(key, found)
    return found
  }
  /** The height of the floor there, which curves up into the backdrop. */
  function groundLine(film: Film, set: Built, z: number) {
    if (film.stage.floor === null) return Number.NEGATIVE_INFINITY
    if (film.stage.look === 'flat') return 0
    const bend = bendOf(film.stage, set.behind)
    const into = set.behind + bend - z
    return into <= 0 ? 0 : into >= bend ? Number.POSITIVE_INFINITY : bend - Math.sqrt(bend * bend - into * into)
  }
  const hasBack = ({ stage }: Film) => stage.look !== 'flat' || !!stage.wall

  /** Where the camera stands at any part of a scene, in each picture format, and how near things may come to it. */
  const eyesOf = (shot: Shot, set: Built) => {
    const cameras = ASPECTS.map((aspect) =>
      cameraIn(shot, aspect, (on) => set.outlines.get(on) ?? set.outlines.get('all')!),
    )
    return (part: number) =>
      cameras.map((camera) => {
        const { yaw, pitch, target, distance } = camera(part)
        const { back } = axes(yaw, pitch)
        return {
          yaw,
          pitch,
          distance,
          at: new THREE.Vector3(...target).add(new THREE.Vector3(...back).multiplyScalar(distance)),
        }
      })
  }
  type Eye = ReturnType<ReturnType<typeof eyesOf>>[number]

  /**
   * Everything that one of `whom` goes into in a scene, and how deep. `slack` is how much deeper than usual that may be.
   * With `first` it stops at the first one.
   */
  function meetings(
    { film, base }: Changed,
    aspects: Aspects,
    nth: number,
    whom: readonly string[],
    slack: number,
    first = false,
    free = false,
  ): Map<string, Meeting & { deep: number }> {
    const found = new Map<string, Meeting & { deep: number }>()
    const [shot, was] = [film.shots[nth]!, base.shots[nth]!]
    const at = startsOf(film)[nth]!
    const { set } = sets.pose(film, aspects, at, 1, {})
    const there = set.devices.filter(({ spec }) => !shot.hide.includes(spec.id))
    const own = there.filter(({ spec }) => whom.includes(spec.id))
    const filming = whom.includes(CAMERA)
    if (!own.length && !filming) return found
    const long = new Map(there.map(({ spec, hull }) => [spec.id, Math.max(...hull.map((h) => h.length()))]))
    const far = (from: number, to: number) =>
      there.some(({ spec: { id } }) => {
        const [a, b] = [offsetAt(shot, id, from), offsetAt(shot, id, to)]
        const turned = Math.abs(b.yaw - a.yaw) + Math.abs(b.pitch - a.pitch) + Math.abs(b.spin - a.spin)
        const way = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z)
        return way + (turned + Math.abs(b.fold - a.fold)) * rad * long.get(id)! > STEP
      })
    const eyesAt = eyesOf(shot, set)
    const away = (from: number, to: number) => {
      const [a, b] = [eyesAt(from), eyesAt(to)]
      return a.some((eye, i) => {
        const next = b[i]!
        const turned = (Math.abs(next.yaw - eye.yaw) + Math.abs(next.pitch - eye.pitch)) * rad
        return eye.at.distanceTo(next.at) + turned * Math.min(eye.distance, next.distance) * 0.5 > GLANCE
      })
    }
    const parts = stepsOf(far)
    if (shot.to) parts.push(...stepsOf(away, 4))
    /** What a device stands on at both ends as the film is made: only then all along. */
    const on = new Map(
      own.map(({ spec: { id, place } }) => [
        id,
        [0, 1].map((end) => groundAt(base, plus(place, offsetAt(was, id, end)))),
      ]),
    )
    set.scene.updateMatrixWorld(true)
    const props = measure.props(film, set)
    const between = new Map<string, Between>()
    const made = depthsAsMade(base, aspects)
    /** Where two are in each other as the film is made, it is enough to know that they are no deeper now. */
    const enough = (what: string, other: string) => NONE + slack + ((!free && made.get(`${nth} ${what} ${other}`)) || 0)
    const note = (what: string, other: string, deep: number) => {
      if (deep <= NONE + slack) return
      const key = `${what} ${other}`
      const known = found.get(key)
      if (known && known.deep >= deep) return
      if (!free && deep <= NONE + slack + depthAsMade({ film, base }, aspects, nth, what, other)) return
      found.set(key, { what, other, nth, deep })
    }
    for (const part of inTurn([...new Set(parts)].sort((a, b) => a - b))) {
      // The last moment of a scene, and not the first one of the next.
      const time = at + Math.min(part * shot.seconds, shot.seconds - 2e-6)
      const { set } = sets.pose(film, aspects, time, 1, {})
      set.scene.updateMatrixWorld(true)
      const bodies = new Map(there.map((d) => [d.spec.id, measure.device(d)]))
      for (const [i, d] of own.entries()) {
        const { id, place } = d.spec
        const body = bodies.get(id)!
        const corners = body.blocks.flatMap((b) => b.corners)
        if (film.stage.floor !== null)
          note(id, 'floor', Math.max(...corners.map((c) => groundLine(film, set, c.z) - c.y)))
        if (hasBack(film)) note(id, 'wall', set.behind - Math.min(...corners.map((c) => c.z)))
        const [from, to] = on.get(id)!
        if ((from && from === to) || (from && part === 0) || (to && part === 1)) {
          const home = plus(place, offsetAt(was, id, part))
          const now = offsetAt(shot, id, part)
          const stands = { ...plus(place, now), pitch: place.pitch + now.stood }
          const footing = footingAt(film, set, d, home)
          const foot = sets.footAt(d, stands)
          // Turning alone never takes it off what it stands on.
          const usual = stickOut(footing, foot, [home.x, home.z])
          note(id, 'edge', stickOut(footing, foot, [stands.x, stands.z]) - usual)
        }
        const others = there.filter(({ spec }) => spec.id !== id && !own.slice(0, i).some((o) => o.spec.id === spec.id))
        for (const other of [...props, ...others.map(({ spec }) => bodies.get(spec.id)!)]) {
          // How deep it is counts for the film as it was made. Of a changed one it is enough to know that it is.
          if (!free && found.has(`${id} ${other.id}`)) continue
          for (const [i, [a, b, ways]] of [...blocksOf(body, other)].entries()) {
            const pair = `${id} ${other.id} ${i}`
            const plane = between.get(pair) ?? {}
            between.set(pair, plane)
            note(id, other.id, depthOf(a, b, ways, enough(id, other.id), plane))
          }
        }
        if (first && found.size) return found
      }
      const eyes = eyesAt(part)
      const near = [...bodies.values(), ...props]
      for (const eye of eyes) {
        if (filming) {
          const line = groundLine(film, set, eye.at.z)
          note(CAMERA, 'floor', line + EYE - eye.at.y)
          if (hasBack(film)) note(CAMERA, 'wall', set.behind + EYE * 2 - eye.at.z)
        }
        for (const body of filming ? near : own.map(({ spec }) => bodies.get(spec.id)!)) {
          if (!free && found.has(filming ? `${CAMERA} ${body.id}` : `${body.id} ${CAMERA}`)) continue
          const deep = intoEye(eye, body, slack)
          if (deep) filming ? note(CAMERA, body.id, deep) : note(body.id, CAMERA, deep)
        }
        if (first && found.size) return found
      }
    }
    return found
  }
  /** How far something is in what the camera needs free around it. */
  function intoEye({ at, distance }: Eye, body: Body, slack: number) {
    // Closer things are not drawn, so one would look into them.
    const round = Math.max(EYE, distance * 0.04)
    const eye = {
      corners: CORNERS.map((c) => new THREE.Vector3(...c).multiplyScalar(round).add(at)),
      middle: at,
      round,
    }
    return Math.max(...body.blocks.map((b) => depthOf(eye, b, b.axes, NONE + slack)))
  }
  /** What is known of how deep things are in each other in the film as it was made, by scene and pair. */
  function depthsAsMade(base: Film, aspects: Aspects) {
    const key = JSON.stringify([base, aspects])
    if (usual.key !== key) usual = { key, depths: new Map() }
    return usual.depths
  }
  /** How deep two things are in each other in a scene of the film as it was made. */
  function depthAsMade({ base }: Changed, aspects: Aspects, nth: number, what: string, other: string): number {
    const { hide } = base.shots[nth]!
    if (hide.includes(what) || hide.includes(other)) return 0
    const depths = depthsAsMade(base, aspects)
    const pair = `${nth} ${what} ${other}`
    const known = depths.get(pair)
    if (known !== undefined) return known
    const all = meetings({ film: base, base }, aspects, nth, [what], 0, false, true)
    const deep = all.get(`${what} ${other}`)?.deep ?? all.get(`${other} ${what}`)?.deep ?? 0
    depths.set(pair, deep)
    return deep
  }

  const all = (film: Film) => [CAMERA, ...film.devices.map((d) => d.id)]
  /** Whether nothing goes into anything in these scenes because of `whom`. */
  const isFree = (
    change: Changed,
    aspects: Aspects,
    scenes: readonly number[],
    whom: readonly string[],
    slack: number,
  ) => scenes.every((nth) => !meetings(change, aspects, nth, whom, slack, true).size)
  /** The most of something that fits. Nothing of it always does. */
  function most(fits: (part: number) => boolean, from = 0) {
    if (fits(1)) return 1
    let [least, end] = [from, 1]
    for (let i = 0; i < HALVES; i++) {
      const half = (least + end) / 2
      if (fits(half)) least = half
      else end = half
    }
    return least
  }

  /** As much of a change as fits. With `slide` each part of it goes as far as it can by itself, along what is in the way. */
  function shareOf(fits: (share: Share) => boolean, slide: boolean): Share {
    if (fits(WHOLE)) return WHOLE
    let share = parted(most((t) => fits(parted(t))))
    if (slide)
      for (const way of ['turned', 'right', 'near', 'up', 'turned'] as const) {
        const last = share
        const on = (t: number): Share => ({ ...last, [way]: t })
        if (share[way] < 1) share = on(most((t) => fits(on(t)), share[way]))
      }
    return share
  }

  /** The film with whatever does not fit brought back towards how it was made, as little as it takes. */
  function settle(change: Changed, aspects: Aspects): Fitted {
    const { film, base } = change
    const units = all(film).flatMap((what) => unitsOf(change, what))
    const look = (now: Film) =>
      now.shots.flatMap((_, nth) => {
        const whom = units.filter((u) => u.scenes.includes(nth)).map((u) => u.what)
        return whom.length ? [...meetings({ film: now, base }, aspects, nth, whom, AGAIN).values()] : []
      })
    let now = film
    const back = new Map<Unit, string>()
    let wrong = units.length ? look(now) : []
    while (wrong.length) {
      const next = wrong.flatMap(({ what, other, nth }) =>
        units
          .filter((u) => !back.has(u) && u.scenes.includes(nth) && (u.what === what || u.what === other))
          .map((u) => [u, u.what === what ? other : what] as const),
      )
      if (!next.length) break
      for (const [unit, by] of next) {
        if (back.has(unit)) continue
        back.set(unit, by)
        // Whether it is there at all is no movement.
        now = withShown(blended(now, base, unit, WHOLE), film, unit)
      }
      wrong = look(now)
    }
    const stuck = wrong
    const held: Held[] = []
    for (const [unit, by] of back) {
      const before = now
      const fits = (share: Share) =>
        isFree({ film: blended(before, film, unit, share), base }, aspects, unit.scenes, [unit.what], AGAIN)
      const isStuck = stuck.some((m) => m.what === unit.what || m.other === unit.what)
      const share = isStuck ? parted(0) : shareOf(fits, unit.what !== CAMERA)
      // Where even its timing does not fit, that goes back as well.
      if (share.turned || share.right || share.near || share.up || fits(share)) now = blended(before, film, unit, share)
      const part = Math.min(...waysIn(before, film, unit).map((way) => share[way]))
      if (part < 1) held.push({ what: unit.what, scenes: unit.scenes, part, by })
    }
    return { film: now, held, stuck }
  }
  const withShown = (now: Film, film: Film, { what, scenes }: Unit): Film =>
    what === CAMERA
      ? now
      : {
          ...now,
          shots: now.shots.map((s, nth) => {
            if (!scenes.includes(nth)) return s
            const hide = s.hide.filter((id) => id !== what)
            return { ...s, hide: film.shots[nth]!.hide.includes(what) ? [...hide, what] : hide }
          }),
        }

  /**
   * How far one movement gets on the way from how it is to how someone wants it. `from` fits as it is. With `slide` it goes
   * on along what is in the way, as something does that is pushed by hand.
   */
  function reach(from: Film, to: Film, base: Film, aspects: Aspects, what: string, slide: boolean): Film {
    let now = from
    for (const unit of unitsOf({ film: to, base: from }, what, base)) {
      const start = now
      const made = (share: Share) => blended(start, to, unit, share)
      const fits = (share: Share) => isFree({ film: made(share), base }, aspects, unit.scenes, [what], LEAST)
      now = made(shareOf(fits, slide && what !== CAMERA))
    }
    return now
  }
  return { settle, reach, clear: () => sets.clear() }
}
export type Limits = ReturnType<typeof createLimits>
