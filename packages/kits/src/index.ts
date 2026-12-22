import type { z } from 'zod'
import { type Kit, KitSchema } from './schema'

export * from './schema'
export * from './validate'

// Adding a kit means adding a file in data/. Nothing else.
const files = import.meta.glob('../data/*.json', { eager: true, import: 'default' })

export const parseKit = (data: unknown): Kit => KitSchema.parse(data)
export const kits: Kit[] = Object.keys(files)
  .sort()
  .map((path) => parseKit(files[path]))
export const kitById = (id: string) => kits.find((k) => k.id === id)

export type ProductType = z.infer<typeof KitSchema>['productType']
export const productTypes = (list: readonly Kit[] = kits): ProductType[] => [
  ...new Map(list.map((k) => [k.productType.id, k.productType])).values(),
]
export const kitsFor = (types: readonly string[], list: readonly Kit[] = kits) =>
  list.filter((k) => types.includes(k.productType.id))
