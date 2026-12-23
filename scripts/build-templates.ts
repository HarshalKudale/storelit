// Lays every style of scripts/templates/styles.ts out for every size a kit asks for, and writes the template files.
// Run: node scripts/build-templates.ts <kit> [<kit> ...] [--style=orbit]
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import type { Artifact, StoreKit } from '../packages/kits/src/schema.ts'
import type { Layer, Scene } from '../packages/templates/src/schema.ts'
import { type Name, type Shape, STYLES, type Style } from './templates/styles.ts'

const args = process.argv.slice(2)
const only = args.find((a) => a.startsWith('--style='))?.split('=')[1]
const kits = args.filter((a) => !a.startsWith('--'))
if (!kits.length) throw new Error('Name at least one kit.')

const round = (v: number) => Number(v.toFixed(4))
const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = Number.parseInt(hex.slice(i, i + 2), 16) / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!
}
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi! + 0.05) / (lo! + 0.05)
}
type Loose = Record<string, unknown> & { type: Layer['type']; x: number; y: number; w: number }

/** The Mac kit shows Macs: always solid, and seen as things on a desk are. */
function onMac(stand: Style['stands'][number]): NonNullable<Style['stands'][number]> {
  if (!stand) return { device: 'macbook-pro', pose: { yaw: 0, pitch: -12, spin: 0 } }
  const { yaw, pitch = 0, spin = 0 } = stand.pose
  if (stand.device === 'monitor') return { device: 'imac', pose: stand.pose }
  if (stand.device !== 'window') return { device: 'macbook-pro', pose: stand.pose }
  // What lies on its back turned by `spin` elsewhere is turned to that side here.
  return { device: 'macbook-air', pose: { yaw: pitch > 30 ? -spin : yaw, pitch: -14, spin: 0 } }
}

