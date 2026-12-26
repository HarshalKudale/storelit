/** The kind of capture a device is made for. The outer screen of a folding phone is its `cover`. */
export const SCREENS = ['phone', 'tablet', 'desktop', 'cover', 'inner'] as const
export type Shape = (typeof SCREENS)[number]
/**
 * Devices of about the same size, which share mockups and films: each is made for one of them and measured with all.
 * Those are the bar phones, the tablets, the laptops, and monitor and iMac. A foldable has everything twice, for a shut
 * one and for an open one, which is twice as wide: see `otherScreen` of a template and of a film.
 */
const KINDS = {
  phone: 'phone',
  tablet: 'tablet',
  cover: 'cover',
  inner: 'inner',
  laptop: 'desktop',
  monitor: 'desktop',
  window: 'desktop',
} as const satisfies Record<string, Shape>
export type Family = keyof typeof KINDS

type Pixels = readonly [number, number]
/** How a device looks in a picture, apart from its shape. */
export interface DeviceLook {
  /** The usual colour of the body. */
  body: string
  /** Colour of the edge round the screen. The body's when absent. */
  glass?: string
  /** 0 is plastic, 1 polished metal. */
  metal: number
  /** What sits over the top of the screen, where captures leave the status bar empty. */
  cut?: 'hole' | 'island' | 'notch'
  keys?: string
}
/** Measures of what has no 3D model, as fractions of the shorter side of the front, except `bar`: of its width. */
export interface DrawnShape {
  depth: number
  /** Rounding of the outer edge, as a fraction of the depth. */
  round: number
  bezel: number
  /** A window's bar above the capture. */
  bar?: number
  /** Corner radius. The theme's when absent. */
  radius?: number
}
/** Everything there is to know about a device. No rule elsewhere names one, so a new device is a record here. */
export interface DeviceRecord {
  /** What people and agents call it, in addresses, commands and folders. Both screens of a folding phone have one name. */
  is: string
  name: string
  of: 'android' | 'apple' | 'any'
  family: Family
  /** Where it stands on the list to choose from. A folding phone is there once, shut. */
  list?: readonly [List, number]
  /** No longer offered, only drawn where a project has it. */
  hidden?: true
  /** The one of its kind and platform for a capture that names no device. Of computers there is one for each shape. */
  usual?: true
  /** The real device's, in pixels, held upright. Its shape never follows the capture. Only a window has none. */
  screen?: Pixels
  /**
   * The narrowest and the widest capture that the screen takes, as width / height, held as `screen` is. Whatever device
   * such a capture is from, it can be shown there without looking wrong. A window takes any.
   */
  takes?: readonly [number, number]
  /**
   * How much of its upper edge lies beside the camera, where a Mac has its menu bar: a full-screen app, and so a
   * screenshot for the store, begins below it.
   */
  strip?: number
  /** Sizes of captures from other models that it stands for, held as `screen` is. */
  sizes?: readonly Pixels[]
  /**
   * Of one screen of a folding phone: sizes that stores ask for and emulators have. They tell which screen a capture
   * is from, but where someone puts it counts for more, as a tablet can have them too.
   */
  asked?: readonly Pixels[]
  /** Of a folding phone that is shut: the record with its inner screen on. */
  opens?: string
  /** The 3D model it is drawn from, in `packages/render/models`. Both screens of a folding phone are in one. */
  drawing?: string
  /** In place of a model. */
  drawn?: DrawnShape
  /** What a template means by this word where it asks for no device. */
  frame?: 'phone' | 'window'
  look: DeviceLook
}
const LISTS = ['Phones', 'Foldables', 'Tablets', 'Laptops', 'Displays and browser'] as const
type List = (typeof LISTS)[number]

/**
 * What screens take, see `takes`. The phones on sale differ by 3.6 %, and the range goes on to 9:16 for older ones. Two
 * foldables of one build differ by less than 8 %, those of different builds by a third.
 */
const PHONES = [0.42, 0.57] as const
const TABLETS = [0.6, 0.8] as const
const WIDE_COVERS = [0.6, 0.72] as const
const WIDE_INNERS = [1.25, 1.5] as const
const LAPTOPS = [1.45, 1.8] as const
const DISPLAYS = [1.45, 1.9] as const

const BLACK = '#0a0a0b'
/**
 * The solid things a screenshot can be shown on. Shared by templates, the user's changes and the drawing. The keys are
 * what projects and presets hold, so they never change. A folding phone is there twice, shut and open: it has two
 * screens, of which one is on.
 */
