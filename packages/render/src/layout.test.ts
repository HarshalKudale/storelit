import { layoutsFor, styles } from '@assetkit/templates'
import { describe, expect, it } from 'vitest'
import { contrast } from './color'
import { contain, coverSource } from './geometry'
import { fitText } from './text'

const measure = (t: string, size: number) => t.length * size * 0.5
const opts = { max: 40, min: 20, lines: 2, lineHeight: 1 }

describe('fitText', () => {
  it('keeps the largest size that fits', () =>
    expect(fitText('Short', { width: 400, height: 100 }, opts, measure)?.size).toBe(40))
  it('shrinks long text', () =>
    expect(fitText('one two three four five six seven', { width: 300, height: 100 }, opts, measure)!.size).toBeLessThan(
      40,
    ))
  it('returns null instead of clipping', () =>
    expect(fitText('word '.repeat(80), { width: 300, height: 100 }, opts, measure)).toBeNull())
  it('returns null for an unbreakable word', () =>
    expect(fitText('x'.repeat(100), { width: 300, height: 100 }, opts, measure)).toBeNull())
  it('balances lines', () =>
    expect(fitText('aaaa bbbb cccc dddd', { width: 320, height: 100 }, opts, measure)?.lines).toEqual([
      'aaaa bbbb',
      'cccc dddd',
    ]))
})

describe('geometry', () => {
  const box = { x: 0, y: 0, w: 100, h: 100 }
  it('contains', () => expect(contain(200, 100, box, 'center', 'end')).toEqual({ x: 0, y: 50, w: 100, h: 50 }))
  it('covers around the focus point without leaving the image', () =>
    expect(coverSource(200, 100, box, { x: 1, y: 0 })).toEqual({ x: 100, y: 0, w: 100, h: 100 }))
  it('measures contrast', () => expect(contrast([0, 0, 0], [255, 255, 255])).toBeCloseTo(21))
})

describe('dusk layouts', () => {
  const style = styles[0]!
  const need = { role: 'shot' as const, width: 1280, height: 800, forbid: [] }
  it('has at least three screenshot layouts with text', () =>
    expect(layoutsFor(style, { ...need, textAllowed: true }).length).toBeGreaterThanOrEqual(3))
  it('has text-free layouts', () =>
    expect(layoutsFor(style, { ...need, textAllowed: false }).map((l) => l.id)).toEqual([
      'plain-center',
      'plain-raised',
      'plain-corner',
    ]))
})
