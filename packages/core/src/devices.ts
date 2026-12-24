/** Which device a screenshot is shown on: what suits the kit, the capture and the product. The user's choice comes first. */
import type { Artifact, Issue, Kit } from '@storelit/kits'
import {
  type Asset,
  DEVICE_IDS,
  DEVICES,
  type DeviceId,
  devicesOfSize,
  emptyOn,
  familyOf,
  isFolding,
  type LayerEdit,
  type Product,
  type Shape,
  sameScreen,
  screenOf,
  shapeOf,
  stands,
} from '@storelit/schema'
import type { Layer } from '@storelit/templates'
import { ofPlatform, shapeOfAsset } from './index'

export type ScreenLayer = Extract<Layer, { type: 'screen' }>
/** The device a screenshot layer stands for, also while it is drawn flat. */
export const deviceIn = (layer: ScreenLayer): DeviceId => layer.device ?? (layer.frame === 'phone' ? 'phone' : 'window')

/** Devices a kit's pictures may show, best first. With a kind of screen, only those that can take the place of one such. */
export function devicesFor(kit: Pick<Kit, 'devices'>, shape?: Shape): DeviceId[] {
  const all = (kit.devices as DeviceId[] | undefined) ?? DEVICE_IDS
  return shape ? all.filter((id) => shapeOf(id) === shape) : all
}
/** For people: what is missing for a kind of screen. */
export const neededFor = (shape: Shape, what = 'screenshot') =>
  isFolding(shape)
    ? `needs a ${what} from a foldable’s ${shape === 'cover' ? 'outer' : 'inner'} screen`
    : `needs a ${shape} ${what}`

const isApple = (id: DeviceId) => DEVICES[id].of === 'apple'
/** The phone or tablet of the platform a capture came from: an iPhone's never lands on an Android phone by itself. */
export function handheldFor(
  product: Pick<Product, 'types'>,
  asset: Asset | undefined,
  shape: Exclude<Shape, 'desktop'>,
): DeviceId {
  if (asset?.device && shapeOf(asset.device) === shape) return asset.device
  const ios = asset?.platform
    ? asset.platform === 'ios'
    : product.types.includes('ios') && !product.types.includes('android')
  if (shape === 'phone') return ios ? 'iphone-pro' : 'android-round'
  if (shape === 'cover') return ios ? 'iphone-duo' : 'android-fold'
  if (shape === 'inner') return ios ? 'iphone-duo-open' : 'android-fold-open'
  return ios ? 'ipad' : 'android-tablet'
}
/**
 * The device as it comes, before any choice: the one that the capture is for, where it can be there. Without a capture, or
 * with one that names no device, Android ones make way for Apple-style ones where it is from iOS.
 */
export function asItComes(
  product: Pick<Product, 'types'>,
  asset: Asset | undefined,
  device: DeviceId,
  choices: readonly DeviceId[] = alikeIn3d(device),
): DeviceId {
  const shape = shapeOf(device)
  if (asset?.device) {
    if (suits(product, asset, device)) return device
    if (choices.includes(asset.device)) return asset.device
  }
  if (shape === 'desktop' || DEVICES[device].of !== 'android') return device
  const own = handheldFor(product, asset, shape)
  return isApple(own) ? own : device
}

/** A layer on a device that belongs in its kit. */
export function belonging(
  kit: Kit,
  product: Product,
  layer: ScreenLayer,
  asset: Asset | undefined,
  edit?: LayerEdit,
): ScreenLayer {
  if (layer.frame === 'plain' || (!layer.device && !layer.pose)) return layer
  const now = deviceIn(layer)
  if (!kit.devices) {
    const device = edit?.device ? now : asItComes(product, asset, now)
    return device === now ? layer : { ...layer, device }
  }
  const all = devicesFor(kit)
  if (all.includes(now)) return layer
  const kin = all.filter((id) => familyOf(id) === familyOf(now))
  const alike = (id: DeviceId) => shapeOf(id) === shapeOf(now)
  const device = kin.find(alike) ?? kin[0] ?? all.find(alike) ?? all[0]!
  // Things on a desk are seen from above, which would lay anything else on its back, and the other way round.
  const pose =
    layer.pose && stands(device) !== stands(now)
      ? { yaw: layer.pose.yaw, spin: 0, pitch: stands(device) ? -14 : 0 }
      : layer.pose
  return { ...layer, device, ...(pose ? { pose } : {}) }
}

