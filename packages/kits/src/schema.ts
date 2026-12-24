import { z } from 'zod'

/** One picture of a set, and what it must be like. */
const Picture = {
  id: z.string(),
  label: z.string(),
  role: z.enum(['screenshot', 'graphic', 'icon', 'mockup']),
  size: z.strictObject({ width: z.number().int(), height: z.number().int() }),
  count: z.strictObject({ min: z.number().int(), max: z.number().int().nullable() }),
  required: z.boolean(),
  alpha: z.boolean(),
  maxBytes: z.number().int().optional(),
  iconPadding: z.number().int().optional(),
  maxTextFraction: z.number().optional(),
  textPolicy: z.enum(['allowed', 'avoid']),
  forbid: z.array(z.enum(['device'])),
  /** Older projects kept one screenshot choice per group. Only read, so never rename. */
  group: z.string().optional(),
  /** Width/height range of screenshots that are placed here automatically. */
  screenAspect: z.tuple([z.number(), z.number()]).optional(),
  /** The kind of screen its pictures are of, where a store asks for several. `cover` and `inner` are a folding phone's. */
  screen: z.enum(['phone', 'tablet', 'cover', 'inner']).optional(),
  /** Pictures that most products do not need: left out until there is a fitting screenshot from that kind of screen. */
  whenCaptured: z.boolean().optional(),
  /** Pictures with the same name go to one section of the store, which takes them only with the least of each. */
  set: z.string().optional(),
  file: z.string().regex(/^[a-z0-9{}._-]+\.png$/),
  advice: z.array(z.string()),
  reminders: z.array(z.string()),
}
const Artifact = z.strictObject(Picture)
export type Artifact = z.infer<typeof Artifact>
/** What a store asks for, with the page that says so. */
export const StoreArtifact = z.strictObject({ ...Picture, source: z.url(), checkedOn: z.iso.date() })

export const KitSchema = z.strictObject({
  id: z.string().regex(/^[a-z0-9-]+$/),
  name: z.string(),
  /** Ids from data/types, or ['any'] for a launch site that every product can use. */
  productTypes: z.array(z.string()).min(1),
  /** Set when the store may only show screenshots from one mobile platform. */
  screenshots: z.enum(['android', 'ios']).optional(),
  /**
   * Devices that look right in this kit, best first: the first of each kind stands in for one that does not belong.
   * Our choice of look, not a store's rule (those are in `forbid`). Every device when absent.
   */
  devices: z.array(z.string()).min(1).optional(),
  /** What the store says about devices in its pictures, shown while they are switched on. */
  deviceNote: z.strictObject({ text: z.string(), source: z.url(), checkedOn: z.iso.date() }).optional(),
  artifacts: z.array(StoreArtifact).min(1),
})
export type StoreKit = z.infer<typeof KitSchema>
export type Kit = Omit<StoreKit, 'artifacts'> & { artifacts: Artifact[] }

export const ProductTypeSchema = z.strictObject({
  id: z.string(),
  label: z.string(),
  order: z.number().default(100),
  platform: z.enum(['android', 'ios']).optional(),
})
