/**
 * How a set is lit when its light is traced: real lamps in a dark room. Places are measured from the middle of what
 * stands in the set, in units of its size (half its diagonal). `x` counts towards the side the film's light comes from.
 */
import type { LookId } from '@storelit/films'

type V3 = readonly [number, number, number]
export interface Lamp {
  at: V3
  to: V3
  /** How brightly it lights what it points at. About 3 shows a colour as it is. */
  power: number
  /** Width of the lamp itself: larger is softer. Two numbers make a panel, whose strength is that of its surface. */
  size: number | readonly [number, number]
  /** Half the angle of a round lamp's cone, in degrees. */
  cone?: number
  /** How much of the film's accent colour it has. */
  tint?: number
}
export interface Traced {
  lamps: readonly Lamp[]
  /**
   * A pool of light on the backdrop: how bright the backdrop is in it, 0 to 1, and half the cone of its lamp. `most`
   * keeps that lamp from lifting a dark backdrop above its own colour.
   */
  halo: { light: number; cone: number; tint: number; most?: number }
  /** Light from all around, in the backdrop's colour. */
  fill: number
  /**
   * The lamps stand round the camera, as in a studio for photographs, not round the set: they are never seen in the
   * floor, from any side. Only for what stands still.
   */
  follows?: boolean
  /** How white that light is instead: 0 has the backdrop's colour, 1 none of it. */
  white?: number
  /** How rough the floor is: 0 is a mirror, 1 is paper. */
  floor: number
  /** How strongly screens light what is near them, beyond what they show. */
  glow: number
  /** Width of the lens opening, as a fraction of the distance to what is in focus. */
  lens: number
  /** The sun, on the side the film's light comes from: how brightly it lights what faces it, and how wide it is. */
  sun?: { power: number; size: number; colour: string }
}
/** The lens opening for a view's `blur`, from 0 to 1. */
export const lensOf = (blur: number) => 0.0005 + blur * blur * 0.1
export const TRACED: Record<Exclude<LookId, 'flat'>, Traced> = {
  soft: {
    lamps: [
      { at: [1.7, 2.6, 1.6], to: [0, -0.2, 0], power: 3.1, size: 0.75, cone: 44 },
      { at: [-2.4, 0.9, 0.6], to: [0, 0, 0], power: 1.6, size: [0.7, 2] },
    ],
    halo: { light: 0.62, cone: 40, tint: 0 },
    fill: 0.35,
    floor: 0.35,
    glow: 0,
    lens: 0.008,
  },
  dark: {
    lamps: [
      // The main light: a pool, from high up and a little behind, so that fronts fall off into the dark.
      { at: [1.2, 3.3, 0.5], to: [0, -0.5, 0.1], power: 11, size: 0.45, cone: 21 },
      // Edges: thin and beside the devices. Any further back and the floor mirrors them into the picture.
      { at: [-3.4, 2, 0.1], to: [0, 0.1, -0.1], power: 34, size: [0.3, 2.2], tint: 0.3 },
      { at: [3.4, 2, -0.1], to: [0, 0.1, -0.1], power: 36, size: [0.22, 2.2] },
      // Tall and dim, beside the camera: what flat backs and metal show as a slope of light.
      { at: [-3.2, 1.4, 2.2], to: [0, 0, 0], power: 1.3, size: [1.1, 2.6] },
    ],
    halo: { light: 0.085, cone: 48, tint: 0 },
    fill: 0.004,
    floor: 0.24,
    glow: 0,
    lens: 0.009,
  },
  glow: {
    lamps: [
      { at: [0.8, 2.8, -0.6], to: [0, -0.3, -0.2], power: 0.5, size: 0.4, cone: 24 },
      { at: [-3.4, 2, 0.1], to: [0, 0.1, -0.1], power: 30, size: [0.25, 2.2], tint: 0.7 },
      { at: [3.4, 2, -0.1], to: [0, 0.1, -0.1], power: 24, size: [0.18, 2.2], tint: 0.3 },
    ],
    halo: { light: 0.05, cone: 46, tint: 0.3 },
    fill: 0.004,
    floor: 0.2,
    glow: 5,
    lens: 0.01,
  },
  clean: {
    lamps: [
      // One large soft lamp from above and the side, and a weaker one that keeps the other side from going dull.
      { at: [1.7, 3.3, 1.5], to: [0, -0.3, 0], power: 6.6, size: [2.4, 2.4] },
      { at: [-3.4, 1.5, 1], to: [0, 0, 0], power: 1.5, size: [1.2, 2.6] },
    ],
    // Wide enough to light the whole backdrop, so that no corner goes dark.
    halo: { light: 0.5, cone: 80, tint: 0, most: 2.4 },
    fill: 2.3,
    white: 0.5,
    floor: 0.3,
    glow: 0,
    lens: 0.004,
  },
  black: {
    lamps: [
      // Edges only, from both sides and above. Nothing else is lit, so everything else is black.
      // They stand far out, or the floor below them shows in a wide picture.
      { at: [-6, 2.6, -1.7], to: [0, 0.2, 0], power: 62, size: [1.1, 4.4] },
      { at: [6.4, 2.8, -2.1], to: [0, 0.2, 0], power: 96, size: [0.7, 4.4] },
      { at: [0.8, 5.6, -1.2], to: [0, 0.2, 0], power: 22, size: [4.4, 0.8] },
      // Large, dim and in front: keys, and the slope of light on dark metal.
      { at: [1.6, 2.4, 2.2], to: [0, -0.2, 0.2], power: 1.1, size: [1.8, 1.8] },
    ],
    halo: { light: 0, cone: 40, tint: 0 },
    fill: 0,
    follows: true,
    floor: 0.28,
    glow: 0,
    lens: 0.006,
  },
  sun: {
    lamps: [{ at: [-2.6, 1.6, 1.6], to: [0, 0, 0], power: 0.28, size: [2, 2.6] }],
    halo: { light: 0, cone: 40, tint: 0 },
    fill: 0.34,
    floor: 0.5,
    glow: 0,
    lens: 0.005,
    sun: { power: 4.2, size: 0.62, colour: '#fff0de' },
  },
}
