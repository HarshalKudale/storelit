import { type DeviceId, foldingOf, isTurned, screenOf, shapeOf } from '@storelit/schema'
import { type DeviceShape, SHAPES } from './shapes'

/**
 * Looks of each device: its colour, and what sits on the glass. The measures of the 3D models are in `shapes.ts`. Those
 * of the browser window are here, as fractions of the shorter side of the front, except `bar`: a fraction of its width.
 * The shape of the screen is in `DEVICES`.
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
  phone: { form: 'slab', body: '#2b2c30', glass: BLACK, metal: 0.5 },
  'android-round': { form: 'slab', body: '#454a52', glass: BLACK, metal: 0.8, cut: 'hole' },
  'android-square': { form: 'slab', body: '#8b8d92', glass: BLACK, metal: 0.65, cut: 'hole' },
  'iphone-pro': { form: 'slab', body: '#55555a', glass: BLACK, metal: 0.7, cut: 'island' },
  iphone: { form: 'slab', body: '#a3b9d6', glass: BLACK, metal: 0.55, cut: 'island' },
  'iphone-notch': { form: 'slab', body: '#dedcd6', glass: BLACK, metal: 0.45, cut: 'notch' },
  'android-tablet': { form: 'slab', body: '#6c7078', glass: BLACK, metal: 0.6 },
  ipad: { form: 'slab', body: '#b9bcc1', glass: BLACK, metal: 0.6 },
  'iphone-duo': { form: 'slab', body: '#3f4854', glass: BLACK, metal: 0.75, cut: 'hole' },
  'iphone-duo-open': { form: 'slab', body: '#3f4854', glass: BLACK, metal: 0.75 },
  'android-fold': { form: 'slab', body: '#c3b8d0', glass: BLACK, metal: 0.55, cut: 'hole' },
  'android-fold-open': { form: 'slab', body: '#c3b8d0', glass: BLACK, metal: 0.55, cut: 'hole' },
  'macbook-pro': { form: 'laptop', body: '#c9cacd', glass: BLACK, metal: 0.6, keys: '#17181a', cut: 'island' },
  'macbook-air': { form: 'laptop', body: '#c5d3dc', glass: BLACK, metal: 0.55, keys: '#17181a', cut: 'notch' },
  laptop: { form: 'laptop', body: '#cdced1', glass: BLACK, metal: 0.55, keys: '#cdced1' },
  'laptop-dark': { form: 'laptop', body: '#2a2b2e', glass: BLACK, metal: 0.45, keys: '#0e0f11' },
  imac: { form: 'monitor', body: '#b4c8e2', glass: '#f2f2f0', metal: 0.3 },
  monitor: { form: 'monitor', body: '#dcdcda', glass: BLACK, metal: 0.05 },
  window: { form: 'slab', body: '#e9e8ee', metal: 0, drawn: { depth: 0.022, round: 0.24, bezel: 0, bar: 0.045 } },
}

/** Real widths, in tens of centimetres. For phones and tablets it is the shorter side, whichever way they are held. */
const REAL = { phone: 0.74, tablet: 1.7, laptop: 3.2, monitor: 5.4, window: 4 }
/** A folding phone, which is seen in two sizes, has its own. */
const shortOf = (id: DeviceId) => {
  const shape = shapeOf(id)
  if (shape === 'desktop') return undefined
  if (!foldingOf(id)) return REAL[shape as 'phone' | 'tablet']
  const { size } = SHAPES[id as keyof typeof SHAPES]
  return Math.min(size[0], size[1]) / 100
}

/**
 * A device from the front, one unit wide, held the way a capture of this width / height needs. `bezel` is the edge
 * beside the screen, `bar` and `chin` are what there is more of it above and below.
 */
export function faceOf(id: DeviceId, aspect?: number) {
  const turned = aspect !== undefined && isTurned(id, aspect)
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
  const short = shortOf(id)
  const { h: tall, bezel, bar, chin } = faceOf(id, aspect)
  const w =
    short !== undefined
      ? short * (tall < 1 ? 1 / tall : 1)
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
