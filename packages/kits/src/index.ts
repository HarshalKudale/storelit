import type { z } from 'zod'
import { type Kit, KitSchema, ProductTypeSchema } from './schema'

export * from './schema'
export * from './validate'

// Adding a kit means adding a file in data/. Nothing else.
const files = import.meta.glob('../data/*.json', { eager: true, import: 'default' })

export const parseKit = (data: unknown): Kit => KitSchema.parse(data)
export const kits: Kit[] = Object.keys(files)
  .sort()
  .map((path) => parseKit(files[path]))
export const kitById = (id: string) => kits.find((k) => k.id === id)

const typeFiles = import.meta.glob('../data/types/*.json', { eager: true, import: 'default' })
export type ProductType = z.infer<typeof ProductTypeSchema>
export const productTypes: ProductType[] = Object.values(typeFiles)
  .map((data) => ProductTypeSchema.parse(data))
  .sort((a, b) => a.order - b.order)

export const kitsFor = (types: readonly string[], list: readonly Kit[] = kits) =>
  list.filter((k) => k.productTypes.includes('any') || k.productTypes.some((t) => types.includes(t)))
