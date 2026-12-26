/** What can be done with the files of a project, the same for the editor and the command line. */
import { kitById, MOCKUPS } from '@storelit/kits'
import {
  type Asset,
  type AssetPlatform,
  DEVICES,
  type DeviceId,
  type Fit,
  isCapture,
  type Product,
  type Shape,
  shapeOf,
} from '@storelit/schema'
import { canCome, withItsDevice } from './devices'
import { allowedOn } from './index'

/**
 * The order in which files that come together are added, by their names. The first logo becomes the product's, so files
 * named as one come before pictures that only look like one, and an SVG before the same logo in pixels.
 */
export function byName(a: string, b: string): number {
  const rank = (name: string) => (!/logo|icon/i.test(name) ? 2 : /\.svg$/i.test(name) ? 0 : 1)
  return rank(a) - rank(b) || a.localeCompare(b, 'en', { numeric: true })
}

/** The product with every choice of a file taken back where `gone` says so, so those places fill themselves again. */
function unchosen(product: Product, id: string, gone: (kitId: string) => boolean): Product {
  const without = (slots: Record<string, string | null>) =>
    Object.fromEntries(Object.entries(slots).filter(([, v]) => v !== id))
  return {
    ...product,
    cinematics: gone('cinematics')
      ? { ...product.cinematics, slots: without(product.cinematics.slots) }
      : product.cinematics,
    documents: Object.fromEntries(
      Object.entries(product.documents).map(([kit, d]) => [kit, gone(kit) ? { ...d, slots: without(d.slots) } : d]),
    ),
  }
}
const noLogo = (product: Product, id: string): Product['brand'] => {
  const { logoAssetId, ...rest } = product.brand
  return logoAssetId && logoAssetId !== id ? { ...rest, logoAssetId } : rest
}
const changed = (product: Product, id: string, change: (a: Asset) => Asset) =>
  product.assets.map((a) => (a.id === id ? change(a) : a))

/** The file stays in the project's folder. */
export const withoutAsset = (product: Product, id: string): Product => ({
  ...unchosen(product, id, () => true),
  brand: noLogo(product, id),
  assets: product.assets.filter((a) => a.id !== id),
})

/** The product with one file at another place in the list. The order decides which picture a screenshot lands on. */
export function withAssetAt(product: Product, id: string, index: number): Product {
  const asset = product.assets.find((a) => a.id === id)
  if (!asset) return product
  const rest = product.assets.filter((a) => a !== asset)
  const at = Math.max(0, Math.min(rest.length, index))
  return { ...product, assets: [...rest.slice(0, at), asset, ...rest.slice(at)] }
}

/** The product with a picture as its logo. A logo belongs to no platform. */
export const withLogo = (product: Product, id: string): Product => ({
  ...product,
  brand: { ...product.brand, logoAssetId: id },
  assets: changed(product, id, ({ platform: _, from: __, at: ___, ...a }) => ({ ...a, kind: 'logo' })),
})

/** The product with a file as its own material: a part of its interface, an illustration or an icon. No kit puts it on a screen. */
export function withArt(product: Product, id: string): Product {
  return {
    ...unchosen(product, id, () => true),
    brand: noLogo(product, id),
    assets: changed(product, id, ({ platform: _, device: __, screen: ___, headline: ____, subline: _____, ...a }) => ({
      ...a,
      kind: 'art',
    })),
  }
}

/**
 * The product with a file that is a screenshot after all, or one from another platform. Kits that may not show it any
 * more fill the places it was chosen for by themselves.
 */
export function withPlatform(product: Product, id: string, platform: AssetPlatform | undefined): Product {
  const others = { ...product, assets: product.assets.filter((a) => a.id !== id) }
  const next: Product = {
    ...product,
    brand: noLogo(product, id),
    assets: changed(product, id, ({ platform: _, device, from: __, at: ___, ...a }) => {
      const now: Asset = {
        ...a,
        kind: isCapture(a) ? a.kind : 'screenshot',
        ...(platform ? { platform } : {}),
      }
      // One from before files had a device goes on without.
      if (!device) return isCapture(a) ? now : withItsDevice(others, now)
      // The device stays where files from there can be of it. A website's wide capture may be a tablet's after all.
      const guess = withItsDevice({ ...product, assets: [] }, now)
      const alike = shapeOf(guess.device!) === shapeOf(device) && (!platform || canCome(now, shapeOf(device), device))
      return alike ? { ...now, device } : guess
    }),
  }
  const asset = next.assets.find((a) => a.id === id)
  return unchosen(next, id, (kitId) => {
    const kit = kitById(kitId)
    return kitId !== MOCKUPS.id && !!kit && !!asset && !allowedOn(kit, next, asset)
  })
}

/** The product with a file from another kind of screen than its size says. Without one the size tells again. */
export const withScreenKind = (product: Product, id: string, screen: Shape | undefined): Product => ({
  ...product,
  assets: changed(product, id, ({ screen: _, device, ...a }) => {
    const plain = { ...a, ...(screen ? { screen } : {}) }
    return device ? withItsDevice({ ...product, assets: [] }, plain) : plain
  }),
})
/** The product with a file for another device. Without one its size tells again. */
export function withDevice(product: Product, id: string, device: DeviceId | undefined): Product {
  const both = product.types.includes('android') && product.types.includes('ios')
  return {
    ...product,
    assets: changed(product, id, ({ device: _, screen: __, ...a }) => {
      if (!device) return withItsDevice({ ...product, assets: [] }, a)
      const { of } = DEVICES[device]
      // Of a product for both, an iPhone's capture belongs in the App Store.
      const handheld = shapeOf(device) !== 'desktop' && of !== 'any'
      return { ...a, ...(both && handheld ? { platform: of === 'apple' ? 'ios' : 'android' } : {}), device }
    }),
  }
}

/** The product with a file that lies on every screen of another shape as someone wants it. Without `fit` the shape decides. */
export const withFit = (product: Product, id: string, fit: Fit | undefined): Product => ({
  ...product,
  assets: changed(product, id, ({ fit: _, ...a }) => ({ ...a, ...(fit ? { fit } : {}) })),
})

/** The product with another file in the place of one: same order, same words, same choices, on every picture and film. */
export function withFile(product: Product, id: string, file: Asset): Product {
  const old = product.assets.find((a) => a.id === id)
  if (!old) return product
  if ((old.kind === 'recording') !== (file.kind === 'recording'))
    throw new Error(
      old.kind === 'recording' ? 'A recording can only be replaced by a recording.' : 'Choose a picture, not a video.',
    )
  const { platform: _, device: __, ...rest } = file
  return {
    ...product,
    assets: changed(product, id, () => ({
      ...rest,
      id,
      kind: old.kind,
      ...(old.platform ? { platform: old.platform } : {}),
      ...(old.screen ? { screen: old.screen } : {}),
      ...(old.device ? { device: old.device } : {}),
      ...(old.fit ? { fit: old.fit } : {}),
      ...(old.headline ? { headline: old.headline } : {}),
      ...(old.subline ? { subline: old.subline } : {}),
    })),
  }
}
