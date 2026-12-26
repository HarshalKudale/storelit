/** The product's own material in templates: parts of its interface, illustrations and icons. */
import type { Asset, Product } from '@storelit/schema'
import { PIECE } from '@storelit/templates'

/** A name without its folder and ending, so that a template says `leaf` for `leaf.svg` and `leaf.png` alike. */
const bare = (name: string) => name.toLowerCase().replace(/\.[a-z0-9]+$/, '')

/** The slot whose capture an `art` layer takes a piece of. */
export const pieceSlot = (name: string) => {
  const n = PIECE.exec(name)?.[1]
  return n && `screen.${n}`
}

/** The pieces that were cut from a capture, in the order they were added. */
export const piecesOf = (product: Pick<Product, 'assets'>, capture: string): Asset[] =>
  product.assets.filter((a) => a.kind === 'art' && a.from === capture)

/**
 * What an `art` layer shows: a piece of the capture on one of the scene's screens, or a file by its name. Undefined where
 * the product has no such thing, and then the layer is left out.
 */
export function artFor(
  product: Pick<Product, 'assets'>,
  name: string,
  captureIn: (slot: string) => Asset | undefined,
): Asset | undefined {
  const slot = pieceSlot(name)
  if (slot) {
    const capture = captureIn(slot)
    return capture && piecesOf(product, capture.id)[Number(PIECE.exec(name)?.[2] ?? 1) - 1]
  }
  const art = product.assets.filter((a) => a.kind === 'art')
  return art.find((a) => a.name === name) ?? art.find((a) => bare(a.name) === bare(name))
}
