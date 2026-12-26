// Turns a folder in fixtures/samples/ into a product, as if its files had been dropped into the app in order.
import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import type { Asset, KitDocument, Product } from '../../packages/schema/src/index.ts'

const ROOT = 'fixtures/samples'
const FOLDING = 'fixtures/folding'
/** Not beside the captures: a folder of those is added to a project as it is. */
const PIECES = 'fixtures/pieces'

interface Listing {
  name: string
  tagline: string
  types: string[]
  brand: { primary: string; accent: string }
  files: string[]
  /** Parts of the interface: which capture each is from and where it is there, as fractions of it. */
  pieces: { file: string; from: string; at: [number, number, number, number] }[]
  texts: { headline: string; subline: string }[]
}

export const sampleIds = () => readdirSync(ROOT).sort()

/** With `folding`, the captures from a folding phone come after the others. */
export function readSample(id: string, { folding = false } = {}) {
  const listing = JSON.parse(readFileSync(`${ROOT}/${id}/sample.json`, 'utf8')) as Listing
  const more = folding && existsSync(`${FOLDING}/${id}`) ? readdirSync(`${FOLDING}/${id}`).sort() : []
  const files = [...listing.files, ...more].map((name) => {
    const path = `${listing.files.includes(name) ? ROOT : FOLDING}/${id}/${name}`
    const data = readFileSync(path)
    const [width, height] = [data.readUInt32BE(16), data.readUInt32BE(20)]
    const hash = createHash('sha256').update(data).digest('hex')
    const asset: Asset = {
      id: name.replace('.png', ''),
      kind: name === 'logo.png' ? 'logo' : 'screenshot',
      orientation: width > height ? 'landscape' : height > width ? 'portrait' : 'square',
      hash,
      file: `${hash}.png`,
      name,
      mime: 'image/png',
      width,
      height,
    }
    return { asset, path, data }
  })
  for (const { file: name, from, at } of listing.pieces) {
    const path = `${PIECES}/${id}/${name}`
    const data = readFileSync(path)
    const [width, height] = [data.readUInt32BE(16), data.readUInt32BE(20)]
    const hash = createHash('sha256').update(data).digest('hex')
    const orientation = width > height ? 'landscape' : height > width ? 'portrait' : 'square'
    const asset: Asset = {
      id: name.replace('.png', ''),
      kind: 'art',
      orientation,
      hash,
      file: `${hash}.png`,
      name,
      mime: 'image/png',
      width,
      height,
      from,
      at,
    }
    files.push({ asset, path, data })
  }
  const texts: Record<string, string> = {}
  listing.texts.forEach(({ headline, subline }, i) => {
    texts[`head.${i + 1}`] = headline
    texts[`sub.${i + 1}`] = subline
  })
  const product: Product = {
    id: `sample-${id}`,
    schemaVersion: 3,
    revision: 0,
    name: listing.name,
    tagline: listing.tagline,
    types: listing.types,
    brand: { ...listing.brand, logoAssetId: 'logo' },
    assets: files.map((f) => f.asset),
    documents: {},
    cinematics: {
      filmId: '',
      skip: [],
      theme: {},
      quality: 'traced',
      resolution: '1080p',
      fps: 30,
      looks: {},
      devices: {},
      slots: {},
      starts: {},
    },
  }
  const document = (templateId: string): KitDocument => ({
    templateId,
    theme: {},
    disabled: [],
    slots: {},
    texts,
    devices: true,
    layers: {},
    order: {},
  })
  return { product, files, document }
}
