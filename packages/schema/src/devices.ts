/**
 * The solid things a screenshot can be shown on. Shared by templates, the user's changes and the drawing.
 * `screen` is the real device's, in pixels, held upright. Its shape never follows the capture. Only a window has none.
 * `strip` is how much of its upper edge lies beside the camera, where a Mac has its menu bar: a full-screen app, and so
 * a screenshot for the store, begins below it.
 */
export const DEVICES = {
  'android-round': { name: 'Android phone, round corners', of: 'android', screen: [1080, 2400] },
  'android-square': { name: 'Android phone, square corners', of: 'android', screen: [1440, 3120] },
  phone: { name: 'Phone, no camera', of: 'any', screen: [1440, 3200] },
  'iphone-pro': { name: 'iPhone Pro style', of: 'apple', screen: [1320, 2868] },
  iphone: { name: 'iPhone style', of: 'apple', screen: [1179, 2556] },
  'iphone-notch': { name: 'iPhone style, notch', of: 'apple', screen: [1170, 2532] },
  'android-tablet': { name: 'Android tablet', of: 'android', screen: [1600, 2560] },
  ipad: { name: 'iPad style', of: 'apple', screen: [2048, 2732] },
  'macbook-pro': { name: 'MacBook Pro style', of: 'apple', screen: [3472, 2266], strip: 96, stands: true },
  'macbook-air': { name: 'MacBook style, 13 inch', of: 'apple', screen: [2560, 1600], stands: true },
  laptop: { name: 'Laptop, silver', of: 'any', screen: [2560, 1600], stands: true },
  'laptop-dark': { name: 'Laptop, black', of: 'any', screen: [1920, 1080], stands: true },
  imac: { name: 'iMac style', of: 'apple', screen: [4480, 2520], stands: true },
  monitor: { name: 'Monitor', of: 'any', screen: [2560, 1440], stands: true },
  window: { name: 'Browser window', of: 'any' },
} as const
export type DeviceId = keyof typeof DEVICES
export const DEVICE_IDS = Object.keys(DEVICES) as [DeviceId, ...DeviceId[]]
/** The kind of capture a device is made for. */
export type Shape = 'phone' | 'tablet' | 'desktop'
export const shapeOf = (id: DeviceId): Shape =>
  id === 'ipad' || id === 'android-tablet' ? 'tablet' : id === 'window' || stands(id) ? 'desktop' : 'phone'
/** Devices that can take each other's place in a 3D scene: they stand the same way and are about as large. */
export const familyOf = (id: DeviceId) =>
  id === 'window' ? 'window' : id === 'monitor' || id === 'imac' ? 'monitor' : stands(id) ? 'laptop' : shapeOf(id)
/** Things on a desk, which are looked at from above rather than laid on their back. */
export const stands = (id: DeviceId) => 'stands' in DEVICES[id]

/** Wider than this and a phone or tablet is held sideways. A square capture leaves it upright. */
const WIDE = 1.2
export const isSideways = (id: DeviceId, aspect: number) => shapeOf(id) !== 'desktop' && aspect > WIDE
/** Width / height of a window without a page in it. */
const WINDOW = 1.55
/** Width / height of a device's screen, held the way this capture needs. The capture only shapes a window. */
export function screenOf(id: DeviceId, aspect?: number): number {
  const device = DEVICES[id]
  if (!('screen' in device)) return aspect ?? WINDOW
  const [w, h] = device.screen
  return aspect !== undefined && isSideways(id, aspect) ? h / w : w / h
}
/** The part of a screen's height that lies beside the camera, from 0 to 1. */
export function stripOf(id: DeviceId): number {
  const device = DEVICES[id]
  return 'strip' in device ? device.strip / device.screen[1] : 0
}
/** How much of a device's screen a capture leaves empty, from 0 to 1. */
export function emptyOn(id: DeviceId, aspect: number) {
  const part = aspect / screenOf(id, aspect)
  return 1 - Math.min(part, 1 / part)
}