export const DEVICES = {
  'android-round': {
    is: 'google-pixel',
    name: 'Google Pixel Style',
    of: 'android',
    family: 'phone',
    list: ['Phones', 3],
    usual: true,
    screen: [1280, 2856],
    takes: PHONES,
    drawing: 'android-round',
    look: { body: '#454a52', glass: BLACK, metal: 0.8, cut: 'hole' },
  },
  'android-square': {
    is: 'samsung-ultra',
    name: 'Samsung Ultra Style',
    of: 'android',
    family: 'phone',
    list: ['Phones', 1],
    screen: [1440, 3120],
    takes: PHONES,
    drawing: 'android-square',
    look: { body: '#8b8d92', glass: BLACK, metal: 0.65, cut: 'hole' },
  },
  // The one between the two has the screen of the larger and the look of this.
  'samsung-base': {
    is: 'samsung-base',
    name: 'Samsung Base Style',
    of: 'android',
    family: 'phone',
    list: ['Phones', 2],
    screen: [1080, 2340],
    takes: PHONES,
    drawing: 'samsung-base',
    look: { body: '#b3c4d6', glass: BLACK, metal: 0.6, cut: 'hole' },
  },
  phone: {
    is: 'phone',
    name: 'Plain Phone',
    of: 'any',
    family: 'phone',
    hidden: true,
    screen: [1216, 2688],
    takes: PHONES,
    drawing: 'phone',
    frame: 'phone',
    look: { body: '#2b2c30', glass: BLACK, metal: 0.5 },
  },
  'iphone-pro': {
    is: 'iphone-pro',
    name: 'iPhone Pro Model',
    of: 'apple',
    family: 'phone',
    list: ['Phones', 5],
    usual: true,
    screen: [1320, 2868],
    takes: PHONES,
    sizes: [[1290, 2796]],
    drawing: 'iphone-pro',
    look: { body: '#55555a', glass: BLACK, metal: 0.7, cut: 'island' },
  },
  iphone: {
    is: 'iphone',
    name: 'iPhone Base Model',
    of: 'apple',
    family: 'phone',
    list: ['Phones', 4],
    screen: [1206, 2622],
    takes: PHONES,
    sizes: [[1179, 2556]],
    drawing: 'iphone',
    look: { body: '#a3b9d6', glass: BLACK, metal: 0.55, cut: 'island' },
  },
  'iphone-air': {
    is: 'iphone-air',
    name: 'iPhone Air Model',
    of: 'apple',
    family: 'phone',
    list: ['Phones', 6],
    screen: [1260, 2736],
    takes: PHONES,
    drawing: 'iphone-air',
    look: { body: '#dcd4c6', glass: BLACK, metal: 0.8, cut: 'island' },
  },
  'iphone-notch': {
    is: 'iphone-notch',
    name: 'iPhone Notch Model',
    of: 'apple',
    family: 'phone',
    list: ['Phones', 7],
    screen: [1170, 2532],
    takes: PHONES,
    // Of all iPhones with a notch, from the X to the 14 Plus.
    sizes: [
      [1284, 2778],
      [1242, 2688],
      [1125, 2436],
      [1080, 2340],
      [828, 1792],
    ],
    drawing: 'iphone-notch',
    look: { body: '#dedcd6', glass: BLACK, metal: 0.45, cut: 'notch' },
  },
  'android-tablet': {
    is: 'samsung-tab',
    name: 'Samsung Tab Style',
    of: 'android',
    family: 'tablet',
    list: ['Tablets', 2],
    usual: true,
    screen: [1752, 2800],
    takes: TABLETS,
    drawing: 'android-tablet',
    look: { body: '#6c7078', glass: BLACK, metal: 0.6 },
  },
  ipad: {
    is: 'ipad',
    name: 'Apple iPad Style',
    of: 'apple',
    family: 'tablet',
    list: ['Tablets', 1],
    usual: true,
    screen: [2064, 2752],
    takes: TABLETS,
    drawing: 'ipad',
    look: { body: '#b9bcc1', glass: BLACK, metal: 0.6 },
  },
  'iphone-duo': {
    is: 'apple-duo',
    name: 'Apple Duo Style',
    of: 'apple',
    family: 'cover',
    list: ['Foldables', 2],
    usual: true,
    screen: [1398, 2034],
    takes: WIDE_COVERS,
    opens: 'iphone-duo-open',
    drawing: 'iphone-duo',
    look: { body: '#3f4854', glass: BLACK, metal: 0.75, cut: 'hole' },
  },
  'iphone-duo-open': {
    is: 'apple-duo',
    name: 'Apple Duo Style, open',
    of: 'apple',
    family: 'inner',
    usual: true,
    screen: [2670, 1878],
    takes: WIDE_INNERS,
    asked: [[2853, 2007]],
    drawing: 'iphone-duo',
    look: { body: '#3f4854', glass: BLACK, metal: 0.75 },
  },
  'android-fold': {
    is: 'samsung-fold',
    name: 'Samsung Fold Style',
    of: 'android',
    family: 'cover',
    list: ['Foldables', 1],
    usual: true,
    screen: [1248, 1972],
    takes: WIDE_COVERS,
    asked: [[1260, 2016]],
    opens: 'android-fold-open',
    drawing: 'android-fold',
    look: { body: '#c3b8d0', glass: BLACK, metal: 0.55, cut: 'hole' },
  },
  'android-fold-open': {
    is: 'samsung-fold',
    name: 'Samsung Fold Style, open',
    of: 'android',
    family: 'inner',
    usual: true,
    screen: [2448, 1848],
    takes: WIDE_INNERS,
    asked: [
      [2688, 2016],
      [2106, 2106],
    ],
    drawing: 'android-fold',
    look: { body: '#c3b8d0', glass: BLACK, metal: 0.55, cut: 'hole' },
  },
  'macbook-pro': {
    is: 'macbook-pro',
    name: 'MacBook Pro Style',
    of: 'apple',
    family: 'laptop',
    list: ['Laptops', 1],
    screen: [3472, 2266],
    takes: LAPTOPS,
    strip: 96,
    drawing: 'macbook-pro',
    look: { body: '#c9cacd', glass: BLACK, metal: 0.6, keys: '#17181a', cut: 'island' },
  },
  'macbook-air': {
    is: 'macbook-air',
    name: 'MacBook Air Style',
    of: 'apple',
    family: 'laptop',
    list: ['Laptops', 2],
    screen: [2560, 1664],
    takes: LAPTOPS,
    strip: 64,
    drawing: 'macbook-air',
    look: { body: '#c5d3dc', glass: BLACK, metal: 0.55, keys: '#17181a', cut: 'notch' },
  },
  laptop: {
    is: 'dell-xps',
    name: 'Dell XPS Style',
    of: 'any',
    family: 'laptop',
    list: ['Laptops', 3],
    usual: true,
    screen: [2880, 1800],
    takes: LAPTOPS,
    drawing: 'laptop',
    look: { body: '#cdced1', glass: BLACK, metal: 0.55, keys: '#cdced1' },
  },
  'laptop-dark': {
    is: 'razer-blade',
    name: 'Razer Blade Style',
    of: 'any',
    family: 'laptop',
    list: ['Laptops', 4],
    screen: [2560, 1600],
    takes: LAPTOPS,
    drawing: 'laptop-dark',
    look: { body: '#2a2b2e', glass: BLACK, metal: 0.45, keys: '#0e0f11' },
  },
  imac: {
    is: 'imac',
    name: 'Apple iMac Style',
    of: 'apple',
    family: 'monitor',
    list: ['Displays and browser', 1],
    screen: [4480, 2520],
    takes: DISPLAYS,
    drawing: 'imac',
    look: { body: '#b4c8e2', glass: '#f2f2f0', metal: 0.3 },
  },
  monitor: {
    is: 'dell-monitor',
    name: 'Dell Monitor Style',
    of: 'any',
    family: 'monitor',
    list: ['Displays and browser', 2],
    usual: true,
    screen: [3840, 2160],
    takes: DISPLAYS,
    drawing: 'monitor',
    look: { body: '#dcdcda', glass: BLACK, metal: 0.05 },
  },
  window: {
    is: 'browser',
    name: 'Browser Window',
    of: 'any',
    family: 'window',
    list: ['Displays and browser', 3],
    usual: true,
    drawn: { depth: 0.022, round: 0.24, bezel: 0, bar: 0.045 },
    frame: 'window',
    look: { body: '#e9e8ee', metal: 0 },
  },
} as const satisfies Record<string, DeviceRecord>
type Records = typeof DEVICES
export type DeviceId = keyof Records
/** The 3D models that devices are drawn from. */
export type DrawingId = Extract<Records[DeviceId], { drawing: string }>['drawing']
export const DEVICE_IDS = Object.keys(DEVICES) as [DeviceId, ...DeviceId[]]
/** All that a record can hold, where it does not matter which one it is. */
export const recordOf = (id: DeviceId): DeviceRecord & { drawing?: DrawingId } => DEVICES[id]

