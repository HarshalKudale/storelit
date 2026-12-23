/** Joins changes that were made to one project in two places at once, such as the editor and the command line. */

import type { Product } from '@assetkit/schema'
import { emptyDocument } from './index'

const NONE = Symbol('none')
type Bag = Record<string, unknown>
const isBag = (v: unknown): v is Bag => typeof v === 'object' && v !== null && !Array.isArray(v)
const isNamed = (v: unknown): v is Bag & { id: string } => isBag(v) && typeof v.id === 'string'

export function same(a: unknown, b: unknown): boolean {
  if (a === b) return true
  if (Array.isArray(a)) return Array.isArray(b) && a.length === b.length && a.every((v, i) => same(v, b[i]))
  if (!isBag(a) || !isBag(b)) return false
  // A key that holds nothing is a key that is not there, as in JSON.
  const keys = (o: Bag) => Object.keys(o).filter((k) => o[k] !== undefined)
  const mine = keys(a)
  return mine.length === keys(b).length && mine.every((k) => same(a[k], b[k]))
}

/**
 * `base` is what both sides began with. What only one side changed is taken from that side. Where both changed the same
 * value, `mine` stays and `clash` is true.
 */
export function merged<T>(base: T, mine: T, theirs: T): { value: T; clash: boolean } {
  let clash = false
  const join = (was: unknown, own: unknown, other: unknown): unknown => {
    if (same(own, was) || same(own, other)) return other
    if (same(other, was)) return own
    if (isBag(own) && isBag(other)) {
      const from = isBag(was) ? was : {}
      const out: Bag = {}
      for (const key of new Set([...Object.keys(own), ...Object.keys(other)])) {
        const at = (o: Bag) => (o[key] === undefined ? NONE : o[key])
        const value = join(at(from), at(own), at(other))
        if (value !== NONE) out[key] = value
      }
      return out
    }
    if (Array.isArray(own) && Array.isArray(other)) {
      const from = Array.isArray(was) ? was : []
      const all = [...from, ...own, ...other]
      // Things with an id are matched by it, words by themselves. Both kinds never stand in a list twice.
      const nameOf = all.every(isNamed)
        ? (v: unknown) => (v as { id: string }).id
        : all.every((v) => typeof v === 'string')
          ? (v: unknown) => v as string
          : undefined
      if (nameOf) {
        const in_ = (list: unknown[]) => new Map(list.map((v) => [nameOf(v), v]))
        const [a, b, c] = [in_(from), in_(own), in_(other)]
        // My order, or theirs where I left it alone, then what only the other side has.
        const kept = (list: unknown[]) => list.map(nameOf).filter((n) => a.has(n) && b.has(n) && c.has(n))
        const [first, second] = same(kept(own), kept(from)) ? [c, b] : [b, c]
        return [...new Set([...first.keys(), ...second.keys()])].flatMap((name) => {
          const at = (list: Map<string, unknown>) => (list.has(name) ? list.get(name) : NONE)
          const value = join(at(a), at(b), at(c))
          return value === NONE ? [] : [value]
        })
      }
    }
    clash = true
    return own
  }
  return { value: join(base, mine, theirs) as T, clash }
}

/**
 * The same for whole projects. A kit gets its record with the first change to it, so a state from before that change has
 * none. That is no wish to throw away what someone else has done to the kit since.
 */
export function mergedProduct(base: Product, mine: Product, theirs: Product): { value: Product; clash: boolean } {
  const { revision } = theirs
  const untouched = Object.fromEntries(
    Object.entries(base.documents)
      .filter(([kit]) => !mine.documents[kit])
      .map(([kit, d]) => [kit, emptyDocument(d.templateId)]),
  )
  return merged(
    { ...base, revision },
    { ...mine, revision, documents: { ...mine.documents, ...untouched } },
    { ...theirs, revision },
  )
}
