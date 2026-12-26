/**
 * Lays a design out for every size a kit asks for. Every length here is in widths of the picture, from its upper left
 * corner, so that a layout keeps its proportions in pictures of any height. A template has heights as fractions of the
 * height, which `scene` works out at the end.
 */
import type { Artifact, Kit } from '@storelit/kits'
import {
  contrast as between,
  DEVICE_IDS,
  type DeviceId,
  type Family,
  familyOf,
  hexToRgb,
  isHidden,
  recordOf,
  screenOf,
  shapeOf,
} from '@storelit/schema'
import type { Behind, Design, Prop, Tall, Wide } from './design'
import { FONTS } from './fonts'
import type { Scenery } from './scenery'
import type { Layer } from './schema'

const round = (v: number) => Number(v.toFixed(4))
const contrast = (a: string, b: string) => between(hexToRgb(a), hexToRgb(b))
type Name = 'ground' | 'ink' | 'accent' | 'alt'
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

/** How high the front of a device is for its width, about: with an edge round the screen, and under a laptop its base. */
const TALLER: Partial<Record<Family, number>> = { laptop: 0.68, monitor: 0.68, window: 0.68 }
const heightOf = (id: DeviceId) => TALLER[familyOf(id)] ?? (1 / screenOf(id) + 0.1) / 1.1

/** Which device a picture shows, and how high one is for its width. Those that the store takes stand in its rules. */
function deviceFor(kit: Kit, artifact: Artifact, wide: boolean, i: number) {
  if (artifact.forbid.includes('device'))
    // A foldable's inner screen is about square, whatever the picture is.
    return {
      frame: 'plain' as const,
      device: undefined,
      ratio: artifact.screen === 'inner' ? 0.77 : wide ? 0.62 : 1.78,
    }
  const listed = kit.devices as DeviceId[] | undefined
  const shape = artifact.screen ?? (listed ? shapeOf(listed[0]!) : 'desktop')
  const fit = (listed ?? DEVICE_IDS).filter((id) => shapeOf(id) === shape && !isHidden(id))
  const usual = fit.filter((id) => recordOf(id).usual)
  // Of phones there is one. Computers take turns: the first, then the last, as neighbours on the list look alike.
  const few = usual.length ? usual : fit
  const turns = shape === 'desktop' ? [few[0]!, few.at(-1)!, ...few.slice(1, -1)] : few.slice(0, 1)
  const device = turns[i % turns.length]!
  return { frame: shape === 'desktop' ? ('window' as const) : ('phone' as const), device, ratio: heightOf(device) }
}

