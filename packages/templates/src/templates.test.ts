import { kits } from '@assetkit/kits'
import { describe, expect, it } from 'vitest'
import { templates, templatesFor } from './index'

it('every kit has a template and every template a kit', () => {
  for (const kit of kits) expect(templatesFor(kit.id).length, kit.id).toBeGreaterThan(0)
  for (const t of templates) expect(kits.map((k) => k.id)).toContain(t.kit)
})

describe.each(templates.map((t) => [`${t.kit}/${t.id}`, t] as const))('%s', (_, template) => {
  const kit = kits.find((k) => k.id === template.kit)!
  it('covers every artifact of its kit and no other', () =>
    expect(Object.keys(template.artifacts).sort()).toEqual(kit.artifacts.map((a) => a.id).sort()))
  it('has unique ids', () => {
    for (const scenes of Object.values(template.artifacts)) {
      expect(new Set(scenes.map((s) => s.id)).size).toBe(scenes.length)
      for (const s of scenes) expect(new Set(s.layers.map((l) => l.id)).size).toBe(s.layers.length)
    }
  })
  it('keeps to the store rules', () => {
    for (const artifact of kit.artifacts) {
      const layers = template.artifacts[artifact.id]!.flatMap((s) => s.layers)
      if (artifact.forbid.includes('device'))
        expect(layers.filter((l) => l.type === 'screen' && l.frame !== 'plain')).toEqual([])
      if (artifact.textPolicy === 'avoid') expect(layers.filter((l) => l.type === 'text')).toEqual([])
    }
  })
})
