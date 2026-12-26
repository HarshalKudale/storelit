import { type Kit, kitById, kits } from '@storelit/kits'
import { type Asset, FilmDocument, type Product, parseProduct } from '@storelit/schema'
import { designs, templatesFor } from '@storelit/templates'
import { describe, expect, it } from 'vitest'
import { artFor, pieceSlot, piecesOf } from './art'
import { emptyDocument, plan } from './index'

const file = (id: string, more: Partial<Asset> = {}): Asset => ({
  id,
  kind: 'screenshot',
  orientation: 'portrait',
  hash: id.padStart(64, '0'),
  file: `${id.padStart(64, '0')}.png`,
  name: `${id}.png`,
  mime: 'image/png',
  width: 1080,
  height: 2400,
  ...more,
})
const piece = (id: string, from: string) => file(id, { kind: 'art', from, at: [0.1, 0.2, 0.8, 0.1] })
const product = (assets: Asset[], types: string[]): Product =>
  parseProduct({
    id: 'p',
    schemaVersion: 3,
    revision: 0,
    name: 'N',
    tagline: 'T',
    types,
    brand: { primary: '#112233', accent: '#445566', logoAssetId: 'f0' },
    assets: [file('f0', { kind: 'logo', width: 512, height: 512, orientation: 'square' }), ...assets],
    documents: {},
    cinematics: FilmDocument.parse({}),
  })

describe('art of the product', () => {
  const all = product(
    [file('a1'), file('a2'), piece('b1', 'a1'), piece('b2', 'a1'), file('c1', { kind: 'art', name: 'Leaf.svg' })],
    ['android'],
  )
  const on = (slot: string) => all.assets.find((a) => a.id === slot.replace('screen.', 'a'))
  it('is a piece of the capture on a screen, by its number', () => {
    expect(pieceSlot('piece.3.2')).toBe('screen.3')
    expect(pieceSlot('leaf')).toBeUndefined()
    expect(piecesOf(all, 'a1').map((a) => a.id)).toEqual(['b1', 'b2'])
    expect(artFor(all, 'piece.1', on)?.id).toBe('b1')
    expect(artFor(all, 'piece.1.2', on)?.id).toBe('b2')
    expect(artFor(all, 'piece.2', on)).toBeUndefined()
  })
  it('is a file by its name, with or without its ending', () => {
    for (const name of ['leaf', 'Leaf.svg', 'leaf.png']) expect(artFor(all, name, on)?.id).toBe('c1')
    expect(artFor(all, 'b1', () => undefined)?.id).toBe('b1')
    expect(artFor(all, 'a1', on)).toBeUndefined()
  })
  it('is left out where there is none, and the picture is made all the same', () => {
    const kit = kitById('play-store')!
    const template = templatesFor(kit.id).find((t) => t.id === 'loud')!
    const scenes = plan(all, kit, template, emptyDocument(template.id)).artifacts[0]!.scenes
    const kinds = (n: number) => scenes[n]!.job.scene.layers.filter((l) => l.type === 'art').map((l) => l.id)
    expect(kinds(0).length).toBeGreaterThan(0)
    expect(kinds(1)).toEqual([])
    expect(scenes[1]!.frames[0]!.file).toBeDefined()
  })
})

describe('a product with few captures', () => {
  /** Captures that suit a kit. */
  const few = (kit: Kit, count: number) => {
    const phone = kit.screenshots === 'android' || kit.screenshots === 'ios'
    const size = phone ? {} : { width: 1600, height: 1000, orientation: 'landscape' as const }
    const shots = Array.from({ length: count }, (_, i) => file(`a${i + 1}`, size))
    return product(shots, [phone ? kit.screenshots! : (kit.productTypes.find((t) => t !== 'any') ?? 'web')])
  }
  it.each(designs.map((d) => d.id))('gets every banner and link picture from "%s"', (id) => {
    for (const kit of kits)
      for (const count of [1, 2, 3]) {
        const template = templatesFor(kit.id).find((t) => t.id === id)!
        const { artifacts } = plan(few(kit, count), kit, template, emptyDocument(id))
        for (const a of artifacts.filter((a) => a.artifact.role === 'graphic'))
          for (const s of a.scenes) expect(s.frames[0]!.missing, `${kit.id}/${s.job.key} with ${count}`).toBeUndefined()
      }
  })
})
