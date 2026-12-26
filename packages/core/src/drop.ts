/** Files dropped in the editor join the project and are shown where they were dropped, as far as they can be. */
import type { Film } from '@storelit/films'
import type { Artifact, Kit } from '@storelit/kits'
import { type Asset, DEVICES, type Product } from '@storelit/schema'
import { withLogo } from './assets'
import { mayBeOn, type Standing3d } from './devices'
import { onScreen } from './film'
import { allowedOn, emptyDocument, withAsset, withScreen } from './index'

/** A place that a file can be dropped on. */
export type Target =
  /** One device or screenshot of a store picture or a simple mockup. `key` is its `placeKey`. */
  | {
      on: 'picture'
      kit: Kit
      templateId: string
      artifact: Artifact
      slot: string
      key: string
      /** In a mockup, the device that is there. */
      place?: Standing3d
    }
  /** The product's logo, wherever it is shown. */
  | { on: 'logo' }
  /** One screen of a film or a realistic mockup. */
  | { on: 'film'; film: Film; slot: string; place?: Standing3d }

/** Why a file cannot be shown there. */
function against(product: Product, target: Target, asset: Asset): string | undefined {
  const name = `“${asset.name}”`
  if (target.on === 'logo')
    return asset.kind === 'logo'
      ? undefined
      : `${name} does not look like a logo, so the logo stays as it is. The file is in the assets, and the Assets page can make it the logo.`
  if (asset.kind === 'logo')
    return `${name} looks like a logo, so it was not put on a screen. If it is a screenshot, say so on the Assets page.`
  if (asset.kind === 'art')
    return `${name} is material for templates, so it was not put on a screen. If it is a screenshot, say so on the Assets page.`
  if (target.place && !mayBeOn(product, asset, target.place) && asset.device) {
    const { chosen, shown, own } = target.place
    const [is, wants] = [DEVICES[asset.device].name, DEVICES[chosen ?? shown ?? own].name]
    return `${name} is for “${is}”, so it is not shown on “${wants}”. It is in the assets, and the Assets page can give it to another device.`
  }
  if (target.on === 'film' || allowedOn(target.kit, product, asset)) return undefined
  if (asset.kind === 'recording')
    return `${name} is a recording. It is in the assets, for cinematics and realistic mockups. This picture stands still and takes screenshots only.`
  const from = asset.platform === 'ios' ? 'iOS' : asset.platform === 'android' ? 'Android' : 'another platform'
  return `${name} is a screenshot from ${from}, which this kit may not show. It is in the assets.`
}

/**
 * The product with a file shown at a place. Which template, mockup or film is on show does not change, not even where
 * it was only the first on its list: the file may bring another one to the top.
 */
function shownAt(product: Product, target: Target, asset: Asset): Product {
  if (target.on === 'logo') return withLogo(product, asset.id)
  if (target.on === 'film') {
    const { film, slot } = target
    const { cinematics } = product
    return {
      ...product,
      cinematics: {
        ...cinematics,
        filmId: film.kit ? cinematics.filmId : cinematics.filmId || film.id,
        slots: { ...cinematics.slots, [onScreen(film, slot)]: asset.id },
      },
    }
  }
  const { kit, templateId, artifact, slot, key } = target
  const doc = product.documents[kit.id] ?? emptyDocument(templateId)
  return {
    ...product,
    documents: { ...product.documents, [kit.id]: withScreen(kit, doc, artifact, slot, key, asset.id) },
  }
}

/** The product with one of its files shown at a place. `why` says why it cannot be there. */
export function withAssetOn(product: Product, target: Target, id: string): { product: Product; why?: string } {
  const asset = product.assets.find((a) => a.id === id)
  if (!asset) return { product }
  const why = against(product, target, asset)
  return why ? { product, why } : { product: shownAt(product, target, asset) }
}

/** The product with a dropped file in it, shown at the target if it can be there. */
export function withDropped(
  product: Product,
  asset: Asset,
  /** What the file may replace, see `withAsset`. */
  known: readonly Asset[],
  target: Target,
): { product: Product; replaced: boolean; why?: string } {
  const same = (a: Asset) => a.hash === asset.hash && a.platform === asset.platform
  // A file that is there already is only shown, also where someone has said since what it is.
  const old =
    product.assets.find(same) ?? (asset.platform ? undefined : product.assets.find((a) => a.hash === asset.hash))
  const to = target.on === 'logo' ? undefined : (target.place?.chosen ?? target.place?.shown)
  const added = old ? { product, replaced: false } : withAsset(product, asset, known, to)
  // It may have taken the place of an older version, and with it that one's id.
  const { id } = old ?? added.product.assets.find(same)!
  return { ...added, ...withAssetOn(added.product, target, id) }
}
