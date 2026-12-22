import { z } from 'zod'

export const Artifact = z.strictObject({
  id: z.string(),
  label: z.string(),
  role: z.enum(['screenshot', 'graphic', 'icon']),
  size: z.strictObject({ width: z.number().int(), height: z.number().int() }),
  count: z.strictObject({ min: z.number().int(), max: z.number().int().nullable() }),
  required: z.boolean(),
  alpha: z.boolean(),
  maxBytes: z.number().int().optional(),
  iconPadding: z.number().int().optional(),
  maxTextFraction: z.number().optional(),
  textPolicy: z.enum(['allowed', 'avoid']),
  forbid: z.array(z.enum(['device'])),
  /** Width/height range of screenshots that are placed here automatically. */
  screenAspect: z.tuple([z.number(), z.number()]).optional(),
  file: z.string().regex(/^[a-z0-9{}._-]+\.png$/),
  advice: z.array(z.string()),
  reminders: z.array(z.string()),
  source: z.url(),
  checkedOn: z.iso.date(),
})
export type Artifact = z.infer<typeof Artifact>

export const KitSchema = z.strictObject({
  id: z.string().regex(/^[a-z0-9-]+$/),
  name: z.string(),
  productType: z.strictObject({ id: z.string(), label: z.string() }),
  /** Set when the store may only show screenshots from one mobile platform. */
  screenshots: z.enum(['android', 'ios']).optional(),
  artifacts: z.array(Artifact).min(1),
})
export type Kit = z.infer<typeof KitSchema>
