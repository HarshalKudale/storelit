import type { Asset, Platform, ProjectData, Shot } from '@assetkit/schema'
import {
  type Issue,
  type OutputSpec,
  outputsFor,
  pickForPlatform,
  type StoreSpec,
  validateCount,
} from '@assetkit/store-specs'
import { type Layout, layoutsFor, styleById } from '@assetkit/templates'

export interface KitImage {
  /** Stable key: output id plus shot id. */
  key: string
  spec: OutputSpec
  store: StoreSpec
  shot?: Shot
  layout: Layout
  path: string
  text: { headline?: string; subline?: string; name: string; tagline: string }
  screenshotId?: string
  logoId?: string
  focus: { x: number; y: number }
}
export interface Kit {
  images: KitImage[]
  issues: (Issue & { outputId: string })[]
  /** Text files to add to the ZIP, for stores that want headlines off the image. */
  notes: { path: string; text: string }[]
}

export const shotAsset = (shot: Shot, platform: Platform) => pickForPlatform(shot.assets, platform)

const t = (v?: Record<string, string>) => v?.en ?? ''

export function buildKit({ project, assets, shots, kitItems }: ProjectData): Kit {
  const style = styleById(project.styleId)
  const byId = new Map<string, Asset>(assets.map((a) => [a.id, a]))
  const images: KitImage[] = []
  const issues: Kit['issues'] = []
  const notes: Kit['notes'] = []
  const logoId = project.brand.logoAssetId

  for (const { store, spec } of outputsFor(project.platforms)) {
    const fail = (rule: string, message: string) => issues.push({ level: 'error', rule, message, outputId: spec.id })
    const make = (shot: Shot | undefined, index: number): KitImage | null => {
      const item = kitItems.find((k) => k.outputId === spec.id && k.shotId === shot?.id)
      if (item && !item.enabled) return null
      // Singles borrow the first desktop/phone shot of this platform for layouts that show one.
      const surfaces = store.platforms.find((p) => p.id === spec.platform)?.surfaces ?? []
      const source =
        shot ??
        shots
          .filter((s) => surfaces.includes(s.surface) && shotAsset(s, spec.platform))
          .sort((a, b) => a.order - b.order)[0]
      const chosen = source && shotAsset(source, spec.platform)
      const screenshotId = item?.overrides.assetId ?? chosen?.assetId
      const asset = screenshotId ? byId.get(screenshotId) : undefined
      const options = layoutsFor(style, {
        role: spec.role,
        width: spec.size.width,
        height: spec.size.height,
        // A shot without a headline gets a text-free layout, not an empty text column.
        textAllowed: spec.textPolicy === 'allowed' && (!shot || !!t(item?.overrides.headline ?? shot.headline).trim()),
        forbid: spec.forbid,
        portraitShot: asset ? asset.height > asset.width : false,
      })
      const layout = options.find((l) => l.id === item?.layoutId) ?? options[index % Math.max(1, options.length)]
      if (!layout) {
        if (index === 0) fail('layout', `${style.name} has no layout for ${store.name} ${spec.label} yet.`)
        return null
      }
      return {
        key: `${spec.id}#${shot?.id ?? ''}`,
        spec,
        store,
        shot,
        layout,
        path: `${store.folder}/${spec.file.replace('{n}', String(index + 1).padStart(2, '0'))}`,
        text: {
          headline: t(item?.overrides.headline ?? shot?.headline),
          subline: t(item?.overrides.subline ?? shot?.subline),
          name: project.name,
          tagline: t(project.tagline),
        },
        screenshotId: asset?.id,
        logoId,
        focus: item?.overrides.focus ?? chosen?.focus ?? { x: 0.5, y: 0.5 },
      }
    }

    if (spec.role !== 'shot') {
      const image = make(undefined, 0)
      if (image) images.push(image)
      continue
    }
    const mine = shots.filter((s) => s.surface === spec.surface).sort((a, b) => a.order - b.order)
    const usable: Shot[] = []
    mine.forEach((s, i) => {
      if (shotAsset(s, spec.platform)) usable.push(s)
      else fail('missing-screenshot', `Shot ${i + 1} has no screenshot for this platform.`)
    })
    for (const issue of validateCount(spec, usable.length)) issues.push({ ...issue, outputId: spec.id })
    const kept = usable.slice(0, spec.count.max ?? usable.length)
    kept.forEach((s, i) => {
      const image = make(s, i)
      if (image) images.push(image)
    })
    if (spec.textPolicy === 'avoid' && kept.length) {
      const lines = kept.map((s, i) => `${i + 1}. ${[t(s.headline), t(s.subline)].filter(Boolean).join('\n   ')}`)
      notes.push({
        path: `${store.folder}/listing.txt`,
        text: `${project.name}\n${t(project.tagline)}\n\nText for the listing description, in screenshot order:\n\n${lines.join('\n')}\n`,
      })
    }
  }
  return { images, issues, notes }
}
