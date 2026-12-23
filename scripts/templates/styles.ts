/** Looks for the template builder. A style is colours, type, the shapes behind a device, and how devices stand. */
import type { DeviceId, Pose } from '../../packages/schema/src/index.ts'
import type { Layer, Theme } from '../../packages/templates/src/schema.ts'

export type Name = 'ground' | 'ink' | 'accent' | 'alt'
export type Shape = Omit<Partial<Extract<Layer, { type: 'shape' }>>, 'color' | 'to'> & {
  x: number
  y: number
  w: number
  h: number
  color: string
  to?: string
}
export interface Place {
  /** Width / height of the picture. */
  a: number
  /** Where the device or logo is, as fractions of the picture. */
  cx: number
  cy: number
  /** Where the words end, when they are on the left. */
  from: number
  /** Where the words end, when they are above. */
  below?: number
  /** Which picture of the set this is, from 0. */
  n: number
  /** Colours that stand out from this picture's ground: a loud one and a quiet one. */
  loud: Name
  quiet: Name
}
export interface Stand {
  device: DeviceId
  pose: Partial<Pose>
}
export interface Style {
  id: string
  name: string
  theme: Partial<Theme> & Pick<Theme, 'ground' | 'ink' | 'accent' | 'alt'>
  /** Ground of each picture in turn. */
  grounds: Name[]
  /** Layout of each picture in turn. */
  flow: ('right' | 'left' | 'top' | 'duo')[]
  /** How the device of each picture stands. null is flat. */
  stands: (Stand | null)[]
  weight: number
  upper?: boolean
  leading?: number
  /** Banners with everything in the middle instead of words left and device right. */
  centred?: boolean
  /** On box art and posters its shapes stay below the name, where stores lay their own words. */
  low?: boolean
  shapes(p: Place): Shape[]
}

const circle = (a: number, cx: number, cy: number, d: number) => ({
  x: cx - d / 2,
  y: cy - (d * a) / 2,
  w: d,
  h: d * a,
})
const ring = (p: Place, d: number, color: string, stroke: number, opacity = 1): Shape => ({
  shape: 'ellipse',
  ...circle(p.a, p.cx, p.cy, d),
  color,
  stroke,
  opacity,
})
/** Three orbits round the device, each with room for a planet. They touch where the words begin and never cross them. */
const orbits = (p: Place): { at: Place; d: number }[] =>
  [0.62, 0.8, 1].map((d, i) => {
    // Under words they rise from the lower edge.
    if (p.below !== undefined) return { at: { ...p, cy: 1 }, d: (d * 2 * (1 - p.below)) / p.a }
    // In a strip the words reach far to the right, so they lie close together.
    if (p.a > 4) return { at: p, d: 0.48 + i * 0.03 }
    if (p.cx === 0.5) return { at: p, d }
    const edge = p.from + i * 0.012
    const cx = p.cx > 0.5 ? Math.max(p.cx, edge + d / 2) : Math.min(p.cx, 1 - edge - d / 2)
    return { at: { ...p, cx }, d }
  })
const f = (v: number) => Number(v.toFixed(2))
/** A wavy line across a 100 by 100 grid, closed along the bottom when `fill`. */
const wave = (y: number, swing: number, bends: number, shift: number, fill: boolean) => {
  const steps = bends * 2
  const step = 100 / steps
  let d = `M0 ${f(y + swing * Math.sin(shift))}`
  for (let i = 0; i < steps; i++) {
    const [y0, y1] = [i, i + 1].map((k) => y + swing * Math.sin(shift + (k * Math.PI) / 1.5))
    d += `C${f((i + 0.5) * step)} ${f(y0!)} ${f((i + 0.5) * step)} ${f(y1!)} ${f((i + 1) * step)} ${f(y1!)}`
  }
  return fill ? `${d}V100H0Z` : d
}
/** Width of a sheet of paper: enough to be seen round what lies on it. */
const sheet = ({ a, cx, cy, from }: Place) => {
  if (a > 4) return 0.32
  if (from > 0.4) return Math.min(0.5, 2 * (cx - from) - 0.05)
  if (cx === 0.5 && cy === 0.5) return a < 1.2 ? 0.78 : 0.76
  if (a < 1.2 && cy < 0.4) return a < 0.9 ? 0.58 : 0.5
  return a < 1 ? 0.86 : 0.56
}
/** A disc behind a device that stays clear of the words. */
const disc = ({ cx, from }: Place, d: number) => (from > 0.4 ? Math.min(d, 2 * (cx - from)) : d)
const full = { x: 0, y: 0, w: 1, h: 1 }
const flat = (device: DeviceId, yaw = 0, pitch = 0, spin = 0): Stand => ({ device, pose: { yaw, pitch, spin } })

