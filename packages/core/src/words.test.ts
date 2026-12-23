import { kitById, kits } from '@assetkit/kits'
import { type Asset, type Product, parseProduct, SCHEMA_VERSION } from '@assetkit/schema'
import { templatesFor } from '@assetkit/templates'
import { describe, expect, it } from 'vitest'
import {
  applyChange,
  captionField,
  emptyDocument,
  mergedProduct,
  plan,
  slotAbout,
  withAssetAt,
  withCaption,
  withFile,
  withoutAsset,
  withWords,
  withWordsForAll,
} from './index'

const shot = (id: string, n: number, more: Partial<Asset> = {}): Asset => ({
  id,
  kind: 'screenshot',
  orientation: 'landscape',
  hash: String(n).padStart(64, '0'),
  file: `${String(n).padStart(64, '0')}.png`,
  name: `${id}.png`,
  mime: 'image/png',
  width: 2560,
  height: 1600,
  ...more,
})
const project = (assets: Asset[], documents: object = {}, types = ['chrome-extension', 'firefox-addon']): Product =>
  parseProduct({
    id: 'p',
    schemaVersion: SCHEMA_VERSION,
    revision: 0,
    name: 'N',
    tagline: 'T',
    types,
    brand: { primary: '#112233', accent: '#445566' },
    assets,
    documents,
    cinematics: {},
  })
const said = project([
  shot('one', 1, { headline: 'First', subline: 'and more' }),
  shot('two', 2, { headline: 'Second' }),
  shot('three', 3),
])
const chrome = kitById('chrome-web-store')!
const template = templatesFor(chrome.id).find((t) => t.id === 'horizon')!
const doc = emptyDocument(template.id)
const texts = (p: Product, d = p.documents[chrome.id] ?? doc) =>
  Object.assign({}, ...plan(p, chrome, template, d).artifacts[0]!.scenes.map((s) => s.job.texts)) as Record<
    string,
    string
  >

describe('words on a capture', () => {
  it('are shown by every kit that has a place for them', () => {
    for (const kit of kits.filter((k) => k.productTypes.some((t) => t === 'any' || t === 'chrome-extension')))
      for (const t of templatesFor(kit.id)) {
        const scenes = plan(said, kit, t, emptyDocument(t.id)).artifacts.flatMap((a) => a.scenes)
        const heads = scenes.filter((s) => 'head.1' in s.job.texts)
        for (const s of heads) expect(s.job.texts['head.1'], `${kit.id} ${t.id}`).toBe('First')
      }
  })
  it('give way to words of the kit, also to none', () => {
    expect(texts(said)).toMatchObject({ 'head.1': 'First', 'sub.1': 'and more', 'head.2': 'Second', 'head.3': '' })
    const own = { ...doc, texts: { 'head.1': 'Mine', 'sub.1': '' } }
    expect(texts(said, own)).toMatchObject({ 'head.1': 'Mine', 'sub.1': '', 'head.2': 'Second' })
    expect(texts(said, withWords(own, 'head.1', null))['head.1']).toBe('First')
  })
  it('stay with their capture when it moves, is swapped or gets a new file', () => {
    expect(texts(withAssetAt(said, 'two', 0))).toMatchObject({ 'head.1': 'Second', 'sub.1': '', 'head.2': 'First' })
    const chosen = { ...doc, slots: { 'screenshot:screen.3': 'one' } }
    expect(texts(said, chosen)['head.3']).toBe('First')
    const { headline: _, subline: __, ...file } = shot('new', 9)
    expect(withFile(said, 'one', file).assets[0]).toMatchObject({
      hash: file.hash,
      headline: 'First',
      subline: 'and more',
    })
    expect(texts(withoutAsset(said, 'one'))['head.1']).toBe('Second')
  })
  it('leave no picture without a headline marked as unfinished', () => {
    const frames = plan(said, chrome, template, doc).artifacts[0]!.scenes.flatMap((s) => s.frames)
    expect(frames.slice(0, 3).map((f) => f.unfinished)).toEqual([undefined, undefined, 'no headline'])
  })
  it('are gone when they are cleared', () => {
    expect(withCaption(said, 'one', 'headline', ' ').assets[0]).not.toHaveProperty('headline')
  })
  it('go beside the pictures where the store wants none on them', () => {
    const firefox = kitById('firefox-addons')!
    const [t] = templatesFor(firefox.id)
    const note = (off: string[] = []) =>
      plan(said, firefox, t!, { ...emptyDocument(t!.id), disabled: off }).notes.map(
        (n) => n.text.split('order:\n\n')[1],
      )
    expect(note()).toEqual(['1. First\n   and more\n2. Second\n'])
    expect(note([`screenshot/${t!.artifacts.screenshot![0]!.id}#0`])).toEqual(['1. Second\n'])
    // Another capture in the window beside the fourth one does not take the place of the first.
    const horizon = templatesFor(firefox.id).find((x) => x.id === 'horizon')!
    const four = withCaption(project([...said.assets, shot('four', 4), shot('five', 5)]), 'four', 'headline', 'Fourth')
    const beside = { ...emptyDocument('horizon'), slots: { 'screenshot:screen.1@s4': 'five' } }
    const text = plan(withCaption(four, 'five', 'headline', 'Beside'), firefox, horizon, beside).notes[0]!.text
    expect(text.split('order:\n\n')[1]).toBe('1. First\n   and more\n2. Second\n3. Fourth\n4. Beside\n')
  })
  it('are joined when both sides wrote some', () => {
    const mine = withCaption(said, 'three', 'headline', 'Mine')
    const theirs = withCaption(said, 'one', 'subline', 'Theirs')
    const { value, clash } = mergedProduct(said, mine, theirs)
    expect(clash).toBe(false)
    expect(value.assets.map((a) => [a.headline, a.subline])).toEqual([
      ['First', 'Theirs'],
      ['Second', undefined],
      ['Mine', undefined],
    ])
  })
})

