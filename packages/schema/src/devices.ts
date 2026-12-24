/**
 * The solid things a screenshot can be shown on. Shared by templates, the user's changes and the drawing.
 * `screen` is the real device's, in pixels, held upright. Its shape never follows the capture. Only a window has none.
 * `strip` is how much of its upper edge lies beside the camera, where a Mac has its menu bar: a full-screen app, and so
 * a screenshot for the store, begins below it. A folding phone is there twice, shut and open: it has two screens, of
 * which one is on.
 */
export const DEVICES = {
  'android-round': { name: 'Android phone, round corners', of: 'android', screen: [1280, 2856] },
  'android-square': { name: 'Android phone, square corners', of: 'android', screen: [1440, 3120] },
  phone: { name: 'Phone, no camera', of: 'any', screen: [1216, 2688] },
  'iphone-pro': { name: 'iPhone Pro style', of: 'apple', screen: [1320, 2868] },
  iphone: { name: 'iPhone style', of: 'apple', screen: [1206, 2622] },
  'iphone-notch': { name: 'iPhone style, notch', of: 'apple', screen: [1170, 2532] },
  'android-tablet': { name: 'Android tablet', of: 'android', screen: [1752, 2800] },
  ipad: { name: 'iPad style', of: 'apple', screen: [2064, 2752] },
  'iphone-duo': { name: 'iPhone Duo style', of: 'apple', screen: [1398, 2034] },
  'iphone-duo-open': { name: 'iPhone Duo style, open', of: 'apple', screen: [2670, 1878] },
  'android-fold': { name: 'Android foldable', of: 'android', screen: [1248, 1972] },
  'android-fold-open': { name: 'Android foldable, open', of: 'android', screen: [2448, 1848] },
  'macbook-pro': { name: 'MacBook Pro style', of: 'apple', screen: [3472, 2266], strip: 96, stands: true },
  'macbook-air': { name: 'MacBook Air style', of: 'apple', screen: [2560, 1664], strip: 64, stands: true },
  laptop: { name: 'Laptop, silver', of: 'any', screen: [2880, 1800], stands: true },
  'laptop-dark': { name: 'Laptop, black', of: 'any', screen: [2560, 1600], stands: true },
  imac: { name: 'iMac style', of: 'apple', screen: [4480, 2520], stands: true },
  monitor: { name: 'Monitor', of: 'any', screen: [3840, 2160], stands: true },
  window: { name: 'Browser window', of: 'any' },
} as const
export type DeviceId = keyof typeof DEVICES
export const DEVICE_IDS = Object.keys(DEVICES) as [DeviceId, ...DeviceId[]]
/** Folding phones: shut, with the outer screen on, to open, with the inner one on. */
export const FOLDING = {
  'iphone-duo': 'iphone-duo-open',
  'android-fold': 'android-fold-open',
} as const satisfies Partial<Record<DeviceId, DeviceId>>
export type FoldingId = keyof typeof FOLDING
const OPEN = new Map<DeviceId, FoldingId>(Object.entries(FOLDING).map(([shut, open]) => [open, shut as FoldingId]))
/** The same phone shut and open, or undefined for a device that does not fold. */
export function foldingOf(id: DeviceId): { shut: FoldingId; open: DeviceId; isOpen: boolean } | undefined {
  const shut = OPEN.get(id) ?? (id in FOLDING ? (id as FoldingId) : undefined)
  return shut && { shut, open: FOLDING[shut], isOpen: shut !== id }
}

/** The kind of capture a device is made for. The outer screen of a folding phone is its `cover`. */
export const SCREENS = ['phone', 'tablet', 'desktop', 'cover', 'inner'] as const
export type Shape = (typeof SCREENS)[number]
export const shapeOf = (id: DeviceId): Shape => {
  const folding = foldingOf(id)
  if (folding) return folding.isOpen ? 'inner' : 'cover'
  return id === 'ipad' || id === 'android-tablet' ? 'tablet' : id === 'window' || stands(id) ? 'desktop' : 'phone'
}
export const isFolding = (shape: Shape): shape is 'cover' | 'inner' => shape === 'cover' || shape === 'inner'
/**
 * Devices of about the same size, which share mockups and films: each is made for one of them and measured with all.
 * Those are the bar phones, the tablets, the laptops, and monitor and iMac. A foldable has everything twice, for a shut
 * one and for an open one, which is twice as wide: see `otherScreen` of a template and of a film.
 */
export const familyOf = (id: DeviceId) =>
  id === 'window' ? 'window' : id === 'monitor' || id === 'imac' ? 'monitor' : stands(id) ? 'laptop' : shapeOf(id)
/** For people: which screen it is. */
export const SCREEN_NAMES: Record<Shape, string> = {
  phone: 'Phone',
  tablet: 'Tablet',
  desktop: 'Computer',
  cover: 'Foldable, outer screen',
  inner: 'Foldable, inner screen',
}

