import { z } from 'zod'
import dusk from '../styles/dusk.json'

const Box = z.tuple([z.number(), z.number(), z.number(), z.number()])
export type Box = z.infer<typeof Box>

/** Colour names resolve against the project's brand colours at draw time. */
const Color = z.union([
  z.enum(['primary', 'accent', 'primaryShade', 'accentShade', 'deep', 'white', 'ink']),
  z.string().regex(/^#[0-9a-f]{6}$/i),
])
export type Color = z.infer<typeof Color>

const Stop = z.object({
  at: z.number(),
  color: Color,
  mix: z.number().min(0).max(1).optional(),
  with: Color.optional(),
})

const Text = z.strictObject({
  type: z.literal('text'),
  bind: z.enum(['headline', 'subline', 'name', 'tagline']),
  box: Box,
  /** Font size as a fraction of canvas height. */
  size: z.object({ max: z.number(), min: z.number() }),
  lines: z.number().int().min(1),
  weight: z.number(),
  align: z.enum(['left', 'center']),
  valign: z.enum(['top', 'middle', 'bottom']),
  tone: z.enum(['primary', 'muted']),
})
const Image = z.strictObject({
  type: z.literal('image'),
  bind: z.enum(['screenshot', 'logo']),
  box: Box,
  fit: z.enum(['cover', 'contain']),
  /** Corner radius as a fraction of the shorter side of the drawn image. */
  radius: z.number().default(0),
  shadow: z.boolean().default(false),
  frame: z.enum(['none', 'window']).default('none'),
  align: z.enum(['start', 'center', 'end']).default('center'),
  valign: z.enum(['start', 'center', 'end']).default('center'),
})
const Shape = z.strictObject({
  type: z.literal('shape'),
  shape: z.enum(['rect', 'circle', 'line']),
  box: Box,
  fill: Color,
  radius: z.number().default(0),
  opacity: z.number().default(1),
  /** Soft edge, as a fraction of the canvas width. */
  blur: z.number().default(0),
})
const Background = z.strictObject({
  type: z.literal('background'),
  fill: z.discriminatedUnion('type', [
    z.object({ type: z.literal('solid'), color: Color }),
    z.object({ type: z.literal('gradient'), angle: z.number(), stops: z.array(Stop).min(2) }),
  ]),
})
const Scene3d = z.strictObject({
  type: z.literal('scene3d'),
  scene: z.enum(['phone', 'browser-window']),
  camera: z.enum(['front', 'tilt-left', 'tilt-right', 'lying']),
  box: Box,
})

export type Node =
  | z.infer<typeof Text>
  | z.infer<typeof Image>
  | z.infer<typeof Shape>
  | z.infer<typeof Background>
  | z.infer<typeof Scene3d>
  | { type: 'group'; box: Box; clip: boolean; radius: number; children: Node[] }

export const Node: z.ZodType<Node> = z.lazy(() =>
  z.discriminatedUnion('type', [
    Background,
    Shape,
    Text,
    Image,
    Scene3d,
    z.strictObject({
      type: z.literal('group'),
      box: Box,
      clip: z.boolean(),
      radius: z.number(),
      children: z.array(Node),
    }),
  ]),
)

export const Layout = z.strictObject({
  id: z.string(),
  role: z.enum(['icon', 'shot', 'single']),
  /** Inclusive width/height range this layout supports. */
  aspect: z.tuple([z.number(), z.number()]),
  /** Screenshot shape this layout suits best. */
  prefers: z.enum(['landscape', 'any']).default('any'),
  nodes: z.array(Node),
})
export type Layout = z.infer<typeof Layout>

export const Style = z.strictObject({ id: z.string(), name: z.string(), layouts: z.array(Layout) })
export type Style = z.infer<typeof Style>

export const styles: Style[] = [dusk].map((s) => Style.parse(s))
export const styleById = (id: string): Style => styles.find((s) => s.id === id) ?? styles[0]!

function walk(nodes: Node[], visit: (n: Node) => void) {
  for (const n of nodes) {
    visit(n)
    if (n.type === 'group') walk(n.children, visit)
  }
}

export function layoutTraits(layout: Layout) {
  const t = { hasText: false, hasDevice: false, hasScene3d: false, usesScreenshot: false, usesLogo: false }
  walk(layout.nodes, (n) => {
    if (n.type === 'text') t.hasText = true
    if (n.type === 'scene3d') {
      t.hasScene3d = true
      t.hasDevice = true
      t.usesScreenshot = true
    }
    if (n.type === 'image') {
      if (n.bind === 'screenshot') t.usesScreenshot = true
      else t.usesLogo = true
    }
  })
  return t
}

export interface LayoutNeed {
  role: Layout['role']
  width: number
  height: number
  textAllowed: boolean
  forbid: readonly ('device' | 'scene3d')[]
  portraitShot?: boolean
}

/** Layouts of a style that may be used for an output. Store rules arrive as plain data in `need`. */
export function layoutsFor(style: Style, need: LayoutNeed): Layout[] {
  const aspect = need.width / need.height
  const fit = style.layouts.filter((l) => {
    const t = layoutTraits(l)
    return (
      l.role === need.role &&
      aspect >= l.aspect[0] - 1e-6 &&
      aspect <= l.aspect[1] + 1e-6 &&
      (need.textAllowed || !t.hasText) &&
      !(need.forbid.includes('device') && t.hasDevice) &&
      !(need.forbid.includes('scene3d') && t.hasScene3d)
    )
  })
  const suited = need.portraitShot ? fit.filter((l) => l.prefers !== 'landscape') : fit
  const shaped = suited.length ? suited : fit
  // Where text is wanted, a text-free layout would silently drop the headline.
  const withText = need.textAllowed ? shaped.filter((l) => layoutTraits(l).hasText) : []
  return withText.length ? withText : shaped
}
