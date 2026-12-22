import { kits } from '@assetkit/kits'
import { LayerEdit, parseProduct } from '@assetkit/schema'
import { TemplateSchema, templatesFor } from '@assetkit/templates'
import { describe, expect, it } from 'vitest'
import { emptyDocument, isChanged, plan, savedTemplate, withoutChanges } from './index'

const product = parseProduct({
  id: 'p',
  schemaVersion: 2,
  revision: 0,
  name: 'N',
  tagline: 'T',
  types: ['android'],
  brand: { primary: '#112233', accent: '#445566' },
  assets: [],
  documents: {},
})

describe.each(kits.map((k) => [k.id, k] as const))('a template saved from %s', (_, kit) => {
  const template = templatesFor(kit.id)[1]!
  const all = Object.entries(template.artifacts).flatMap(([a, scenes]) =>
    scenes.map((s) => ({ key: `${a}/${s.id}`, layers: s.layers.map((l) => l.id) })),
  )
  const edit = LayerEdit.parse({ dx: 0.1, dy: -0.05, scale: 1.3, stretchX: 0.8, rotation: 7, color: '#abcdef' })
  const hiddenIn = all.find((s) => s.layers.length > 1)!
  const doc = {
    ...emptyDocument(template.id),
    texts: { 'head.1': 'Secret words' },
    theme: { [template.id]: { ground: '#010203', font: 'fraunces' } },
    layers: {
      [template.id]: Object.fromEntries([
        ...all.flatMap((s) => s.layers.map((l) => [`${s.key}/${l}`, edit])),
        [`${hiddenIn.key}/${hiddenIn.layers[0]}`, { ...edit, hidden: true }],
      ]),
    },
    order: { [template.id]: Object.fromEntries(all.map((s) => [s.key, [...s.layers].reverse()])) },
  }
  const saved = savedTemplate(kit, template, doc, { id: 'my-one', name: 'One' })

  it('is a valid template', () => expect(TemplateSchema.parse(saved)).toEqual(saved))
  it('draws exactly what was on the canvas', () => {
    const scenes = (p: ReturnType<typeof plan>) =>
      p.artifacts.flatMap((a) =>
        a.scenes.map(({ job }) => ({
          key: job.key,
          theme: job.theme,
          layers: job.scene.layers.filter((l) => !job.hidden.includes(l.id)),
        })),
      )
    const clean = { ...withoutChanges(doc, template.id), templateId: 'my-one' }
    expect(scenes(plan(product, kit, saved, clean))).toEqual(scenes(plan(product, kit, template, doc)))
  })
  it('holds no words of the product', () => expect(JSON.stringify(saved)).not.toContain('Secret'))
  it('leaves the original as it came once the changes are dropped', () => {
    expect(isChanged(doc, template.id)).toBe(true)
    expect(isChanged(withoutChanges(doc, template.id), template.id)).toBe(false)
    expect(withoutChanges(doc, template.id).texts).toEqual(doc.texts)
  })
})
