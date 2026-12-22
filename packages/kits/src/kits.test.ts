import { describe, expect, it } from 'vitest'
import { type Artifact, type FileFacts, kits, kitsFor, validateCount, validateFile } from './index'

const good = (spec: Artifact): FileFacts => ({
  isPng: true,
  ...spec.size,
  alpha: spec.alpha,
  bytes: 1000,
  padding: spec.iconPadding,
  hasText: false,
  hasDevice: false,
  textFraction: 0,
})
const rules = (spec: Artifact, facts: Partial<FileFacts>) =>
  validateFile(spec, { ...good(spec), ...facts })
    .filter((i) => i.level !== 'reminder')
    .map((i) => i.rule)

describe.each(kits.flatMap((k) => k.artifacts.map((a) => [`${k.id}/${a.id}`, a] as const)))('%s', (_, spec) => {
  it('passes a correct file', () => expect(rules(spec, {})).toEqual([]))
  it('fails wrong format, size and alpha', () => {
    expect(rules(spec, { isPng: false })).toContain('format')
    expect(rules(spec, { width: spec.size.width + 1 })).toContain('size')
    expect(rules(spec, { alpha: !spec.alpha })).toContain('alpha')
  })
  it.runIf(spec.maxBytes)('fails a big file', () =>
    expect(rules(spec, { bytes: spec.maxBytes! + 1 })).toContain('max-bytes'),
  )
  it.runIf(spec.iconPadding)('fails missing padding', () => expect(rules(spec, { padding: 0 })).toContain('padding'))
  it.runIf(spec.forbid.includes('device'))('fails a device', () =>
    expect(rules(spec, { hasDevice: true })).toContain('forbid-device'),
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

it('shows only the kits of the product types', () => expect(kitsFor(['ios']).map((k) => k.id)).toEqual(['app-store']))
