import { z } from 'zod'

export const APP_NAME = 'assetkit'
export const SCHEMA_VERSION = 1

export const Platform = z.enum(['android', 'iphone', 'ipad', 'chrome', 'firefox'])
export type Platform = z.infer<typeof Platform>
export const Surface = z.enum(['phone', 'tablet', 'desktop'])
export type Surface = z.infer<typeof Surface>
export const Localized = z.record(z.string(), z.string())
export type Localized = z.infer<typeof Localized>

const Focus = z.object({ x: z.number().min(0).max(1), y: z.number().min(0).max(1) })
export type Focus = z.infer<typeof Focus>
const Color = z.string().regex(/^#[0-9a-fA-F]{6}$/)
const record = { id: z.string().min(1), schemaVersion: z.literal(SCHEMA_VERSION) }

export const Project = z.object({
  ...record,
  name: z.string(),
  tagline: Localized,
  platforms: z.array(Platform),
  brand: z.object({ primary: Color, accent: Color, logoAssetId: z.string().optional() }),
  styleId: z.string(),
})
export type Project = z.infer<typeof Project>

export const Asset = z.object({
  ...record,
  projectId: z.string(),
  kind: z.enum(['logo', 'screenshot', 'recording']),
  surface: Surface.optional(),
  platform: Platform.optional(),
  fileHash: z.string().regex(/^[0-9a-f]{64}$/),
  name: z.string(),
  mime: z.string(),
  width: z.number().int().nonnegative(),
  height: z.number().int().nonnegative(),
  durationMs: z.number().optional(),
})
export type Asset = z.infer<typeof Asset>

export const ShotAsset = z.object({ platform: Platform.optional(), assetId: z.string(), focus: Focus })
export const Shot = z.object({
  ...record,
  projectId: z.string(),
  surface: Surface,
  order: z.number().int(),
  headline: Localized,
  subline: Localized.optional(),
  assets: z.array(ShotAsset),
})
export type Shot = z.infer<typeof Shot>

export const KitItem = z.object({
  ...record,
  projectId: z.string(),
  outputId: z.string(),
  shotId: z.string().optional(),
  layoutId: z.string(),
  enabled: z.boolean(),
  overrides: z.object({
    headline: Localized.optional(),
    subline: Localized.optional(),
    assetId: z.string().optional(),
    focus: Focus.optional(),
  }),
})
export type KitItem = z.infer<typeof KitItem>

export const ProjectData = z.object({
  project: Project,
  assets: z.array(Asset),
  shots: z.array(Shot),
  kitItems: z.array(KitItem),
})
export type ProjectData = z.infer<typeof ProjectData>

type Raw = Record<string, unknown>
/** migrations[n] turns a version-n backup into version n+1. Add one with every schema change. */
export const migrations: Record<number, (data: Raw) => Raw> = {}

/** Parses project.json from any supported version. */
export function migrate(input: unknown, steps = migrations, target: number = SCHEMA_VERSION): unknown {
  let data = z.record(z.string(), z.unknown()).parse(input) as Raw
  let version = z.object({ schemaVersion: z.number().int() }).parse(data.project).schemaVersion
  if (version > target) throw new Error('This backup was made by a newer version of the app.')
  while (version < target) {
    const step = steps[version]
    if (!step) throw new Error(`No migration from schema version ${version}.`)
    data = step(data)
    version++
  }
  return data
}

export function parseProjectData(input: unknown): ProjectData {
  return ProjectData.parse(migrate(input))
}
