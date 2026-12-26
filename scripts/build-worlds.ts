// Lays every world of scripts/templates/worlds.ts out for every size a kit asks for, and writes the template files.
// Run: node scripts/build-worlds.ts [kit ...] [--world=dunes]
// Every length here is in widths of the picture, from its upper left corner, so that a layout keeps its proportions in
// pictures of any height. A template file has heights as fractions of the height, which `scene` works out at the end.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import type { Artifact, StoreKit } from '../packages/kits/src/schema.ts'
import { SCENERY, type Scenery } from '../packages/templates/src/scenery.ts'
import type { Layer } from '../packages/templates/src/schema.ts'
import { type Name, type Prop, type Tall, type Wide, WORLDS, type World } from './templates/worlds.ts'

const args = process.argv.slice(2)
const only = args.find((a) => a.startsWith('--world='))?.split('=')[1]
const wanted = args.filter((a) => !a.startsWith('--'))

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
/** A layer before its heights are turned into fractions. */
type Loose = { type: Layer['type']; x: number; y: number; w: number; h?: number } & Record<string, unknown>
/** A scene as its file has it: without what the schema fills in. */
interface Written {
  id: string
  ground?: string
  layers: object[]
}
/** Things that need something to stand on. */
const GROUNDED = ['pebbles', 'sprig', 'plinth']
const UPRIGHT = { yaw: 0, pitch: 0, spin: 0 }

/** Which device a picture shows, and how high one is for its width. */
function deviceFor(kit: StoreKit, artifact: Artifact, wide: boolean, i: number) {
  const { id } = artifact
  const of = (frame: 'phone' | 'window', device: string, ratio: number) => ({ frame, device, ratio })
  if (artifact.forbid.includes('device'))
    return { frame: 'plain' as const, device: undefined, ratio: wide ? 0.62 : 1.78 }
  if (kit.id === 'app-store') {
    if (id === 'ipad-13') return of('phone', 'ipad', 1.32)
    if (id === 'duo-outer') return of('phone', 'iphone-duo', 1.44)
    if (id === 'duo-inner') return of('phone', 'iphone-duo-open', 0.71)
    return of('phone', 'iphone-pro', 2.06)
  }
  if (kit.id === 'play-store') {
    if (id === 'fold-outer') return of('phone', 'android-fold', 1.58)
    if (id === 'fold-wide') return of('phone', 'android-fold-open', 0.76)
    return of('phone', 'android-round', 2.13)
  }
  if (kit.id === 'mac-app-store') return of('window', (['macbook-pro', 'imac', 'macbook-air'] as const)[i % 3]!, 0.7)
  return of('window', (['laptop', 'window', 'monitor'] as const)[i % 3]!, 0.68)
}

