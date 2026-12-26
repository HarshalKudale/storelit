import { DEVICE_IDS, Fold, Pose } from '@storelit/schema'
import { z } from 'zod'
import { FONT_IDS } from './fonts'
import { SET_IDS, THING_IDS } from './scenery'

/** A theme colour name, or a fixed hex colour. */
export const Color = z.string().regex(/^(ground|ink|accent|alt|#[0-9a-fA-F]{6})$/)

// x and w are fractions of one frame's width, y and h of its height. In a spread, x runs past 1.
const box = {
  id: z.string(),
  x: z.number(),
  y: z.number(),
  w: z.number(),
  h: z.number().optional(),
  rotation: z.number().default(0),
}

/** Another colour for something that a set or a thing is painted with. */
export const Paint = z.strictObject({
  ground: Color.optional(),
  accent: Color.optional(),
  alt: Color.optional(),
  white: Color.optional(),
  ink: Color.optional(),
})
/**
 * A shadow that belongs to the light of a set. `x` and `y` say where it falls and `blur` how soft it is, as fractions of
 * a frame's width. On a floor it starts at the foot and lies along the ground, else it is on what is behind.
 */
const Cast = z.strictObject({
  x: z.number().min(-2).max(2),
  y: z.number().min(-2).max(2),
  blur: z.number().min(0).max(0.5),
  strength: z.number().min(0).max(1),
  floor: z.boolean().default(false),
})
/** Name of a file of the product, or `piece.1` for what was cut from the capture in `screen.1`, `piece.1.2` for the second. */
export const PIECE = /^piece\.(\d+)(?:\.(\d+))?$/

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
    /** How the words between two stars stand out, as in `Know your *soil*`. In the accent colour when absent. */
    mark: z
      .strictObject({
        as: z.enum(['color', 'marker', 'underline', 'box']).default('color'),
        color: Color.default('accent'),
      })
      .optional(),
  }),
  z.strictObject({
    ...box,
    // There is no crop on purpose: a capture is always one piece. It may run off the frame's edge.
    // With `h` it is made to fit inside the box; without, `w` sets its size.
    type: z.literal('screen'),
    /** Slot key, shared by the templates of a kit like text keys. */
    slot: z.string(),
    /** Left out where there is no capture for it, so that the picture is made without. Only beside a screen that is not. */
    optional: z.boolean().optional(),
    /** `phone` draws a generic device, `window` a browser bar, `plain` only rounds the corners. */
    frame: z.enum(['phone', 'window', 'plain']),
    shadow: z.boolean().default(true),
    /** `bottom` makes `y` the lower edge, so taller and shorter captures both end there. With `h` they do at the lower edge of the box. */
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
    /** Its shadow in a set, in place of the usual one. */
    cast: Cast.optional(),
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
    cast: Cast.optional(),
  }),
  z.strictObject({
    ...box,
    /** A photographed set. Its box is usually the whole picture. */
    type: z.literal('set'),
    set: z.enum(SET_IDS),
    /** `front` is what stands before the devices, such as the sand at their feet. Not every set has it. */
    part: z.enum(['back', 'front']).default('back'),
    /** Which piece of the set is seen: its left edge, its lower edge and how much goes across, in widths of a phone picture. */
    from: z.number().default(0),
    up: z.number().default(0),
    wide: z.number().positive().default(1),
    flip: z.boolean().default(false),
    paint: Paint.optional(),
    opacity: z.number().default(1),
  }),
  z.strictObject({
    ...box,
    /** One object from the same studio, with its shadow. `w` sets its size, and `h` is not used. */
    type: z.literal('thing'),
    thing: z.enum(THING_IDS),
    flip: z.boolean().default(false),
    paint: Paint.optional(),
    opacity: z.number().default(1),
  }),
  z.strictObject({
    ...box,
    /** The product's own material: a part of its interface, an illustration, an icon. Left out where there is none. */
    type: z.literal('art'),
    art: z.string().min(1),
    /** A screen of this scene by its layer. The piece is then right above its place there: `w` is how many times its size, `x` and `y` how far beside. */
    on: z.string().optional(),
    /** Rounds its corners, as a fraction of its shorter side. */
    radius: z.number().default(0),
    shadow: z.boolean().default(false),
    cast: Cast.optional(),
    /** Fills its box to all edges and loses what is over, for a picture that is a ground. Else all of it fits inside. */
    fill: z.boolean().optional(),
    /** Paints it in one colour, for icons and marks. */
    color: Color.optional(),
    /** Colour of a card behind it. It then keeps `pad` of its shorter side free all round. */
    plate: Color.optional(),
    pad: z.number().min(0).max(0.4).default(0.18),
    /** Fills the box with copies `size` wide and `gap` apart, as fractions of a frame's width, each turned by `turn` degrees. */
    repeat: z
      .strictObject({ size: z.number().min(0.01), gap: z.number().min(0).default(0.05), turn: z.number().default(0) })
      .optional(),
    opacity: z.number().default(1),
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
