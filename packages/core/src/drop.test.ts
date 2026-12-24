import { films, scenes } from '@storelit/films'
import { kitById, MOCKUPS } from '@storelit/kits'
import { type Asset, type Product, parseProduct, SCHEMA_VERSION } from '@storelit/schema'
import { templatesFor } from '@storelit/templates'
import { describe, expect, it } from 'vitest'
import {
  emptyDocument,
  filmDocument,
  filmOf,
  placeKey,
  placeOfSlot,
  plan,
  planFilm,
  planScene,
  type Target,
  templateOf,
  withAssetOn,
  withDropped,
  withStudioDocument,
} from './index'

let made = 0
const file = (name: string, more: Partial<Asset> = {}): Asset => {
  const hash = String(++made).padStart(64, '0')
  return {
    id: `id-${made}`,
    kind: 'screenshot',
    orientation: 'portrait',
    hash,
    file: `${hash}.png`,
    name,
    mime: 'image/png',
    width: 1080,
    height: 2400,
    ...more,
  }
}
const logo = (name = 'logo.png') => file(name, { kind: 'logo', orientation: 'square', width: 512, height: 512 })
const video = () => file('clip.mp4', { kind: 'recording', mime: 'video/mp4' })
const product = (assets: Asset[] = [], types = ['android']): Product =>
  parseProduct({
    id: 'p',
    schemaVersion: SCHEMA_VERSION,
    revision: 0,
    name: 'N',
    tagline: '',
    types,
    brand: { primary: '#111111', accent: '#222222' },
    assets,
    documents: {},
    cinematics: {},
  })

/** The first device of the nth picture of a kit's first artifact with devices, as the canvas aims at it. */
function on(kitId: string, nth: number, p: Product) {
  const kit = kitId === MOCKUPS.id ? MOCKUPS : kitById(kitId)!
  const template = kitId === MOCKUPS.id ? templateOf(p, kit)! : templatesFor(kitId)[0]!
  const artifact = kit.artifacts.find((a) => a.role === 'screenshot' || a.role === 'mockup')!
  const scene = template.artifacts[artifact.id]![nth - 1]!
  const layer = scene.layers.find((l) => l.type === 'screen')!
  const { slot } = layer as Extract<typeof layer, { type: 'screen' }>
  const key = placeKey(template, artifact, scene.id, slot)
  const target: Target = { on: 'picture', kit, templateId: template.id, artifact, slot, key }
  const shown = (now: Product) => {
    const doc = now.documents[kit.id] ?? emptyDocument(template.id)
    const { scenes } = plan(now, kit, template, doc).artifacts.find((a) => a.artifact.id === artifact.id)!
    return scenes[nth - 1]!.job.screens[layer.id]
  }
  return { target, shown }
}

describe('a file dropped on a picture', () => {
  it('joins the project and is shown there', () => {
    const old = [file('a.png'), file('b.png')]
    const { target, shown } = on('play-store', 1, product(old))
    const next = file('c.png')
    const { product: now, why } = withDropped(product(old), next, old, target)
    expect(why).toBeUndefined()
    expect(now.assets.map((a) => a.name)).toEqual(['a.png', 'b.png', 'c.png'])
    expect(shown(now)).toBe(next.hash)
  })
  it('is only shown when it is there already, whatever it was marked as since', () => {
    const old = [file('a.png'), file('b.png', { platform: 'android' })]
    const { target, shown } = on('play-store', 1, product(old))
    const again = { ...old[1]!, id: 'another' }
    for (const one of [again, { ...again, platform: undefined }]) {
      const { product: now, replaced } = withDropped(product(old), one, old, target)
      expect(replaced).toBe(false)
      expect(now.assets).toEqual(old)
      expect(shown(now)).toBe(old[1]!.hash)
    }
  })
  it('takes the place of its older version, and is shown', () => {
    const old = [file('a.png'), file('b.png')]
    const { target, shown } = on('play-store', 1, product(old))
    const newer = file('b.png')
    const { product: now, replaced } = withDropped(product(old), newer, old, target)
    expect(replaced).toBe(true)
    expect(now.assets.map((a) => [a.id, a.hash])).toEqual([
      [old[0]!.id, old[0]!.hash],
      [old[1]!.id, newer.hash],
    ])
    expect(shown(now)).toBe(newer.hash)
  })
  it('is only added, and says why, where the picture cannot show it', () => {
    const old = [file('a.png')]
    const both = ['android', 'ios']
    for (const [dropped, types, word] of [
      [video(), ['android'], 'recording'],
      [logo(), ['android'], 'logo'],
      [file('x.png', { platform: 'ios' }), both, 'iOS'],
    ] as const) {
      const before = product(old, [...types])
      const { target, shown } = on('play-store', 1, before)
      const { product: now, why } = withDropped(before, dropped, old, target)
      expect(why).toContain(`“${dropped.name}”`)
      expect(why).toContain(word)
      expect(now.assets).toHaveLength(2)
      expect(now.documents).toEqual({})
      expect(shown(now)).toBe(shown(before))
    }
  })
  it('stays on the mockup that was on show, though others could be first on the list now', () => {
    const before = product([], ['desktop'])
    const { target, shown } = on(MOCKUPS.id, 1, before)
    const phone = file('phone.png', { platform: 'android' })
    const { product: now } = withDropped(before, phone, [], target)
    expect(now.documents[MOCKUPS.id]!.templateId).toBe((target as { templateId: string }).templateId)
    expect(shown(now)).toBe(phone.hash)
  })
})