export const STYLES: Style[] = [
  {
    id: 'orbit',
    name: 'Orbit',
    theme: {
      ground: '#10142c',
      ink: '#f4f1ea',
      accent: '#ff8a5c',
      alt: '#28306a',
      font: 'space-grotesk',
      radius: 0.03,
    },
    grounds: ['ground', 'alt', 'ground', 'accent', 'ground'],
    flow: ['right', 'left', 'top', 'right', 'duo'],
    stands: [flat('window', -26, 6), flat('window', 26, 6), null, flat('laptop', -30, -18), null],
    weight: 700,
    shapes: (p) => [
      { shape: 'ellipse', ...circle(p.a, p.cx, p.cy, disc(p, 0.46)), color: p.quiet, opacity: 0.75 },
      ...orbits(p).map(({ at, d }, i) => ring(at, d, p.loud, [0.0022, 0.0016, 0.0012][i]!, [0.7, 0.45, 0.28][i])),
      ...[200 + p.n * 47, 330 + p.n * 61].map((deg, i): Shape => {
        const { at, d } = orbits(p)[i]!
        const t = (deg * Math.PI) / 180
        const down = p.below === undefined ? Math.sin(t) : -Math.max(0.35, Math.abs(Math.sin(t)))
        const across = p.below === undefined ? Math.cos(t) : Math.sign(Math.cos(t)) * Math.sqrt(1 - down * down)
        return {
          shape: 'ellipse',
          ...circle(p.a, at.cx + (across * d) / 2, at.cy + (down * d * p.a) / 2, [0.03, 0.016][i]!),
          color: p.loud,
        }
      }),
    ],
  },
  {
    id: 'paper',
    name: 'Paper',
    theme: {
      ground: '#f3ecdf',
      ink: '#2b2a33',
      accent: '#ee6a41',
      alt: '#c9d8cf',
      font: 'newsreader',
      radius: 0.014,
      shadow: 0.22,
    },
    grounds: ['ground', 'alt', 'ground', 'ink', 'accent'],
    flow: ['right', 'top', 'left', 'right', 'duo'],
    stands: [null, null, flat('window', 0, 50, 24), null, null],
    weight: 600,
    leading: 1.02,
    shapes: (p) =>
      [
        [p.quiet, 9, sheet(p) + 0.04],
        [p.loud, -5, sheet(p)],
      ].map(
        ([color, turn, w]): Shape => ({
          shape: 'rect',
          x: p.cx - (w as number) / 2,
          y: p.cy - ((w as number) * 0.62 * Math.min(p.a, 1.5)) / 2,
          w: w as number,
          h: (w as number) * 0.62 * Math.min(p.a, 1.5),
          color: color as string,
          rotation: (turn as number) * (p.n % 2 ? -1 : 1),
        }),
      ),
  },
  {
    id: 'contour',
    name: 'Contour',
    theme: { ground: '#e8eee4', ink: '#17352c', accent: '#2f7d5b', alt: '#bfd6c2', font: 'fraunces', radius: 0.026 },
    grounds: ['ground', 'ink', 'alt', 'ground', 'ink'],
    flow: ['top', 'right', 'left', 'duo', 'right'],
    stands: [flat('laptop', 0, -12), null, flat('window', 24, 8), null, flat('laptop', -34, -20)],
    weight: 600,
    centred: true,
    shapes: (p) =>
      Array.from(
        { length: 9 },
        (_, i): Shape => ({
          shape: 'path',
          d: wave(6 + i * 11.5, 7 - i * 0.35, 2, p.n * 1.3 + i * 0.32, false),
          ...full,
          color: p.loud,
          stroke: 0.0018,
          opacity: 0.16 + (i / 9) * 0.3,
        }),
      ),
  },
  {
    id: 'prism',
    name: 'Prism',
    theme: { ground: '#fbf5e9', ink: '#1b1d2a', accent: '#f0b310', alt: '#2b66d9', font: 'unbounded', radius: 0.02 },
    grounds: ['ground', 'accent', 'alt', 'ground', 'ink'],
    flow: ['left', 'right', 'top', 'right', 'duo'],
    low: true,
    stands: [flat('window', 28, 10), flat('laptop-dark', -32, -20), null, flat('window', 0, 48, -22), null],
    weight: 700,
    shapes: (p) => {
      const left = p.cx < 0.45
      const x = left ? 0 : p.cx > 0.55 ? 0.38 : 0
      const w = x ? 0.62 : left ? 0.62 : 1
      const flip = (d: number) => (left ? 100 - d : d)
      const shape = (points: [number, number][], color: string, opacity = 1): Shape => ({
        shape: 'path',
        d: `M${points.map(([a, b]) => `${flip(a)} ${b}`).join('L')}Z`,
        x,
        y: 0,
        w,
        h: 1,
        color,
        opacity,
      })
      if (!x && !left)
        return [
          shape(
            [
              [0, 100],
              [34, 42],
              [68, 100],
            ],
            p.loud,
          ),
          shape(
            [
              [100, 100],
              [64, 34],
              [40, 100],
            ],
            p.quiet,
          ),
          shape(
            [
              [68, 100],
              [52.7, 72],
              [40, 100],
            ],
            p.loud,
            0.55,
          ),
        ]
      return [
        shape(
          [
            [40, 0],
            [100, 0],
            [100, 62],
          ],
          p.loud,
        ),
        shape(
          [
            [100, 34],
            [100, 100],
            [22, 100],
          ],
          p.quiet,
        ),
        shape(
          [
            [100, 34],
            [100, 62],
            [84, 48.5],
          ],
          p.loud,
          0.6,
        ),
      ]
    },
  },
  {
    id: 'tide',
    name: 'Tide',
    theme: { ground: '#e3f1f3', ink: '#0c2c3d', accent: '#138aa3', alt: '#98d0d8', font: 'nunito', radius: 0.04 },
    grounds: ['ground', 'ink', 'ground', 'alt', 'ink'],
    flow: ['right', 'top', 'left', 'right', 'duo'],
    stands: [flat('laptop', -28, -16), null, flat('window', 22, 6), flat('monitor', -22, -6), null],
    weight: 800,
    shapes: (p) =>
      [0, 1, 2].map(
        (i): Shape => ({
          shape: 'path',
          d: wave(70 + i * 9, 5, 2, p.n * 1.1 + i * 1.4, true),
          ...full,
          color: i === 1 ? p.loud : p.quiet,
          opacity: [0.55, 0.6, 0.9][i]!,
        }),
      ),
  },
  {
    id: 'bento',
    name: 'Bento',
    theme: { ground: '#18191d', ink: '#f6f3ee', accent: '#ffb1c4', alt: '#2c2e36', font: 'inter', radius: 0.03 },
    grounds: ['ground', 'ground', 'accent', 'ground', 'ink'],
    flow: ['right', 'left', 'right', 'top', 'duo'],
    low: true,
    stands: [null, flat('window', 18, 4), flat('laptop-dark', -30, -18), null, null],
    weight: 800,
    shapes: (p) => {
      const gap = 0.018
      const left = p.cx < 0.45
      const mid = p.cx >= 0.45 && p.cx <= 0.55
      const tile = (x: number, y: number, w: number, h: number, color: string): Shape => ({
        shape: 'rect',
        x: left ? 1 - x - w : x,
        y,
        w,
        h,
        color,
        radius: 0.09,
      })
      const g = Math.min(gap * p.a, 0.05)
      if (p.a > 4) return [tile(0.76, g, 0.12, 1 - g * 2, p.quiet), tile(0.895, g, 0.09, 1 - g * 2, p.loud)]
      const top = p.a < 0.9 && p.cy > 0.5 ? 0.42 : 0.34
      if (mid)
        return [
          tile(gap, top, 0.2, 1 - top - g, p.quiet),
          tile(0.2 + gap * 2, top, 0.6 - gap * 2, 1 - top - g, p.loud),
          tile(0.8 + gap, top, 0.2 - gap * 2, 1 - top - g, p.quiet),
        ]
      return [
        tile(p.from, g, 0.82 - p.from, 0.7, p.quiet),
        tile(0.82 + gap, g, 0.18 - gap * 2, 0.34, p.loud),
        tile(0.82 + gap, g * 2 + 0.34, 0.18 - gap * 2, 0.66 - g * 3, p.quiet),
        tile(p.from, g * 2 + 0.7, 0.82 - p.from, 0.3 - g * 3, p.loud),
      ]
    },
  },
  {
    id: 'confetti',
    name: 'Confetti',
    theme: {
      ground: '#fff3ec',
      ink: '#3a1f3c',
      accent: '#ff6a5b',
      alt: '#ffd066',
      font: 'bricolage-grotesque',
      radius: 0.035,
    },
    grounds: ['ground', 'alt', 'ink', 'ground', 'accent'],
    flow: ['top', 'left', 'right', 'duo', 'left'],
    stands: [null, flat('laptop', 30, -18), flat('window', -24, 6), null, flat('window', 0, 46, 22)],
    weight: 800,
    centred: true,
    shapes: (p) => {
      // Around the device, never under the words.
      const spots = [
        [-0.3, -0.36, 0.05],
        [0.27, -0.4, 0.035],
        [0.31, 0.1, 0.055],
        [-0.27, 0.4, 0.06],
        [0.2, 0.42, 0.04],
        [-0.33, 0.06, 0.03],
        [0.02, -0.43, 0.028],
        [-0.06, 0.44, 0.034],
      ]
      return spots.flatMap(([dx, dy, d], i): Shape[] => {
        const color = i % 3 === 1 ? p.quiet : p.loud
        const beside = Math.abs(dy!) < 0.2
        // Words stand beside a device that is off the middle, so nothing goes between the two.
        if (beside && p.a <= 4 && (p.cx - 0.5) * dx! < 0) return []
        // Beside one in the middle, they keep clear of its wider body.
        const out = beside && p.cx === 0.5 ? 1.4 : 1
        const at = circle(p.a, p.cx + dx! * out * (i % 2 === p.n % 2 ? 1 : 0.94), p.cy + dy!, d!)
        const turn = ((i * 67 + p.n * 40) % 90) - 45
        if (i % 4 === 0) return [{ shape: 'ellipse', ...at, color }]
        if (i % 4 === 1) return [{ shape: 'ellipse', ...at, color, stroke: 0.008 }]
        if (i % 4 === 2) return [{ shape: 'rect', ...at, h: at.h * 0.4, color, radius: 0.5, rotation: turn }]
        return [{ shape: 'path', d: 'M50 4L98 92H2Z', ...at, color, rotation: turn }]
      })
    },
  },
  {
    id: 'sunburst',
    name: 'Sunburst',
    theme: {
      ground: '#fde8cb',
      ink: '#54201c',
      accent: '#bf3423',
      alt: '#f5b25e',
      font: 'big-shoulders',
      radius: 0.018,
    },
    grounds: ['ground', 'accent', 'ground', 'ink', 'alt'],
    flow: ['right', 'top', 'left', 'right', 'duo'],
    stands: [flat('window', -22, 4), null, flat('laptop', 30, -18), flat('window', 0, 48, -22), null],
    weight: 800,
    upper: true,
    leading: 0.98,
    shapes: (p) => {
      const beams = 16
      const spoke = (k: number) => {
        const t = (k * Math.PI) / beams
        return `${f(50 + 50 * Math.cos(t))} ${f(50 + 50 * Math.sin(t))}`
      }
      const d = Array.from({ length: beams }, (_, i) => `M50 50L${spoke(i * 2)}L${spoke(i * 2 + 1)}Z`).join('')
      return [
        { shape: 'path', d, ...circle(p.a, p.cx, p.cy, 2.4), color: p.quiet, opacity: 0.28 },
        { shape: 'ellipse', ...circle(p.a, p.cx, p.cy, disc(p, 0.44)), color: p.loud },
      ]
    },
  },
]
