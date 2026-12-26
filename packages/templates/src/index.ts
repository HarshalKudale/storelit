import { type Template, TemplateSchema } from './schema'

export * from './fonts'
export * from './scenery'
export * from './schema'

// Adding a template means adding a file in data/<kit>/. Nothing else.
const files = import.meta.glob('../data/*/*.json', { eager: true, import: 'default' })

export const parseTemplate = (data: unknown): Template => TemplateSchema.parse(data)
export const templates: Template[] = Object.keys(files)
  .sort()
  .map((path) => parseTemplate(files[path]))
export const templatesFor = (kitId: string, list: readonly Template[] = templates) =>
  list.filter((t) => t.kit === kitId).sort((a, b) => a.order - b.order)