describe('a file dropped on the logo', () => {
  it('becomes the logo when it looks like one', () => {
    const [old, next] = [logo('old.png'), logo('new.png')]
    const before = { ...product([old]), brand: { ...product().brand, logoAssetId: old.id } }
    expect(withDropped(before, next, [old], { on: 'logo' }).product.brand.logoAssetId).toBe(next.id)
  })
  it('leaves it alone when it is a screenshot', () => {
    const old = logo()
    const before = { ...product([old]), brand: { ...product().brand, logoAssetId: old.id } }
    const { product: now, why } = withDropped(before, file('shot.png'), [old], { on: 'logo' })
    expect(now.brand.logoAssetId).toBe(old.id)
    expect(now.assets).toHaveLength(2)
    expect(why).toContain('does not look like a logo')
  })
})

describe('a file dropped on a film or a realistic mockup', () => {
  it('plays on that screen, in the film that was on show', () => {
    const before = product([], ['desktop'])
    const film = filmOf(before)
    const slot = film.devices[0]!.slot
    const clip = video()
    const place = placeOfSlot(film, before.cinematics, slot)
    const { product: now } = withDropped(before, clip, [], {
      on: 'film',
      film,
      slot,
      place: { ...place, shown: place.own },
    })
    expect(filmOf(now).id).toBe(film.id)
    expect(planFilm(now, film, filmDocument(now)).media[slot]?.id).toBe(clip.id)
  })
  it('does not bring back a film that someone left meanwhile', () => {
    const [first, second] = [films[0]!, films[1]!]
    const before = { ...product(), cinematics: { ...product().cinematics, filmId: second.id } }
    const { product: now } = withDropped(before, video(), [], {
      on: 'film',
      film: first,
      slot: first.devices[0]!.slot,
    })
    expect(now.cinematics.filmId).toBe(second.id)
  })
  it('is on one device of a scene, and leaves the films and the choice of mockup alone', () => {
    const scene = scenes.find((s) => s.id === 'clay-trio')!
    const old = [file('a.png'), file('b.png'), file('c.png')]
    const before = withStudioDocument(product(old), { ...product().cinematics, filmId: scene.id })
    const next = file('d.png')
    const { product: now } = withDropped(before, next, old, { on: 'film', film: scene, slot: 'phone.2' })
    const names = Object.values(planScene(now, scene).media).map((a) => a?.name)
    expect(names).toEqual(['a.png', 'd.png', 'c.png'])
    expect(now.documents).toEqual(before.documents)
    expect(now.cinematics.filmId).toBe('')
  })
  it('is not put there when it is a logo', () => {
    const film = films[0]!
    const slot = film.devices[0]!.slot
    const { product: now, why } = withDropped(product(), logo(), [], { on: 'film', film, slot })
    expect(now.assets).toHaveLength(1)
    expect(now.cinematics.slots).toEqual({})
    expect(why).toContain('looks like a logo')
  })
})

it('shows a capture of the project where it is dragged', () => {
  const old = [file('a.png'), file('b.png')]
  const { target, shown } = on('play-store', 1, product(old))
  expect(shown(withAssetOn(product(old), target, old[1]!.id).product)).toBe(old[1]!.hash)
  expect(withAssetOn(product(old), target, 'gone').product).toEqual(product(old))
})
