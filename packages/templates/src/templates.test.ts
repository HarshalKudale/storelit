import { MOCKUPS, kits as stores } from '@storelit/kits'
import { DEVICES, shapeOf } from '@storelit/schema'
import { describe, expect, it } from 'vitest'
import { templates, templatesFor } from './index'

/** Mockup presets are templates too, and keep to the same rules. */
const kits = [...stores, MOCKUPS]

it('every kit has at least five templates, with their own ids and names', () => {
  for (const kit of kits) {
    const mine = templatesFor(kit.id)
    expect(mine.length, kit.id).toBeGreaterThanOrEqual(5)
    expect(new Set(mine.map((t) => t.id)).size).toBe(mine.length)
    // One for the other screen of a foldable is the same mockup, so it has the same name.
    const other = (id: string | undefined) => mine.find((t) => t.id === id)
    for (const t of mine.filter((t) => t.otherScreen)) expect(other(t.otherScreen)?.name).toBe(t.name)
    const names = mine.filter((t, i) => mine.findIndex((o) => o.id === t.otherScreen) < i).map((t) => t.name)
    const pairs = mine.filter((t) => t.otherScreen).length / 2
    expect(new Set(names).size).toBe(mine.length - pairs)
  }
})

it('every kit has a template and every template a kit', () => {
  for (const kit of kits) expect(templatesFor(kit.id).length, kit.id).toBeGreaterThan(0)
  for (const t of templates) expect(kits.map((k) => k.id)).toContain(t.kit)
})

it('lists only devices that exist, and offers the App Store a way without one', () => {
  for (const kit of stores) for (const id of kit.devices ?? []) expect(Object.keys(DEVICES), kit.id).toContain(id)
  const screens = (id: string) =>
    Object.values(templatesFor('app-store').find((t) => t.id === id)!.artifacts).flatMap((scenes) =>
      scenes.flatMap((s) => s.layers.filter((l) => l.type === 'screen')),
    )
  expect(screens('no-device').every((l) => l.frame === 'plain' && !l.pose && !l.device)).toBe(true)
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
      for (const l of layers) {
        if (l.type !== 'screen' || l.frame === 'plain' || (!l.device && !l.pose)) continue
        const device = l.device ?? (l.frame === 'phone' ? 'phone' : 'window')
        // A kit without a list of its own serves every platform: there the capture decides, starting from plain devices.
        if (kit.devices) expect(kit.devices, `${artifact.id}/${l.id}`).toContain(device)
        else expect(DEVICES[device].of, `${artifact.id}/${l.id}`).not.toBe('apple')
        // Apple objects most to its products lying down or seen from the side.
        if (kit.id === 'app-store') expect(l.pose, `${artifact.id}/${l.id}`).toEqual({ yaw: 0, pitch: 0, spin: 0 })
      }
      if (artifact.textPolicy === 'avoid') expect(layers.filter((l) => l.type === 'text')).toEqual([])
    }
  })
})

describe.each(templatesFor(MOCKUPS.id).map((t) => [t.id, t] as const))('mockup %s', (_, preset) => {
  const pictures = Object.entries(preset.artifacts)
  it('is one picture in each size, without words', () => {
    for (const [id, scenes] of pictures) {
      expect(scenes, id).toHaveLength(1)
      expect(scenes[0]!.span).toBe(1)
      expect(scenes[0]!.layers.filter((l) => l.type === 'text')).toEqual([])
    }
  })
  it('puts every screenshot on a solid device, in a box, in a slot named after its kind of screen', () => {
    for (const [id, [scene]] of pictures) {
      const screens = scene!.layers.flatMap((l) => (l.type === 'screen' ? [l] : []))
      expect(screens.length, id).toBeGreaterThan(0)
      for (const l of screens) {
        expect(l.pose && l.device && l.h, `${id}/${l.id}`).toBeTruthy()
        expect(l.slot, `${id}/${l.id}`).toMatch(new RegExp(`^${shapeOf(l.device!)}\\.[1-9]$`))
      }
    }
  })
  it('shows the same devices in every size', () => {
    const slots = pictures.map(([, [s]]) =>
      s!.layers.flatMap((l) => (l.type === 'screen' ? [`${l.slot} ${l.device}`] : [])),
    )
    for (const list of slots) expect(list.sort()).toEqual(slots[0]!.sort())
  })
})
