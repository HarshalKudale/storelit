/** How a film or a realistic mockup is exported: its light, its size, the paths of light followed for each pixel, and its speed. */
import { type Film, FORMATS, type FormatId, FPS, PICTURES, STUDIO } from '@storelit/films'
import type { FilmDocument, KitDocument, Product } from '@storelit/schema'
import { z } from 'zod'
import { emptyDocument } from './index'

/** Pixels along the shorter side of a film. A realistic mockup keeps its own shapes, and is in full size at the largest. */
export const RESOLUTIONS = { '720p': 720, '1080p': 1080, '1440p': 1440, '4k': 2160 } as const
export type Resolution = keyof typeof RESOLUTIONS
export const RESOLUTION_IDS = Object.keys(RESOLUTIONS) as [Resolution, ...Resolution[]]
/** Pictures a second. */
export const SPEEDS = [24, 30, 60] as const
export type Speed = (typeof SPEEDS)[number]
/** Beyond the most, a picture gets no better that anyone could see. */
export const SAMPLES = { least: 8, most: 1024 } as const

const Values = z.strictObject({
  /** `traced` follows real light, `quick` guesses it. */
  light: z.enum(['traced', 'quick']),
  resolution: z.enum(RESOLUTION_IDS),
  /** Paths of light for each pixel. Quick light has none. */
  samples: z.number().int().min(SAMPLES.least).max(SAMPLES.most),
  fps: z.literal(SPEEDS),
})
export type Values = z.infer<typeof Values>
export const PRESET_IDS = ['quick', 'standard', 'high', 'best'] as const
export type PresetId = (typeof PRESET_IDS)[number]
export type QualityId = PresetId | 'custom'
export interface Quality extends Values {
  /** `custom` where the values are nobody's but the user's. */
  id: QualityId
}
export const QUALITY_NAMES: Record<QualityId, string> = {
  quick: 'Quick',
  standard: 'Standard',
  high: 'High',
  best: 'Best',
  custom: 'Custom',
}
export type Kind = 'film' | 'mockup'
export const kindOf = (film: Pick<Film, 'kit'>): Kind => (film.kit === STUDIO ? 'mockup' : 'film')

const film = { light: 'traced', resolution: '1080p', samples: 64, fps: FPS } as const
const mockup = { light: 'traced', resolution: '4k', samples: 128, fps: FPS } as const
/**
 * Four times the samples halve the noise that is left, and take almost four times as long. A film has hundreds of
 * pictures to wait for and a mockup three, but in a mockup more is out of focus, which needs more samples.
 */
export const PRESETS: Record<Kind, Record<PresetId, Values>> = {
  film: {
    quick: { ...film, light: 'quick' },
    standard: film,
    high: { ...film, samples: 128 },
    best: { ...film, samples: 128, resolution: '4k' },
  },
  mockup: {
    quick: { ...mockup, light: 'quick' },
    standard: mockup,
    high: { ...mockup, samples: 256 },
    best: { ...mockup, samples: 512 },
  },
}
export const presetOf = (kind: Kind, id: PresetId): Quality => ({ id, ...PRESETS[kind][id] })

/** Whatever the values are, under the name of the preset that has them. */
export function qualityWith(kind: Kind, values: Values): Quality {
  const { light, resolution, samples, fps } = values
  const same = (p: Values) =>
    p.light === light &&
    p.resolution === resolution &&
    (light === 'quick' || p.samples === samples) &&
    (kind === 'mockup' || p.fps === fps)
  const id = PRESET_IDS.find((p) => same(PRESETS[kind][p]))
  return { id: id ?? 'custom', light, resolution, samples, fps }
}

/** Pixels of an exported picture. All of them are even, which a film needs. */
export function sizeOf(kind: Kind, format: FormatId, resolution: Resolution): { width: number; height: number } {
  const { width, height } = kind === 'film' ? FORMATS[format] : PICTURES[format]
  const times = RESOLUTIONS[resolution] / RESOLUTIONS[kind === 'film' ? '1080p' : '4k']
  return { width: Math.round(width * times), height: Math.round(height * times) }
}

