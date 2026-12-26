import { type Artifact, kitById, kits } from '@storelit/kits'
import { type Asset, FilmDocument, type KitDocument, NO_EDIT, type Product, parseProduct } from '@storelit/schema'
import { templatesFor } from '@storelit/templates'
import { describe, expect, it } from 'vitest'
import {
  allowedOn,
  assetForSlot,
  candidates,
  emptyDocument,
  kitState,
  plan,
  readTemplate,
  savedTemplate,
  slotKey,
  themeFor,
  withAsset,
  withScreen,
} from './index'

const shot = (n: number, width = 1080, height = 2400, extra: Partial<Asset> = {}): Asset => ({
  id: `a${n}`,
  kind: 'screenshot',
  orientation: width > height ? 'landscape' : 'portrait',
  hash: String(n).padStart(64, '0'),
  file: `${String(n).padStart(64, '0')}.png`,
  name: `shot-${n}.png`,
  mime: 'image/png',
  width,
  height,
  ...extra,
})
const logo: Asset = { ...shot(99, 512, 512), id: 'logo', kind: 'logo', orientation: 'square', name: 'logo.png' }
const product = (assets: Asset[], types = ['android']): Product =>
  parseProduct({
    id: 'p',
    schemaVersion: 3,
    revision: 0,
    name: 'N',
    tagline: 'T',
    types,
    brand: { primary: '#112233', accent: '#445566', logoAssetId: 'logo' },
    assets: [logo, ...assets],
    documents: {},
    cinematics: FilmDocument.parse({}),
  })

const play = kitById('play-store')!
const named = (id: string) => templatesFor('play-store').find((t) => t.id === id)!
const field = named('field-notes')
const phone = play.artifacts[0]!
const frames = (p: Product, doc = emptyDocument(field.id)) =>
  plan(p, play, field, doc).artifacts[0]!.scenes.flatMap((s) => s.frames)

