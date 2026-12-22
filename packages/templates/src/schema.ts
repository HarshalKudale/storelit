import { z } from 'zod'

/** A theme colour name, or a fixed hex colour. */
const Color = z.string().regex(/^(ground|ink|accent|alt|#[0-9a-fA-F]{6})$/)

// x and w are fractions of one frame's width, y and h of its height. In a spread, x runs past 1.
const box = {
  id: z.string(),
  x: z.number(),
  y: z.number(),
  w: z.number(),
  h: z.number().optional(),
  rotation: z.number().default(0),
}

export const Layer = z.discriminatedUnion('type', [
  z.strictObject({
    ...box,
    type: z.literal('shape'),
    shape: z.enum(['rect', 'ellipse']),
    color: Color,
    radius: z.number().default(0),
    opacity: z.number().default(1),
  }),
  z.strictObject({
    ...box,
    type: z.literal('text'),
    /** A key shared by the templates of a kit, so words survive a template change. `name` and `tagline` come from the product. */
    text: z.string(),
    /** Font size as a fraction of frame width. */
    size: z.number(),
    lines: z.number().int().default(3),
    weight: z.number().default(800),
    align: z.enum(['left', 'center', 'right']).default('left'),
    valign: z.enum(['top', 'middle', 'bottom']).default('top'),
    color: Color.default('ink'),
    upper: z.boolean().default(false),
    /** Colour of a panel behind the text. */
    panel: Color.optional(),
  }),
  z.strictObject({
    ...box,
    type: z.literal('screen'),
    /** Slot key, shared by the templates of a kit like text keys. */
    slot: z.string(),
    /** `phone` draws a generic device, `window` a browser bar, `plain` only rounds the corners. */
    frame: z.enum(['phone', 'window', 'plain']),
    shadow: z.boolean().default(true),
  }),
  z.strictObject({
    ...box,
    type: z.literal('logo'),
    radius: z.number().default(0),
    shadow: z.boolean().default(false),
  }),
])
export type Layer = z.infer<typeof Layer>

/** One picture, `span` frames wide, cut into `span` files. */
export const Scene = z.strictObject({
  id: z.string(),
  span: z.number().int().min(1).max(4).default(1),
  /** Ground colour, when it differs from the theme's. */
  ground: Color.optional(),
  layers: z.array(Layer),
})
export type Scene = z.infer<typeof Scene>

export const Theme = z.strictObject({
  ground: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  ink: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  accent: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  alt: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  textScale: z.number().default(1),
  radius: z.number().default(0.1),
  shadow: z.number().default(0.35),
})
export type Theme = z.infer<typeof Theme>

export const TemplateSchema = z.strictObject({
  id: z.string().regex(/^[a-z0-9-]+$/),
  kit: z.string(),
  name: z.string(),
  order: z.number().default(0),
  theme: Theme,
  /** Scenes per artifact id. */
  artifacts: z.record(z.string(), z.array(Scene)),
})
export type Template = z.infer<typeof TemplateSchema>
