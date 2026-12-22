import { Platform, Surface } from '@assetkit/schema'
import { z } from 'zod'
import apple from '../stores/apple-app-store.json'
import chrome from '../stores/chrome-web-store.json'
import firefox from '../stores/firefox-addons.json'
import play from '../stores/google-play.json'

export const OutputSpec = z.strictObject({
  id: z.string(),
  platform: Platform,
  role: z.enum(['icon', 'shot', 'single']),
  label: z.string(),
  source: z.url(),
  checkedOn: z.iso.date(),
  required: z.boolean(),
  count: z.object({ min: z.number().int(), max: z.number().int().nullable() }),
  size: z.object({ width: z.number().int(), height: z.number().int() }),
  format: z.object({ type: z.literal('png'), alpha: z.boolean() }),
  file: z.string(),
  surface: Surface.optional(),
  maxBytes: z.number().int().optional(),
  iconPadding: z.number().int().optional(),
  textPolicy: z.enum(['allowed', 'avoid']),
  maxTextFraction: z.number().optional(),
  forbid: z.array(z.enum(['device', 'scene3d'])),
  advice: z.array(z.string()),
  reminders: z.array(z.string()),
})
export type OutputSpec = z.infer<typeof OutputSpec>

export const StoreSpec = z.strictObject({
  id: z.string(),
  name: z.string(),
  folder: z.string(),
  platforms: z.array(
    z.object({ id: Platform, label: z.string(), surfaces: z.array(Surface), ownScreenshotsOnly: z.boolean() }),
  ),
  outputs: z.array(OutputSpec),
})
export type StoreSpec = z.infer<typeof StoreSpec>

export const stores: StoreSpec[] = [play, chrome, firefox, apple].map((s) => StoreSpec.parse(s))

export const platforms = stores.flatMap((s) => s.platforms.map((p) => ({ ...p, store: s.name })))
export const outputsFor = (chosen: readonly Platform[]) =>
  stores.flatMap((store) => store.outputs.filter((o) => chosen.includes(o.platform)).map((spec) => ({ store, spec })))

/** A screenshot made for this platform, else an untagged one where the store allows it. Never another platform's. */
export function pickForPlatform<T extends { platform?: Platform }>(
  choices: readonly T[],
  platform: Platform,
): T | undefined {
  const own = choices.find((c) => c.platform === platform)
  if (own || platforms.find((p) => p.id === platform)?.ownScreenshotsOnly !== false) return own
  return choices.find((c) => !c.platform)
}

export * from './validate'
