/** Which device a screenshot is shown on: what suits the kit, the capture and the product. The user's choice comes first. */
import type { Artifact, Issue, Kit } from '@storelit/kits'
import {
  type Asset,
  DEVICE_IDS,
  DEVICES,
  type DeviceId,
  deviceOfFrame,
  devicesOfSize,
  emptyOn,
  familyOf,
  isFolding,
  isHidden,
  isWindow,
  type LayerEdit,
  type Product,
  recordOf,
  type Shape,
  sameScreen,
  screenOf,
  shapeOf,
  shutOf,
  stands,
  takesShape,
} from '@storelit/schema'
import type { Layer } from '@storelit/templates'
import { ofPlatform, shapeOfAsset } from './index'

export type ScreenLayer = Extract<Layer, { type: 'screen' }>
/** The device a screenshot layer stands for, also while it is drawn flat. */
export const deviceIn = (layer: ScreenLayer): DeviceId =>
  layer.device ?? deviceOfFrame(layer.frame === 'phone' ? 'phone' : 'window')

/** Devices a kit's pictures may show, best first. With a kind of screen, only those that can take the place of one such. */
export function devicesFor(kit: Pick<Kit, 'devices'>, shape?: Shape): DeviceId[] {
  const all = (kit.devices as DeviceId[] | undefined) ?? DEVICE_IDS
  return shape ? all.filter((id) => shapeOf(id) === shape) : all
}
const isApple = (id: DeviceId) => DEVICES[id].of === 'apple'
/** Those that stand for their kind where nothing says which one it is. */
const USUAL = DEVICE_IDS.filter((id) => recordOf(id).usual)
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
  return USUAL.find((id) => shapeOf(id) === shape && isApple(id) === ios)!
}
/** The computer for a capture of this shape, or a window where it is that of no screen. */
const deskFor = (aspect: number) =>
  USUAL.find((id) => stands(id) && Math.abs(aspect / screenOf(id) - 1) < 0.01) ?? USUAL.find(isWindow)!
/**
 * The device as it comes, before any choice: the one that the capture is for, where it can be there, or else one whose
 * screen takes it. Without a capture, or with one that names no device, Android ones make way for Apple-style ones where
 * it is from iOS.
 */
