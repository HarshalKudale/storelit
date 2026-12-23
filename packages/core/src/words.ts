/** Headlines are written once, on the capture they are about. A kit shows them until it has words of its own. */
import type { Kit } from '@assetkit/kits'
import type { Asset, KitDocument, Product } from '@assetkit/schema'
import type { Template } from '@assetkit/templates'
import { plan } from './index'

export type CaptionField = 'headline' | 'subline'

/** Which words of a capture a text shows, if it is about one. */
export const captionField = (key: string): CaptionField | undefined =>
  /^head\.\d+$/.test(key) ? 'headline' : /^sub\.\d+$/.test(key) ? 'subline' : undefined
/** The slot whose capture a text is about: `screen.3` for `head.3` and `sub.3`. */
export const slotAbout = (key: string) => key.replace(/^(head|sub)\./, 'screen.')

/** What a text about a capture says: the kit's own words, also where they are empty on purpose, or the capture's. */
export function wordsAbout(doc: Pick<KitDocument, 'texts'>, key: string, asset: Asset | undefined): string {
  const field = captionField(key)
  return doc.texts[key] ?? (field && asset?.[field]) ?? ''
}

/** The document with its own words for a text. null goes back to the capture's. */
export function withWords(doc: KitDocument, key: string, words: string | null): KitDocument {
  const { [key]: _, ...rest } = doc.texts
  return { ...doc, texts: words === null ? rest : { ...rest, [key]: words } }
}

/** The product with a headline, or the line below it, on one capture. */
export const withCaption = (product: Product, id: string, field: CaptionField, words: string): Product => ({
  ...product,
  assets: product.assets.map((a) => {
    if (a.id !== id) return a
    const { [field]: _, ...rest } = a
    return words.trim() ? { ...rest, [field]: words } : rest
  }),
})

/**
 * The product with a kit's own words moved to the captures they are about, so every other kit shows them too. The kit
 * itself looks the same afterwards. `only` moves a single text.
 */
export function withWordsForAll(
  product: Product,
  kit: Kit,
  template: Template,
  doc: KitDocument,
  only?: string,
): Product {
  let next = product
  let texts = doc.texts
  const given = new Map<string, string>()
  const stays = new Set<string>()
  for (const { captions } of plan(product, kit, template, doc).artifacts.flatMap((a) => a.scenes))
    for (const [key, id] of Object.entries(captions)) {
      const field = captionField(key)
      const words = doc.texts[key]
      if (!field || !words?.trim() || (only !== undefined && key !== only)) continue
      const place = `${id} ${field}`
      // One capture shown twice with different words: it can only carry the first, so the second stays with the kit.
      if ((given.get(place) ?? words) !== words) {
        stays.add(key)
        continue
      }
      given.set(place, words)
      next = withCaption(next, id, field, words)
      const { [key]: _, ...rest } = texts
      texts = rest
    }
  for (const key of stays) texts = { ...texts, [key]: doc.texts[key]! }
  return { ...next, documents: { ...next.documents, [kit.id]: { ...doc, texts } } }
}
