import { type DeviceId, isSideways, screenOf, shapeOf } from '@storelit/schema'
import { type DeviceShape, SHAPES } from './shapes'

/**
 * Looks of each device: its colour, and what sits on the glass. The measures of those that have a 3D model are in
 * `shapes.ts`. For the two that we draw ourselves they are here, as fractions of the shorter side of the front, except
 * `bar`: a fraction of its width. The shape of the screen is in `DEVICES`.
 */
export interface DeviceSpec {
  form: 'slab' | 'laptop' | 'monitor'
  /** The usual colour of the body. */
  body: string
  /** Colour of the edge round the screen. The body's when absent. */
  glass?: string
  /** 0 is plastic, 1 polished metal. */
  metal: number
  /** What sits over the top of the screen, where captures leave the status bar empty. */
  cut?: 'hole' | 'island' | 'notch'
  keys?: string
  drawn?: {
    depth: number
    /** Rounding of the outer edge, as a fraction of the depth. */
    round: number
    bezel: number
    /** A window's bar above the capture. */
    bar?: number
    /** Corner radius. The theme's when absent. */
    radius?: number
  }
}
const BLACK = '#0a0a0b'

export const SPECS: Record<DeviceId, DeviceSpec> = {
  phone: { form: 'slab', body: '#141416', glass: BLACK, metal: 0.35 },
  'android-round': { form: 'slab', body: '#3b4046', glass: BLACK, metal: 0.55, cut: 'hole' },
  'android-square': { form: 'slab', body: '#77736c', glass: BLACK, metal: 0.7, cut: 'hole' },
  'iphone-pro': { form: 'slab', body: '#55555a', glass: BLACK, metal: 0.7, cut: 'island' },
  iphone: { form: 'slab', body: '#a9c0cf', glass: BLACK, metal: 0.45, cut: 'island' },
  'iphone-notch': { form: 'slab', body: '#e6e2da', glass: BLACK, metal: 0.45, cut: 'notch' },
  'android-tablet': {
    form: 'slab',
    body: '#4a4f55',
    glass: BLACK,
    metal: 0.6,
    drawn: { depth: 0.04, round: 0.3, bezel: 0.026, radius: 0.035 },
  },
  ipad: { form: 'slab', body: '#c5c8cc', glass: BLACK, metal: 0.6 },
  'macbook-pro': { form: 'laptop', body: '#b9bbbf', glass: BLACK, metal: 0.6, keys: '#17181a', cut: 'island' },
  'macbook-air': { form: 'laptop', body: '#ddd5c6', glass: BLACK, metal: 0.5, keys: '#1c1d20' },
  laptop: { form: 'laptop', body: '#c2c6ca', glass: '#121316', metal: 0.4, keys: '#33363b' },
  'laptop-dark': { form: 'laptop', body: '#26282c', glass: BLACK, metal: 0.1, keys: '#0e0f11' },
  imac: { form: 'monitor', body: '#9db9cc', glass: '#f2f2f0', metal: 0.3 },
  monitor: { form: 'monitor', body: '#1b1c1f', glass: BLACK, metal: 0.1 },
  window: { form: 'slab', body: '#e9e8ee', metal: 0, drawn: { depth: 0.022, round: 0.24, bezel: 0, bar: 0.045 } },
}

/** Real widths, in tens of centimetres. For phones and tablets it is the shorter side, whichever way they are held. */
const REAL = { phone: 0.74, tablet: 1.7, laptop: 3.2, monitor: 5.4, window: 4 }

/**
 * A device from the front, one unit wide, held the way a capture of this width / height needs. `bezel` is the edge
 * beside the screen, `bar` and `chin` are what there is more of it above and below.
 */
export function faceOf(id: DeviceId, aspect?: number) {
  const turned = aspect !== undefined && isSideways(id, aspect)
  if (id in SHAPES) {
    const { size, edge } = SHAPES[id as keyof typeof SHAPES]
    const [w, h] = size
    const [side, above, below] = edge
    // Held on its side, what is above and below the screen is left and right of it, and as good as the same.
    if (turned) return { h: w / h, bezel: side / h, bar: 0, chin: 0 }
    return { h: h / w, bezel: side / w, bar: (above - side) / w, chin: (below - side) / w }
  }
  const { bezel, bar = 0 } = SPECS[id].drawn!
  const screen = screenOf(id, aspect)
  // The edge is as wide as when the device is upright, where it is a fraction of the width.
  if (turned) {
    const long = (1 - bezel * 2) * screen + bezel * 2
    return { h: 1 / long, bezel: bezel / long, bar: 0, chin: 0 }
  }
  const top = screen >= 1 ? bar : 0
  return { h: (1 - bezel * 2) / screen + bezel * 2 + top, bezel, bar: top, chin: 0 }
}

/** The same at its real size. */
export function frontOf(id: DeviceId, aspect?: number) {
  const { form, body } = SPECS[id]
  const shape = shapeOf(id)
  const { h: tall, bezel, bar, chin } = faceOf(id, aspect)
  const w =
    shape !== 'desktop'
      ? REAL[shape] * (tall < 1 ? 1 / tall : 1)
      : REAL[form === 'slab' ? 'window' : form] * Math.min(1, 0.8 / tall)
  const h = w * tall
  return {
    w,
    h,
    bezel: bezel * w,
    bar: bar * w,
    chin: chin * w,
    radius: cornerOf(id, w, h) ?? Math.min(w, h) * 0.022,
    body,
  }
}
/** Radius of a device's corners on a front of this size, or undefined where the theme says. */
export function cornerOf(id: DeviceId, w: number, h: number) {
  const short = Math.min(w, h)
  if (!(id in SHAPES)) {
    const { radius } = SPECS[id].drawn!
    return radius === undefined ? undefined : radius * short
  }
  const { size, corner = 0 } = SHAPES[id as keyof typeof SHAPES] as DeviceShape
  return (corner / Math.min(size[0], size[1])) * short
}