describe('plan', () => {
  const five = product([1, 2, 3, 4, 5].map((n) => shot(n)))
  it('fills slots in the order added and never repeats a screenshot', () => {
    expect(frames(five).map((f) => f.missing ?? 'ok')).toEqual([
      'ok',
      'ok',
      'ok',
      'ok',
      'needs a screenshot',
      'needs a screenshot',
      'needs a screenshot',
      'needs a screenshot',
    ])
    expect(
      frames(five)
        .filter((f) => f.file)
        .map((f) => f.file),
    ).toEqual(['phone-01.png', 'phone-02.png', 'phone-03.png', 'phone-04.png'])
  })
  const eight = product([1, 2, 3, 4, 5, 6, 7, 8].map((n) => shot(n)))
  it('exports a spread as two files, or not at all', () => {
    expect(frames(eight).filter((f) => f.file)).toHaveLength(8)
    const off = frames(eight, { ...emptyDocument(field.id), disabled: ['phone/s6#1'] })
    expect(off.filter((f) => f.id.startsWith('phone/s6')).map((f) => f.file)).toEqual([undefined, undefined])
  })
  it('changing one slot changes only that slot', () => {
    const doc = { ...emptyDocument(field.id), slots: { 'phone:screen.6': 'a1' } }
    for (const n of [1, 2, 3, 4, 5, 7, 8])
      expect(assetForSlot(play, eight, phone, doc, `screen.${n}`)?.id).toBe(`a${n}`)
    expect(assetForSlot(play, eight, phone, doc, 'screen.6')?.id).toBe('a1')
  })
  it('keeps words across templates and position edits with their own template', () => {
    const doc = {
      ...emptyDocument(field.id),
      texts: { 'head.1': 'Hello' },
      layers: { [field.id]: { 'phone/s1/headline': { ...NO_EDIT, dx: 0.1 } } },
    }
    const other = named('night-run')
    const job = (t: typeof field) => plan(five, play, t, doc).artifacts[0]!.scenes[0]!.job
    expect(job(other).texts['head.1']).toBe('Hello')
    const x = (t: typeof field) => t.artifacts.phone![0]!.layers.find((l) => l.id === 'headline')!.x
    const drawn = (t: typeof field) => job(t).scene.layers.find((l) => l.id === 'headline')!.x
    expect(drawn(field)).toBeCloseTo(x(field) + 0.1)
    expect(drawn(other)).toBe(x(other))
  })
  it('never shows another platform’s screenshots, even when chosen', () => {
    const both = product([shot(1, 1080, 2400, { platform: 'android' }), shot(2)], ['android', 'ios'])
    const ios = kitById('app-store')!
    const artifact = ios.artifacts[0]!
    expect(assetForSlot(ios, both, artifact, emptyDocument(''), 'screen.1')).toBeUndefined()
    expect(
      assetForSlot(ios, both, artifact, { ...emptyDocument(''), slots: { 'screen.1': 'a1' } }, 'screen.1'),
    ).toBeUndefined()
  })
  const three = ['android', 'ios', 'chrome-extension']
  const chrome = kitById('chrome-web-store')!
  const wide = chrome.artifacts[0]!
  const mixed = product([shot(1, 1080, 2400, { platform: 'android' }), shot(2), shot(3, 1280, 800)], three)
  it('lets a browser kit use untagged files, and keeps phone captures out of desktop frames', () => {
    const open = { ...wide, screenAspect: undefined }
    expect(candidates(chrome, mixed, open).map((a) => a.id)).toEqual(['a3'])
    expect(
      candidates(chrome, product([shot(2), shot(3, 1280, 800)], ['chrome-extension']), open).map((a) => a.id),
    ).toEqual(['a3', 'a2'])
  })
  it('lets a launch-site kit use tagged files', () => {
    expect(allowedOn({ ...chrome, productTypes: ['any'] }, mixed, mixed.assets[1]!)).toBe(true)
    expect(allowedOn(chrome, mixed, mixed.assets[1]!)).toBe(false)
  })
  it('does not move earlier screenshots when a file is added', () => {
    const before = product([shot(5), shot(6)])
    const after = { ...before, assets: [...before.assets, shot(1)] }
    expect(candidates(play, after, phone).map((a) => a.id)).toEqual(['a5', 'a6', 'a1'])
  })
  it('changing the screenshot of one device changes no other device, in any template', () => {
    for (const kit of kits) {
      const [lo, hi] = [0.4, 2]
      const android = kit.screenshots === 'android' ? 'android' : kit.screenshots === 'ios' ? 'ios' : undefined
      const all = [1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => shot(n, 1200, 1200, android ? { platform: android } : {}))
      const plain = product([...all, shot(99, 1200, 1200, android ? { platform: android } : {})], kit.productTypes)
      const open = {
        ...kit,
        artifacts: kit.artifacts.map((a) => ({ ...a, screenAspect: [lo, hi] as [number, number] })),
      }
      for (const template of templatesFor(kit.id)) {
        const shown = (doc: KitDocument, one: Product) =>
          Object.fromEntries(
            plan(one, open, template, doc).artifacts.flatMap((a) =>
              a.scenes.flatMap(({ job }) =>
                Object.entries(job.screens).map(([id, hash]) => [`${job.key}/${id}`, hash]),
              ),
            ),
          )
        for (const artifact of open.artifacts) {
          // Pictures of a folding phone's screens take only captures from those.
          const { screen } = artifact
          const from = screen === 'cover' || screen === 'inner' ? { screen } : {}
          const one = { ...plain, assets: plain.assets.map((a) => (a.kind === 'logo' ? a : { ...a, ...from })) }
          const before = shown(emptyDocument(template.id), one)
          const scenes = template.artifacts[artifact.id] ?? []
          for (const s of scenes)
            for (const l of s.layers) {
              if (l.type !== 'screen') continue
              const key = slotKey(artifact, scenes, s.id, l.slot)
              const doc = withScreen(open, emptyDocument(template.id), artifact, l.slot, key, 'a99')
              const at = `${artifact.id}/${s.id}/${l.id}`
              const after = shown(doc, one)
              const changed = Object.keys(after).filter((k) => after[k] !== before[k])
              expect(changed, `${kit.id}/${template.id}`).toEqual([at])
              expect(shown(withScreen(open, doc, artifact, l.slot, key, undefined), one)).toEqual(before)
            }
        }
      }
    }
  })
  it('an older choice shared by two sizes still shows on both, and each can be changed alone', () => {
    const kit = kitById('app-store')!
    const [large, medium] = kit.artifacts as [Artifact, Artifact]
    const both = product([shot(1), shot(2), shot(3)], ['ios'])
    const old = { ...emptyDocument(''), slots: { 'phone:screen.1': 'a3' } }
    const see = (doc: ReturnType<typeof emptyDocument>) =>
      [large, medium].map((a) => assetForSlot({ ...kit }, both, { ...a, screenAspect: undefined }, doc, 'screen.1')?.id)
    expect(see(old)).toEqual(['a3', 'a3'])
    const set = (to: string | undefined) => withScreen(kit, old, large, 'screen.1', `${large.id}:screen.1`, to)
    expect(see(set('a2'))).toEqual(['a2', 'a3'])
    expect(see(set(undefined))).toEqual(['a1', 'a3'])
  })
  it('keeps theme changes with their template', () => {
    const other = named('night-run')
    const doc = { ...emptyDocument(field.id), theme: { [field.id]: { ground: '#000000' } } }
    expect(themeFor(field, doc).ground).toBe('#000000')
    expect(themeFor(other, doc).ground).toBe(other.theme.ground)
  })
  it('flags the frame whose headline is empty, on the right half of a spread', () => {
    const doc = { ...emptyDocument(field.id), texts: { 'head.6': 'One map,' } }
    const spread = frames(eight, doc).filter((f) => f.id.startsWith('phone/s6'))
    expect(spread.map((f) => f.unfinished)).toEqual([undefined, 'no headline'])
  })
})