describe('words written in one kit', () => {
  const written = project(
    said.assets.map(({ headline: _, subline: __, ...a }) => a),
    {
      [chrome.id]: { ...doc, texts: { 'head.1': 'One', 'sub.1': 'line', 'head.2': 'Two', 'head.5': 'Nothing there' } },
    },
  )
  const inKit = written.documents[chrome.id]!
  it('can go to the captures, and the kit looks the same', () => {
    const shared = withWordsForAll(written, chrome, template, inKit)
    expect(shared.assets.map((a) => [a.headline, a.subline])).toEqual([
      ['One', 'line'],
      ['Two', undefined],
      [undefined, undefined],
    ])
    // A place without a capture keeps its words for the one that comes.
    expect(shared.documents[chrome.id]!.texts).toEqual({ 'head.5': 'Nothing there' })
    expect(texts(shared)).toMatchObject({ 'head.1': 'One', 'sub.1': 'line', 'head.2': 'Two' })
  })
  it('can go there one at a time', () => {
    const shared = withWordsForAll(written, chrome, template, inKit, 'head.2')
    expect(shared.assets.map((a) => a.headline)).toEqual([undefined, 'Two', undefined])
    expect(shared.documents[chrome.id]!.texts).toEqual({ 'head.1': 'One', 'sub.1': 'line', 'head.5': 'Nothing there' })
  })
  it('stay where one capture has two headlines', () => {
    const twice = { ...inKit, slots: { 'screenshot:screen.2': 'one' } }
    const shared = withWordsForAll(written, chrome, template, twice)
    expect(shared.assets[0]!.headline).toBe('One')
    expect(texts(shared)).toMatchObject({ 'head.1': 'One', 'head.2': 'Two' })
  })
})

describe('changes and files', () => {
  it('sets the words of a capture and gives a kit its own', () => {
    const next = applyChange(said, {
      captures: { 'three.png': { headline: 'Third', subline: 'too' }, 'one.png': { subline: null } },
      kits: { [chrome.id]: { template: 'horizon', words: { 'head.1': 'Mine', 'head.2': '' } } },
    })
    expect(next.assets.map((a) => [a.headline, a.subline])).toEqual([
      ['First', undefined],
      ['Second', undefined],
      ['Third', 'too'],
    ])
    expect(texts(next)).toMatchObject({ 'head.1': 'Mine', 'head.2': '', 'head.3': 'Third' })
    const back = applyChange(next, { kits: { [chrome.id]: { words: { 'head.1': null, 'head.2': null } } } })
    expect(texts(back)).toMatchObject({ 'head.1': 'First', 'head.2': 'Second' })
  })
  it('refuses words for a file that carries none', () => {
    const withLogo = project([shot('l', 7, { kind: 'logo' })])
    expect(() => applyChange(withLogo, { captures: { 'l.png': { headline: 'x' } } })).toThrow('Only screenshots')
    expect(() => applyChange(said, { captures: { 'one.png': { title: 'x' } } })).toThrow('headline, subline')
  })
  it('does not take an old cleared text for one left empty on purpose', () => {
    const { headline: _, subline: __, ...bare } = shot('one', 1)
    const old = project([bare], { [chrome.id]: { ...doc, texts: { 'head.1': '', 'head.2': 'Kept' } } })
    expect(old.documents[chrome.id]!.texts).toEqual({ 'head.2': 'Kept' })
    const now = { ...doc, texts: { 'head.1': '' } }
    expect(project(said.assets, { [chrome.id]: now }).documents[chrome.id]!.texts).toEqual({ 'head.1': '' })
  })
})

describe('templates', () => {
  // One wide capture across two pictures, so the first of its two headlines is about no capture of its own.
  const alone = ['play-store field-notes phone/s6 head.6', 'play-store night-run phone/s6 head.6']
  it('show the capture that a headline is about beside it', () => {
    const missing = kits.flatMap((kit) =>
      templatesFor(kit.id).flatMap((t) =>
        Object.entries(t.artifacts).flatMap(([artifact, scenes]) =>
          scenes.flatMap((s) => {
            const slots = s.layers.flatMap((l) => (l.type === 'screen' ? [l.slot] : []))
            return s.layers.flatMap((l) =>
              l.type === 'text' && captionField(l.text) && !slots.includes(slotAbout(l.text))
                ? [`${kit.id} ${t.id} ${artifact}/${s.id} ${l.text}`]
                : [],
            )
          }),
        ),
      ),
    )
    expect(missing.filter((m) => m.includes('head.')).sort()).toEqual(alone)
  })
})
