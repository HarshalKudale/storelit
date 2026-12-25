/**
 * The solid things a screenshot can be shown on. Shared by templates, the user's changes and the drawing.
 * `screen` is the real device's, in pixels, held upright. Its shape never follows the capture. Only a window has none.
 * `strip` is how much of its upper edge lies beside the camera, where a Mac has its menu bar: a full-screen app, and so
 * a screenshot for the store, begins below it. A folding phone is there twice, shut and open: it has two screens, of
 * which one is on. The keys are what projects and presets hold, so they never change. `is` is what people and agents
 * call it, in addresses, commands and folders. `hidden` ones are no longer offered, only drawn where a project has them.
 */
export const DEVICES = {
  'android-round': { is: 'google-pixel', name: 'Google Pixel Style', of: 'android', screen: [1280, 2856] },
  'android-square': { is: 'samsung-ultra', name: 'Samsung Ultra Style', of: 'android', screen: [1440, 3120] },
  phone: { is: 'phone', name: 'Plain Phone', of: 'any', screen: [1216, 2688], hidden: true },
  'iphone-pro': { is: 'iphone-pro', name: 'iPhone Pro Model', of: 'apple', screen: [1320, 2868] },
  iphone: { is: 'iphone', name: 'iPhone Base Model', of: 'apple', screen: [1206, 2622] },
  'iphone-notch': { is: 'iphone-notch', name: 'iPhone Notch Style', of: 'apple', screen: [1170, 2532], hidden: true },
  'android-tablet': { is: 'samsung-tab', name: 'Samsung Tab Style', of: 'android', screen: [1752, 2800] },
  ipad: { is: 'ipad', name: 'Apple iPad Style', of: 'apple', screen: [2064, 2752] },
  'iphone-duo': { is: 'apple-duo', name: 'Apple Duo Style', of: 'apple', screen: [1398, 2034] },
  'iphone-duo-open': { is: 'apple-duo', name: 'Apple Duo Style, open', of: 'apple', screen: [2670, 1878] },
  'android-fold': { is: 'samsung-fold', name: 'Samsung Fold Style', of: 'android', screen: [1248, 1972] },
  'android-fold-open': { is: 'samsung-fold', name: 'Samsung Fold Style, open', of: 'android', screen: [2448, 1848] },
  'macbook-pro': {
    is: 'macbook-pro',
    name: 'MacBook Pro Style',
    of: 'apple',
    screen: [3472, 2266],
    strip: 96,
    stands: true,
  },
  'macbook-air': {
    is: 'macbook-air',
    name: 'MacBook Air Style',
    of: 'apple',
    screen: [2560, 1664],
    strip: 64,
    stands: true,
  },
  laptop: { is: 'dell-xps', name: 'Dell XPS Style', of: 'any', screen: [2880, 1800], stands: true },
  'laptop-dark': { is: 'razer-blade', name: 'Razer Blade Style', of: 'any', screen: [2560, 1600], stands: true },
  imac: { is: 'imac', name: 'Apple iMac Style', of: 'apple', screen: [4480, 2520], stands: true },
  monitor: { is: 'dell-monitor', name: 'Dell Monitor Style', of: 'any', screen: [3840, 2160], stands: true },
  window: { is: 'browser', name: 'Browser Window', of: 'any' },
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
/** One device for both screens of a folding phone. */
export const shutOf = (id: DeviceId): DeviceId => foldingOf(id)?.shut ?? id
/** What people and agents call a device. Both screens of a folding phone have one name. */
export const publicId = (id: DeviceId): string => DEVICES[id].is
export const isHidden = (id: DeviceId) => 'hidden' in DEVICES[id]
/** The devices to choose from, as they stand on a list. A folding phone is there once. */
export const DEVICE_GROUPS = [
  { name: 'Phones', ids: ['android-square', 'android-round', 'iphone', 'iphone-pro'] },
  { name: 'Foldables', ids: ['android-fold', 'iphone-duo'] },
  { name: 'Tablets', ids: ['ipad', 'android-tablet'] },
  { name: 'Laptops', ids: ['macbook-pro', 'macbook-air', 'laptop', 'laptop-dark'] },
  { name: 'Displays and browser', ids: ['imac', 'monitor', 'window'] },
] as const satisfies readonly { name: string; ids: readonly DeviceId[] }[]
export const LISTED: readonly DeviceId[] = DEVICE_GROUPS.flatMap((g) => g.ids)
/** Every name a device can be asked for by: those of today, then those that projects hold. */
export const DEVICE_NAMES = [
  ...new Set([...LISTED.map(publicId), ...DEVICE_IDS.map(publicId), ...DEVICE_IDS]),
] as unknown as [string, ...string[]]
/**
 * The device that someone names, by its name of today or by the one that projects hold. Both screens of a folding phone
 * have one name of today, so whoever asks says whether it is `open`.
 */
export function deviceNamed(name: string, open = false): DeviceId | undefined {
  if (name in DEVICES) return name as DeviceId
  const shut = DEVICE_IDS.find((id) => publicId(id) === name && !foldingOf(id)?.isOpen)
  return shut && open ? (foldingOf(shut)?.open ?? shut) : shut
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

/** A folding phone's two screens. */
export type Side = 'cover' | 'inner'
export const SIDES: readonly Side[] = ['cover', 'inner']
/** Up to this angle a folding phone has its outer screen on, and past it the inner one, in degrees. */
export const OPENS = 90
export const sideAt = (fold: number): Side => (fold > OPENS ? 'inner' : 'cover')
/** A folding phone by one of its screens. Any other device is itself. */
export function deviceBy(id: DeviceId, side: Side): DeviceId {
  const folding = foldingOf(id)
  return folding ? (side === 'inner' ? folding.open : folding.shut) : id
}
/**
 * How far a folding phone is open in a mockup or a film, where one movement goes from shut to flat: as asked for, or as it
 * comes. Undefined for any other device. In a store's pictures it faces front, and `foldOf` says how far it goes.
 */
export function hingeOf(id: DeviceId, fold?: number): number | undefined {
  const folding = foldingOf(id)
  return folding && Math.min(180, Math.max(0, fold ?? (folding.isOpen ? 180 : 0)))
}

/** Between which angles a folding phone has this screen on in a store's pictures, in degrees. 0 is shut, 180 flat. */
const ANGLES = { cover: [0, 150], inner: [40, 180] } as const
export function anglesOf(id: DeviceId): readonly [number, number] | undefined {
  const shape = shapeOf(id)
  return isFolding(shape) ? ANGLES[shape] : undefined
}
/** How far a folding phone is open in a store's pictures: as asked for, as far as its screen stays on. Undefined for any other device. */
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
    // Those with a notch, which have no model of their own any more. Less than 0.5 % of the screen stays empty.
    [1170, 2532],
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
    return !isHidden(id) && (('screen' in device && is(device.screen)) || MODELS[id]?.some(is))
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
