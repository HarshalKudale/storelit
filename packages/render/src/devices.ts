import { type DeviceId, isSideways, screenOf, shapeOf } from '@storelit/schema'

/**
 * Proportions of each device. All are drawn from scratch: no maker's files, names or logos.
 * Lengths are fractions of the shorter side of the front, except `chin` and `bar`: fractions of its width.
 * The shape of the screen is in `DEVICES`.
 */
export interface DeviceSpec {
  form: 'slab' | 'laptop' | 'monitor'
  depth: number
  /** Rounding of the outer edge, as a fraction of the depth. */
  round: number
  bezel: number
  /** Extra edge below the screen. */
  chin?: number
  /** A window's bar above the capture. */
  bar?: number
  /** Corner radius. The theme's when absent. */
  radius?: number
  body: string
  /** Colour of the edge round the screen. The body's when absent. */
  glass?: string
  /** 0 is plastic, 1 polished metal. */
  metal: number
  /** What sits over the top of the screen, where captures leave the status bar empty. */
  cut?: 'hole' | 'island' | 'notch'
  buttons?: 'right' | 'both'
  keys?: { color: string; well?: string; pad: number; numbers?: boolean; speakers?: boolean }
}
const BLACK = '#0a0a0b'

export const SPECS: Record<DeviceId, DeviceSpec> = {
  phone: { form: 'slab', depth: 0.105, round: 0.3, bezel: 0.032, body: '#141416', metal: 0.35 },
  'android-round': {
    form: 'slab',
    depth: 0.112,
    round: 0.36,
    bezel: 0.032,
    radius: 0.135,
    body: '#3b4046',
    glass: BLACK,
    metal: 0.55,
    cut: 'hole',
    buttons: 'right',
  },
  'android-square': {
    form: 'slab',
    depth: 0.108,
    round: 0.16,
    bezel: 0.024,
    radius: 0.05,
    body: '#77736c',
    glass: BLACK,
    metal: 0.7,
    cut: 'hole',
    buttons: 'right',
  },
  'iphone-pro': {
    form: 'slab',
    depth: 0.115,
    round: 0.17,
    bezel: 0.03,
    radius: 0.17,
    body: '#8e8880',
    glass: BLACK,
    metal: 0.75,
    cut: 'island',
    buttons: 'both',
  },
  iphone: {
    form: 'slab',
    depth: 0.11,
    round: 0.2,
    bezel: 0.038,
    radius: 0.165,
    body: '#a9c0cf',
    glass: BLACK,
    metal: 0.45,
    cut: 'island',
    buttons: 'both',
  },
  'iphone-notch': {
    form: 'slab',
    depth: 0.108,
    round: 0.17,
    bezel: 0.044,
    radius: 0.15,
    body: '#e6e2da',
    glass: BLACK,
    metal: 0.45,
    cut: 'notch',
    buttons: 'both',
  },
  'android-tablet': {
    form: 'slab',
    depth: 0.04,
    round: 0.3,
    bezel: 0.026,
    radius: 0.035,
    body: '#4a4f55',
    glass: BLACK,
    metal: 0.6,
  },
  ipad: {
    form: 'slab',
    depth: 0.036,
    round: 0.18,
    bezel: 0.036,
    radius: 0.075,
    body: '#c5c8cc',
    glass: BLACK,
    metal: 0.6,
  },
  'macbook-pro': {
    form: 'laptop',
    depth: 0.026,
    round: 0.24,
    bezel: 0.015,
    radius: 0.05,
    body: '#a6aab0',
    glass: BLACK,
    metal: 0.6,
    keys: { color: '#26272b', well: '#08090a', pad: 0.42, speakers: true },
  },
  'macbook-air': {
    form: 'laptop',
    depth: 0.018,
    round: 0.3,
    bezel: 0.02,
    radius: 0.05,
    body: '#ddd5c6',
    glass: BLACK,
    metal: 0.5,
    keys: { color: '#1c1d20', pad: 0.4 },
  },
  laptop: {
    form: 'laptop',
    depth: 0.028,
    round: 0.26,
    bezel: 0.018,
    chin: 0.028,
    radius: 0.03,
    body: '#c2c6ca',
    glass: '#121316',
    metal: 0.4,
    keys: { color: '#5a5f66', pad: 0.27, numbers: true },
  },
  'laptop-dark': {
    form: 'laptop',
    depth: 0.034,
    round: 0.2,
    bezel: 0.02,
    chin: 0.034,
    radius: 0.018,
    body: '#26282c',
    glass: BLACK,
    metal: 0.1,
    keys: { color: '#0e0f11', pad: 0.3 },
  },
  imac: {
    form: 'monitor',
    depth: 0.026,
    round: 0.2,
    bezel: 0.02,
    chin: 0.085,
    radius: 0.035,
    body: '#9db9cc',
    glass: '#f2f2f0',
    metal: 0.3,
  },
  monitor: {
    form: 'monitor',
    depth: 0.05,
    round: 0.24,
    bezel: 0.014,
    chin: 0.008,
    radius: 0.018,
    body: '#1b1c1f',
    metal: 0.1,
  },
  window: { form: 'slab', depth: 0.022, round: 0.24, bezel: 0, bar: 0.045, body: '#e9e8ee', metal: 0 },
}

/** Real widths, in tens of centimetres. For phones and tablets it is the shorter side, whichever way they are held. */
const REAL = { phone: 0.74, tablet: 1.7, laptop: 3.2, monitor: 5.4, window: 4 }

/** A device from the front, one unit wide, held the way a capture of this width / height needs. */
export function faceOf(id: DeviceId, aspect?: number) {
  const { bezel, chin = 0, bar = 0 } = SPECS[id]
  const screen = screenOf(id, aspect)
  const top = id === 'window' && screen >= 1 ? bar : 0
  // The edge is as wide as when the device is upright, where it is a fraction of the width.
  if (aspect !== undefined && isSideways(id, aspect)) {
    const long = (1 - bezel * 2) * screen + bezel * 2
    return { h: 1 / long, bezel: bezel / long, bar: 0, chin: 0 }
  }
  return { h: (1 - bezel * 2) / screen + bezel * 2 + top + chin, bezel, bar: top, chin }
}

/** The same at its real size. */
export function frontOf(id: DeviceId, aspect?: number) {
  const spec = SPECS[id]
  const shape = shapeOf(id)
  const { h: tall, bezel, bar, chin } = faceOf(id, aspect)
  const w =
    shape !== 'desktop'
      ? REAL[shape] * (tall < 1 ? 1 / tall : 1)
      : REAL[spec.form === 'slab' ? 'window' : spec.form] * Math.min(1, 0.8 / tall)
  const h = w * tall
  const radius = Math.min(w, h) * (spec.radius ?? (shape === 'phone' ? 0.115 : 0.022))
  return { w, h, bezel: bezel * w, bar: bar * w, chin: chin * w, radius, body: spec.body }
}
