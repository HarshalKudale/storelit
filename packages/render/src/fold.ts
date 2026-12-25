/**
 * How a folding phone opens and closes. Its model lies open, in millimetres, the hinge along y at x = 0. The half with
 * the cameras is on the right, the one with the outer screen on the left. Both turn about a line in front of the glass,
 * and between them the inner screen bends in a round fold, made of narrow strips.
 */

import type { Side } from '@storelit/schema'
import * as THREE from 'three'
import type { DeviceShape } from './shapes'

const rad = Math.PI / 180
const mix = (a: number, b: number, t: number) => a + (b - a) * t
/** From 0 to 1 between two values, setting out and arriving gently. */
const between = (v: number, from: number, to: number) => {
  const t = Math.min(1, Math.max(0, (v - from) / (to - from)))
  return t * t * (3 - 2 * t)
}

/** How much of the inner screen bends, on each side of the hinge, and in how many strips. */
export const BENDS = 5.5
export const STRIPS = 14
/** The middle of a strip on the flat screen. */
export const stripAt = (n: number) => -BENDS + ((n + 0.5) * BENDS * 2) / STRIPS

/** How flat something lies on its back, from 0 to 1. A phone on a table keeps its lower half on it and lifts the other. */
export const lyingAt = (pitch: number) => between(Math.abs(pitch), 40, 75)

export interface Folded {
  /** In the model's order: the half with the cameras, the one with the outer screen, the bar at the hinge. */
  pieces: [THREE.Matrix4, THREE.Matrix4, THREE.Matrix4]
  strips: THREE.Matrix4[]
  /** A flat plate in place of the inner screen, for measuring: its middle, and how wide it is. */
  screen: THREE.Matrix4
  wide: number
}
/** Between these angles an upright phone turns from the one half that faces front to both of them alike. */
const EVEN = [95, 130] as const
const turn = (angle: number) => new THREE.Matrix4().makeRotationY(angle)
const move = (x: number, z: number) => new THREE.Matrix4().makeTranslation(x, 0, z)

/**
 * Where everything is when the phone is `fold` degrees open. `open` is the measures of the phone lying open.
 *
 * It opens in one movement: shut, its outer screen faces +z. The half with the cameras stays as it is and the other one
 * swings round, like the cover of a book. Past 95 degrees both turn, until from 130 on the two halves of the inner screen
 * face +z alike. Lying on a table, the half with the cameras stays down all the way.
 *
 * With `front`, as in a store's pictures, that screen faces +z at every angle and its middle stays at the origin.
 */
export function foldedAt(open: DeviceShape, fold: number, lying: number, front?: Side): Folded {
  const [w, , deep] = open.size
  const half = w / 2
  const { pivot: gap = 0, spine = 0 } = open
  /** What each half is turned by, away from flat. */
  const bend = ((180 - fold) / 2) * rad
  const [s, c] = [Math.sin(bend), Math.cos(bend)]
  const even = between(fold, ...EVEN)
  const all = front === 'cover' ? Math.PI - bend : front === 'inner' ? -bend * lying : bend * mix(1 - even, 1, lying)
  const [right, left] = [all - bend, all + bend]
  const at = (x: number, z: number, angle: number) =>
    [x * Math.cos(angle) + z * Math.sin(angle), -x * Math.sin(angle) + z * Math.cos(angle)] as const
  const middle = () => {
    const [a, b] = [at(half / 2, -gap, right), at(-half / 2, -gap, left)]
    return [-(a[0] + b[0]) / 2, -(a[1] + b[1]) / 2] as const
  }
  const [x, z] = front === 'cover' ? [-half / 2, -(deep + gap)] : middle()
  /** Shut, the glass of the outer screen is where that of the open phone is. */
  const back = front ? 0 : -(deep + gap) * (1 - between(fold, 0, EVEN[0]))
  const whole = move(x, z + back).multiply(turn(all))
  const side = (angle: number) => whole.clone().multiply(turn(angle)).multiply(move(0, -gap))
  // Behind the hinge, flush with the backs, and further out the more the phone is shut.
  const bar = whole.clone().multiply(move(0, -(deep + gap) * c - spine * s ** 4 + 0.5 * c))

  // The fold is part of a circle that both halves run into.
  const [reach, rise] = [BENDS * c + gap * s, BENDS * s - gap * c]
  const each = (BENDS * 2) / STRIPS
  const strips = Array.from({ length: STRIPS }, (_, n) => {
    if (bend < 1e-4) return whole.clone().multiply(move(0, -gap))
    const radius = reach / s
    const angle = mix(-bend, bend, (n + 0.5) / STRIPS)
    const chord = 2 * radius * Math.sin(bend / STRIPS)
    const far = radius * Math.cos(bend / STRIPS)
    return whole
      .clone()
      .multiply(move(far * Math.sin(angle), rise + radius * c - far * Math.cos(angle)))
      .multiply(turn(-angle))
      .multiply(new THREE.Matrix4().makeScale(chord / each, 1, 1))
      .multiply(move(-stripAt(n), 0))
  })
  return {
    pieces: [side(-bend), side(bend), bar],
    strips,
    screen: move(0, back).multiply(turn(all)),
    wide: c,
  }
}