/** The template of a kit, as a file would have it: without what the schema fills in. */
export function layOut(design: Design, kit: Kit, scenery: Readonly<Record<string, Scenery>>) {
  const { theme, card } = design
  const set = design.set && scenery[design.set]!
  const hex = (c: string) => (c.startsWith('#') ? c : theme[c as Name])
  /** The words that read best on a colour. */
  const wordsOn = (c: string): Name =>
    contrast(theme.ink, hex(c)) >= contrast(theme.ground, hex(c)) ? 'ink' : 'ground'

  function frame(artifact: Artifact, i: number) {
    const a = artifact.size.width / artifact.size.height
    const H = 1 / a
    const ground = design.grounds[i % design.grounds.length]!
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

  /** The place, behind and before what stands in it, with what the design has behind everything. */
  function place(at: At, from: number, up: number, behind: Behind[]) {
    if (!set) return { back: ground(at, behind, from), front: [] }
    // A place is eight pictures long. Longer rows come back the other way.
    const last = set.wide - at.across
    const turn = Math.floor(from / Math.max(last, 0.01) + 1e-6)
    const at0 = from <= last + 1e-6 ? from : turn % 2 ? Math.max(0, 2 * last - from) : from % last
    const flip = from > last + 1e-6
    const one = (part: 'back' | 'front'): Loose => ({
      id: part === 'back' ? 'place' : 'before',
      type: 'set',
      set: design.set,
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
    return { back: [one('back'), ...ground(at, behind, from)], front: set.front ? [one('front')] : [] }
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
  /** An object of ours, or something of the product's own, which is fitted into a square. */
  const object = (p: Prop, x: number, y: number, w: number, h: number): Loose =>
    p.thing
      ? { id: p.thing, type: 'thing', thing: p.thing, x, y, w, ...(p.paint ? { paint: p.paint } : {}) }
      : { id: 'art', type: 'art', art: p.art, x, y, w, h, ...(p.color ? { color: p.color } : {}) }
  const highOf = (p: Prop, w: number) => (p.thing ? (w * scenery[p.thing]!.high) / scenery[p.thing]!.wide : w)
  const props = (at: At, list: Prop[], near: boolean): Loose[] =>
    list
      .filter((p) => !!p.near === near)
      .map((p) => {
        const by = at.wide ? at.H : Math.min(1, at.H / 1.75)
        const w = p.w * by
        const h = highOf(p, w)
        return {
          ...object(p, p.x - w / 2, at.H - p.up * by - h / 2, w, h),
          ...(p.turn ? { rotation: p.turn } : {}),
        }
      })
  /** The product's own ground: its mark all over, and any shapes. */
  const ground = (at: At, list: Behind[], from: number): Loose[] => {
    const { pattern } = design
    const along = design.row
      .map(({ x, y, w, h, stroke, ...l }) => ({
        id: 'row',
        ...l,
        x: (x - from) * at.k,
        y: y * at.H,
        w: w * at.k,
        h: h * at.H,
        ...(typeof stroke === 'number' ? { stroke: stroke * at.k } : {}),
      }))
      // What is far outside is not drawn at all.
      .filter((l) => l.x < 1.1 && l.x + l.w > -0.1)
    return [
      ...(pattern
        ? [
            {
              id: 'pattern',
              type: 'art' as const,
              art: pattern.art,
              x: 0,
              y: 0,
              w: 1,
              h: at.H,
              repeat: { size: pattern.size, gap: pattern.gap, turn: pattern.turn },
              ...(pattern.color ? { color: pattern.color } : {}),
              opacity: pattern.opacity,
            },
          ]
        : []),
      ...along,
      ...list.map(({ up, y, ...l }) => ({
        id: 'behind',
        ...l,
        y: y ?? at.H - (up ?? 0) - (l.h ?? l.w),
      })),
    ]
  }
  const turnOf = <T>(all: T[][], i: number): T[] => (all.length ? all[i % all.length]! : [])
  /** A surface with the corners and the line that the product's own have. */
  const surface = (id: string, x: number, y: number, w: number, h: number, color: string, wide = false): Loose[] => {
    const by = wide ? 0.42 : 1
    const box = { x, y, w, h, radius: Math.min(0.5, (card.radius * by) / Math.min(w, h)) }
    return [
      { id, type: 'shape', shape: 'rect', ...box, color },
      ...(card.outline
        ? [{ id: `${id}-line`, type: 'shape' as const, shape: 'rect', ...box, color: card.outline, stroke: 0.004 * by }]
        : []),
    ]
  }
  /** The ground's colour over a part of a lively place, soft at its edge, so that words can be read there. */
  const mistAt = (at: At, x: number, y: number, w: number, h: number, opacity: number): Loose[] =>
    set || design.row.length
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
    const leading = key.startsWith('sub.') || key === 'tagline' ? 1.35 : (design.leading ?? 1.08)
    return {
      // As in every other template, so that what the user moved is found again.
      id: key.startsWith('head.') ? 'headline' : key.startsWith('sub.') ? 'subline' : key,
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
    weight: design.weight,
    ...(design.upper ? { upper: true } : {}),
    ...(design.leading ? { leading: design.leading } : {}),
  }
  /** For words of a colour on a surface. */
  const markOn = (at: At, words: string = at.ink, on: string = at.ground) => {
    const { as, color } = design.mark
    // A colour that is the ground's own would not be seen.
    const seen = color === on ? at.loud : color
    const apart = contrast(hex(seen), hex(on))
    // Words lie half on a marker and half beside it, and have to be read on both.
    if (as === 'marker' && contrast(hex(words), hex(seen)) < 3)
      return { as: apart < 3 ? 'underline' : 'color', color: seen }
    if (as === 'color' && apart < 2.4) return { as: 'underline', color: seen }
    return { as, color: as === 'box' && words !== 'ink' ? at.loud : seen }
  }
  /** Beside a screen there is less room to be loud. */
  const wideType = Math.min(1.16, design.type)
  /** Some fonts are drawn larger than their size says. */
  const face = Math.max(1, FONTS[theme.font].size)
  /** The product's name. A long one goes on in a second line, in smaller letters, and takes no more room. */
  const nameOf = (at: At, x: number, y: number, w: number, size: number, align: 'left' | 'center') => {
    const h = size * (design.leading ?? 1.08) * 1.26 * face
    return text(at, 'name', x, y, w, size, { ...type, lines: 2, h, align, valign: 'bottom' })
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
      /** What the words are on, if not on the ground. */
      on?: string
      valign?: 'top' | 'middle' | 'bottom'
    },
  ) {
    const { y, lines = design.lines, sub = false } = given
    const align = given.align ?? design.align
    const x = given.x ?? 0.075
    const w = given.w ?? 0.85
    const size = given.size * (at.wide ? wideType : design.type)
    const n = given.n ?? at.n
    const first = text(at, `head.${n}`, x, y, w, size, {
      ...type,
      // A very long one takes a line more in the same room, in smaller letters.
      lines: lines + 1,
      h: Math.max(lines, 1.26) * size * (design.leading ?? 1.08) * 1.04 * (lines === 1 ? face : 1),
      align,
      // A short headline stays with the line under it, not with the edge above.
      valign: given.valign ?? 'bottom',
      mark: markOn(at, given.color, given.on),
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
      /** How far up it may reach. Where a kit takes captures of any shape, an upright one fills that. */
      from?: number
      /** It may be missing, and then the picture is there all the same. */
      optional?: boolean
    },
  ): Loose {
    const d = deviceFor(kit, at.artifact, at.wide, at.i)
    const { x, w, standing = false } = given
    const flat = d.frame === 'plain'
    // A phone's picture may go in a kit that is for every platform, so there a box says how high it can be.
    const boxed = given.h !== undefined || !kit.devices || flat
    const free = !kit.devices && !at.wide && !flat && given.h === undefined
    const room = !free
      ? 0
      : given.top !== undefined
        ? at.H - given.top - 0.05
        : given.from !== undefined
          ? given.foot! - given.from
          : 0
    const h = given.h ?? Math.max(w * d.ratio, room)
    const top = given.top ?? given.foot! - h
    // Things on a desk are seen from a little above.
    const seen = d.device && familyOf(d.device) === 'laptop' ? { yaw: 0, pitch: -10, spin: 0 } : UPRIGHT
    return {
      id: given.id ?? 'screen',
      type: 'screen',
      slot: `screen.${slot}`,
      frame: d.frame,
      ...(boxed
        ? { x, y: top, w, h, ...(room && given.top === undefined ? { anchor: 'bottom' } : {}) }
        : given.top === undefined
          ? { x, y: given.foot!, w, anchor: 'bottom' }
          : { x, y: top, w }),
      ...(flat ? {} : { device: d.device, pose: given.pose ?? seen }),
      ...(given.turn ? { rotation: given.turn } : {}),
      ...(given.optional ? { optional: true } : {}),
      ...cast(at, standing),
    }
  }
  /** Something lifted off a screen, `grow` times its size there. Right over its place, or that would be seen beside it. */
  const piece = (slot: number, nth: number, grow: number, more: Record<string, unknown> = {}): Loose => ({
    id: 'piece',
    type: 'art',
    art: nth === 1 ? `piece.${slot}` : `piece.${slot}.${nth}`,
    on: 'screen',
    x: 0,
    y: 0,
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
    const things = turnOf(design.props, i)
    // A lower picture has no room for a device under the words unless the ground is lower too.
    const up = H > 1.6 && H < 1.9 ? 0.09 : 0
    const { back, front } = place(at, i * at.across, up, turnOf(design.behind, i))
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
        screen(at, n, { x: middle(w), w, foot: base, from: words.end + 0.045, standing: true }),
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
        y: mid - (size * 2.16 * design.type) / 2,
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
        piece(n, 1, 1.2, { rotation: -2 }),
        piece(n, 2, 1.12),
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
        screen(at, n, { x: left ? 0.1 : 0.05, w, top: words.end + 0.08 }),
        piece(n, 1, 1.08, { rotation: left ? -2 : 2 }),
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
        screen(at, other, { id: 'screen2', optional: true, x: 0.45, w: w1, top: y }),
        screen(at, n, { x: 0.03, w: w2, top: y + (roomy ? 0.3 : 0.16) }),
        piece(n, 1, 1.12),
        ...near,
        ...words.layers,
      ]
    }
    if (shot === 'low') {
      const lines = design.lines
      const size = s * design.type
      const room = lines * size * (design.leading ?? 1.08) + 0.17
      const w = roomy ? 0.82 : 0.7
      const words = head(at, { y: H - room, size: s, sub: roomy })
      return [
        ...back,
        ...far,
        screen(at, n, { x: middle(w), w, foot: H - room - 0.07 }),
        piece(n, 1, 1.18, { rotation: 2 }),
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
      const words = say({ size: s * Math.min(roomy ? 1.42 : 1.25, 1.62 / design.type), lines: 3, sub: false })
      const base = foot(at, up)
      const w = Math.min(0.56, (base - words.end - 0.04) / ratio)
      return [
        ...back,
        ...far,
        screen(at, n, { x: middle(w), w, foot: base, from: words.end + 0.045, standing: true }),
        ...front,
        ...near,
        ...words.layers,
      ]
    }
    // Words on a sheet that comes up over the screen, as in an app.
    if (shot === 'card') {
      const size = s * 0.96
      const lift = roomy ? 0.05 : 0.04
      const high = size * design.type * (design.leading ?? 1.08) * design.lines + (roomy ? 0.29 : 0.12)
      const y = H - high
      const words = head(at, {
        x: 0.1,
        w: 0.8,
        y: y + lift + 0.025,
        size,
        sub: roomy,
        on: card.color,
        color: wordsOn(card.color),
      })
      const w = roomy ? 0.82 : 0.76
      return [
        ...back,
        ...far,
        screen(at, n, { x: middle(w), w, top: roomy ? 0.1 : 0.07 }),
        piece(n, 1, 1.12),
        ...near,
        {
          id: 'shade',
          type: 'shape',
          shape: 'rect',
          x: 0,
          y: y - 0.01,
          w: 1,
          h: high,
          color: '#000000',
          soft: 0.07,
          opacity: 0.3,
        },
        // Its lower corners are outside the picture.
        ...surface('card', 0, y, 1, high + 0.2, card.color),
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
        on: i % 2 ? 'alt' : card.color,
        color: wordsOn(i % 2 ? 'alt' : card.color),
      })
      const g = 0.045
      const end = words.end + 0.06
      const small = roomy ? 0.36 : 0.26
      const row = H - g - small
      const half = (1 - g * 3) / 2
      const loud: Name = i % 2 ? 'accent' : 'alt'
      const tile = (p: Prop, x: number): Loose =>
        object(p, x + half / 2 - small * 0.36, row + small * 0.14, small * 0.72, small * 0.72)
      const w = Math.min(0.74, ((row - end) * 1.35) / ratio)
      const on = wordsOn(loud)
      return [
        ...surface('tile', g, top - 0.02, 1 - g * 2, end - top + 0.02, i % 2 ? 'alt' : card.color),
        ...surface('tile', g, end + g, 1 - g * 2, row - end - g * 2, loud),
        screen(at, n, { x: middle(w), w, top: end + g + 0.055 }),
        piece(n, 1, 1.14),
        // The lower tiles lie before the device, which so stands in a pocket.
        { id: 'pocket', type: 'shape', shape: 'rect', x: 0, y: row - g, w: 1, h: small + g * 2, color: at.ground },
        ...surface('tile', g, row, half, small, i % 2 ? card.color : 'accent'),
        ...surface('tile', g * 2 + half, row, half, small, on === 'ink' ? 'ink' : card.color),
        ...things.slice(0, 1).map((p) => tile(i % 2 ? p : { paint: { accent: '#ffffff' }, ...p }, g)),
        ...things.slice(1, 2).map((p) => tile(p, g * 2 + half)),
        ...words.layers,
      ]
    }
    // The last picture says the name.
    if (shot === 'finale') {
      const d = roomy ? 0.2 : 0.14
      const big = (roomy ? 0.125 : 0.09) * Math.min(1.3, design.type)
      const y = top + 0.02
      const name = nameOf(at, 0.08, y + d + 0.01, 0.84, big, 'center')
      const line = text(at, 'tagline', 0.12, y + d + 0.02 + name.h!, 0.76, roomy ? 0.046 : 0.034, {
        weight: 500,
        align: 'center',
      })
      const w = roomy ? 0.76 : 0.7
      // What stands about is on both sides of the logo here.
      const around = things
        .filter((p) => !p.thing || !GROUNDED.includes(p.thing))
        .slice(0, 2)
        .map((p, j) => {
          const wide = Math.min(p.w, 0.21)
          const high = highOf(p, wide)
          return {
            ...object(p, (j ? 0.84 : 0.16) - wide / 2, y + d * (j ? 0.72 : 0.4) - high / 2, wide, high),
            ...(p.turn ? { rotation: p.turn } : {}),
          }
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
    const things = turnOf(design.wideProps, i)
    const { back, front } = place(at, i * 1.2, 0, turnOf(design.wideBehind, i))
    const far = props(at, things, false)
    const near = props(at, things, true)
    const top = 0.05
    const base = foot(at) + 0.02 * k
    const column = (left: boolean, more: { size?: number; lines?: number } = {}) => {
      const size = more.size ?? s
      const lines = more.lines ?? 3
      const h = lines * size * wideType * (design.leading ?? 1.08) + 0.075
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
      const { mist } = design.banner
      return [
        ...back,
        ...(mist ? mistAt(at, left ? -0.2 : 0.5, -H * 0.35, 0.7, H * 1.25, mist * 0.9) : []),
        ...far,
        screen(at, n, {
          x: left ? 0.42 : 0.03,
          w: left ? w : 0.56,
          foot: y,
          standing: true,
          ...(kit.devices ? {} : { h }),
        }),
        ...front,
        piece(n, 1, 1.16),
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
        y: mid - (size * 2.2 * wideType) / 2,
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
        piece(n, 1, 1.16),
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
        screen(at, other, {
          id: 'screen2',
          optional: true,
          x: 0.44,
          w,
          top: words.end + 0.045,
          ...(kit.devices ? {} : { h }),
        }),
        screen(at, n, { x: 0.05, w, top: words.end + 0.12, ...(kit.devices ? {} : { h }) }),
        piece(n, 1, 1.4),
        ...near,
        ...words.layers,
      ]
    }
    // Words on a panel along the left edge, as in an app.
    if (shot === 'card') {
      const col = 0.37
      const size = s * 0.94
      const h = design.lines * size * wideType * (design.leading ?? 1.08) + 0.075
      const words = head(at, {
        x: 0.05,
        w: col - 0.09,
        y: (H - h) / 2 - 0.02,
        size,
        sub: true,
        align: 'left',
        on: card.color,
        color: wordsOn(card.color),
      })
      const w = 0.6
      const high = Math.min(H * 0.84, w * ratio)
      return [
        ...back,
        ...far,
        screen(at, n, {
          x: col + 0.045,
          w,
          foot: Math.min(base, H - 0.045),
          standing: true,
          ...(kit.devices ? {} : { h: high }),
        }),
        ...front,
        piece(n, 1, 1.14),
        ...near,
        {
          id: 'shade',
          type: 'shape',
          shape: 'rect',
          x: 0,
          y: 0,
          w: col,
          h: H,
          color: '#000000',
          soft: 0.04,
          opacity: 0.28,
        },
        // Its left corners are outside the picture.
        ...surface('card', -0.1, 0, col + 0.1, H, card.color, true),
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
        on: card.color,
        color: wordsOn(card.color),
      })
      const w = w1 * 0.94
      const h = Math.min(w * ratio, H - g * 2 - 0.05)
      const tile = (p: Prop, x: number): Loose =>
        object(p, x + half / 2 - small * 0.36, row + small * 0.14, small * 0.72, small * 0.72)
      return [
        ...surface('tile', x1, g, w1, H - g * 2, face, true),
        screen(at, n, { x: x1 + (w1 - w) / 2, w, top: g + (H - g * 2 - h) / 2, h }),
        piece(n, 1, 1.12),
        ...surface('tile', x0, g, col, row - g * 2, card.color, true),
        ...surface('tile', x0, row, half, small, i % 2 ? 'alt' : 'accent', true),
        ...surface('tile', x0 + half + g, row, half, small, 'ink', true),
        ...things.slice(0, 1).map((p) => tile(i % 2 ? p : { paint: { accent: '#ffffff' }, ...p }, x0)),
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
      piece(n, 1, 1.5),
      ...near,
      ...words.layers,
    ]
  }

  /** Where a store wants no words, the screen itself in the place. */
  function quiet(at: At): Loose[] {
    const { H, n, i } = at
    const { back, front } = place(
      at,
      at.wide ? i * 1.2 : i * at.across,
      0,
      turnOf(at.wide ? design.wideBehind : design.behind, i),
    )
    const things = turnOf(at.wide ? design.wideProps : design.props, i).filter((p) => p.x < 0.2 || p.x > 0.8)
    if ((at.wide ? design.wide : design.tall).filter((s) => s === 'tiles').length > 2) {
      const g = at.wide ? 0.022 : 0.045
      return [
        ...surface('tile', g, g, 1 - g * 2, H - g * 2, i % 2 ? 'accent' : 'alt', at.wide),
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
    const { show, top, mist } = design.banner
    const wide = Math.min(strip ? 4.2 : 2.7, 2.18 * a)
    const view = { ...at, across: wide, k: 1 / wide }
    // Very flat pictures show the ground alone, where the set would be all legs and no heads.
    const { back, front } = place(
      view,
      Math.min(design.banner.from, 8 - wide),
      design.banner.up + (strip ? 0.25 : 0),
      design.banner.behind,
    )
    const things = small ? [] : design.banner.props
    const d = strip ? H * 0.5 : H * (small ? 0.34 : 0.21)
    const x = strip ? 0.05 : 0.06
    const big = strip ? H * 0.42 : Math.min(0.088, H * 0.19) * (small ? 1.25 : 1)
    const size = big * Math.min(1, (1 + design.type) / 2)
    const line = strip ? 0.0135 : small ? 0.042 : 0.0265
    const wordsW = strip ? 0.4 : small ? 0.6 : 0.43
    const name = nameOf(at, 0, 0, wordsW, size, 'left')
    const under = text(at, 'tagline', 0, 0, wordsW * (strip ? 1 : 0.94), line, { weight: 500, align: 'left' })
    const gap = strip ? 0 : Math.max(0, H * 0.04 - size * 0.2)
    const total = strip ? 0 : d + gap + name.h! + H * 0.015 + under.h!
    const y0 = strip ? (H - d) / 2 : top && !small ? Math.min(H * 0.1, (H - total) / 2) : (H - total) / 2
    const logo: Loose = { id: 'logo', type: 'logo', x, y: y0, w: d, h: d, radius: 0.23, plate: '#ffffff', shadow: true }
    if (strip) {
      name.x = x + d + 0.02
      name.y = H / 2 - name.h! * 0.69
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
        ? mistAt(at, -0.25, -H * 0.35, strip ? 0.85 : small ? 1.05 : 0.76, H * 1.7, mist || 0.7)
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
        optional: slot > 1,
      })
    }
    const screens = ((): Loose[] => {
      if (show === 'wall') {
        // Columns that run off the picture below and to the right, never above: nobody sees half a screen over half another.
        const turn = forbidden ? -12 : -7
        const w = strip ? 0.13 : forbidden ? 0.175 : 0.32
        const step = { x: w * 1.1, y: w * ratio * 1.08 }
        const t = (turn * Math.PI) / 180
        const spots = forbidden
          ? [
              [0, 0.2],
              [1, 0.5],
              [2, 0.3],
              [0, 1.2],
            ]
          : [
              [0, 0],
              [1, 0.42],
              [0, 1],
              [1, 1.42],
            ]
        const at0 = spots.map(([i, j]) => {
          const [dx, dy] = [i! * step.x, j! * step.y]
          return { x: dx * Math.cos(t) - dy * Math.sin(t), y: dx * Math.sin(t) + dy * Math.cos(t) }
        })
        const high = (w * ratio * Math.cos(t) + w * Math.abs(Math.sin(t))) / 2
        const down = (strip ? H * 0.12 : H * 0.07) + high - Math.min(...at0.map((p) => p.y))
        const left = strip ? 0.72 : forbidden ? 0.62 : 0.72
        return at0.map((p, n) => shown(n + 1, left + p.x, (p.y + down) / H, w, turn))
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
              ...(strip ? [] : [piece(1, 1, 1.35)]),
            ]
      return forbidden
        ? [shown(1, 0.75, 0.66, 0.29, 7), piece(1, 1, 1.3)]
        : [
            shown(1, strip ? 0.79 : 0.76, strip ? 0.85 : 0.52, strip ? 0.24 : 0.45),
            ...(strip ? [] : [piece(1, 1, 1.35)]),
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
    const { back, front } = place(view, design.banner.from + 0.35, at.wide ? 0.05 : 0, design.banner.behind)
    const things =
      at.artifact.size.width < 300
        ? []
        : (design.props.find((p) => p.length > 1) ?? []).filter((p) => p.x < 0.2 || p.x > 0.8)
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
    const name = nameOf(at, 0.08, y + d + 0.023, 0.84, 0.115 * Math.min(1.35, design.type), 'center')
    const haze = words ? mistAt(at, -0.1, y + d - 0.12, 1.2, 0.42, Math.max(0.6, design.banner.mist)) : []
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
      const by = 'on' in rest ? 1 : at.a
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
    if (names.size !== done.length) throw new Error(`${design.id}/${artifact.id}/${id}: two layers have one name`)
    return { id, ...(at.ground === 'ground' ? {} : { ground: at.ground }), layers: done }
  }

  /** In a low picture the words stand where the scenery is busiest, so it steps back behind them. */
  function calm(at: At, layers: Loose[]): Loose[] {
    const mist = design.banner.mist || 0.6
    const words = layers.filter((l) => l.type === 'text')
    const onPaper = layers.some((l) => l.thing === 'note' || l.thing === 'sign')
    if (at.H > 1.7 || onPaper || !words.length) return layers
    const top = Math.min(...words.map((l) => l.y)) - 0.2
    const end = Math.max(...words.map((l) => l.y + l.h!)) + 0.16
    const behind = layers.findIndex((l) => l.type !== 'set' && l.type !== 'art')
    return [...layers.slice(0, behind), ...mistAt(at, -0.25, top, 1.5, end - top, mist * 0.9), ...layers.slice(behind)]
  }

  function pictures(artifact: Artifact): Written[] {
    const a = artifact.size.width / artifact.size.height
    const quietly = artifact.textPolicy === 'avoid'
    if (artifact.role === 'icon') {
      // Icons of an app are its own. Only a shop's thumbnail is a picture.
      if (['gumroad', 'product-hunt'].includes(kit.id))
        // An icon without a ground is see-through, and this one may not be.
        return [{ ground: 'ground', ...scene(artifact, 'thumbnail', 0, emblem(frame(artifact, 0), false)) }]
      const play = kit.id === 'play-store'
      const layer: Loose = play
        ? { id: 'logo', type: 'logo', x: 0.14, y: 0.14, w: 0.72, h: 0.72, radius: 0.22 }
        : { id: 'logo', type: 'logo', x: 0, y: 0, w: 1, h: 1 }
      const icon = scene(artifact, 'icon', 0, [layer])
      return [play ? { ...icon, ground: 'ground' } : { id: icon.id, layers: icon.layers }]
    }
    if (artifact.role === 'graphic') {
      if (kit.id === 'microsoft-store') return [scene(artifact, artifact.id, 0, emblem(frame(artifact, 0), !quietly))]
      if (artifact.id === 'post') {
        const at = frame(artifact, 0)
        return [scene(artifact, 'post', 0, calm(at, tall(at, design.tall.find((t) => t !== 'close') ?? 'stand')))]
      }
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
          ? wide(at, design.wide[i % design.wide.length]!)
          : calm(at, tall(at, i === most - 1 && most < 8 ? 'finale' : design.tall[i % design.tall.length]!)),
      )
    })
  }

  return {
    id: design.id,
    kit: kit.id,
    name: design.name,
    order: design.order,
    theme,
    artifacts: Object.fromEntries(kit.artifacts.map((a) => [a.id, pictures(a)])),
  }
}