export type FoldingId = { [K in DeviceId]: Records[K] extends { opens: DeviceId } ? K : never }[DeviceId]
/** Folding phones: shut, with the outer screen on, to open, with the inner one on. */
const FOLDING = new Map(
  DEVICE_IDS.flatMap((id) => (recordOf(id).opens ? [[id as FoldingId, recordOf(id).opens as DeviceId] as const] : [])),
)
const OPEN = new Map([...FOLDING].map(([shut, open]) => [open, shut]))
/** The same phone shut and open, or undefined for a device that does not fold. */
export function foldingOf(id: DeviceId): { shut: FoldingId; open: DeviceId; isOpen: boolean } | undefined {
  const shut = OPEN.get(id) ?? (FOLDING.has(id as FoldingId) ? (id as FoldingId) : undefined)
  return shut && { shut, open: FOLDING.get(shut)!, isOpen: shut !== id }
}
/** One device for both screens of a folding phone. */
export const shutOf = (id: DeviceId): DeviceId => foldingOf(id)?.shut ?? id
/** What people and agents call a device. Both screens of a folding phone have one name. */
export const publicId = (id: DeviceId): string => DEVICES[id].is
export const isHidden = (id: DeviceId) => !!recordOf(id).hidden
/** The devices to choose from, as they stand on a list. A folding phone is there once. */
export const DEVICE_GROUPS = LISTS.map((name) => ({
  name,
  ids: DEVICE_IDS.flatMap((id) => {
    const [on, at] = recordOf(id).list ?? []
    return on === name ? [{ id, at: at! }] : []
  })
    .sort((a, b) => a.at - b.at)
    .map(({ id }) => id),
}))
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