function build(world: World, kit: StoreKit) {
  const { theme } = world
  const all = SCENERY as Record<string, Scenery>
  const set = world.set && all[world.set]!
  /** The words that read best on a colour. */
  const wordsOn = (c: Name): Name =>
    contrast(theme.ink, theme[c]) >= contrast(theme.ground, theme[c]) ? 'ink' : 'ground'

  function frame(artifact: Artifact, i: number) {
    const a = artifact.size.width / artifact.size.height
    const H = 1 / a
    const ground = world.grounds?.[i % world.grounds.length] ?? 'ground'
    const ink = wordsOn(ground)
    const loud: Name = ground === 'accent' ? (ink === 'ink' ? 'ground' : 'ink') : 'accent'
    const wide = a > 1.15
    // Widths of a phone picture that go across. A lower picture shows more of the place, so that it has as much sky for
    // the words. A set is 2.18 high.
    const across = wide ? Math.min(3.2, 2.1 * a) : H < 1.6 ? Math.min(2.4, 1.94 / H) : 1
    const k = 1 / across
    return { artifact, a, H, i, n: i + 1, ground, ink, loud, wide, across, k }
  }
  type At = ReturnType<typeof frame>

  /** The place, behind and before what stands in it. */
  function place(at: At, from: number, up = 0) {
    if (!set) return { back: [], front: [] }
    // A place is eight pictures long. Longer rows come back the other way.
    const last = set.wide - at.across
    const turn = Math.floor(from / Math.max(last, 0.01) + 1e-6)
    const at0 = from <= last + 1e-6 ? from : turn % 2 ? Math.max(0, 2 * last - from) : from % last
    const flip = from > last + 1e-6
    const one = (part: 'back' | 'front'): Loose => ({
      id: part === 'back' ? 'place' : 'before',
      type: 'set',
      set: world.set,
      ...(part === 'front' ? { part } : {}),
      x: 0,
      y: 0,
      w: 1,
      h: at.H,
      ...(at0 ? { from: at0 } : {}),
      ...(up ? { up } : {}),
      ...(at.across === 1 ? {} : { wide: at.across }),
      ...(flip ? { flip } : {}),
    })
    return { back: [one('back')], front: set.front ? [one('front')] : [] }
  }
  /** Where the ground is that a device stands on, and its shadow there. */
  const foot = (at: At, up = 0) => at.H - ((set?.foot ?? 0.12) - up) * at.k
  const cast = (at: At, standing: boolean) => {
    if (!set?.cast) return {}
    const { x, y, blur, strength, floor } = set.cast
    if (standing && floor) return { cast: { x: x * at.k, y: y * at.k, blur: blur * at.k, strength, floor } }
    // Off the ground, or on a wall, a soft one that falls the same way.
    const by = at.wide ? 0.5 : 1
    if (floor)
      return {
        cast: {
          x: Math.sign(x) * 0.035 * by,
          y: 0.07 * by,
          blur: 0.1 * by,
          strength: Math.min(0.5, strength * 1.05),
          floor: false,
        },
      }
    return { cast: { x: x * by, y: y * by, blur: blur * by, strength, floor } }
  }
  const props = (at: At, list: Prop[], near: boolean): Loose[] =>
    list
      .filter((p) => !!p.near === near)
      .map((p) => {
        const by = at.wide ? at.H : Math.min(1, at.H / 1.75)
        const { wide, high } = all[p.thing]!
        const w = p.w * by
        const h = (w * high) / wide
        return {
          id: p.thing,
          type: 'thing',
          thing: p.thing,
          x: p.x - w / 2,
          y: at.H - p.up * by - h / 2,
          w,
          ...(p.turn ? { rotation: p.turn } : {}),
        }
      })
  /** The ground's colour over a part of a lively place, soft at its edge, so that words can be read there. */
  const mistAt = (at: At, x: number, y: number, w: number, h: number, opacity: number): Loose[] =>
    set
      ? [
          {
            id: 'mist',
            type: 'shape',
            shape: 'ellipse',
            x,
            y,
            w,
            h,
            color: at.ground,
            soft: Math.min(w, h) * 0.16,
            opacity,
          },
        ]
      : []
  const text = (
    at: At,
    key: string,
    x: number,
    y: number,
    w: number,
    size: number,
    more: Record<string, unknown> = {},
  ): Loose => {
    const lines = (more.lines as number | undefined) ?? 2
    const leading = key.startsWith('sub.') || key === 'tagline' ? 1.35 : (world.leading ?? 1.08)
    return {
      id: key.split('.')[0]!,
      type: 'text',
      text: key,
      x,
      y,
      w,
      h: lines * size * leading * 1.04,
      size,
      lines,
      color: at.ink,
      ...more,
    }
  }
  const type = {
    weight: world.weight,
    ...(world.upper ? { upper: true } : {}),
    ...(world.leading ? { leading: world.leading } : {}),
  }
  const markOn = (at: At) => {
    const { as, color } = world.mark
    // A colour that is the ground's own would not be seen.
    const seen: Name = color === at.ground ? at.loud : (color as Name)
    if (as === 'color' && contrast(theme[seen], theme[at.ground]) < 2.4) return { as: 'underline', color: seen }
    return { as, color: as === 'box' && at.ink !== 'ink' ? at.loud : seen }
  }
  /** Headline, and a line under it. Says where they end. */
  function head(
    at: At,
    given: {
      x?: number
      y: number
      w?: number
      size: number
      lines?: number
      align?: 'left' | 'center'
      sub?: boolean
      n?: number
      color?: string
      valign?: 'top' | 'middle' | 'bottom'
    },
  ) {
    const { y, lines = world.lines ?? 2, sub = false } = given
    const align = given.align ?? world.align ?? 'center'
    const x = given.x ?? 0.075
    const w = given.w ?? 0.85
    const size = given.size * (world.type ?? 1)
    const n = given.n ?? at.n
    const first = text(at, `head.${n}`, x, y, w, size, {
      ...type,
      lines,
      align,
      // A short headline stays with the line under it, not with the edge above.
      valign: given.valign ?? 'bottom',
      mark: markOn(at),
      ...(given.color ? { color: given.color } : {}),
    })
    const small = at.wide ? 0.0215 : at.H > 1.6 ? 0.043 : 0.034
    const under = y + first.h! + small * 0.35
    const second = text(
      at,
      `sub.${n}`,
      align === 'center' ? x + w * 0.05 : x,
      under,
      align === 'center' ? w * 0.9 : w,
      small,
      { weight: 500, align, ...(given.color ? { color: given.color } : {}) },
    )
    return { layers: sub ? [first, second] : [first], end: sub ? under + small * 1.35 * 2 : y + first.h! }
  }
  /** A device, by its lower edge or its upper one. */
  function screen(
    at: At,
    slot: number,
    given: {
      x: number
      w: number
      top?: number
      foot?: number
      h?: number
      standing?: boolean
      pose?: object
      id?: string
      turn?: number
    },
  ): Loose {
    const d = deviceFor(kit, at.artifact, at.wide, at.i)
    const { x, w, standing = false } = given
    const flat = d.frame === 'plain'
    // A phone's picture may go in a kit that is for every platform, so there a box says how high it can be.
    const boxed = given.h !== undefined || !kit.devices || flat
    const h = given.h ?? w * d.ratio
    const top = given.top ?? given.foot! - h
    // Things on a desk are seen from a little above.
    const seen = d.device?.startsWith('macbook') || d.device === 'laptop' ? { yaw: 0, pitch: -10, spin: 0 } : UPRIGHT
    return {
      id: given.id ?? 'screen',
      type: 'screen',
      slot: `screen.${slot}`,
      frame: d.frame,
      ...(boxed
        ? { x, y: top, w, h }
        : given.top === undefined
          ? { x, y: given.foot!, w, anchor: 'bottom' }
          : { x, y: top, w }),
      ...(flat ? {} : { device: d.device, pose: given.pose ?? seen }),
      ...(given.turn ? { rotation: given.turn } : {}),
      ...cast(at, standing),
    }
  }
  /** Something lifted off a screen. `grow` is how many times its size there. */
  const piece = (slot: number, nth: number, grow: number, x = 0, y = 0, more: Record<string, unknown> = {}): Loose => ({
    id: 'piece',
    type: 'art',
    art: nth === 1 ? `piece.${slot}` : `piece.${slot}.${nth}`,
    on: 'screen',
    x,
    y,
    w: grow,
    shadow: true,
    ...more,
  })

  /** Pictures that are higher than wide. */
  function tall(at: At, shot: Tall): Loose[] {
    const { H, n, i } = at
    const { ratio } = deviceFor(kit, at.artifact, false, i)
    const s = H > 1.9 ? 0.104 : H > 1.6 ? 0.094 : 0.074
    const top = H > 1.9 ? 0.13 : 0.085
    const things = world.props[i % world.props.length]!
    // A lower picture has no room for a device under the words unless the ground is lower too.
    const up = H > 1.6 && H < 1.9 ? 0.09 : 0
    const { back, front } = place(at, i * at.across, up)
    const upright = kit.id === 'app-store'
    const far = props(at, things, false)
    const near = props(at, things, true)
    const roomy = H > 1.5
    const say = (more: Parameters<typeof head>[1] extends infer G ? Partial<G> : never = {}) =>
      head(at, { y: top, size: s, sub: roomy, ...more })
    const middle = (w: number) => (1 - w) / 2
    if (shot === 'stand') {
      const words = say()
      const base = foot(at, up)
      const w = Math.min(roomy ? 0.74 : 0.8, (base - words.end - 0.045) / ratio)
      return [
        ...back,
        ...far,
        screen(at, n, { x: middle(w), w, foot: base, standing: true }),
        ...front,
        ...near,
        ...words.layers,
      ]
    }
    if (shot === 'sign') {
      // The board of the sign takes 0.85 of its width, and its middle is a little below that of the whole.
      const w = roomy ? 1.02 : 0.86
      const y = -0.03
      const mid = y + w * 0.31
      const board = { w: w * 0.78, h: w * 0.36 }
      const size = Math.min(s, board.h / 2.3) * 0.96
      const words = head(at, {
        x: 0.5 - board.w / 2,
        y: mid - (size * 2.16 * (world.type ?? 1)) / 2,
        w: board.w,
        size,
        align: 'center',
        valign: 'middle',
        color: 'ink',
      })
      const base = foot(at, up)
      const wide = Math.min(0.74, (base - mid - w * 0.27) / ratio)
      const hung: Loose = { id: 'sign', type: 'thing', thing: 'sign', x: 0.5 - w / 2, y, w }
      return [
        ...back,
        ...far,
        screen(at, n, { x: middle(wide), w: wide, foot: base, standing: true }),
        ...front,
        ...near,
        hung,
        ...words.layers,
      ]
    }
    if (shot === 'note') {
      const w = roomy ? 0.76 : 0.56
      const y = top - 0.05
      const size = s * 1.06
      const on = wordsOn('accent')
      const words = head(at, {
        x: 0.5 - w * 0.325,
        y: y + w * 0.47 - size * 1.66,
        w: w * 0.66,
        size,
        lines: 3,
        align: 'left',
        valign: 'middle',
        color: on,
      })
      const wide = roomy ? 0.78 : 0.74
      const down = y + w * 0.88
      const paper: Loose = { id: 'note', type: 'thing', thing: 'note', x: 0.5 - w / 2, y, w, rotation: -3 }
      const strip: Loose = {
        id: 'tape',
        type: 'thing',
        thing: 'tape',
        x: 0.36,
        y: y - 0.02,
        w: 0.28,
        rotation: -5,
        paint: { accent: 'alt' },
      }
      return [
        ...back,
        ...far,
        screen(at, n, { x: middle(wide), w: wide, top: down }),
        piece(n, 1, 1.16),
        ...near,
        paper,
        strip,
        ...words.layers.map((l) => ({ ...l, rotation: -3, mark: { as: 'underline', color: on } })),
      ]
    }
    if (shot === 'lift') {
      const words = say()
      const w = roomy ? 0.8 : 0.78
      return [
        ...back,
        ...far,
        screen(at, n, { x: middle(w), w, top: words.end + 0.075 }),
        piece(n, 1, 1.2, 0, 0, { rotation: -2 }),
        piece(n, 2, 1.12, 0.03),
        ...near,
        ...words.layers,
      ]
    }
    if (shot === 'close') {
      const words = say({ align: 'left' })
      const w = roomy ? 1.16 : 0.98
      const left = i % 4 < 2
      return [
        ...back,
        ...far,
        screen(at, n, { x: left ? 0.12 : 0.88 - w, w, top: words.end + 0.08 }),
        piece(n, 1, 1.06, left ? -0.05 : 0.05, 0, { rotation: left ? -2 : 2 }),
        ...near,
        ...words.layers,
      ]
    }
    if (shot === 'pair') {
      const words = say({ sub: false })
      const other = n > 1 ? n - 1 : 2
      const [w1, w2] = roomy ? [0.58, 0.66] : [0.52, 0.58]
      const y = words.end + 0.06
      return [
        ...back,
        ...far,
        screen(at, other, { id: 'screen2', x: 0.45, w: w1, top: y }),
        screen(at, n, { x: 0.03, w: w2, top: y + (roomy ? 0.3 : 0.16) }),
        piece(n, 1, 1.08, 0.03),
        ...near,
        ...words.layers,
      ]
    }
    if (shot === 'low') {
      const lines = world.lines ?? 2
      const size = s * (world.type ?? 1)
      const room = lines * size * (world.leading ?? 1.08) + 0.17
      const w = roomy ? 0.82 : 0.7
      const words = head(at, { y: H - room, size: s, sub: roomy })
      return [
        ...back,
        ...far,
        screen(at, n, { x: middle(w), w, foot: H - room - 0.07 }),
        piece(n, 1, 1.18, 0, 0, { rotation: 2 }),
        ...near,
        ...words.layers,
      ]
    }
    if (shot === 'tilt' && !upright && !at.artifact.forbid.includes('device')) {
      const words = say()
      const w = roomy ? 0.82 : 0.7
      const side = i % 2 ? 1 : -1
      return [
        ...back,
        ...far,
        screen(at, n, {
          x: middle(w) + 0.02 * side,
          w,
          top: words.end + 0.06,
          pose: { yaw: 24 * side, pitch: 8, spin: -7 * side },
        }),
        ...front,
        ...near,
        ...words.layers,
      ]
    }
    if (shot === 'tiny') {
      const words = say({ size: s * Math.min(roomy ? 1.42 : 1.25, 1.62 / (world.type ?? 1)), lines: 3, sub: false })
      const base = foot(at, up)
      const w = Math.min(0.56, (base - words.end - 0.04) / ratio)
      return [
        ...back,
        ...far,
        screen(at, n, { x: middle(w), w, foot: base, standing: true }),
        ...front,
        ...near,
        ...words.layers,
      ]
    }
    if (shot === 'tiles') {
      const words = head(at, {
        x: 0.115,
        y: top + 0.05,
        w: 0.77,
        size: s * 0.92,
        sub: roomy,
        color: wordsOn(i % 2 ? 'alt' : 'ground'),
      })
      const g = 0.045
      const card = (id: string, x: number, y: number, w: number, h: number, color: string): Loose => ({
        id,
        type: 'shape',
        shape: 'rect',
        x,
        y,
        w,
        h,
        color,
        radius: 0.055,
      })
      const end = words.end + 0.06
      const small = roomy ? 0.36 : 0.26
      const row = H - g - small
      const half = (1 - g * 3) / 2
      const loud: Name = i % 2 ? 'accent' : 'alt'
      const tile = (p: Prop, x: number): Loose => ({
        id: p.thing,
        type: 'thing',
        thing: p.thing,
        x: x + half / 2 - small * 0.36,
        y: row + small * 0.14,
        w: small * 0.72,
      })
      const w = Math.min(0.74, ((row - end) * 1.35) / ratio)
      const on = wordsOn(loud)
      return [
        card('tile', g, top - 0.02, 1 - g * 2, end - top + 0.02, i % 2 ? 'alt' : '#ffffff'),
        card('tile', g, end + g, 1 - g * 2, row - end - g * 2, loud),
        screen(at, n, { x: middle(w), w, top: end + g + 0.055 }),
        piece(n, 1, 1.14),
        // The lower tiles lie before the device, which so stands in a pocket.
        card('pocket', 0, row - g, 1, small + g * 2, at.ground),
        card('tile', g, row, half, small, i % 2 ? '#ffffff' : 'accent'),
        card('tile', g * 2 + half, row, half, small, on === 'ink' ? 'ink' : '#ffffff'),
        ...things.slice(0, 1).map((p) => ({ ...tile(p, g), ...(i % 2 ? {} : { paint: { accent: '#ffffff' } }) })),
        ...things.slice(1, 2).map((p) => ({ ...tile(p, g * 2 + half), id: `${p.thing}` })),
        ...words.layers,
      ]
    }
    // The last picture says the name.
    if (shot === 'finale') {
      const d = roomy ? 0.2 : 0.14
      const big = (roomy ? 0.125 : 0.09) * Math.min(1.3, world.type ?? 1)
      const y = top + 0.02
      const name = text(at, 'name', 0.08, y + d + 0.04, 0.84, big, { ...type, lines: 1, align: 'center' })
      const line = text(at, 'tagline', 0.12, y + d + 0.05 + name.h!, 0.76, roomy ? 0.046 : 0.034, {
        weight: 500,
        align: 'center',
      })
      const w = roomy ? 0.76 : 0.7
      // What stands about is on both sides of the logo here.
      const around = [...far, ...near]
        .filter((l) => !GROUNDED.includes(l.thing as string))
        .slice(0, 2)
        .map((l, j) => {
          const wide = Math.min(l.w, 0.21)
          const high = (wide * all[l.thing as Prop['thing']]!.high) / all[l.thing as Prop['thing']]!.wide
          return { ...l, w: wide, x: (j ? 0.84 : 0.16) - wide / 2, y: y + d * (j ? 0.72 : 0.4) - high / 2 }
        })
      return [
        ...back,
        ...around,
        screen(at, n, { x: middle(w), w, top: line.y + line.h! + 0.03 }),
        ...front,
        { id: 'logo', type: 'logo', x: 0.5 - d / 2, y, w: d, h: d, radius: 0.23, plate: '#ffffff', shadow: true },
        name,
        line,
      ]
    }
    return tall(at, 'lift')
  }

  /** Pictures that are wider than high, up to twice. */
  function wide(at: At, shot: Wide): Loose[] {
    const { H, n, i, k } = at
    const { ratio } = deviceFor(kit, at.artifact, true, i)
    const s = 0.052 * Math.min(1, H / 0.6)
    const things = world.wideProps[i % world.wideProps.length]!
    const { back, front } = place(at, i * 1.2)
    const far = props(at, things, false)
    const near = props(at, things, true)
    const top = 0.05
    const base = foot(at) + 0.02 * k
    const column = (left: boolean, more: { size?: number; lines?: number } = {}) => {
      const size = more.size ?? s
      const lines = more.lines ?? 3
      const h = lines * size * (world.type ?? 1) * (world.leading ?? 1.08) + 0.075
      return head(at, {
        x: left ? 0.055 : 0.625,
        // Above what stands about in a place.
        y: Math.max(0.05, set ? H * 0.09 : (H - h) / 2 - 0.02),
        w: 0.32,
        size,
        lines,
        sub: true,
        align: 'left',
      })
    }
    if (shot === 'stand') {
      const words = head(at, { x: 0.1, y: top, w: 0.8, size: s, lines: 1, sub: false, align: 'center' })
      const h = base - words.end - 0.035
      const w = Math.min(0.72, h / ratio)
      return [
        ...back,
        ...far,
        screen(at, n, { x: (1 - w) / 2, w, foot: base, standing: true, ...(kit.devices ? {} : { h }) }),
        ...front,
        ...near,
        ...words.layers,
      ]
    }
    if (shot === 'left' || shot === 'right') {
      const left = shot === 'left'
      const words = column(left)
      const w = 0.62
      const h = Math.min(H * 0.84, w * ratio)
      const y = Math.min(base, H - 0.045)
      const { mist } = world.banner
      return [
        ...back,
        ...(mist ? mistAt(at, left ? -0.2 : 0.5, -H * 0.35, 0.7, H * 1.25, mist * 0.9) : []),
        ...far,
        screen(at, n, { x: left ? 0.42 : -0.04, w, foot: y, standing: true, ...(kit.devices ? {} : { h }) }),
        ...front,
        piece(n, 1, 1.14, left ? 0.02 : -0.02),
        ...near,
        ...words.layers,
      ]
    }
    if (shot === 'sign') {
      const w = 0.42
      const mid = w * 0.31 - 0.01
      const size = Math.min(s * 0.92, 0.05)
      const words = head(at, {
        x: 0.075 + w * 0.1,
        y: mid - (size * 2.2 * (world.type ?? 1)) / 2,
        w: w * 0.8,
        size,
        align: 'center',
        valign: 'middle',
        color: 'ink',
      })
      const h = Math.min(H * 0.8, 0.56 * ratio)
      const hung: Loose = { id: 'sign', type: 'thing', thing: 'sign', x: 0.075, y: -0.01, w }
      return [
        ...back,
        ...far,
        screen(at, n, { x: 0.4, w: 0.56, foot: base, standing: true, ...(kit.devices ? {} : { h }) }),
        ...front,
        piece(n, 1, 1.14, 0.02),
        ...near,
        hung,
        ...words.layers,
      ]
    }
    if (shot === 'pair') {
      const words = head(at, { x: 0.1, y: top, w: 0.8, size: s, lines: 1, sub: false, align: 'center' })
      const other = n > 1 ? n - 1 : 2
      const w = 0.52
      const h = Math.min(w * ratio, H - words.end)
      return [
        ...back,
        ...far,
        screen(at, other, { id: 'screen2', x: 0.44, w, top: words.end + 0.045, ...(kit.devices ? {} : { h }) }),
        screen(at, n, { x: 0.05, w, top: words.end + 0.12, ...(kit.devices ? {} : { h }) }),
        piece(n, 1, 1.4, 0.02),
        ...near,
        ...words.layers,
      ]
    }
    if (shot === 'tiles') {
      const g = 0.022
      const left = i % 2 === 0
      const col = 0.36
      const x0 = left ? g : 1 - g - col
      const x1 = left ? g * 2 + col : g
      const w1 = 1 - col - g * 3
      const small = H * 0.32
      const row = H - g - small
      const half = (col - g) / 2
      const card = (id: string, x: number, y: number, w: number, h: number, color: string): Loose => ({
        id,
        type: 'shape',
        shape: 'rect',
        x,
        y,
        w,
        h,
        color,
        radius: 0.022,
      })
      const face: Name = i % 2 ? 'accent' : 'alt'
      const lines = 3
      const size = s * 0.84
      const words = head(at, {
        x: x0 + 0.03,
        y: g + 0.035,
        w: col - 0.055,
        size,
        lines,
        sub: true,
        align: 'left',
        color: 'ink',
      })
      const w = w1 * 0.94
      const h = Math.min(w * ratio, H - g * 2 - 0.05)
      const tile = (p: Prop, x: number, more = {}): Loose => ({
        id: p.thing,
        type: 'thing',
        thing: p.thing,
        x: x + half / 2 - small * 0.36,
        y: row + small * 0.14,
        w: small * 0.72,
        ...more,
      })
      return [
        card('tile', x1, g, w1, H - g * 2, face),
        screen(at, n, { x: x1 + (w1 - w) / 2, w, top: g + (H - g * 2 - h) / 2, h }),
        piece(n, 1, 1.12),
        card('tile', x0, g, col, row - g * 2, '#ffffff'),
        card('tile', x0, row, half, small, i % 2 ? 'alt' : 'accent'),
        card('tile', x0 + half + g, row, half, small, 'ink'),
        ...things.slice(0, 1).map((p) => tile(p, x0, i % 2 ? {} : { paint: { accent: '#ffffff' } })),
        ...things.slice(1, 2).map((p) => tile(p, x0 + half + g)),
        ...words.layers,
      ]
    }
    // Close: the screen runs off two edges, under the words.
    const words = head(at, { x: 0.055, y: top, w: 0.62, size: s, lines: 1, sub: true, align: 'left' })
    const w = 0.92
    return [
      ...back,
      ...far,
      screen(at, n, { x: 0.13, w, top: words.end + 0.03, h: w * ratio }),
      piece(n, 1, 1.5, -0.04),
      ...near,
      ...words.layers,
    ]
  }

  /** Where a store wants no words, the screen itself in the place. */
  function quiet(at: At): Loose[] {
    const { H, n, i } = at
    const { back, front } = place(at, at.wide ? i * 1.2 : i * at.across)
    const list = (at.wide ? world.wideProps : world.props)[i % (at.wide ? world.wideProps : world.props).length]!
    const things = world.set || i % 2 ? list.filter((p) => p.x < 0.2 || p.x > 0.8) : []
    if (world.id === 'pockets') {
      const g = at.wide ? 0.022 : 0.045
      return [
        {
          id: 'tile',
          type: 'shape',
          shape: 'rect',
          x: g,
          y: g,
          w: 1 - g * 2,
          h: H - g * 2,
          color: i % 2 ? 'accent' : 'alt',
          radius: at.wide ? 0.022 : 0.055,
        },
        screen(at, n, { x: 0.1, w: 0.8, top: H * 0.09, h: H * 0.82 }),
        piece(n, 1, 1.2),
      ]
    }
    if (at.wide && !at.artifact.forbid.includes('device') && i % 2 === 0) {
      const base = foot(at) + 0.02 * at.k
      const { ratio } = deviceFor(kit, at.artifact, true, i)
      const h = base - 0.05
      const w = Math.min(0.8, h / ratio)
      return [
        ...back,
        ...props(at, things, false),
        screen(at, n, { x: (1 - w) / 2, w, foot: base, standing: true, ...(kit.devices ? {} : { h }) }),
        ...front,
        ...props(at, things, true),
      ]
    }
    const [mx, my] = at.wide ? [0.1, H * 0.08] : [0.09, H * 0.07]
    return [
      ...back,
      ...props(at, things, false),
      screen(at, n, { x: mx, w: 1 - mx * 2, top: my, h: H - my * 2 }),
      piece(n, 1, 1.15),
      ...props(at, things, true),
    ]
  }

  /** Name, line and a look at the product: tiles, banners and pictures for links. */
  function graphic(at: At): Loose[] {
    const { H, a } = at
    const strip = a > 4
    const small = at.artifact.size.width < 600
    const forbidden = at.artifact.forbid.includes('device')
    const { show, top, mist } = world.banner
    const wide = Math.min(strip ? 4.2 : 2.7, 2.18 * a)
    const view = { ...at, across: wide, k: 1 / wide }
    // Very flat pictures show the ground alone, where the set would be all legs and no heads.
    const { back, front } = place(view, Math.min(world.banner.from, 8 - wide), world.banner.up + (strip ? 0.25 : 0))
    const things = small ? [] : world.banner.props
    const d = strip ? H * 0.5 : H * (small ? 0.34 : 0.21)
    const x = strip ? 0.05 : 0.06
    const big = strip ? H * 0.42 : Math.min(0.088, H * 0.19) * (small ? 1.25 : 1)
    const size = big * (world.type ? (1 + world.type) / 2 : 1)
    const line = strip ? 0.0135 : small ? 0.042 : 0.0265
    const wordsW = strip ? 0.4 : small ? 0.6 : 0.43
    const name = text(at, 'name', 0, 0, wordsW, size, { ...type, lines: 1, align: 'left' })
    const under = text(at, 'tagline', 0, 0, wordsW * (strip ? 1 : 0.94), line, { weight: 500, align: 'left' })
    const gap = strip ? 0 : H * 0.04
    const total = strip ? 0 : d + gap + name.h! + H * 0.015 + under.h!
    const y0 = strip ? (H - d) / 2 : top && !small ? Math.min(H * 0.1, (H - total) / 2) : (H - total) / 2
    const logo: Loose = { id: 'logo', type: 'logo', x, y: y0, w: d, h: d, radius: 0.23, plate: '#ffffff', shadow: true }
    if (strip) {
      name.x = x + d + 0.02
      name.y = H / 2 - name.h! * 0.62
      under.x = name.x
      under.y = name.y + name.h!
    } else {
      name.x = x
      name.y = y0 + d + gap
      under.x = x
      under.y = name.y + name.h! + H * 0.015
    }
    const haze =
      mist || strip || small
        ? mistAt(at, -0.25, -H * 0.35, strip ? 0.85 : small ? 1.05 : 0.76, H * 1.7, mist ?? 0.7)
        : []
    const words = [logo, name, under]
    if (small) return [...back, ...haze, ...words]
    const { ratio } = deviceFor(kit, at.artifact, !forbidden, 0)
    /** A screen beside the words. Without devices it is a sheet of its own. `up` is where its middle is. */
    const shown = (slot: number, x: number, middle: number, w: number, turn = 0): Loose => {
      const h = w * ratio
      return screen(view, slot, {
        id: show !== 'wall' && slot === 1 ? 'screen' : 'sheet',
        x: x - w / 2,
        w,
        top: H * middle - h / 2,
        h,
        turn,
      })
    }
    const screens = ((): Loose[] => {
      if (show === 'wall') {
        // Rows that run off the picture on three sides, all turned the same way.
        const turn = forbidden ? 14 : -8
        const w = strip ? 0.13 : forbidden ? 0.165 : 0.3
        const step = { x: w * 1.1, y: w * ratio * 1.08 }
        const t = (turn * Math.PI) / 180
        const spots = forbidden
          ? [
              [0, 0],
              [1, 0.18],
              [2, 0.36],
              [0, 1],
              [1, -0.82],
              [2, -0.64],
            ]
          : [
              [0, 0],
              [1, 0.3],
              [0, 1],
              [1, -0.7],
            ]
        const c = { x: strip ? 0.72 : forbidden ? 0.655 : 0.7, y: H * (forbidden ? 0.42 : 0.4) }
        return spots.map(([i, j], n) => {
          const [dx, dy] = [i! * step.x, j! * step.y]
          return shown(
            (n % 4) + 1,
            c.x + dx * Math.cos(t) - dy * Math.sin(t),
            (c.y + dx * Math.sin(t) + dy * Math.cos(t)) / H,
            w,
            turn,
          )
        })
      }
      if (show === 'fan')
        return forbidden
          ? [
              shown(2, strip ? 0.66 : 0.6, 0.72, strip ? 0.1 : 0.185, -9),
              shown(3, strip ? 0.88 : 0.9, 0.72, strip ? 0.1 : 0.185, 9),
              shown(1, strip ? 0.77 : 0.75, 0.62, strip ? 0.12 : 0.225),
              piece(1, 1, 1.25),
            ]
          : [
              shown(2, strip ? 0.88 : 0.86, 0.44, strip ? 0.18 : 0.38),
              shown(1, strip ? 0.72 : 0.68, strip ? 0.8 : 0.6, strip ? 0.22 : 0.42),
              ...(strip ? [] : [piece(1, 1, 1.35, -0.03)]),
            ]
      return forbidden
        ? [shown(1, 0.75, 0.66, 0.29, 7), piece(1, 1, 1.3, -0.05, 0.02)]
        : [
            shown(1, strip ? 0.79 : 0.76, strip ? 0.85 : 0.52, strip ? 0.24 : 0.45),
            ...(strip ? [] : [piece(1, 1, 1.35, -0.03)]),
          ]
    })()
    return [
      ...back,
      ...haze,
      ...props(at, strip ? things.filter((p) => p.x > 0.9) : things, false),
      ...screens,
      ...(strip || show === 'wall' ? [] : front),
      ...props(at, strip ? [] : things, true),
      ...words,
    ]
  }
  /** Box art, posters and thumbnails: the logo as a thing in the place. */
  function emblem(at: At, words: boolean): Loose[] {
    const { H } = at
    const across = at.artifact.size.width < 700 ? 1 : at.wide ? 3 : H < 1.2 ? 2 : 1.4
    const view = { ...at, across, k: 1 / across }
    const { back, front } = place(view, world.banner.from + 0.35, at.wide ? 0.05 : 0)
    const things =
      at.artifact.size.width < 300
        ? []
        : (world.props.find((p) => p.length > 1) ?? []).filter((p) => p.x < 0.2 || p.x > 0.8)
    const d = at.wide ? H * 0.42 : words ? 0.34 : 0.5
    const y = at.wide ? H * 0.24 : words ? H * 0.14 : H * 0.2
    const logo: Loose = {
      id: 'logo',
      type: 'logo',
      x: 0.5 - d / 2,
      y,
      w: d,
      h: d,
      radius: 0.23,
      plate: '#ffffff',
      shadow: true,
    }
    const name = text(at, 'name', 0.08, y + d + 0.05, 0.84, 0.115 * Math.min(1.35, world.type ?? 1), {
      ...type,
      lines: 1,
      align: 'center',
    })
    const haze = words ? mistAt(at, -0.1, y + d - 0.12, 1.2, 0.42, Math.max(0.6, world.banner.mist ?? 0)) : []
    return [
      ...back,
      ...haze,
      ...props(at, things, false),
      logo,
      ...front,
      ...props(at, things, true),
      ...(words ? [name] : []),
    ]
  }

  function scene(artifact: Artifact, id: string, i: number, layers: Loose[]): Written {
    const at = frame(artifact, i)
    const count: Record<string, number> = {}
    const done = layers.map(({ id: base, ...l }) => {
      const name = base as string
      count[name] = (count[name] ?? 0) + 1
      const { x, y, w, h, type, ...rest } = l
      // Beside its place on a screen a piece is moved in fractions of the picture already.
      const by = type === 'art' ? 1 : at.a
      const numbers = (v: unknown): unknown =>
        typeof v === 'number'
          ? round(v)
          : v && typeof v === 'object' && !Array.isArray(v)
            ? Object.fromEntries(Object.entries(v).map(([a, b]) => [a, numbers(b)]))
            : v
      return {
        id: count[name]! > 1 ? `${name}${count[name]}` : name,
        type,
        x: round(x),
        y: round(y * by),
        w: round(w),
        ...(h === undefined ? {} : { h: round(h * by) }),
        ...(numbers(rest) as object),
      }
    })
    const names = new Set(done.map((l) => l.id))
    if (names.size !== done.length) throw new Error(`${world.id}/${artifact.id}/${id}: two layers have one name`)
    return { id, ...(at.ground === 'ground' ? {} : { ground: at.ground }), layers: done }
  }

  function pictures(artifact: Artifact): Written[] {
    const a = artifact.size.width / artifact.size.height
    const quietly = artifact.textPolicy === 'avoid'
    if (artifact.role === 'icon') {
      // Icons of an app are its own. Only a shop's thumbnail is a picture.
      if (['gumroad', 'product-hunt'].includes(kit.id))
        return [scene(artifact, 'thumbnail', 0, emblem(frame(artifact, 0), false))]
      const play = kit.id === 'play-store'
      const layer: Loose = play
        ? { id: 'logo', type: 'logo', x: 0.14, y: 0.14, w: 0.72, h: 0.72, radius: 0.22 }
        : { id: 'logo', type: 'logo', x: 0, y: 0, w: 1, h: 1 }
      const icon = scene(artifact, 'icon', 0, [layer])
      return [play ? { ...icon, ground: 'ground' } : { id: icon.id, layers: icon.layers }]
    }
    if (artifact.role === 'graphic') {
      if (kit.id === 'microsoft-store') return [scene(artifact, artifact.id, 0, emblem(frame(artifact, 0), !quietly))]
      if (artifact.id === 'post')
        return [scene(artifact, 'post', 0, tall(frame(artifact, 0), world.tall.find((t) => t !== 'close') ?? 'stand'))]
      return [scene(artifact, artifact.id, 0, graphic(frame(artifact, 0)))]
    }
    const most = Math.min(
      artifact.count.max ?? 5,
      artifact.id === 'ipad-13' ? 6 : a > 1.15 && !artifact.id.startsWith('tablet') ? 5 : 8,
    )
    return Array.from({ length: most }, (_, i) => {
      const at = frame(artifact, i)
      if (quietly) return scene(artifact, `s${i + 1}`, i, quiet(at))
      return scene(
        artifact,
        `s${i + 1}`,
        i,
        a > 1.15
          ? wide(at, world.wide[i % world.wide.length]!)
          : tall(at, i === most - 1 && most < 8 ? 'finale' : world.tall[i % world.tall.length]!),
      )
    })
  }

  return {
    id: world.id,
    kit: kit.id,
    name: world.name,
    order: world.order,
    theme: { radius: 0.1, ...world.theme },
    artifacts: Object.fromEntries(kit.artifacts.map((a) => [a.id, pictures(a)])),
  }
}

const KITS = 'packages/kits/data'
const stores = readdirSync(KITS)
  .filter((f) => f.endsWith('.json'))
  .map((f) => JSON.parse(readFileSync(`${KITS}/${f}`, 'utf8')) as StoreKit)
let n = 0
for (const kit of stores)
  for (const world of WORLDS) {
    if ((wanted.length && !wanted.includes(kit.id)) || (only && world.id !== only)) continue
    const folder = `packages/templates/data/${kit.id}`
    mkdirSync(folder, { recursive: true })
    writeFileSync(`${folder}/${world.id}.json`, `${JSON.stringify(build(world, kit), null, 1)}\n`)
    n++
  }
console.log(`${n} templates`)
