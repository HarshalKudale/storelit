import { DEVICE_IDS, Fold, Pose } from '@storelit/schema'
import { z } from 'zod'
import { FONT_IDS } from './fonts'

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
    /** `path` draws `d`. */
    shape: z.enum(['rect', 'ellipse', 'path']),
    /** SVG path data on a 100 by 100 grid, stretched over the box. */
    d: z
      .string()
      .regex(/^[MLHVCSQTAZmlhvcsqtaz0-9 .,-]+$/)
      .optional(),
    color: Color,
    /** Second colour of a gradient. */
    to: Color.optional(),
    /** Direction of the gradient in degrees: 0 runs left to right, 90 top to bottom. */
    angle: z.number().default(90),
    /** Draws only an outline, this wide as a fraction of frame width. */
    stroke: z.number().positive().optional(),
    /** Fills the shape with a repeated mark, `gap` apart as a fraction of frame width. */
    pattern: z.enum(['dots', 'grid']).optional(),
    gap: z.number().min(0.005).default(0.04),
    radius: z.number().default(0),
    opacity: z.number().default(1),
    /** Blurs the edge, this wide as a fraction of frame width, for glows and shadows on a floor. One colour only. */
    soft: z.number().positive().optional(),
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
    /** Line height as a multiple of the size. Follows the weight when absent. */
    leading: z.number().optional(),
    /** Colour of a panel behind the text. */
    panel: Color.optional(),
  }),
  z.strictObject({
    ...box,
    // There is no crop on purpose: a capture is always one piece. It may run off the frame's edge.
    // With `h` it is made to fit inside the box; without, `w` sets its size.
    type: z.literal('screen'),
    /** Slot key, shared by the templates of a kit like text keys. */
    slot: z.string(),
    /** `phone` draws a generic device, `window` a browser bar, `plain` only rounds the corners. */
    frame: z.enum(['phone', 'window', 'plain']),
    shadow: z.boolean().default(true),
    /** `bottom` makes `y` the lower edge, so taller and shorter captures both end there. Without `h` only. */
    anchor: z.enum(['top', 'bottom']).default('top'),
    /** Multiplies the theme's corner radius. */
    round: z.number().default(1),
    /** Colour of the phone's edge or the window's bar. */
    body: Color.optional(),
    /** Colour of a line around the screen. */
    outline: Color.optional(),
    /** Colour of a hard shadow, moved down and right. */
    block: Color.optional(),
    /** Makes the phone or window a solid thing seen from this angle. Its box stays that of the front view. */
    pose: Pose.optional(),
    /** Which solid thing it is when it has a pose. The frame's own when absent. */
    device: z.enum(DEVICE_IDS).optional(),
    /** How far a folding phone is open. Shut or flat when absent. */
    fold: Fold.optional(),
  }),
  z.strictObject({
    ...box,
    type: z.literal('logo'),
    radius: z.number().default(0),
    /** Colour of a ground for a logo that has none. The box is that of the ground, which a logo with its own fills. */
    plate: Color.optional(),
    shadow: z.boolean().default(false),
    /** Makes the logo a solid tile seen from this angle. */
    pose: Pose.optional(),
    /** Colour of the tile's sides. */
    body: Color.optional(),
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
  /** Font of headlines and the product name. Sublines and the tagline are always Inter. */
  font: z.enum(FONT_IDS).default('inter'),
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
  /** The same mockup for the other screen of a folding phone, by its id. Its scenes and layers have the same ids. */
  otherScreen: z.string().optional(),
  theme: Theme,
  /** Scenes per artifact id. */
  artifacts: z.record(z.string(), z.array(Scene)),
})
export type Template = z.infer<typeof TemplateSchema>

export const KIT_NAME = /^[a-z0-9-]{1,40}$/
/** The user's own templates. The prefix keeps them apart from the ones that come with the app. */
export const TEMPLATE_ID = /^my-[a-z0-9-]{1,80}$/