export const familyOf = (id: DeviceId): Family => DEVICES[id].family
export const shapeOf = (id: DeviceId): Shape => KINDS[familyOf(id)]
export const isFolding = (shape: Shape): shape is 'cover' | 'inner' => shape === 'cover' || shape === 'inner'
/** A browser window has no screen of its own, and takes the shape of its page. */
export const isWindow = (id: DeviceId) => familyOf(id) === 'window'
/** Things on a desk, which are looked at from above rather than laid on their back. */
export const stands = (id: DeviceId) => familyOf(id) === 'laptop' || familyOf(id) === 'monitor'
const FRAMES = new Map(DEVICE_IDS.flatMap((id) => (recordOf(id).frame ? [[recordOf(id).frame!, id] as const] : [])))
/** What a template means where it asks for a phone or a window and names no device. */
export const deviceOfFrame = (frame: 'phone' | 'window'): DeviceId => FRAMES.get(frame)!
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

/** Whether one of these is this size, either way up. */
const isAmong = (sizes: readonly (Pixels | undefined)[], width: number, height: number) =>
  sizes.some((s) => s && ((s[0] === width && s[1] === height) || (s[1] === width && s[0] === height)))
/** The devices whose captures have exactly this size, either way up. */
export const devicesOfSize = (width: number, height: number): DeviceId[] =>
  DEVICE_IDS.filter((id) => {
    const { screen, sizes = [], hidden } = recordOf(id)
    return !hidden && isAmong([screen, ...sizes], width, height)
  })
/**
 * The screen of a folding phone that a capture of this size came from. Their proportions are those of tablets, so only
 * the exact size tells them apart.
 */
export function foldingCapture(width: number, height: number): 'cover' | 'inner' | undefined {
  const id = DEVICE_IDS.find((id) => {
    const { screen, asked = [] } = recordOf(id)
    return isFolding(shapeOf(id)) && isAmong([screen, ...asked], width, height)
  })
  return id && (shapeOf(id) as Side)
}
/** Nearly square and this large: the inner screen of the other foldables. No tablet comes close to a square. */
export const isSquareInner = (width: number, height: number) =>
  Math.min(width, height) >= 1700 && Math.max(width, height) / Math.min(width, height) < 1.25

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
  const { screen } = recordOf(id)
  if (!screen) return aspect ?? WINDOW
  const [w, h] = screen
  return aspect !== undefined && isTurned(id, aspect) ? h / w : w / h
}
/** The part of a screen's height that lies beside the camera, from 0 to 1. */
export function stripOf(id: DeviceId): number {
  const { strip, screen } = recordOf(id)
  return strip && screen ? strip / screen[1] : 0
}
/** Whether a capture for one fills the other to the pixel once it is scaled, as with two laptops of 16:10. */
export function sameScreen(a: DeviceId, b: DeviceId): boolean {
  if (a === b) return true
  const [one, two] = [recordOf(a).screen, recordOf(b).screen]
  if (familyOf(a) !== familyOf(b) || !one || !two) return false
  return one[0] * two[1] === one[1] * two[0]
}

/** Whether a screen takes captures of this width / height, held the way they need. */
export function takesShape(id: DeviceId, aspect: number): boolean {
  const { takes } = recordOf(id)
  if (!takes) return true
  const held = isTurned(id, aspect) ? 1 / aspect : aspect
  return held >= takes[0] && held <= takes[1]
}
/** How much of a device's screen a capture leaves empty, from 0 to 1. */
export function emptyOn(id: DeviceId, aspect: number) {
  const part = aspect / screenOf(id, aspect)
  return 1 - Math.min(part, 1 / part)
}
