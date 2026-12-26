import { z } from 'zod'
import { FONT_IDS } from './fonts'
import { SET_IDS, THING_IDS } from './scenery'
import { Color, Paint, PIECE } from './schema'

/**
 * A design: what makes a family of templates look like one product, without a word about sizes. `layOut` turns it into the
 * template of any kit. Every length is in widths of the picture, so that a thing keeps its proportions in all of them.
 */

/** How a picture higher than wide is put together. */
export const TALL = [
  'stand',
  'lift',
  'close',
  'pair',
  'low',
  'tilt',
  'tiny',
  'card',
  'sign',
  'note',
  'tiles',
  'finale',
] as const
/** The same for a wide one. */
export const WIDE = ['stand', 'left', 'right', 'close', 'pair', 'card', 'sign', 'tiles'] as const
export type Tall = (typeof TALL)[number]
export type Wide = (typeof WIDE)[number]

const Prop = z
  .strictObject({
    /** An object from our studio, */
    thing: z.enum(THING_IDS).optional(),
    /** or a file of the product by its name, such as an icon or an illustration. */
    art: z.string().min(1).optional(),
    /** Its middle, from the left and above the lower edge, and its width. */
    x: z.number(),
    up: z.number(),
    w: z.number().positive(),
    /** Stands before the device instead of behind it. */
    near: z.boolean().optional(),
    turn: z.number().optional(),
    paint: Paint.optional(),
    /** Paints art in one colour. */
    color: Color.optional(),
  })
  .refine((p) => !!p.thing !== !!p.art, 'Give either "thing" or "art".')
  .refine((p) => !p.art || !PIECE.test(p.art), 'A piece of a capture is lifted off its screen, so it is no prop.')
export type Prop = z.infer<typeof Prop>

/** Any shape or art behind everything, for a look that no photograph has. Lengths in widths, from the upper left. */
const Behind = z.looseObject({
  type: z.enum(['shape', 'art', 'thing']),
  x: z.number(),
  w: z.number(),
  /** From the upper edge, */
  y: z.number().optional(),
  /** or its lower edge above that of the picture. */
  up: z.number().optional(),
  h: z.number().optional(),
})
export type Behind = z.infer<typeof Behind>

/**
 * The same all along the row of pictures, each of which shows its own piece: a road, hills, a wave. `x` and `w` are in
 * phone pictures from the left end of the row, `y` and `h` fractions of its height. Lower and wider pictures show more of it.
 */
const Along = z.looseObject({
  type: z.enum(['shape', 'art']),
  x: z.number(),
  y: z.number(),
  w: z.number(),
  h: z.number(),
})
export type Along = z.infer<typeof Along>

const Turns = <T extends z.ZodType>(of: T) => z.array(z.array(of)).default([])

export const Design = z.strictObject({
  id: z.string().regex(/^[a-z0-9-]+$/),
  name: z.string().min(1),
  order: z.number().default(0),
  theme: z.strictObject({
    ground: z.string().regex(/^#[0-9a-fA-F]{6}$/),
    ink: z.string().regex(/^#[0-9a-fA-F]{6}$/),
    accent: z.string().regex(/^#[0-9a-fA-F]{6}$/),
    alt: z.string().regex(/^#[0-9a-fA-F]{6}$/),
    font: z.enum(FONT_IDS).default('inter'),
    textScale: z.number().default(1),
    radius: z.number().min(0).max(0.2).default(0.1),
    shadow: z.number().min(0).max(1).default(0.35),
  }),
  /** The photographed place. Without one the pictures have grounds of their own, in turn. */
  set: z.enum(SET_IDS).optional(),
  grounds: z.array(Color).min(1).default(['ground']),
  /** Headlines. `type` makes them larger or smaller than usual. */
  weight: z.number().default(700),
  upper: z.boolean().default(false),
  leading: z.number().optional(),
  type: z.number().min(0.5).max(2).default(1),
  lines: z.number().int().min(1).max(4).default(2),
  align: z.enum(['left', 'center']).default('center'),
  /** How `*words between stars*` stand out. */
  mark: z
    .strictObject({
      as: z.enum(['color', 'marker', 'underline', 'box']).default('color'),
      color: Color.default('accent'),
    })
    .default({ as: 'color', color: 'accent' }),
  /** Surfaces as the product has them: the corners as a fraction of the picture's width, and a line round them if any. */
  card: z
    .strictObject({
      color: Color.default('#ffffff'),
      radius: z.number().min(0).max(0.2).default(0.055),
      outline: Color.optional(),
    })
    .default({ color: '#ffffff', radius: 0.055 }),
  /** The pictures, in order. They start again when a store takes more. */
  tall: z.array(z.enum(TALL)).min(1).default(['stand', 'lift', 'card', 'close', 'pair', 'stand', 'tiny', 'finale']),
  wide: z.array(z.enum(WIDE)).min(1).default(['stand', 'left', 'close', 'right', 'pair']),
  /** One mark of the product all over the ground, small and pale. */
  pattern: z
    .strictObject({
      art: z.string().min(1),
      size: z.number().positive().default(0.09),
      gap: z.number().min(0).default(0.09),
      turn: z.number().default(-14),
      color: Color.optional(),
      opacity: z.number().min(0).max(1).default(0.12),
    })
    .optional(),
  /** The product's own scenery, behind all pictures of a row. */
  row: z.array(Along).default([]),
  /** What is behind the device, for each picture in turn. */
  behind: Turns(Behind),
  wideBehind: Turns(Behind),
  /** What stands about, for each picture in turn. In wide pictures the lengths are shares of the height, but for `x`. */
  props: Turns(Prop),
  wideProps: Turns(Prop),
  /** Banners, tiles and pictures for links. */
  banner: z
    .strictObject({
      /** Which part of the set they show. */
      from: z.number().default(0),
      up: z.number().default(0),
      /** One screen, three side by side, or a wall of them that runs off the picture. */
      show: z.enum(['one', 'fan', 'wall']).default('fan'),
      /** Words begin at the top, above what stands on the ground, instead of in the middle. */
      top: z.boolean().default(false),
      /** The ground's colour lies this strongly over the set where the words are. For one that is lively all over. */
      mist: z.number().min(0).max(1).default(0),
      props: z.array(Prop).default([]),
      behind: z.array(Behind).default([]),
    })
    .prefault({}),
})
export type Design = z.infer<typeof Design>