/** A device of a mockup or film: what it was made with, what else can be there, and what someone chose. */
export interface Standing3d {
  own: DeviceId
  choices: readonly DeviceId[]
  chosen?: DeviceId | undefined
  /** What stands there now. */
  shown?: DeviceId | undefined
}
/**
 * Whether a capture is for a device. A browser window has no size of its own, so it shows any page. Captures without a
 * device are from before they had one, and go by their kind.
 */
export const suits = (product: Pick<Product, 'types'>, asset: Asset, device: DeviceId) =>
  asset.device
    ? device === 'window'
      ? shapeOf(asset.device) === 'desktop'
      : sameScreen(asset.device, device)
    : shapeOfAsset(product, asset) === shapeOf(device)
/** Whether someone can put a capture there. Without a chosen device, the one it is for comes along. */
export const mayBeOn = (product: Pick<Product, 'types'>, asset: Asset, { own, choices, chosen }: Standing3d) =>
  !asset.device || (chosen ? suits(product, asset, chosen) : [own, ...choices].some((id) => suits(product, asset, id)))
/** The captures that fill a place by themselves: those of its device, or else of the first capture that has one there. */
export function capturesOn(product: Product, all: readonly Asset[], place: Standing3d): Asset[] {
  const { own, choices, chosen } = place
  const first = chosen ? undefined : all.find((a) => (a.device ? mayBeOn(product, a, place) : suits(product, a, own)))
  if (!chosen && !first) return []
  const device = chosen ?? (first!.device ? asItComes(product, first, own, choices) : own)
  // Those of another device with the same proportions only help out where it has none.
  const its = all.filter((a) => a.device === device)
  return ofPlatform(its.length ? its : all.filter((a) => suits(product, a, device)), device)
}
/** The captures of one device, for a page about it. */
export const capturesOf = (product: Product, device: DeviceId) =>
  capturesOn(
    product,
    product.assets.filter((a) => a.kind !== 'logo'),
    { own: device, choices: [device], chosen: device },
  )
/** For people: what to bring for a device that has no capture. */
export function neededOn(device: DeviceId, what = 'screenshot') {
  const it = DEVICES[device]
  return 'screen' in it
    ? `needs a ${what} for “${it.name}”, ${it.screen[0]} × ${it.screen[1]}`
    : `needs a computer ${what}`
}

/** Widths to heights of what most computers show, and what stands for them when nothing else is known. */
const DESKS: readonly (readonly [number, DeviceId])[] = [
  [16 / 10, 'laptop'],
  [16 / 9, 'monitor'],
]
/** The device whose captures have exactly this size, if the product can have one from it. */
export function deviceBySize(product: Pick<Product, 'types'>, asset: Asset): DeviceId | undefined {
  const shape = shapeOfAsset(product, asset)
  const ios = isApple(handheldFor(product, { ...asset, device: undefined }, 'phone'))
  return devicesOfSize(asset.width, asset.height).find(
    (id) =>
      shapeOf(id) === shape &&
      (shape === 'desktop' || DEVICES[id].of === 'any' || (DEVICES[id].of === 'apple') === ios),
  )
}
/** So much of a phone's or tablet's screen may stay empty. An old phone's 16:9 leaves less, a square leaves more than half. */
const EMPTY = 0.2
/** Whether a file of this kind can be from a device: not from an Android phone when it was dropped with the iOS ones. */
export const canCome = ({ platform, width, height }: Asset, shape: Shape, device: DeviceId) =>
  // Someone who puts an upright capture of a website on a phone says that it is a phone's.
  (shapeOf(device) === shape || (shapeOf(device) !== 'desktop' && emptyOn(device, width / height) <= EMPTY)) &&
  (!platform || DEVICES[device].of === 'any' || (DEVICES[device].of === 'apple') === (platform === 'ios'))
/**
 * A new file with the device it is for. Its size says so where it is that of a screen. Otherwise it goes with captures of
 * the same size, to the device it was brought `to`, or to the usual one of its kind. Anyone can change it.
 */