describe('a launch site', () => {
  const kit = kitById('product-hunt')!
  const [template] = templatesFor(kit.id)
  const first = (p: Product) => {
    const scenes = plan(p, kit, template!, emptyDocument(template!.id)).artifacts[0]!.scenes
    return scenes.flatMap((s) => s.job.scene.layers).find((l) => l.type === 'screen')!
  }
  it('puts phone captures on phones and tablet captures on tablets', () => {
    expect(first(product([shot(1)]))).toMatchObject({ frame: 'phone', device: 'android-round' })
    expect(first(product([shot(1, 1600, 2560)]))).toMatchObject({ frame: 'phone', device: 'android-tablet' })
  })
  it('keeps the template’s device for wide captures', () =>
    expect(first(product([shot(1, 1280, 800)], ['web']))).toMatchObject({ frame: 'window' }))
  it('leaves an angle or a device the user chose', () => {
    const orbit = templatesFor(kit.id).find((t) => t.id === 'orbit')!
    const fourth = (edit: object) => {
      const doc = { ...emptyDocument('orbit'), layers: { orbit: { 'gallery/s4/screen': { ...NO_EDIT, ...edit } } } }
      const scene = plan(product([1, 2, 3, 4].map((n) => shot(n))), kit, orbit, doc).artifacts[0]!.scenes[3]!
      return scene.job.scene.layers.find((l) => l.type === 'screen')!
    }
    expect(fourth({})).toMatchObject({ device: 'android-round', pose: { yaw: -30, pitch: 0 } })
    expect(fourth({ pose: { yaw: 5, pitch: 33, spin: 0 } })).toMatchObject({
      device: 'android-round',
      pose: { pitch: 33 },
    })
    expect(fourth({ pose: null })).toMatchObject({ frame: 'phone' })
    expect((fourth({ pose: null }) as { pose?: object }).pose).toBeUndefined()
    expect(fourth({ device: 'monitor' })).toMatchObject({ device: 'monitor' })
  })
  it('uses wide captures first and then the others', () =>
    expect(
      candidates(kit, product([shot(1), shot(2, 1280, 800)], ['android', 'web']), kit.artifacts[0]!).map((a) => a.id),
    ).toEqual(['a2', 'a1']))
})

describe('a file with a known name', () => {
  const p = product([shot(1), shot(2)])
  const newer = (extra: Partial<Asset> = {}): Asset => ({ ...shot(3), name: 'shot-1.png', ...extra })
  it('takes the place of the old one and keeps its id, so choices stay', () => {
    const { product: next, replaced } = withAsset(p, newer())
    expect(replaced).toBe(true)
    expect(next.assets.map((a) => [a.id, a.hash])).toEqual([
      ['logo', logo.hash],
      ['a1', shot(3).hash],
      ['a2', shot(2).hash],
    ])
  })
  it('is added beside it when its shape, kind or platform differs', () => {
    for (const other of [
      newer({ width: 2400, height: 1080 }),
      newer({ kind: 'recording' }),
      newer({ platform: 'ios' }),
    ])
      expect(withAsset(p, other)).toMatchObject({ replaced: false, product: { assets: { length: 4 } } })
  })
  it('is added when two files have that name', () =>
    expect(withAsset(product([shot(1), { ...shot(2), name: 'shot-1.png' }]), newer()).replaced).toBe(false))
  it('never replaces a file dropped together with it', () =>
    expect(withAsset(p, newer(), []).product.assets).toHaveLength(4))
  it('is left out when it is the same file', () => expect(withAsset(p, shot(1)).product).toBe(p))
})