/** Between which angles a folding phone has this screen on, in degrees. 0 is shut, 180 flat. */
const ANGLES = { cover: [0, 150], inner: [40, 180] } as const
export function anglesOf(id: DeviceId): readonly [number, number] | undefined {
  const shape = shapeOf(id)
  return isFolding(shape) ? ANGLES[shape] : undefined
}
/** How far a folding phone is open: as asked for, as far as its screen stays on. Undefined for any other device. */
export function foldOf(id: DeviceId, fold?: number): number | undefined {
  const angles = anglesOf(id)
  if (!angles) return undefined
  const [least, most] = angles
  return fold === undefined ? (shapeOf(id) === 'inner' ? 180 : 0) : Math.min(most, Math.max(least, fold))
}

/**
 * Sizes of captures from folding phones, in pixels, either way up. Their proportions are those of tablets, so only the
 * exact size tells them apart. The stores' own sizes are among them, and those of Android's emulators.
 */
const CAPTURES: readonly (readonly ['cover' | 'inner', number, number])[] = [
  ['cover', 1398, 2034],
  ['inner', 1878, 2670],
  ['inner', 2007, 2853],
  ['cover', 1248, 1972],
  ['cover', 1260, 2016],
  ['inner', 1848, 2448],
  ['inner', 2016, 2688],
  ['inner', 2106, 2106],
]
/** Sizes of captures from other models that a device here stands for, in pixels, upright. */
const MODELS: Partial<Record<DeviceId, readonly (readonly [number, number])[]>> = {
  'iphone-pro': [[1290, 2796]],
  iphone: [
    [1179, 2556],
    [1260, 2736],
  ],
  'iphone-notch': [
    [1284, 2778],
    [1242, 2688],
    [1125, 2436],
    [1080, 2340],
    [828, 1792],
  ],
}
/** The devices whose captures have exactly this size, either way up. */
export function devicesOfSize(width: number, height: number): DeviceId[] {
  const is = ([w, h]: readonly [number, number]) => (w === width && h === height) || (h === width && w === height)
  return DEVICE_IDS.filter((id) => {
    const device = DEVICES[id]
    return ('screen' in device && is(device.screen)) || MODELS[id]?.some(is)
  })
}
/** The screen of a folding phone that a capture of this size came from. */
export function foldingCapture(width: number, height: number): 'cover' | 'inner' | undefined {
  const [short, long] = [Math.min(width, height), Math.max(width, height)]
  return CAPTURES.find(([, w, h]) => w === short && h === long)?.[0]
}
/** Nearly square and this large: the inner screen of the other foldables. No tablet comes close to a square. */
export const isSquareInner = (width: number, height: number) =>
  Math.min(width, height) >= 1700 && Math.max(width, height) / Math.min(width, height) < 1.25

/** Things on a desk, which are looked at from above rather than laid on their back. */
export const stands = (id: DeviceId) => 'stands' in DEVICES[id]

/** Wider than this and a phone or tablet is held sideways. A square capture leaves it as it is. */
const WIDE = 1.2
/** Whether a capture turns the device by a quarter. An open foldable is wide by itself, so an upright one turns it. */
export const isTurned = (id: DeviceId, aspect: number) => {
  const shape = shapeOf(id)
  return shape === 'inner' ? aspect < 1 / WIDE : shape !== 'desktop' && aspect > WIDE
}
/** Width / height of a window without a page in it. */
const WINDOW = 1.55
/** Width / height of a device's screen, held the way this capture needs. The capture only shapes a window. */
export function screenOf(id: DeviceId, aspect?: number): number {
  const device = DEVICES[id]
  if (!('screen' in device)) return aspect ?? WINDOW
  const [w, h] = device.screen
  return aspect !== undefined && isTurned(id, aspect) ? h / w : w / h
}
/** The part of a screen's height that lies beside the camera, from 0 to 1. */
export function stripOf(id: DeviceId): number {
  const device = DEVICES[id]
  return 'strip' in device ? device.strip / device.screen[1] : 0
}
/** Whether a capture for one fills the other to the pixel once it is scaled, as with two laptops of 16:10. */
export function sameScreen(a: DeviceId, b: DeviceId): boolean {
  if (a === b) return true
  const [one, two] = [DEVICES[a], DEVICES[b]]
  if (familyOf(a) !== familyOf(b) || !('screen' in one) || !('screen' in two)) return false
  return one.screen[0] * two.screen[1] === one.screen[1] * two.screen[0]
}

/** How much of a device's screen a capture leaves empty, from 0 to 1. */
export function emptyOn(id: DeviceId, aspect: number) {
  const part = aspect / screenOf(id, aspect)
  return 1 - Math.min(part, 1 / part)
}
