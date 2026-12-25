import { DEVICE_IDS, foldingOf, shapeOf } from '@storelit/schema'
import { describe, expect, it } from 'vitest'
import { FilmSchema, films, portraitOf, scenes } from './index'

describe.each(DEVICE_IDS)('the portrait of %s', (id) => {
  const it_ = portraitOf(id, '#e6e6eb')
  it('shows that device alone, with a capture of its own shape on it', () => {
    expect(it_.devices.map((d) => [d.device, d.slot])).toEqual([[id, `${shapeOf(id)}.1`]])
    expect(FilmSchema.parse(it_)).toEqual(it_)
  })
  it('stands on the colour of the page', () => {
    expect(new Set(Object.values(it_.theme))).toEqual(new Set(['#e6e6eb']))
  })
  it('is half open if it is the inner screen of a foldable', () => {
    expect(it_.devices[0]!.fold).toBe(foldingOf(id)?.open === id ? 130 : undefined)
  })
})
it('is on no list', () => {
  expect([...films, ...scenes].map((f) => f.id)).not.toContain('portrait')
})
