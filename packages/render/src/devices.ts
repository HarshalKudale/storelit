import { type DeviceId, familyOf, isTurned, recordOf, screenOf, shapeOf } from '@storelit/schema'
import { shapeOfModel } from './models'

/** Real widths, in tens of centimetres. For phones and tablets it is the shorter side, whichever way they are held. */
const REAL = { phone: 0.74, tablet: 1.7, laptop: 3.2, monitor: 5.4, window: 4 }
/** A folding phone, which is seen in two sizes, has its own. */
const realOf = (id: DeviceId) => {
  const family = familyOf(id)
  if (family !== 'cover' && family !== 'inner') return REAL[family]
  const { size } = shapeOfModel(id)!
  return Math.min(size[0], size[1]) / 100
}

/**
 * A device from the front, one unit wide, held the way a capture of this width / height needs. `bezel` is the edge
 * beside the screen, `bar` and `chin` are what there is more of it above and below.
 */
export function faceOf(id: DeviceId, aspect?: number) {
  const turned = aspect !== undefined && isTurned(id, aspect)
  const model = shapeOfModel(id)
  if (model) {
    const [w, h] = model.size
    const [side, above, below] = model.edge
    // Held on its side, what is above and below the screen is left and right of it, and as good as the same.
    if (turned) return { h: w / h, bezel: side / h, bar: 0, chin: 0 }
    return { h: h / w, bezel: side / w, bar: (above - side) / w, chin: (below - side) / w }
  }
  const { bezel, bar = 0 } = recordOf(id).drawn!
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
  const real = realOf(id)
  const { h: tall, bezel, bar, chin } = faceOf(id, aspect)
  const w = shapeOf(id) === 'desktop' ? real * Math.min(1, 0.8 / tall) : real * (tall < 1 ? 1 / tall : 1)
  const h = w * tall
  return {
    w,
    h,
    bezel: bezel * w,
    bar: bar * w,
    chin: chin * w,
    radius: cornerOf(id, w, h) ?? Math.min(w, h) * 0.022,
    body: recordOf(id).look.body,
  }
}
/** Radius of a device's corners on a front of this size, or undefined where the theme says. */
export function cornerOf(id: DeviceId, w: number, h: number) {
  const short = Math.min(w, h)
  const model = shapeOfModel(id)
  if (!model) {
    const { radius } = recordOf(id).drawn!
    return radius === undefined ? undefined : radius * short
  }
  const { size, corner = 0 } = model
  return (corner / Math.min(size[0], size[1])) * short
}
