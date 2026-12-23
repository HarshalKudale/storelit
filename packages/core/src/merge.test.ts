import { type Product, parseProduct, SCHEMA_VERSION } from '@assetkit/schema'
import { expect, test } from 'vitest'
import { emptyDocument, merged, mergedProduct, same } from './index'

const base = {
  name: 'Loam',
  tagline: 'Soil',
  types: ['android'],
  assets: [
    { id: 'a', name: '1.png' },
    { id: 'b', name: '2.png' },
    { id: 'c', name: '3.png' },
  ],
  documents: { play: { theme: { ink: '#000000' }, texts: { 'head.1': 'One' } as Record<string, string> } },
}
type P = typeof base
const both = (mine: Partial<P>, theirs: Partial<P>) => merged(base, { ...base, ...mine }, { ...base, ...theirs })
const ids = (p: P) => p.assets.map((a) => a.id).join('')

test('what each side changed is kept', () => {
  const { value, clash } = both(
    { documents: { play: { theme: { ink: '#ffffff' }, texts: { 'head.1': 'One' } } } },
    {
      tagline: 'Earth',
      documents: { play: { theme: { ink: '#000000' }, texts: { 'head.1': 'Uno', 'head.2': 'Dos' } } },
    },
  )
  expect(clash).toBe(false)
  expect(value.tagline).toBe('Earth')
  expect(value.documents.play).toEqual({ theme: { ink: '#ffffff' }, texts: { 'head.1': 'Uno', 'head.2': 'Dos' } })
})
test('where both changed one value, mine stays and it is said', () => {
  expect(both({ name: 'Mine' }, { name: 'Theirs' })).toEqual({ value: { ...base, name: 'Mine' }, clash: true })
  expect(both({ name: 'Same' }, { name: 'Same' }).clash).toBe(false)
})
test('files added, removed and moved on either side', () => {
  const [a, b, c] = base.assets as [P['assets'][0], P['assets'][0], P['assets'][0]]
  const d = { id: 'd', name: '4.png' }
  const e = { id: 'e', name: '5.png' }
  expect(ids(both({ assets: [a, b, c, d] }, { assets: [a, b, c, e] }).value)).toBe('abced')
  expect(ids(both({ assets: [c, a, b] }, { assets: [a, b, c, e] }).value)).toBe('cabe')
  expect(ids(both({ assets: [a, b, c, d] }, { assets: [c, b, a] }).value)).toBe('cbad')
  const removed = both({ assets: [a, c] }, { assets: [a, b, { ...c, name: 'new.png' }] })
  expect(removed.value.assets).toEqual([a, { ...c, name: 'new.png' }])
  expect(removed.clash).toBe(false)
  // Removed there, changed here: the change is not thrown away.
  const kept = both({ assets: [a, { ...b, name: 'mine.png' }, c] }, { assets: [a, c] })
  expect(kept.value.assets).toContainEqual({ ...b, name: 'mine.png' })
  expect(kept.clash).toBe(true)
})
test('lists of words are joined too', () =>
  expect(both({ types: ['android', 'ios'] }, { types: ['web'] }).value.types.sort()).toEqual(['ios', 'web']))
test('one side alone is taken as it is', () => {
  expect(both({}, { name: 'X', types: [] }).value).toEqual({ ...base, name: 'X', types: [] })
  expect(both({ name: 'X' }, {}).value).toEqual({ ...base, name: 'X' })
  expect(same({ a: 1, b: undefined }, { a: 1 })).toBe(true)
})

test('going back to before the first change to a kit keeps what others did to it', () => {
  const start = parseProduct({
    id: 'p',
    schemaVersion: SCHEMA_VERSION,
    revision: 0,
    name: 'N',
    tagline: '',
    types: [],
    brand: { primary: '#111111', accent: '#222222' },
    assets: [],
    documents: {},
    cinematics: {},
  })
  const doc = { ...emptyDocument('press'), theme: { press: { ink: '#ffffff' } } }
  const saved: Product = { ...start, revision: 1, documents: { play: doc } }
  const theirs: Product = { ...saved, revision: 2, documents: { play: { ...doc, texts: { 'head.1': 'Hello' } } } }
  const { value } = mergedProduct(saved, start, theirs)
  expect(value.documents.play).toEqual({ ...emptyDocument('press'), texts: { 'head.1': 'Hello' } })
  expect(value.revision).toBe(2)
})