describe('a small logo', () => {
  const icons = (width: number, kitId: string) => {
    const kit = kitById(kitId)!
    const [template] = templatesFor(kitId)
    const small = product([shot(1, 2560, 1600)], ['chrome-extension'])
    small.assets[0] = { ...small.assets[0]!, width, height: width }
    return plan(small, kit, template!, emptyDocument(template!.id)).issues.filter((i) => i.rule === 'logo-size')
  }
  it('is named where a picture needs a larger one', () => {
    expect(icons(128, 'edge-addons').map((i) => i.artifactId)).toContain('logo')
    expect(icons(128, 'edge-addons')[0]!.message).toContain('is only 128 px wide and its place here is 300 px')
    expect(icons(128, 'gumroad')).not.toEqual([])
  })
  it('is no matter where it is large enough', () => {
    expect(icons(128, 'chrome-web-store')).toEqual([])
    for (const kit of kits) expect(icons(1024, kit.id), kit.id).toEqual([])
  })
})

describe('tablet pictures on Google Play', () => {
  const kinds = (p: Product) =>
    Object.fromEntries(
      plan(p, play, field, emptyDocument(field.id)).artifacts.map((a) => [
        a.artifact.id,
        a.scenes.flatMap((s) => s.frames).filter((f) => f.file).length,
      ]),
    )
  const phones = [1, 2, 3].map((n) => shot(n))
  it('stay out of the way without a capture from a tablet', () => {
    const p = product(phones)
    const { artifacts, issues } = plan(p, play, field, emptyDocument(field.id))
    expect(artifacts.filter((a) => a.artifact.whenCaptured).map((a) => a.scenes)).toEqual([[], [], [], [], []])
    expect(issues.filter((i) => /^(tablet|fold)/.test(i.artifactId))).toEqual([])
    expect(kitState(p, play).waiting).toEqual(kitState(p, { ...play, artifacts: play.artifacts.slice(0, 3) }).waiting)
  })
  it('take the captures that fit them, which phone pictures then leave alone', () => {
    const upright = [11, 12, 13, 14].map((n) => shot(n, 1600, 2560))
    const sideways = [21, 22].map((n) => shot(n, 2560, 1600))
    expect(kinds(product([...upright, ...phones, ...sideways]))).toMatchObject({
      phone: 3,
      tablet: 4,
      'tablet-wide': 2,
    })
  })
  it('never show a browser window, which has the proportions of a tablet on its side', () => {
    const page = shot(31, 2700, 1686)
    const tablet = shot(32, 2560, 1600, { platform: 'android' })
    const shown = (assets: Asset[]) =>
      plan(product(assets, ['android', 'web']), play, field, emptyDocument(field.id))
        .artifacts.filter((a) => a.artifact.screen === 'tablet')
        .map((a) => a.scenes.length)
    expect(shown([...phones, page])).toEqual([0, 0])
    expect(shown([...phones, page, tablet])).toEqual([0, 8])
    expect(kinds({ ...product([...phones, page, tablet]), types: ['android', 'web'] })['tablet-wide']).toBe(1)
  })
  it('do not hold up phone pictures that are ready when there is only one of them', () => {
    const state = kitState(product([...phones, logo, shot(11, 1600, 2560)]), play)
    expect(state.complete).toBe(kitState(product([...phones, logo]), play).complete)
    expect(state.complete).toBe(true)
  })
  it('are missed by a template from before them, which works as it did', () => {
    const { tablet: _, 'tablet-wide': __, ...before } = field.artifacts
    const old = { ...field, id: 'my-old', artifacts: before }
    expect(readTemplate(old).id).toBe('my-old')
    const upright = [11, 12, 13, 14].map((n) => shot(n, 1600, 2560))
    const { artifacts, issues } = plan(product([...phones, ...upright]), play, old, emptyDocument('my-old'))
    expect(artifacts.filter((a) => a.scenes.length > 0).map((a) => a.artifact.id)).toEqual(['phone', 'feature', 'icon'])
    expect(issues.filter((i) => i.rule === 'no-scenes').map((i) => [i.level, i.artifactId])).toEqual([
      ['warning', 'tablet'],
    ])
    expect(issues.filter((i) => i.level === 'error')).toEqual([])
    expect(savedTemplate(play, old, emptyDocument('my-old'), { id: 'my-new', name: 'New' }).artifacts.tablet).toEqual(
      [],
    )
  })
  it('have no words, so no text is written beside them', () => {
    const said = [11, 12, 13, 14].map((n) => shot(n, 1600, 2560, { headline: 'Said' }))
    expect(plan(product(said), play, field, emptyDocument(field.id)).notes).toEqual([])
  })
})
