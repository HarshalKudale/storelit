import { kitById, kits } from '@storelit/kits'
import { describe, expect, it } from 'vitest'
import { Design, designs, TALL, templateFrom, templates, WIDE } from './index'

const theme = { ground: '#f7f4ea', ink: '#173527', accent: '#d9764a', alt: '#2f6b4a' }
const design = (more: object = {}) => Design.parse({ id: 'my-own', name: 'Own', theme, ...more })
const play = kitById('play-store')!
const phones = (more: object, kit = play) => templateFrom(design(more), kit).artifacts.phone!

describe('a design', () => {
  it('gives every kit a template, with nothing but colours', () => {
    for (const kit of kits) {
      const { artifacts } = templateFrom(design(), kit)
      expect(Object.keys(artifacts).sort(), kit.id).toEqual(kit.artifacts.map((a) => a.id).sort())
    }
  })
  it('can be put together from every shot, in every kit', () => {
    for (const shot of TALL) for (const kit of kits) templateFrom(design({ tall: [shot] }), kit)
    for (const shot of WIDE) for (const kit of kits) templateFrom(design({ wide: [shot] }), kit)
  })
  it('is there for every template of ours that has one, and says no more than a page', () => {
    for (const d of designs) {
      for (const kit of kits) expect(templates.some((t) => t.kit === kit.id && t.id === d.id)).toBe(true)
      expect(JSON.stringify(d).length, d.id).toBeLessThan(9000)
    }
  })
  it('leaves no hole in a thumbnail that the store wants without transparency', () => {
    for (const kit of kits)
      for (const a of kit.artifacts.filter((a) => a.role === 'icon' && !a.alpha))
        for (const made of [templateFrom(design(), kit), ...templates.filter((t) => t.kit === kit.id)])
          for (const s of made.artifacts[a.id]!) expect(s.ground, `${kit.id}/${made.id}/${a.id}`).toBeTruthy()
  })
  it('shows each picture its own piece of a row, which goes on in the next one', () => {
    const line = { type: 'shape', shape: 'rect', x: 0.5, w: 1, y: 0.9, h: 0.1, color: 'accent' }
    const [first, second, third] = phones({ row: [line] })
    const at = (s: typeof first) => s!.layers.find((l) => l.id === 'row')
    expect(at(first)).toMatchObject({ x: 0.5, w: 1, y: 0.9, h: 0.1 })
    expect(at(second)).toMatchObject({ x: -0.5, w: 1 })
    expect(at(third)).toBeUndefined()
  })
  it('keeps a drawing of the row in proportion where more of it is seen', () => {
    const leaf = { type: 'art', art: 'leaf', x: 0, w: 0.6, y: 0.6, h: 0.3 }
    const shape = (kitId: string, artifact: string) => {
      const kit = kitById(kitId)!
      const { width, height } = kit.artifacts.find((a) => a.id === artifact)!.size
      const l = templateFrom(design({ row: [leaf] }), kit).artifacts[artifact]![0]!.layers.find((l) => l.id === 'row')!
      return (l.w * width) / (l.h! * height)
    }
    const phone = shape('app-store', 'iphone-large')
    expect(shape('app-store', 'ipad-13') / phone).toBeCloseTo(1, 0)
    expect(shape('chrome-web-store', 'screenshot') / phone).toBeCloseTo(1, 0)
  })
  it('puts art of the product where a prop is, by its height above the lower edge', () => {
    const [first] = phones({ props: [[{ art: 'shoe', x: 0.5, up: 0.4, w: 0.4 }]] })
    const shoe = first!.layers.find((l) => l.id === 'art')!
    const { width, height } = play.artifacts.find((a) => a.id === 'phone')!.size
    const middle = (1 - (shoe.y + shoe.h! / 2)) * height
    expect(middle / width).toBeCloseTo(0.4, 1)
  })
  it('needs one screen for a picture, and does without the others', () => {
    for (const t of templates.filter((t) => designs.some((d) => d.id === t.id)))
      for (const s of Object.values(t.artifacts).flat()) {
        const screens = s.layers.filter((l) => l.type === 'screen')
        if (screens.length) expect(screens.filter((l) => !l.optional).length, `${t.kit}/${t.id}/${s.id}`).toBe(1)
      }
  })
  it('refuses what is neither an object of ours nor a file of the product, and pieces of a capture as props', () => {
    const with_ = (prop: object) => () => design({ props: [[{ x: 0.5, up: 0.5, w: 0.2, ...prop }]] })
    expect(with_({})).toThrow()
    expect(with_({ thing: 'star', art: 'leaf' })).toThrow()
    expect(with_({ art: 'piece.1' })).toThrow()
    expect(with_({ art: 'leaf' })).not.toThrow()
  })
})