function build(style: Style, kit: StoreKit) {
  const { theme } = style
  /** The words' colour that reads best here, and two colours for shapes. */
  const on = (ground: Name) => {
    const words: Name = contrast(theme.ink, theme[ground]) > contrast(theme.ground, theme[ground]) ? 'ink' : 'ground'
    const rest = (['accent', 'alt', 'ground'] as Name[]).filter((c) => c !== ground && c !== words)
    if (rest.length < 2) rest.push(ground === 'ink' ? 'accent' : words)
    return { words, loud: rest[0]!, quiet: rest[1]! }
  }
  function scene(
    id: string,
    artifact: Artifact,
    n: number,
    at: { cx: number; cy: number; from?: number; below?: number },
    make: (c: Paint) => Loose[],
  ): Scene {
    const ground = style.grounds[n % style.grounds.length]!
    const { words, loud, quiet } = on(ground)
    const a = artifact.size.width / artifact.size.height
    const paint = { words, loud, quiet, ground }
    const things = make(paint)
    const texts = things.filter((l) => l.type === 'text')
    // Small shapes are never put behind words.
    const clear = (l: Shape) =>
      l.w > 0.12 ||
      !texts.some((t) => l.x < t.x + t.w && l.x + l.w > t.x && l.y < t.y + (t.h as number) && l.y + l.h > t.y)
    const shapes = style
      .shapes({ a, from: 0.4, ...at, n, loud, quiet })
      .map((l) => (style.low && a <= 1.05 && at.cy < 0.4 ? { ...l, y: 0.68 + l.y * 0.32, h: l.h * 0.32 } : l))
      .filter(clear)
      .map((l: Shape) => ({ type: 'shape', ...l }) as Loose)
    const count: Record<string, number> = {}
    const layers = [...shapes, ...things].map((l) => {
      const base = (l.id as string) ?? (l.shape as string) ?? l.type
      count[base] = (count[base] ?? 0) + 1
      const numbers = Object.fromEntries(Object.entries(l).map(([k, v]) => [k, typeof v === 'number' ? round(v) : v]))
      return {
        id: count[base]! > 1 ? `${base}${count[base]}` : base,
        ...numbers,
        ...(l.id ? { id: count[base]! > 1 ? `${l.id}${count[base]}` : l.id } : {}),
      }
    })
    return {
      id,
      ...(ground === 'ground' && artifact.role !== 'icon' ? {} : { ground }),
      layers: layers as unknown as Layer[],
    } as Scene
  }
  interface Paint {
    words: Name
    loud: Name
    quiet: Name
    ground: Name
  }

  const type = {
    weight: style.weight,
    ...(style.upper ? { upper: true } : {}),
    ...(style.leading ? { leading: style.leading } : {}),
  }
  const screen = (
    artifact: Artifact,
    slot: number,
    box: { x: number; y: number; w: number; h: number },
    given: Style['stands'][number],
  ): Loose => {
    const stand = kit.id === 'mac-app-store' ? onMac(given) : given
    return {
      id: 'screen',
      type: 'screen',
      slot: `screen.${slot}`,
      ...box,
      ...(artifact.forbid.includes('device')
        ? { frame: 'plain', round: 0.7 }
        : { frame: 'window', ...(stand ? { device: stand.device, pose: stand.pose } : {}) }),
    }
  }
  /** The logo on a plate of its own, since many logos have no ground. `d` is a fraction of the width. */
  const badge = (a: number, cx: number, cy: number, d: number): Loose[] => [
    {
      id: 'plate',
      type: 'shape',
      shape: 'rect',
      x: cx - d / 2,
      y: cy - (d * a) / 2,
      w: d,
      h: d * a,
      color: '#ffffff',
      radius: 0.23,
    },
    { id: 'logo', type: 'logo', x: cx - d * 0.38, y: cy - d * 0.38 * a, w: d * 0.76, h: d * 0.76 * a, radius: 0.12 },
  ]

  /** One picture of a series, by its place in it. */
  function shot(artifact: Artifact, i: number): Scene {
    const a = artifact.size.width / artifact.size.height
    const n = i + 1
    const quietly = artifact.textPolicy === 'avoid'
    const flow = style.flow[i]!
    const stand = style.stands[i]!
    // Letters keep their size against the height in pictures wider than 16:10.
    const k = Math.min(1, 1.6 / a)
    const head = 0.052 * k
    const sub = 0.0225 * k
    if (quietly) {
      if (flow === 'duo')
        return scene(`s${n}`, artifact, i, { cx: 0.5, cy: 0.5 }, () => [
          { ...screen(artifact, 1, { x: 0.42, y: 0.08, w: 0.52, h: 0.6 }, stand), id: 'screen2' },
          screen(artifact, n, { x: 0.06, y: 0.32, w: 0.56, h: 0.6 }, stand),
        ])
      return scene(`s${n}`, artifact, i, { cx: 0.5, cy: 0.5 }, () => [
        screen(artifact, n, { x: 0.1, y: 0.09, w: 0.8, h: 0.82 }, stand),
      ])
    }
    // Lying at an angle, a device reaches further than its box.
    const lean = stand?.pose.spin ? 0.05 : 0
    const words = (c: Paint, x: number, w: number): Loose[] => [
      {
        id: 'headline',
        type: 'text',
        text: `head.${n}`,
        x,
        y: 0.16,
        w,
        h: 0.4,
        size: head,
        lines: 4,
        valign: 'bottom',
        color: c.words,
        ...type,
      },
      {
        id: 'subline',
        type: 'text',
        text: `sub.${n}`,
        x,
        y: 0.585,
        w,
        h: 0.16,
        size: sub,
        lines: 3,
        weight: 500,
        color: c.words,
      },
    ]
    const above = (c: Paint): Loose[] => [
      {
        id: 'headline',
        type: 'text',
        text: `head.${n}`,
        x: 0.08,
        y: 0.06,
        w: 0.84,
        h: 0.11,
        size: head,
        lines: 1,
        align: 'center',
        valign: 'bottom',
        color: c.words,
        ...type,
      },
      {
        id: 'subline',
        type: 'text',
        text: `sub.${n}`,
        x: 0.12,
        y: 0.185,
        w: 0.76,
        h: 0.07,
        size: sub,
        lines: 1,
        align: 'center',
        weight: 500,
        color: c.words,
      },
    ]
    if (flow === 'right')
      return scene(`s${n}`, artifact, i, { cx: 0.69, cy: 0.5 }, (c) => [
        screen(artifact, n, { x: 0.42 + lean, y: 0.1, w: 0.54 - lean, h: 0.8 }, stand),
        ...words(c, 0.055, 0.33),
      ])
    if (flow === 'left')
      return scene(`s${n}`, artifact, i, { cx: 0.31, cy: 0.5 }, (c) => [
        screen(artifact, n, { x: 0.04, y: 0.1, w: 0.54 - lean * 1.6, h: 0.8 }, stand),
        ...words(c, 0.63, 0.32),
      ])
    if (flow === 'top')
      return scene(`s${n}`, artifact, i, { cx: 0.5, cy: 0.63, below: 0.28 }, (c) => [
        screen(artifact, n, { x: 0.14, y: 0.3, w: 0.72, h: 0.64 }, stand),
        ...above(c),
      ])
    return scene(`s${n}`, artifact, i, { cx: 0.5, cy: 0.63, below: 0.28 }, (c) => [
      { ...screen(artifact, 1, { x: 0.51, y: 0.33, w: 0.44, h: 0.54 }, stand), id: 'screen2' },
      screen(artifact, n, { x: 0.05, y: 0.33, w: 0.44, h: 0.54 }, stand),
      ...above(c),
    ])
  }

  /** A single picture, by its shape and what may be on it. */
  function graphic(artifact: Artifact): Scene {
    const { width, height } = artifact.size
    const a = width / height
    const { id } = artifact
    const stand = style.stands[0]!
    if (artifact.role === 'icon') {
      if (artifact.alpha)
        return { id, span: 1, layers: [{ id: 'logo', type: 'logo', x: 0, y: 0, w: 1, h: 1 }] as unknown as Layer[] }
      return scene(id, artifact, 0, { cx: 0.5, cy: 0.5 }, () => badge(1, 0.5, 0.5, 0.62))
    }
    const name = (c: Paint, box: object, size: number, align = 'left'): Loose =>
      ({
        id: 'name',
        type: 'text',
        text: 'name',
        size,
        lines: 2,
        align,
        color: c.words,
        ...type,
        ...box,
      }) as unknown as Loose
    const line = (c: Paint, box: object, size: number, align = 'left', lines = 2): Loose =>
      ({
        id: 'tagline',
        type: 'text',
        text: 'tagline',
        size,
        lines,
        align,
        weight: 500,
        color: c.words,
        ...box,
      }) as unknown as Loose
    // No words and no screens: the logo as a solid tile.
    if (artifact.textPolicy === 'avoid')
      return scene(id, artifact, 0, { cx: 0.5, cy: 0.42 }, () => [
        {
          id: 'logo',
          type: 'logo',
          x: 0.38,
          y: 0.42 - 0.12 * a,
          w: 0.24,
          h: 0.24 * a,
          radius: 0.22,
          shadow: true,
          body: '#ffffff',
          pose: { yaw: -24, pitch: 12, spin: 0 },
        },
      ])
    // A strip. Its middle is the only part that is always seen.
    if (a > 4)
      return scene(id, artifact, 0, { cx: 0.98, cy: 0.5 }, (c) => [
        ...badge(a, 0.295, 0.5, 0.075),
        name(c, { x: 0.35, y: 0.2, w: 0.36, h: 0.34, valign: 'bottom' }, 0.042),
        line(c, { x: 0.35, y: 0.575, w: 0.36, h: 0.2 }, 0.0175, 'left', 1),
      ])
    if (a < 0.9 && id === 'post')
      return scene(id, artifact, 0, { cx: 0.5, cy: 0.67, below: 0.42 }, (c) => [
        ...badge(a, 0.135, 0.115, 0.11),
        name(c, { x: 0.215, y: 0.08, w: 0.7, h: 0.07, valign: 'middle' }, 0.05),
        {
          id: 'headline',
          type: 'text',
          text: 'head.1',
          x: 0.08,
          y: 0.2,
          w: 0.84,
          h: 0.2,
          size: 0.105,
          lines: 2,
          valign: 'top',
          color: c.words,
          ...type,
        },
        screen(artifact, 1, { x: 0.04, y: 0.42, w: 0.92, h: 0.5 }, stand),
      ])
    if (a <= 1.05)
      // Box art and posters keep their lower third free.
      return scene(id, artifact, a < 0.9 ? 0 : 1, { cx: 0.5, cy: a < 0.9 ? 0.3 : 0.28 }, (c) => [
        ...badge(a, 0.5, a < 0.9 ? 0.3 : 0.28, a < 0.9 ? 0.36 : 0.3),
        name(
          c,
          { x: 0.06, y: a < 0.9 ? 0.48 : 0.49, w: 0.88, h: 0.17, valign: 'middle' },
          a < 0.9 ? 0.13 : 0.11,
          'center',
        ),
      ])
    // Too small for a screen.
    if (width < 600)
      return style.centred
        ? scene(id, artifact, 1, { cx: 0.5, cy: 0.5 }, (c) => [
            ...badge(a, 0.5, 0.34, 0.23),
            name(c, { x: 0.06, y: 0.62, w: 0.88, h: 0.24, valign: 'middle' }, 0.105, 'center'),
          ])
        : scene(id, artifact, 0, { cx: 0.79, cy: 0.5, from: 0.61 }, (c) => [
            ...badge(a, 0.79, 0.5, 0.27),
            name(c, { x: 0.07, y: 0.13, w: 0.52, h: 0.32, valign: 'bottom' }, 0.092),
            line(c, { x: 0.07, y: 0.49, w: 0.5, h: 0.32 }, 0.044, 'left', 3),
          ])
    const k = Math.min(1, 1.9 / a)
    return scene(id, artifact, a > 2.2 ? 1 : id === 'website' ? 3 : 0, { cx: 0.72, cy: 0.5, from: 0.47 }, (c) => [
      screen(artifact, 1, { x: 0.48, y: 0.12, w: 0.48, h: 0.76 }, stand),
      ...badge(a, 0.055 + 0.044 * k, 0.21, 0.088 * k),
      name(c, { x: 0.055, y: 0.34, w: 0.4, h: 0.21, valign: 'bottom' }, 0.066 * k),
      line(c, { x: 0.055, y: 0.575, w: 0.37, h: 0.28 }, 0.03 * k, 'left', 3),
    ])
  }

  return {
    id: style.id,
    kit: kit.id,
    name: style.name,
    order: 30 + STYLES.indexOf(style),
    theme,
    artifacts: Object.fromEntries(
      kit.artifacts.map((artifact) => [
        artifact.id,
        artifact.role === 'screenshot' ? style.flow.map((_, i) => shot(artifact, i)) : [graphic(artifact)],
      ]),
    ),
  }
}

for (const id of kits) {
  const kit = JSON.parse(readFileSync(`packages/kits/data/${id}.json`, 'utf8')) as StoreKit
  mkdirSync(`packages/templates/data/${id}`, { recursive: true })
  for (const style of STYLES.filter((s) => !only || s.id === only))
    writeFileSync(`packages/templates/data/${id}/${style.id}.json`, `${JSON.stringify(build(style, kit), null, 1)}\n`)
}
console.log(`${kits.length} kits, ${only ? 1 : STYLES.length} styles each`)