export function asItComes(
  product: Pick<Product, 'types'>,
  asset: Asset | undefined,
  device: DeviceId,
  choices: readonly DeviceId[] = alikeIn3d(device),
): DeviceId {
  const shape = shapeOf(device)
  if (asset?.device) {
    if (isFrom(product, asset, device)) return device
    if (choices.includes(asset.device)) return asset.device
    const taking = fitsOn(asset, device) ? [] : choices.filter((id) => !isHidden(id) && fitsOn(asset, id))
    if (taking.length) return taking.find((id) => !isOtherSystem(asset, id)) ?? taking[0]!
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
 * Whether a capture is from a device, or as good as that: from one with exactly the same proportions. A browser window has
 * no size of its own, so any page is from it. Captures without a device are from before they had one, and go by their kind.
 */
export const isFrom = (product: Pick<Product, 'types'>, asset: Asset, device: DeviceId) =>
  asset.device
    ? isWindow(device)
      ? shapeOf(asset.device) === 'desktop'
      : sameScreen(asset.device, device)
    : shapeOfAsset(product, asset) === shapeOf(device)
/** Whether a capture can be shown on a device without looking wrong: its own, or one whose shape the screen takes. */
export const fitsOn = (asset: Asset, device: DeviceId) =>
  asset.device === device || takesShape(device, asset.width / asset.height)
/** Whether any of these is there only because its device has none of its own, or because someone put it there. */
export const areLent = (product: Pick<Product, 'types'>, shown: Iterable<{ asset: Asset; device: DeviceId }>) =>
  [...shown].some(({ asset, device }) => !!asset.device && !isFrom(product, asset, device))
/** Whether someone can put a capture there. */
export const mayBeOn = (asset: Asset, { own, choices, chosen }: Standing3d) =>
  !asset.device || (chosen ? [chosen] : [own, ...choices]).some((id) => fitsOn(asset, id))

/** The maker of the system that a capture shows, where it is known: that of its platform, or else of its device. */
const systemOf = ({ platform, device }: Pick<Asset, 'platform' | 'device'>) =>
  platform ? (platform === 'ios' ? 'apple' : 'android') : device && DEVICES[device].of
/** Whether a phone's or tablet's capture shows the system of another maker than the device has. */
function isOtherSystem(asset: Asset, device: DeviceId) {
  const [its, wanted] = [systemOf(asset), DEVICES[device].of]
  return shapeOf(device) !== 'desktop' && !!its && its !== 'any' && wanted !== 'any' && its !== wanted
}
/**
 * What a device shows by itself that has no capture of its own: those of the device of its kind whose screen is the most
 * like it, first of the same system. They are of one device, as those of two show the same pages twice.
 */
function lentTo(device: DeviceId, all: readonly Asset[]): Asset[] {
  const fits = all.filter((a) => a.device && shapeOf(a.device) === shapeOf(device) && fitsOn(a, device))
  const near = fits.filter((a) => !isOtherSystem(a, device))
  const from = near.length ? near : fits
  const off = (a: Asset) => emptyOn(device, a.width / a.height)
  const closest = from.reduce<Asset | undefined>((best, a) => (best && off(best) <= off(a) ? best : a), undefined)
  return from.filter((a) => a.device === closest?.device)
}
/** The captures of one device: its own, or those of another one with the same proportions. */
function ownOn(product: Product, device: DeviceId, all: readonly Asset[]): Asset[] {
  const its = all.filter((a) => a.device === device)
  return ofPlatform(its.length ? its : all.filter((a) => isFrom(product, a, device)), device)
}
/**
 * The captures that fill a place by themselves: those of its device, or else of the first capture that has one there.
 * Where there are none, those of another device help out.
 */
export function capturesOn(product: Product, all: readonly Asset[], place: Standing3d): Asset[] {
  const { own, choices, chosen } = place
  const comes = (a: Asset) => (a.device ? [own, ...choices] : [own]).some((id) => isFrom(product, a, id))
  const first = chosen ? undefined : all.find(comes)
  const device = chosen ?? (first?.device ? asItComes(product, first, own, choices) : own)
  const its = ownOn(product, device, all)
  return its.length ? its : lentTo(device, all)
}
/** The captures that people can choose from in a place, its device's own first and those of another kind of device last. */
export function capturesToPick(product: Product, all: readonly Asset[], place: Standing3d): Asset[] {
  const device = place.chosen ?? place.shown ?? place.own
  const far = (a: Asset) =>
    isFrom(product, a, device)
      ? 0
      : !a.device || shapeOf(a.device) !== shapeOf(device)
        ? 3
        : isOtherSystem(a, device)
          ? 2
          : 1
  return all.filter((a) => mayBeOn(a, place)).sort((a, b) => far(a) - far(b))
}
const capturesIn = (product: Product) => product.assets.filter((a) => a.kind !== 'logo')
/** The captures of one device, for a page about it. */
export const capturesOf = (product: Product, device: DeviceId) => ownOn(product, device, capturesIn(product))
/** The captures of another device that one without any shows by itself. */
export const capturesLent = (product: Product, device: DeviceId) =>
  capturesOf(product, device).length ? [] : lentTo(device, capturesIn(product))

/** What a device by itself shows. */
export const capturesShown = (product: Product, device: DeviceId) => [
  ...capturesOf(product, device),
  ...capturesLent(product, device),
]

/** For people: a kind of screen, as in "needs a phone screenshot". */
const KINDS: Record<Shape, (what: string) => string> = {
  phone: (what) => `a phone ${what}`,
  tablet: (what) => `a tablet ${what}`,
  desktop: (what) => `a computer ${what}`,
  cover: (what) => `a ${what} from a foldable’s outer screen`,
  inner: (what) => `a ${what} from a foldable’s inner screen`,
}
const sizeOf = (screen: readonly [number, number]) => `${screen[0]} × ${screen[1]}`
/** For people: what to bring for a device that has no capture. Any of its kind will do, and one of its size is best. */
export function neededOn(device: DeviceId, what = 'screenshot') {
  const { screen } = recordOf(device)
  return `needs ${KINDS[shapeOf(device)](what)}${screen ? `, ideally ${sizeOf(screen)}` : ''}`
}
/** For people: why a capture cannot be on a device, after the name of the file. */
export function unfitOn({ width, height }: Asset, device: DeviceId) {
  const { name, screen } = recordOf(device)
  return `is ${width} × ${height}, which is not the shape of the screen of “${name}”${screen ? ` (${sizeOf(screen)})` : ''}`
}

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
/** Whether a file of this kind can be from a device: not from an Android phone when it was dropped with the iOS ones. */
export const canCome = ({ platform, width, height }: Asset, shape: Shape, device: DeviceId) =>
  // Someone who puts an upright capture of a website on a phone says that it is a phone's.
  (shapeOf(device) === shape || (shapeOf(device) !== 'desktop' && takesShape(device, width / height))) &&
  (!platform || DEVICES[device].of === 'any' || (DEVICES[device].of === 'apple') === (platform === 'ios'))
/**
 * A new file with the device it is for. Its size says so where it is that of a screen. Otherwise it goes with captures of
 * the same size, to the device it was brought `to`, or to the usual one of its kind. Anyone can change it.
 */
export function withItsDevice(product: Product, asset: Asset, to?: DeviceId): Asset {
  if (asset.kind === 'logo' || asset.device) return asset
  const shape = shapeOfAsset(product, asset)
  const alike = product.assets.filter(
    (a) =>
      a.kind !== 'logo' &&
      a.width === asset.width &&
      a.height === asset.height &&
      a.platform === asset.platform &&
      shapeOfAsset(product, a) === shape,
  )
  // Beside files from before devices had captures of their own, it goes wherever they do.
  if (alike[0] && !alike[0].device && !to) return asset
  const usual = shape === 'desktop' ? deskFor(asset.width / asset.height) : handheldFor(product, asset, shape)
  const its = deviceBySize(product, asset)
  // All of its size are for another device: someone chose that, or they came before there was one of this size. One more
  // that began a set of its own would leave both short.
  const elsewhere = to !== its && alike.every((a) => a.device !== its) ? alike[0]?.device : undefined
  const device =
    (its && (elsewhere ?? its)) ?? (to && canCome(asset, shape, to) ? to : undefined) ?? alike[0]?.device ?? usual
  return { ...asset, device }
}

/** So much of a phone's or tablet's screen may stay empty. An old phone's 16:9 leaves less, a square leaves more than half. */
const EMPTY = 0.2
/** Captures that no phone or tablet of this kind could have made. The device keeps its shape, so much of it stays empty. */
export function misfits(shown: Iterable<{ asset: Asset; device: DeviceId }>): Issue[] {
  const said = new Map<string, Issue>()
  for (const { asset, device } of shown) {
    const aspect = asset.width / asset.height
    const left = emptyOn(device, aspect)
    // A desk's screen shows windows of any shape. Whoever lets one fill the screen has seen how much goes.
    if (asset.fit === 'fill' || shapeOf(device) === 'desktop' || left <= EMPTY || said.has(asset.id)) continue
    const { name, screen } = recordOf(device)
    const [w, h] = screenOf(device, aspect) > 1 ? [screen![1], screen![0]] : screen!
    said.set(asset.id, {
      level: 'warning',
      rule: 'screen-shape',
      message: `“${asset.name}” is ${asset.width} × ${asset.height}, but the screen of “${name}” is ${w} × ${h}, so ${Math.round(left * 100)}% of it stays empty. Use a screenshot taken on ${isFolding(shapeOf(device)) ? 'that screen' : `such a ${shapeOf(device)}`}.`,
    })
  }
  return [...said.values()]
}

/** Captures of one system on a phone or tablet of another, in mockups and films. In a store's pictures none ever is. */
export function otherSystems(shown: Iterable<{ asset: Asset; device: DeviceId }>): Issue[] {
  const said = new Map<string, Issue>()
  for (const { asset, device } of shown) {
    if (!isOtherSystem(asset, device)) continue
    const [its, wanted] = systemOf(asset) === 'apple' ? ['an iOS', 'Android'] : ['an Android', 'Apple']
    said.set(`${asset.id} ${shutOf(device)}`, {
      level: 'warning',
      rule: 'other-system',
      message: `“${asset.name}” is ${its} screenshot on “${DEVICES[shutOf(device)].name}”, an ${wanted} device. People may notice by its status bar.`,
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
        l.type === 'screen' && l.frame !== 'plain' && !hidden.includes(l.id)
          ? [l.pose ? deviceIn(l) : deviceOfFrame(l.frame)]
          : [],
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
