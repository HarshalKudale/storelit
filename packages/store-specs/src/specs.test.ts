import { describe, expect, it } from 'vitest'
import { type FileFacts, type OutputSpec, pickForPlatform, stores, validateCount, validateFile } from './index'

const specs = stores.flatMap((s) => s.outputs)
const good = (spec: OutputSpec): FileFacts => ({
  isPng: true,
  ...spec.size,
  alpha: spec.format.alpha,
  bytes: 1000,
  padding: spec.iconPadding,
  hasText: false,
  hasDevice: false,
  hasScene3d: false,
  textFraction: 0,
})
const rules = (spec: OutputSpec, facts: Partial<FileFacts>) =>
  validateFile(spec, { ...good(spec), ...facts })
    .filter((i) => i.level !== 'reminder')
    .map((i) => i.rule)

describe.each(specs.map((s) => [s.id, s] as const))('%s', (_, spec) => {
  it('passes a correct file', () => expect(rules(spec, {})).toEqual([]))
  it('fails a wrong format', () => expect(rules(spec, { isPng: false })).toContain('format'))
  it('fails a wrong size', () => expect(rules(spec, { width: spec.size.width + 1 })).toContain('size'))
  it('fails the wrong alpha', () => expect(rules(spec, { alpha: !spec.format.alpha })).toContain('alpha'))
  it.runIf(spec.maxBytes)('fails a file that is too big', () =>
    expect(rules(spec, { bytes: spec.maxBytes! + 1 })).toContain('max-bytes'),
  )
  it.runIf(spec.iconPadding)('fails missing padding', () => expect(rules(spec, { padding: 0 })).toContain('padding'))
  it.runIf(spec.forbid.includes('device'))('fails a device', () =>
    expect(rules(spec, { hasDevice: true })).toContain('forbid-device'),
  )
  it.runIf(spec.forbid.includes('scene3d'))('fails 3D', () =>
    expect(rules(spec, { hasScene3d: true })).toContain('forbid-3d'),
  )
  it.runIf(spec.textPolicy === 'avoid')('warns about text', () =>
    expect(rules(spec, { hasText: true })).toContain('text'),
  )
  it.runIf(spec.maxTextFraction)('warns about too much text', () =>
    expect(rules(spec, { textFraction: 0.5 })).toContain('text-fraction'),
  )
  it('checks counts', () => {
    expect(validateCount(spec, spec.count.min)).toEqual([])
    if (spec.count.min > 0) expect(validateCount(spec, spec.count.min - 1)[0]?.rule).toBe('count-min')
    if (spec.count.max !== null) expect(validateCount(spec, spec.count.max + 1)[0]?.rule).toBe('count-max')
  })
})

describe('screenshots per platform', () => {
  const untagged: { id: number; platform?: 'android' }[] = [{ id: 1 }]
  it('lets browser stores use an untagged screenshot', () =>
    expect(pickForPlatform(untagged, 'firefox')).toBe(untagged[0]))
  it('never gives Apple or Android an untagged or foreign one', () => {
    expect(pickForPlatform(untagged, 'iphone')).toBeUndefined()
    expect(pickForPlatform([{ platform: 'android' as const }], 'iphone')).toBeUndefined()
  })
})