export function withItsDevice(product: Product, asset: Asset, to?: DeviceId): Asset {
  if (asset.kind === 'logo' || asset.device) return asset
  const shape = shapeOfAsset(product, asset)
  const alike = product.assets.find(
    (a) =>
      a.kind !== 'logo' &&
      a.width === asset.width &&
      a.height === asset.height &&
      a.platform === asset.platform &&
      shapeOfAsset(product, a) === shape,
  )
  // Beside files from before devices had captures of their own, it goes wherever they do.
  if (alike && !alike.device && !to) return asset
  const usual =
    shape === 'desktop'
      ? (DESKS.find(([ratio]) => Math.abs(asset.width / asset.height / ratio - 1) < 0.01)?.[1] ?? 'window')
      : handheldFor(product, asset, shape)
  const device =
    deviceBySize(product, asset) ?? (to && canCome(asset, shape, to) ? to : undefined) ?? alike?.device ?? usual
  return { ...asset, device }
}

/** Captures that no phone or tablet of this kind could have made. The device keeps its shape, so much of it stays empty. */
export function misfits(shown: Iterable<{ asset: Asset; device: DeviceId }>): Issue[] {
  const said = new Map<string, Issue>()
  for (const { asset, device } of shown) {
    const aspect = asset.width / asset.height
    const left = emptyOn(device, aspect)
    // A desk's screen shows windows of any shape.
    if (shapeOf(device) === 'desktop' || left <= EMPTY || said.has(asset.id)) continue
    const { name, screen } = DEVICES[device] as { name: string; screen: readonly [number, number] }
    const [w, h] = screenOf(device, aspect) > 1 ? [screen[1], screen[0]] : screen
    said.set(asset.id, {
      level: 'warning',
      rule: 'screen-shape',
      message: `“${asset.name}” is ${asset.width} × ${asset.height}, but the screen of “${name}” is ${w} × ${h}, so ${Math.round(left * 100)}% of it stays empty. Use a screenshot taken on ${isFolding(shapeOf(device)) ? 'that screen' : `such a ${shapeOf(device)}`}.`,
    })
  }
  return [...said.values()]
}

/** What to know before publishing pictures or films that show an Apple device. */
export function appleNote(devices: readonly DeviceId[], what: string): Issue[] {
  if (!devices.some(isApple)) return []
  return [
    {
      level: 'warning',
      rule: 'apple-style',
      message: `Shows a 3D model of an Apple device that is not Apple’s own. Apple’s marketing guidelines ask for Apple’s device pictures and object to drawn or 3D ones, so check them before publishing ${what}.`,
    },
  ]
}
/** Devices that a picture really shows, solid or drawn flat. */
export const shownOn = (layers: readonly Layer[], hidden: readonly string[] = [], bare = false): DeviceId[] =>
  bare
    ? []
    : layers.flatMap((l) =>
        l.type === 'screen' && l.frame !== 'plain' && !hidden.includes(l.id) ? [l.pose ? deviceIn(l) : l.frame] : [],
      )
export const mayShowDevice = (artifact: Pick<Artifact, 'forbid'>) => !artifact.forbid.includes('device')
/**
 * Whether a device can be in a place made for another at all. Projects from before devices had categories have tablets
 * where a phone was, and keep them. A folding phone never was anywhere but in its own place.
 */
export const standsIn = (own: DeviceId, device: DeviceId) =>
  shapeOf(own) === shapeOf(device) || !(isFolding(shapeOf(own)) || isFolding(shapeOf(device)))
/** Devices of about the same size, which can take the place of one in any mockup or film. */
export const alikeIn3d = (device: DeviceId) => DEVICE_IDS.filter((id) => familyOf(id) === familyOf(device))
/** How much larger another device must be drawn in the same box to look as big as the one it replaces. */
export function swapScale(box: { w: number; h?: number }, from: DeviceId, to: DeviceId) {
  const size = (id: DeviceId) => {
    const aspect = screenOf(id)
    if (box.h === undefined) return Math.sqrt(aspect)
    const ratio = aspect / (box.w / box.h)
    return Math.sqrt(Math.max(ratio, 1 / ratio))
  }
  return size(to) / size(from)
}