/** What a request changes in it. */
export interface QualityChange {
  /** `traced` is what `standard` was called when there were only two. `custom` stays with what is set. */
  quality?: QualityId | 'traced'
  resolution?: Resolution
  samples?: number
  fps?: Speed
}
/** A preset is taken whole. Values beside it, or without one, change only themselves. */
export function changedQuality(kind: Kind, was: Quality, change: QualityChange): Quality {
  const { quality, samples } = change
  if (samples !== undefined && quality === 'quick')
    throw new Error('Quick light has no samples. Leave "samples" out, or choose "standard", "high" or "best".')
  const base =
    quality === undefined || quality === 'custom' ? was : presetOf(kind, quality === 'traced' ? 'standard' : quality)
  return qualityWith(kind, {
    light: samples === undefined ? base.light : 'traced',
    resolution: change.resolution ?? base.resolution,
    samples: samples ?? base.samples,
    fps: change.fps ?? base.fps,
  })
}

/**
 * Where it is kept: with the kits' documents, by kind. The cinematics had fewer choices at first and a version from then
 * opens no project with others, so they keep the nearest that it knows.
 */
const KEPT = 'export'
type Old = Pick<FilmDocument, 'quality' | 'resolution' | 'fps'>
const asOld = ({ light, resolution, fps }: Values): Old => ({
  quality: light,
  resolution: resolution === '4k' ? '4k' : '1080p',
  fps: fps === 60 ? 60 : 30,
})
const fromOld = ({ quality, resolution, fps }: Old): Quality =>
  qualityWith('film', { ...PRESETS.film.standard, light: quality, resolution, fps })
const sameAs = (a: object, b: object) => JSON.stringify(a) === JSON.stringify(b)

export function qualityOf(product: Pick<Product, 'documents' | 'cinematics'>, kind: Kind): Quality {
  const { id, ...values } = product.documents[KEPT]?.theme[kind] ?? {}
  const usual = kind === 'film' ? fromOld(product.cinematics) : presetOf(kind, 'standard')
  const read = Values.safeParse(values)
  const preset = PRESET_IDS.find((p) => p === id)
  // Stays custom, even where a preset has the same values: whoever is choosing them is not done yet.
  const own: Quality | undefined = read.success ? { id: 'custom', ...read.data } : undefined
  const kept = preset ? presetOf(kind, preset) : own
  if (!kept) return usual
  if (kind === 'mockup') return kept
  // Changed since in a version that does not know this place: then that is what the user wants.
  const { quality, resolution, fps } = product.cinematics
  return sameAs(asOld(kept), { quality, resolution, fps }) ? kept : usual
}
/** The product with it kept. Presets are kept by name, so that they go on being what the name says. */
export function withQuality(product: Product, kind: Kind, quality: Quality): Product {
  const cinematics = kind === 'film' ? { ...product.cinematics, ...asOld(quality) } : product.cinematics
  const { [kind]: _, ...others } = product.documents[KEPT]?.theme ?? {}
  const { id, ...values } = quality
  const usual = kind === 'film' ? fromOld(cinematics) : presetOf(kind, 'standard')
  const theme: KitDocument['theme'] = sameAs(usual, quality)
    ? others
    : { ...others, [kind]: id === 'custom' ? { ...values } : { id } }
  const { [KEPT]: __, ...documents } = product.documents
  if (!Object.keys(theme).length) return { ...product, cinematics, documents }
  return { ...product, cinematics, documents: { ...documents, [KEPT]: { ...emptyDocument(''), theme } } }
}

/** What of it can be had where light cannot be traced. */
export const withoutTracing = (kind: Kind, quality: Quality): Quality =>
  quality.light === 'quick'
    ? quality
    : quality.id === 'custom'
      ? { ...quality, light: 'quick' }
      : presetOf(kind, 'quick')

/** For people and agents alike, such as "traced light, 128 samples, 30 fps". */
export const qualityInWords = (kind: Kind, { light, samples, fps }: Values) =>
  [
    light === 'traced' ? `traced light, ${samples} samples` : 'quick light',
    ...(kind === 'film' ? [`${fps} fps`] : []),
  ].join(', ')
