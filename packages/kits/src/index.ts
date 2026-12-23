import type { z } from 'zod'
import { MOCKUPS } from './mockups'
import { type Kit, KitSchema, ProductTypeSchema, type StoreKit } from './schema'

export * from './mockups'
export * from './schema'
export * from './validate'

// Adding a kit means adding a file in data/. Nothing else.
const files = import.meta.glob('../data/*.json', { eager: true, import: 'default' })

export const parseKit = (data: unknown): StoreKit => KitSchema.parse(data)
/** The stores. Mockups are not among them. */
export const kits: StoreKit[] = Object.keys(files)
  .sort()
  .map((path) => parseKit(files[path]))
export const kitById = (id: string): Kit | undefined => (id === MOCKUPS.id ? MOCKUPS : kits.find((k) => k.id === id))

const typeFiles = import.meta.glob('../data/types/*.json', { eager: true, import: 'default' })
export type ProductType = z.infer<typeof ProductTypeSchema>
export const productTypes: ProductType[] = Object.values(typeFiles)
  .map((data) => ProductTypeSchema.parse(data))
  .sort((a, b) => a.order - b.order)

export const kitsFor = (types: readonly string[], list: readonly StoreKit[] = kits) => {
  const anywhere = (k: StoreKit) => k.productTypes.includes('any')
  // The product's own stores come before the sites that take anything.
  return [
    ...list.filter((k) => !anywhere(k) && k.productTypes.some((t) => types.includes(t))),
    ...list.filter(anywhere),
  ]
}
