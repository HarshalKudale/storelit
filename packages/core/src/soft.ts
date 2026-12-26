/** Captures that are drawn clearly larger than they are. That is said and nothing more: no picture is refused for it. */
import type { Issue } from '@storelit/kits'
import { type Asset, type DeviceId, screenOf } from '@storelit/schema'
import type { ScreenLayer } from './devices'
import { isVideo, type PlannedFilm } from './film'

/**
 * Up to here few people notice. Captures from phones, tablets and laptops in the usual sizes stay below it in the store
 * kits, in mockups and in films at 1080p. Close-ups at 4K go over it, and so does a small browser window in a film.
 */
export const SOFT = 1.5
/** One in a picture, where a pixel of it is `by` pixels long. */
export interface Enlarged {
  asset: Asset
  by: number
}
/** Once for each capture, for where it is largest. `lower` is for what could be exported smaller. */
export function softNotes(drawn: Iterable<Enlarged>, lower = false): Issue[] {
  const most = new Map<string, Enlarged>()
  for (const one of drawn) if (one.by > SOFT && one.by > (most.get(one.asset.id)?.by ?? 0)) most.set(one.asset.id, one)
  return [...most.values()].map(({ asset, by }) => ({
    level: 'warning',
    rule: 'capture-size',
    message: `“${asset.name}” is ${asset.width} × ${asset.height} px and drawn ${by.toFixed(1)} times as large here, so it looks soft. Use a larger ${isVideo(asset) ? 'recording' : 'screenshot'} if you have one${lower ? ', or export in a lower resolution' : ''}.`,
  }))
}

/** The same for a film or a realistic mockup, from what was measured of what is in its slots. */
export const softIn = ({ media, quality }: PlannedFilm, found: Iterable<{ slot: string; by: number }>): Issue[] =>
  softNotes(
    [...found].flatMap(({ slot, by }) => (media[slot] ? [{ asset: media[slot], by }] : [])),
    quality.resolution !== '720p',
  )

/** Windows narrower than this stand in the place of a usual one. */
const NARROW = 1.2
/**
 * About how large a capture is in a picture of a kit, told before anything is drawn. The edge of the device counts as a part
 * of its screen, which is up to a tenth too much, and up to a fifth where a laptop stands in a box as high as itself. `made` is the half of a folding phone that its place was made for.
 */
export function enlargedOn(
  layer: ScreenLayer,
  asset: Asset,
  frame: { width: number; height: number },
  now: DeviceId,
  made = now,
): Enlarged {
  const aspect = asset.width / asset.height
  // Both halves are as high as each other.
  const across = layer.w * frame.width * (screenOf(now) / screenOf(made))
  const usual = frame.width < frame.height ? 0.47 : 1.6
  const high =
    layer.h !== undefined
      ? layer.h * frame.height
      : layer.frame === 'window' && aspect < NARROW
        ? across / usual
        : Number.POSITIVE_INFINITY
  return { asset, by: Math.min(across, high * aspect) / asset.width }
}
