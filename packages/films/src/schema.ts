/**
 * A film as data: devices standing in one 3D scene, and shots that look at them. One unit is ten centimetres; the floor
 * is at height 0, x runs to the right and z towards the viewer.
 */
import { DEVICE_IDS, shapeOf } from '@storelit/schema'
import { z } from 'zod'

const Hex = z.string().regex(/^#[0-9a-fA-F]{6}$/)
/** A theme colour name, or a fixed one. */
const Color = z.string().regex(/^(ground|ink|accent|alt|#[0-9a-fA-F]{6})$/)
const Id = z.string().regex(/^[a-z0-9-]+$/)
const Slot = z.string().regex(/^(phone|tablet|desktop)\.[1-9]$/)

/** Where films stand among the kits: in folders, in changes and on the command line. */
export const CINEMATICS = 'cinematics'
/** Where studio scenes stand: films of one shot that stands still, made to be pictures. */
export const STUDIO = 'studio'

export const FORMATS = {
  wide: { name: 'Wide', width: 1920, height: 1080 },
  square: { name: 'Square', width: 1080, height: 1080 },
  tall: { name: 'Tall', width: 1080, height: 1920 },
} as const
export type FormatId = keyof typeof FORMATS
export const FORMAT_IDS = Object.keys(FORMATS) as [FormatId, ...FormatId[]]
/** Sizes of a studio picture. Its tall one is the shape that social networks show whole. */
export const PICTURES: Record<FormatId, { name: string; width: number; height: number }> = {
  wide: { name: 'Wide', width: 3840, height: 2160 },
  square: { name: 'Square', width: 2880, height: 2880 },
  tall: { name: 'Tall', width: 2400, height: 3000 },
}

/** How a stage is lit. `flat` shows every colour exactly; the others are a studio, from bright to lit by the screens. */
export const LookId = z.enum(['soft', 'dark', 'glow', 'flat', 'clean', 'black', 'sun'])
export type LookId = z.infer<typeof LookId>
export const LOOK_NAMES: Record<LookId, string> = {
  soft: 'Bright studio',
  dark: 'Dark studio',
  glow: 'Screen light',
  flat: 'Flat colours',
  clean: 'Clean studio',
  black: 'Black studio',
  sun: 'Window light',
}
/** The last three are lamps for something that stands still. Flat colours have no light, which a studio picture is about. */
export const FILM_LOOKS: readonly LookId[] = ['soft', 'dark', 'glow', 'flat']
export const STUDIO_LOOKS: readonly LookId[] = ['clean', 'black', 'sun', 'soft', 'dark', 'glow']
export const looksOf = (film: { kit?: 'studio' }) => (film.kit === STUDIO ? STUDIO_LOOKS : FILM_LOOKS)

/** What a floor or a thing is made of. Each comes in any colour. */
export const SurfaceId = z.enum(['matte', 'gloss', 'plaster', 'concrete', 'stone', 'marble', 'wood', 'metal'])
export type SurfaceId = z.infer<typeof SurfaceId>

export const Ease = z.enum(['linear', 'in', 'out', 'inOut'])
export type Ease = z.infer<typeof Ease>

/** Where a device is. Its lowest point stands at `y`, whatever way it is turned. */
export const Place = z.strictObject({
  x: z.number().default(0),
  y: z.number().default(0),
  z: z.number().default(0),
  /** Degrees about the upright axis. Positive turns its face to the right. */
  yaw: z.number().default(0),
  /** Positive leans it back. 90 lies on its back. Laptops sit flat at 20. */
  pitch: z.number().default(0),
  /** Turns it in its own plane first. */
  spin: z.number().default(0),
})
export type Place = z.infer<typeof Place>
/** Added to a device's place. Leaning or spinning turns it about its middle, so on a floor it needs a `y` as well. */
const Offset = z.strictObject({
  x: z.number().default(0),
  y: z.number().default(0),
  z: z.number().default(0),
  yaw: z.number().default(0),
  pitch: z.number().default(0),
  spin: z.number().default(0),
})
export type Offset = z.infer<typeof Offset>

/** What a view does otherwise in one picture format. */
const Instead = z
  .strictObject({
    on: z.string(),
    yaw: z.number(),
    pitch: z.number(),
    roll: z.number(),
    fill: z.number().min(0.1).max(8),
    focus: z.tuple([z.number(), z.number()]),
    shift: z.tuple([z.number(), z.number()]),
    blur: z.number().min(0).max(1),
    sharp: z.tuple([z.number().min(-1).max(1), z.number().min(-1).max(1)]),
  })
  .partial()
  .optional()

/** A camera, told by what it shows. The distance follows, so it holds for any picture format, capture and device. */
export const View = z.strictObject({
  /** The device looked at, or `all` of them. */
  on: z.string().default('all'),
  /** Degrees round the subject. Positive looks from the right. */
  yaw: z.number().default(0),
  /** Positive looks down from above. */
  pitch: z.number().default(0),
  roll: z.number().default(0),
  /** How much of the picture the whole subject takes up: 1 touches the edges, 2 shows about half of it. */
  fill: z.number().min(0.1).max(8).default(0.8),
  /** The point of the subject that is looked at: 0, 0 its middle, 1, 1 its upper right end. */
  focus: z.tuple([z.number(), z.number()]).default([0, 0]),
  /** Moves the subject within the picture, as a fraction of its width and height. Up and right are positive. */
  shift: z.tuple([z.number(), z.number()]).default([0, 0]),
  /** Angle of view of the shorter side, in degrees. Small is calm and flat, large is dramatic. */
  lens: z.number().min(8).max(80).default(26),
  /** How shallow the focus is: 0 keeps everything sharp, 1 only a narrow strip. The look decides when absent. */
  blur: z.number().min(0).max(1).optional(),
  /** What stays sharp: a point of the picture, 0, 0 its middle, 1, 1 its upper right corner. For `blur`. */
  sharp: z.tuple([z.number().min(-1).max(1), z.number().min(-1).max(1)]).optional(),
  /** Values for the square and the tall picture where the ones above leave them empty or crowded. */
  square: Instead,
  tall: Instead,
})
export type View = z.infer<typeof View>

export const Shot = z.strictObject({
  id: Id,
  seconds: z.number().min(0.3).max(30),
  from: View,
  /** Stays on `from` when absent. */
  to: View.optional(),
  ease: Ease.default('inOut'),
  /** Devices that move, by id. Without it a device stands at its place. */
  moves: z
    .record(
      z.string(),
      z.strictObject({
        from: Offset.optional(),
        to: Offset.optional(),
        ease: Ease.default('inOut'),
        /** The part of the shot it moves in. */
        start: z.number().min(0).max(1).default(0),
        end: z.number().min(0).max(1).default(1),
      }),
    )
    .default({}),
  /** Another slot for a device during this shot, by device id. */
  slots: z.record(z.string(), Slot).default({}),
  /** Devices that are not there. */
  hide: z.array(z.string()).default([]),
})
export type Shot = z.infer<typeof Shot>

export const FilmTheme = z.strictObject({ ground: Hex, ink: Hex, accent: Hex, alt: Hex })
export type FilmTheme = z.infer<typeof FilmTheme>

const Plain = z.strictObject({
  id: Id,
  name: z.string(),
  /** Set for a studio scene: one shot that stands still, made to be a picture. */
  kit: z.literal('studio').optional(),
  /** What the picture shows, in a sentence. */
  about: z.string().optional(),
  order: z.number().default(0),
  theme: FilmTheme,
  stage: z.strictObject({
    look: LookId.default('soft'),
    /** Behind everything. A second colour makes it run from `sky` above to `low` below. */
    sky: Color.default('ground'),
    low: Color.optional(),
    /** Colour of the floor. Without it the floor only takes shadows. null leaves out the floor. */
    floor: Color.nullable().optional(),
    /** What the floor is made of. Without it, plain and as shiny as the look says. */
    surface: SurfaceId.optional(),
    /** A wall behind the middle, in its own colour. `z` is below 0. */
    wall: z.strictObject({ z: z.number(), color: Color, surface: SurfaceId.optional() }).optional(),
    /** What the sun falls through, in the look `sun`. It is only seen as shadow. */
    through: z.enum(['window', 'blinds', 'leaves', 'nothing']).optional(),
    /** Where the light comes from. */
    light: z.tuple([z.number(), z.number(), z.number()]).default([-3, 6, 4]),
    shadow: z.number().min(0).max(1).default(0.35),
  }),
  /** Plain things to stand on or behind. `size` is width, height and depth; their lowest point stands at `at`. */
  props: z
    .array(
      z.strictObject({
        id: Id,
        /** A rock is flat on top, so that a device can stand on it. */
        shape: z.enum(['box', 'cylinder', 'sphere', 'rock']),
        size: z.tuple([z.number().positive(), z.number().positive(), z.number().positive()]),
        at: z.tuple([z.number(), z.number(), z.number()]),
        yaw: z.number().default(0),
        color: Color,
        surface: SurfaceId.optional(),
      }),
    )
    .default([]),
  devices: z
    .array(
      z.strictObject({
        id: Id,
        device: z.enum(DEVICE_IDS),
        /** Named after the kind of screen, as in mockups: `phone.1`, `desktop.2`. */
        slot: Slot,
        place: Place,
        body: Color.optional(),
        /** Size next to a real one. */
        scale: z.number().positive().default(1),
      }),
    )
    .min(1),
  shots: z.array(Shot).min(1),
})
/** Names in a film must be names of something in it: a slip would otherwise be drawn as something else, without a word. */
export const FilmSchema = Plain.superRefine((film, ctx) => {
  const say = (path: (string | number)[], message: string) => ctx.addIssue({ code: 'custom', path, message })
  const ids = film.devices.map((d) => d.id)
  const twice = (list: string[], path: string) => {
    for (const [i, id] of list.entries()) if (list.indexOf(id) !== i) say([path, i, 'id'], `"${id}" is there twice.`)
  }
  twice(ids, 'devices')
  twice(
    film.props.map((p) => p.id),
    'props',
  )
  twice(
    film.shots.map((s) => s.id),
    'shots',
  )
  if (ids.includes('all')) say(['devices'], '"all" is the name for every device together.')
  const known = (id: string, path: (string | number)[]) => {
    if (!ids.includes(id)) say(path, `There is no device "${id}". There are: ${ids.join(', ')}.`)
  }
  const suits = (id: string, slot: string, path: (string | number)[]) => {
    const own = film.devices.find((d) => d.id === id)
    if (own && slot.split('.')[0] !== shapeOf(own.device))
      say(path, `"${id}" has a ${shapeOf(own.device)} screen, so it cannot show "${slot}".`)
  }
  for (const [i, d] of film.devices.entries()) suits(d.id, d.slot, ['devices', i, 'slot'])
  if (film.kit === 'studio') {
    if (film.shots.length > 1) say(['shots', 1], 'A studio scene is one picture, so it has one shot.')
    const [shot] = film.shots
    if (shot?.to || Object.keys(shot?.moves ?? {}).length || shot?.hide.length)
      say(['shots', 0], 'A studio scene stands still: its shot has only "from".')
  }
  const looks = looksOf(film)
  if (!looks.includes(film.stage.look))
    say(
      ['stage', 'look'],
      `${film.kit ? 'A studio scene' : 'A film'} cannot have the look "${film.stage.look}". These can be: ${looks.join(', ')}.`,
    )
  if (film.stage.wall && film.stage.wall.z >= 0) say(['stage', 'wall', 'z'], 'A wall stands behind: z is below 0.')
  for (const [i, s] of film.shots.entries()) {
    for (const end of ['from', 'to'] as const)
      for (const on of [s[end]?.on, s[end]?.square?.on, s[end]?.tall?.on])
        if (on !== undefined && on !== 'all') known(on, ['shots', i, end, 'on'])
    for (const key of ['moves', 'slots'] as const)
      for (const id of Object.keys(s[key])) known(id, ['shots', i, key, id])
    for (const [id, slot] of Object.entries(s.slots)) suits(id, slot, ['shots', i, 'slots', id])
    for (const id of s.hide) known(id, ['shots', i, 'hide'])
    if (ids.every((id) => s.hide.includes(id))) say(['shots', i, 'hide'], 'Every device is hidden, so nothing is left.')
  }
})
export type Film = z.infer<typeof FilmSchema>
export type FilmDevice = Film['devices'][number]
