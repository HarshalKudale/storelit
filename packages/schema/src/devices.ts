/** The solid things a screenshot can be shown on. Shared by templates, the user's changes and the drawing. */
export const DEVICES = {
  'android-round': { name: 'Android phone, round corners', of: 'android' },
  'android-square': { name: 'Android phone, square corners', of: 'android' },
  phone: { name: 'Phone, no camera', of: 'any' },
  'iphone-pro': { name: 'iPhone Pro style', of: 'apple' },
  iphone: { name: 'iPhone style', of: 'apple' },
  'iphone-notch': { name: 'iPhone style, notch', of: 'apple' },
  'android-tablet': { name: 'Android tablet', of: 'android' },
  ipad: { name: 'iPad style', of: 'apple' },
  'macbook-pro': { name: 'MacBook Pro style', of: 'apple', stands: true },
  'macbook-air': { name: 'MacBook Air style', of: 'apple', stands: true },
  laptop: { name: 'Laptop, silver', of: 'any', stands: true },
  'laptop-dark': { name: 'Laptop, black', of: 'any', stands: true },
  imac: { name: 'iMac style', of: 'apple', stands: true },
  monitor: { name: 'Monitor', of: 'any', stands: true },
  window: { name: 'Browser window', of: 'any' },
} as const
export type DeviceId = keyof typeof DEVICES
export const DEVICE_IDS = Object.keys(DEVICES) as [DeviceId, ...DeviceId[]]
/** The kind of capture a device is made for. */
export type Shape = 'phone' | 'tablet' | 'desktop'
export const shapeOf = (id: DeviceId): Shape =>
  id === 'ipad' || id === 'android-tablet' ? 'tablet' : id === 'window' || stands(id) ? 'desktop' : 'phone'
/** Usual width / height of a capture of each kind, for a device that has none yet. */
export const USUAL: Record<Shape, number> = { phone: 0.48, tablet: 0.75, desktop: 1.55 }
/** Devices that can take each other's place in a 3D scene: they stand the same way and are about as large. */
export const familyOf = (id: DeviceId) =>
  id === 'window' ? 'window' : id === 'monitor' || id === 'imac' ? 'monitor' : stands(id) ? 'laptop' : shapeOf(id)
/** Things on a desk, which are looked at from above rather than laid on their back. */
export const stands = (id: DeviceId) => 'stands' in DEVICES[id]
