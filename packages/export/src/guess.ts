import type { Asset, Platform, Surface } from '@assetkit/schema'
import { platforms as known } from '@assetkit/store-specs'

export interface FileTraits {
  name: string
  mime: string
  width: number
  height: number
  transparent: boolean
}

/** A first guess at what a dropped file is. The user can correct it. */
export function guessAsset(f: FileTraits, chosen: readonly Platform[]): Pick<Asset, 'kind' | 'surface'> {
  if (f.mime.startsWith('video/') || f.mime === 'image/gif') return { kind: 'recording' }
  const ratio = f.width / f.height
  const squareish = ratio > 0.8 && ratio < 1.25
  if (/logo|icon/i.test(f.name) || f.mime === 'image/svg+xml' || (squareish && (f.transparent || f.width <= 1024)))
    return { kind: 'logo' }
  const surfaces = new Set<Surface>(known.filter((p) => chosen.includes(p.id)).flatMap((p) => p.surfaces))
  const [only] = surfaces
  if (surfaces.size === 1 && only) return { kind: 'screenshot', surface: only }
  const byShape: Surface = ratio < 0.65 ? 'phone' : ratio < 0.85 || (ratio > 1.2 && ratio < 1.45) ? 'tablet' : 'desktop'
  return { kind: 'screenshot', surface: surfaces.size === 0 || surfaces.has(byShape) ? byShape : only! }
}
