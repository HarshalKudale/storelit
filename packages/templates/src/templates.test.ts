import { kits } from '@assetkit/kits'
import { DEVICES } from '@assetkit/schema'
import { describe, expect, it } from 'vitest'
import { templates, templatesFor } from './index'

it('every kit has at least five templates, with their own ids and names', () => {
  for (const kit of kits) {
    const mine = templatesFor(kit.id)
    expect(mine.length, kit.id).toBeGreaterThanOrEqual(5)
    expect(new Set(mine.map((t) => t.id)).size).toBe(mine.length)
    expect(new Set(mine.map((t) => t.name)).size).toBe(mine.length)
  }
})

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
  it('gives every path its shape', () => {
    const layers = Object.values(template.artifacts).flatMap((scenes) => scenes.flatMap((s) => s.layers))
    for (const l of layers) if (l.type === 'shape') expect(l.shape === 'path', l.id).toBe(l.d !== undefined)
  })
  it('uses no more frames than the store takes', () => {
    for (const { id, count } of kit.artifacts) {
      const frames = template.artifacts[id]!.reduce((n, s) => n + s.span, 0)
      expect(frames, id).toBeGreaterThanOrEqual(count.min)
      expect(frames, id).toBeLessThanOrEqual(count.max ?? Number.POSITIVE_INFINITY)
    }
  })
  it('keeps words of one number with the screenshot of that number', () => {
    for (const scene of Object.values(template.artifacts).flat()) {
      const slots = scene.layers.flatMap((l) => (l.type === 'screen' ? [l.slot.split('.')[1]] : []))
      for (const l of scene.layers)
        if (l.type === 'text' && l.text.startsWith('sub.')) expect(slots, scene.id).toContain(l.text.split('.')[1])
    }
  })
  it('shows each screenshot once, in one piece, and never one half above another', () => {
    for (const [id, scenes] of Object.entries(template.artifacts)) {
      const { width, height } = kit.artifacts.find((a) => a.id === id)!.size
      for (const scene of scenes) {
        const screens = scene.layers.flatMap((l) => (l.type === 'screen' ? [l] : []))
        expect(new Set(screens.map((l) => l.slot)).size, `${id}/${scene.id}`).toBe(screens.length)
        const boxes = screens.map((l) => {
          const h = l.h ?? (l.w * (height > width * 1.5 ? 2.1 : height > width ? 1.33 : 0.67) * width) / height
          return l.anchor === 'bottom' ? { top: l.y - h, foot: l.y } : { top: l.y, foot: l.y + h }
        })
        const above = boxes.some((b) => b.top < 0 && b.foot <= 1)
        const below = boxes.some((b) => b.foot > 1 && b.top >= 0)
        expect(above && below, `${id}/${scene.id}`).toBe(false)
      }
    }
  })
  it('keeps to the store rules', () => {
    for (const artifact of kit.artifacts) {
      const layers = template.artifacts[artifact.id]!.flatMap((s) => s.layers)
      if (artifact.forbid.includes('device'))
        expect(layers.filter((l) => l.type === 'screen' && (l.frame !== 'plain' || l.pose || l.device))).toEqual([])
      // An Android listing shows Android devices.
      if (kit.screenshots === 'android')
        for (const l of layers) if (l.type === 'screen' && l.device) expect(DEVICES[l.device].of).not.toBe('apple')
      if (artifact.textPolicy === 'avoid') expect(layers.filter((l) => l.type === 'text')).toEqual([])
    }
  })
})
