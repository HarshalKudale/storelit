import type { OutputSpec } from './index'

export type Level = 'error' | 'warning' | 'reminder'
export interface Issue {
  level: Level
  rule: string
  message: string
}

/** Facts measured from an exported file (bytes) and from the render (what is on it). */
export interface FileFacts {
  isPng: boolean
  width: number
  height: number
  alpha: boolean
  bytes: number
  /** Smallest transparent margin on any side, in pixels. Only measured for icons. */
  padding?: number
  hasText: boolean
  hasDevice: boolean
  hasScene3d: boolean
  textFraction: number
}

export function validateFile(spec: OutputSpec, f: FileFacts): Issue[] {
  const issues: Issue[] = []
  const add = (level: Level, rule: string, message: string) => issues.push({ level, rule, message })
  const { width, height } = spec.size
  if (!f.isPng) add('error', 'format', 'The file is not a PNG.')
  if (f.width !== width || f.height !== height)
    add('error', 'size', `Is ${f.width}×${f.height}, must be ${width}×${height}.`)
  if (!spec.format.alpha && f.alpha) add('error', 'alpha', 'Has an alpha channel, which the store does not accept.')
  if (spec.format.alpha && !f.alpha) add('error', 'alpha', 'Must be a PNG with an alpha channel.')
  if (spec.maxBytes && f.bytes > spec.maxBytes)
    add('error', 'max-bytes', `Is ${Math.ceil(f.bytes / 1024)} KB, the limit is ${spec.maxBytes / 1024} KB.`)
  if (spec.iconPadding && (f.padding ?? 0) < spec.iconPadding)
    add('error', 'padding', `Needs ${spec.iconPadding} px of transparent padding on every side.`)
  if (spec.forbid.includes('device') && f.hasDevice)
    add('error', 'forbid-device', 'Shows a device, which is not allowed here.')
  if (spec.forbid.includes('scene3d') && f.hasScene3d)
    add('error', 'forbid-3d', 'Uses a 3D scene, which is not allowed here.')
  if (spec.textPolicy === 'avoid' && f.hasText) add('warning', 'text', 'This store advises against text on the image.')
  if (spec.maxTextFraction && f.textFraction > spec.maxTextFraction)
    add(
      'warning',
      'text-fraction',
      `Text covers ${Math.round(f.textFraction * 100)}% of the image (advised maximum ${spec.maxTextFraction * 100}%).`,
    )
  for (const message of spec.reminders) add('reminder', 'check', message)
  return issues
}

export function validateCount(spec: OutputSpec, n: number): Issue[] {
  const { min, max } = spec.count
  if (n < min)
    return [
      {
        level: spec.required ? 'error' : 'warning',
        rule: 'count-min',
        message: `${spec.label}: needs at least ${min}, has ${n}.`,
      },
    ]
  if (max !== null && n > max)
    return [
      {
        level: 'warning',
        rule: 'count-max',
        message: `${spec.label}: the store takes at most ${max}; only the first ${max} are exported.`,
      },
    ]
  return []
}
