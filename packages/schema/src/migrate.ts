import { z } from 'zod'
import { type Asset, Product, SCHEMA_VERSION } from './index'

type Raw = Record<string, unknown>
const text = (v: unknown) => (v as { en?: string } | undefined)?.en ?? ''

/** The first app kept a project, assets and an ordered list of shots. */
function fromV1(input: Raw): Raw {
  const old = z
    .object({
      project: z.looseObject({ id: z.string(), name: z.string(), platforms: z.array(z.string()) }),
      assets: z.array(
        z.looseObject({
          id: z.string(),
          mime: z.string(),
          fileHash: z.string(),
          width: z.number(),
          height: z.number(),
        }),
      ),
      shots: z.array(
        z.looseObject({
          order: z.number(),
          surface: z.string(),
          assets: z.array(z.looseObject({ assetId: z.string() })),
        }),
      ),
    })
    .parse(input)
  const types: Record<string, string> = {
    android: 'android',
    iphone: 'ios',
    ipad: 'ios',
    chrome: 'chrome-extension',
    firefox: 'firefox-addon',
  }
  const kits: Record<string, string> = {
    android: 'play-store',
    iphone: 'app-store',
    ipad: 'app-store',
    chrome: 'chrome-web-store',
    firefox: 'firefox-addons',
  }
  const extension: Record<string, string> = {
    'image/png': 'png',
    'image/jpeg': 'jpg',
    'image/webp': 'webp',
    'image/gif': 'gif',
    'video/mp4': 'mp4',
    'video/webm': 'webm',
    'video/quicktime': 'mov',
  }
  const assets: Asset[] = old.assets.map((a) => ({
    id: a.id,
    kind: a.kind as Asset['kind'],
    orientation: a.width === a.height ? 'square' : a.width > a.height ? 'landscape' : 'portrait',
    hash: a.fileHash,
    file: `${a.fileHash}.${extension[a.mime] ?? 'png'}`,
    name: String(a.name),
    mime: a.mime,
    width: a.width,
    height: a.height,
  }))
  const shots = [...old.shots].sort((a, b) => a.order - b.order)
  const documents: Raw = {}
  for (const platform of old.project.platforms) {
    const kit = kits[platform]
    if (!kit) continue
    const surface =
      platform === 'iphone' || platform === 'android' ? 'phone' : platform === 'ipad' ? 'tablet' : 'desktop'
    const slots: Record<string, string> = {}
    const texts: Record<string, string> = {}
    shots
      .filter((s) => s.surface === surface)
      .forEach((s, i) => {
        const asset = s.assets[0]?.assetId
        if (asset) slots[`screen.${i + 1}`] = asset
        if (text(s.headline)) texts[`head.${i + 1}`] = text(s.headline)
        if (text(s.subline)) texts[`sub.${i + 1}`] = text(s.subline)
      })
    documents[kit] = { templateId: '', slots, texts }
  }
  const p = old.project
  return {
    id: p.id,
    schemaVersion: 2,
    revision: 0,
    name: p.name,
    tagline: text(p.tagline),
    types: [...new Set(p.platforms.map((x) => types[x]).filter(Boolean))],
    brand: p.brand,
    assets,
    documents,
  }
}

/** Parses project.json, or a version 1 backup, into the current shape. */
export function parseProduct(input: unknown): Product {
  const raw = z.record(z.string(), z.unknown()).parse(input) as Raw
  const version = (raw.schemaVersion ?? (raw.project as Raw | undefined)?.schemaVersion) as number
  if (version > SCHEMA_VERSION) throw new Error('This project was made by a newer version of the app.')
  const v2 = version === 1 ? fromV1(raw) : raw
  return withoutBlanks(Product.parse(version < 3 ? { ...v2, schemaVersion: 3, cinematics: {} } : v2))
}

/**
 * Before captures could carry words, a cleared text and one never written were the same. An empty text means "nothing
 * here" only beside words that would otherwise show, so without any it goes, and does not hide the first ones written.
 */
function withoutBlanks(product: Product): Product {
  if (product.assets.some((a) => a.headline || a.subline)) return product
  const documents = Object.entries(product.documents).map(([kit, d]) => {
    const texts = Object.fromEntries(Object.entries(d.texts).filter(([, words]) => words !== ''))
    return [kit, { ...d, texts }]
  })
  return { ...product, documents: Object.fromEntries(documents) }
}
