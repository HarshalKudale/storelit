import { type Kit, kits } from '@storelit/kits'
import { Design } from './design'
import { layOut } from './layout'
import { SCENERY } from './scenery'
import { type Template, TemplateSchema } from './schema'

export * from './design'
export * from './fonts'
export * from './scenery'
export * from './schema'

// Adding a template means adding a file in data/<kit>/. Nothing else.
const files = import.meta.glob('../data/*/*.json', { eager: true, import: 'default' })
// Adding a design, which gives every kit a template, means adding a file in designs/.
const drawn = import.meta.glob('../designs/*.json', { eager: true, import: 'default' })

export const parseTemplate = (data: unknown): Template => TemplateSchema.parse(data)
/** The template that a design gives for a kit. */
export const templateFrom = (design: Design, kit: Kit): Template => parseTemplate(layOut(design, kit, SCENERY))
export const designs: Design[] = Object.keys(drawn)
  .sort()
  .map((path) => Design.parse(drawn[path]))
export const templates: Template[] = [
  ...Object.keys(files)
    .sort()
    .map((path) => parseTemplate(files[path])),
  ...designs.flatMap((d) => kits.map((kit) => templateFrom(d, kit))),
]
export const templatesFor = (kitId: string, list: readonly Template[] = templates) =>
  list.filter((t) => t.kit === kitId).sort((a, b) => a.order - b.order)
