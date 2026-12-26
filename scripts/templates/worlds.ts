/**
 * The templates that are places. A world is a photographed set, type, colours, what stands about in it, and the order of
 * its pictures. `scripts/build-worlds.ts` lays each out for every size that a kit asks for.
 */
import type { Layer, Theme } from '../../packages/templates/src/schema.ts'

type Of<T extends Layer['type']> = Extract<Layer, { type: T }>
export type SetId = Of<'set'>['set']
export type ThingId = Of<'thing'>['thing']
export type Name = 'ground' | 'ink' | 'accent' | 'alt'
/** How a picture is put together. The builder holds what each means for a tall, a wide and a very wide one. */
export type Tall = 'stand' | 'lift' | 'close' | 'pair' | 'low' | 'tilt' | 'tiny' | 'sign' | 'note' | 'tiles' | 'finale'
export type Wide = 'stand' | 'left' | 'right' | 'close' | 'pair' | 'sign' | 'tiles'
/** One object: where its middle is across the picture and above its lower edge, and how wide it is. All in widths. */
export interface Prop {
  thing: ThingId
  x: number
  up: number
  w: number
  /** Stands before the device instead of behind it. */
  near?: boolean
  turn?: number
}
export interface World {
  id: string
  name: string
  order: number
  /** The set. Without one the pictures have flat colours of their own, in turn. */
  set?: SetId
  grounds?: Name[]
  theme: Partial<Theme> & Pick<Theme, 'ground' | 'ink' | 'accent' | 'alt'>
  weight: number
  upper?: boolean
  leading?: number
  /** Makes headlines larger or smaller than usual. */
  type?: number
  /** Lines a headline may have. Two when absent. */
  lines?: number
  align?: 'left' | 'center'
  mark: NonNullable<Of<'text'>['mark']>
  tall: Tall[]
  wide: Wide[]
  /** What stands about, for each picture in turn. */
  props: Prop[][]
  /** The same for wide pictures, in shares of the height. */
  wideProps: Prop[][]
  /** Which part of the set very wide pictures and graphics show. */
  banner: { from: number; up: number; props: Prop[] }
}

const P = (thing: ThingId, x: number, up: number, w: number, more: Partial<Prop> = {}): Prop => ({
  thing,
  x,
  up,
  w,
  ...more,
})

export const WORLDS: World[] = [
  {
    id: 'dunes',
    name: 'Dunes',
    order: -30,
    set: 'dunes',
    theme: { ground: '#f8dfc4', ink: '#34190f', accent: '#f0562b', alt: '#dc8d55', font: 'bricolage-grotesque' },
    weight: 800,
    mark: { as: 'color', color: 'accent' },
    tall: ['stand', 'lift', 'tilt', 'stand', 'close', 'pair', 'tiny', 'finale'],
    wide: ['stand', 'left', 'close', 'right', 'pair'],
    props: [
      [P('ball', 0.14, 0.3, 0.2), P('pebbles', 0.88, 0.2, 0.24, { near: true })],
      [],
      [P('ring', 0.13, 0.2, 0.26, { near: true }), P('ball', 0.92, 0.36, 0.15)],
      [P('pebbles', 0.13, 0.22, 0.26, { near: true })],
      [],
      [P('ball', 0.9, 0.18, 0.2, { near: true })],
      [P('ring', 0.16, 0.42, 0.3), P('ball', 0.86, 0.3, 0.2)],
      [P('pebbles', 0.88, 0.2, 0.26, { near: true })],
    ],
    wideProps: [
      [P('ball', 0.13, 0.22, 0.2), P('pebbles', 0.88, 0.16, 0.2, { near: true })],
      [P('ball', 0.1, 0.16, 0.16)],
      [],
      [P('pebbles', 0.92, 0.16, 0.2)],
      [],
    ],
    banner: { from: 1, up: 0.1, props: [P('pebbles', 0.52, 0.2, 0.3), P('ball', 0.94, 0.22, 0.2)] },
  },
  {
    id: 'paperland',
    name: 'Paperland',
    order: -29,
    set: 'paper',
    theme: { ground: '#cfe6ee', ink: '#12333f', accent: '#ff7647', alt: '#3f9187', font: 'nunito', radius: 0.12 },
    weight: 900,
    mark: { as: 'color', color: 'accent' },
    tall: ['sign', 'lift', 'stand', 'close', 'sign', 'pair', 'tilt', 'finale'],
    wide: ['sign', 'left', 'stand', 'close', 'right'],
    props: [
      [],
      [P('star', 0.9, 1.05, 0.16)],
      [P('paper-cloud', 0.1, 0.98, 0.3)],
      [],
      [],
      [P('star', 0.12, 0.98, 0.18)],
      [P('paper-cloud', 0.9, 0.95, 0.34)],
      [P('star', 0.13, 0.62, 0.2), P('heart', 0.88, 0.74, 0.16)],
    ],
    wideProps: [
      [],
      [P('star', 0.94, 0.86, 0.14)],
      [P('paper-cloud', 0.12, 0.62, 0.32), P('paper-cloud', 0.9, 0.7, 0.24)],
      [],
      [P('star', 0.07, 0.86, 0.14)],
    ],
    banner: { from: 1.35, up: 0.3, props: [P('paper-cloud', 0.5, 0.78, 0.3)] },
  },
  {
    id: 'worktable',
    name: 'Worktable',
    order: -28,
    set: 'tabletop',
    theme: { ground: '#efe6d6', ink: '#22201a', accent: '#f6c23c', alt: '#6f9277', font: 'space-grotesk' },
    weight: 700,
    align: 'left',
    mark: { as: 'marker', color: 'accent' },
    tall: ['lift', 'note', 'low', 'pair', 'close', 'lift', 'note', 'finale'],
    wide: ['left', 'close', 'pair', 'right', 'stand'],
    props: [
      [],
      [P('pencil', 0.9, 0.95, 0.3)],
      [],
      [],
      [],
      [],
      [P('sprig', 0.92, 1.0, 0.36, { turn: 24 })],
      [P('pencil', 0.88, 0.5, 0.34), P('tick', 0.12, 0.52, 0.2)],
    ],
    wideProps: [[], [], [], [], [P('sprig', 0.06, 0.4, 0.4), P('pencil', 0.93, 0.4, 0.34)]],
    banner: { from: 2.1, up: 0.35, props: [P('pencil', 0.54, 0.2, 0.4)] },
  },
  {
    id: 'loops',
    name: 'Loops',
    order: -27,
    set: 'balloons',
    theme: { ground: '#e9deff', ink: '#231243', accent: '#ff5f3d', alt: '#7d52ff', font: 'unbounded', radius: 0.13 },
    weight: 800,
    type: 0.94,
    mark: { as: 'color', color: 'accent' },
    tall: ['stand', 'tilt', 'close', 'lift', 'tiny', 'pair', 'stand', 'finale'],
    wide: ['stand', 'right', 'close', 'left', 'pair'],
    props: [
      [P('star', 0.88, 1.02, 0.22), P('heart', 0.11, 0.86, 0.18)],
      [P('spring', 0.1, 0.42, 0.28, { near: true }), P('ball', 0.93, 1.12, 0.16)],
      [],
      [P('heart', 0.92, 1.06, 0.18)],
      [P('cube', 0.15, 0.46, 0.28), P('star', 0.86, 0.62, 0.24)],
      [P('ring', 0.9, 0.24, 0.26, { near: true })],
      [P('spring', 0.89, 0.8, 0.24), P('ring', 0.1, 0.5, 0.22, { near: true })],
      [P('star', 0.12, 0.78, 0.22), P('heart', 0.89, 0.6, 0.22)],
    ],
    wideProps: [
      [P('star', 0.12, 0.6, 0.3), P('heart', 0.89, 0.52, 0.26)],
      [P('ring', 0.06, 0.2, 0.26, { near: true })],
      [],
      [P('spring', 0.94, 0.8, 0.24)],
      [P('star', 0.93, 0.8, 0.2)],
    ],
    banner: { from: 2.0, up: 0, props: [P('star', 0.53, 0.76, 0.26), P('heart', 0.95, 0.24, 0.26)] },
  },
  {
    id: 'after-dark',
    name: 'After Dark',
    order: -26,
    set: 'nocturne',
    theme: { ground: '#17112e', ink: '#f7f2ff', accent: '#ff4d7d', alt: '#4f7dff', font: 'space-grotesk', shadow: 0.6 },
    weight: 700,
    mark: { as: 'color', color: 'accent' },
    tall: ['stand', 'lift', 'tilt', 'stand', 'close', 'pair', 'tiny', 'finale'],
    wide: ['stand', 'left', 'close', 'right', 'pair'],
    props: [
      [],
      [P('bolt', 0.92, 1.1, 0.2)],
      [P('ring', 0.1, 0.34, 0.24, { near: true })],
      [P('cube', 0.13, 0.28, 0.2, { near: true })],
      [],
      [P('star', 0.91, 0.24, 0.2, { near: true })],
      [P('bolt', 0.16, 0.56, 0.26)],
      [],
    ],
    wideProps: [[P('cube', 0.12, 0.22, 0.24)], [P('bolt', 0.95, 0.84, 0.2)], [], [], []],
    banner: { from: 1.9, up: 0.12, props: [P('bolt', 0.53, 0.74, 0.26)] },
  },
  {
    id: 'plaster',
    name: 'Plaster Rooms',
    order: -25,
    set: 'atrium',
    theme: { ground: '#ece4d4', ink: '#26342d', accent: '#dc6a40', alt: '#93a78c', font: 'fraunces' },
    weight: 600,
    leading: 1.06,
    mark: { as: 'underline', color: 'accent' },
    tall: ['stand', 'close', 'stand', 'lift', 'tiny', 'tilt', 'pair', 'finale'],
    wide: ['stand', 'left', 'close', 'right', 'stand'],
    props: [
      [P('sprig', 0.13, 0.42, 0.3)],
      [],
      [P('ball', 0.87, 0.24, 0.18, { near: true })],
      [],
      [P('ball', 0.15, 0.28, 0.2)],
      [],
      [],
      [P('ball', 0.13, 0.24, 0.2, { near: true })],
    ],
    wideProps: [[], [], [], [P('ball', 0.93, 0.18, 0.18)], []],
    banner: { from: 1.5, up: 0, props: [P('ball', 0.53, 0.18, 0.2)] },
  },
  {
    id: 'undergrowth',
    name: 'Undergrowth',
    order: -24,
    set: 'canopy',
    theme: { ground: '#e3ebd3', ink: '#14281b', accent: '#f1a42f', alt: '#2f8052', font: 'fraunces' },
    weight: 800,
    mark: { as: 'marker', color: 'accent' },
    tall: ['stand', 'lift', 'close', 'stand', 'pair', 'tilt', 'tiny', 'finale'],
    wide: ['stand', 'right', 'close', 'left', 'pair'],
    props: [
      [P('petals', 0.9, 0.86, 0.2)],
      [],
      [],
      [P('drop', 0.12, 0.92, 0.18)],
      [],
      [P('petals', 0.11, 0.96, 0.2)],
      [P('petals', 0.86, 0.7, 0.24)],
      [P('petals', 0.88, 0.82, 0.22)],
    ],
    wideProps: [[P('petals', 0.1, 0.6, 0.24)], [], [], [P('drop', 0.95, 0.84, 0.18)], []],
    banner: { from: 2.4, up: 0.12, props: [P('petals', 0.53, 0.76, 0.24)] },
  },
  {
    id: 'still-lake',
    name: 'Still Lake',
    order: -23,
    set: 'lake',
    theme: { ground: '#d5e1f3', ink: '#152544', accent: '#ff7a59', alt: '#5c7db0', font: 'newsreader' },
    weight: 600,
    leading: 1.02,
    type: 1.06,
    mark: { as: 'color', color: 'accent' },
    tall: ['stand', 'tiny', 'lift', 'close', 'tilt', 'stand', 'pair', 'finale'],
    wide: ['stand', 'left', 'close', 'right', 'pair'],
    props: [[], [P('pebbles', 0.15, 0.24, 0.24)], [], [], [], [P('pebbles', 0.87, 0.2, 0.26, { near: true })], [], []],
    wideProps: [[P('pebbles', 0.1, 0.2, 0.24)], [], [], [], []],
    banner: { from: 4.1, up: 0.25, props: [] },
  },
  {
    id: 'morning',
    name: 'Morning Light',
    order: -22,
    set: 'window',
    theme: { ground: '#ffe3cb', ink: '#33190f', accent: '#c4482b', alt: '#b98a63', font: 'newsreader' },
    weight: 500,
    leading: 1.02,
    type: 1.08,
    align: 'left',
    mark: { as: 'color', color: 'accent' },
    tall: ['stand', 'lift', 'stand', 'close', 'tiny', 'tilt', 'pair', 'finale'],
    wide: ['stand', 'left', 'close', 'right', 'stand'],
    props: [
      [P('sprig', 0.13, 0.5, 0.32)],
      [],
      [P('pebbles', 0.87, 0.26, 0.22)],
      [],
      [P('sprig', 0.85, 0.52, 0.32)],
      [],
      [],
      [P('pebbles', 0.13, 0.28, 0.24)],
    ],
    wideProps: [[P('sprig', 0.1, 0.4, 0.5)], [], [], [P('pebbles', 0.94, 0.2, 0.22)], [P('sprig', 0.9, 0.4, 0.5)]],
    banner: { from: 1.7, up: 0.3, props: [P('sprig', 0.53, 0.36, 0.5)] },
  },
  {
    id: 'loud',
    name: 'Loud',
    order: -21,
    grounds: ['ground', 'accent', 'ink', 'alt'],
    theme: {
      ground: '#ffd43a',
      ink: '#151515',
      accent: '#ff5230',
      alt: '#2f5bff',
      font: 'big-shoulders',
      shadow: 0.45,
    },
    weight: 900,
    upper: true,
    leading: 0.94,
    type: 1.5,
    lines: 3,
    align: 'left',
    mark: { as: 'box', color: 'ink' },
    tall: ['close', 'tilt', 'low', 'lift', 'tiny', 'pair', 'low', 'finale'],
    wide: ['left', 'close', 'right', 'pair', 'left'],
    props: [
      [P('star', 0.14, 0.34, 0.34, { near: true, turn: -12 })],
      [P('ring', 0.12, 0.3, 0.32, { near: true })],
      [P('bolt', 0.89, 0.62, 0.28, { near: true, turn: 10 })],
      [P('heart', 0.87, 0.98, 0.28, { near: true, turn: 12 })],
      [P('cube', 0.2, 0.5, 0.42), P('ball', 0.86, 0.3, 0.26)],
      [P('spring', 0.88, 0.26, 0.34, { near: true })],
      [P('star', 0.86, 0.66, 0.28, { near: true, turn: 10 })],
      [P('heart', 0.14, 0.4, 0.3, { near: true, turn: -12 }), P('star', 0.87, 0.66, 0.26)],
    ],
    wideProps: [
      [P('star', 0.95, 0.84, 0.3, { near: true, turn: 12 })],
      [],
      [P('bolt', 0.06, 0.8, 0.3, { near: true, turn: -10 })],
      [P('ring', 0.5, 0.16, 0.3, { near: true })],
      [P('heart', 0.95, 0.8, 0.28, { near: true, turn: 12 })],
    ],
    banner: { from: 0, up: 0, props: [P('star', 0.54, 0.72, 0.34), P('bolt', 0.95, 0.26, 0.34)] },
  },
  {
    id: 'pockets',
    name: 'Pockets',
    order: -20,
    grounds: ['ground'],
    theme: { ground: '#f2efe9', ink: '#1a1a22', accent: '#5b5bf0', alt: '#ffc9a8', font: 'inter' },
    weight: 700,
    align: 'left',
    mark: { as: 'color', color: 'accent' },
    tall: ['tiles', 'tiles', 'tiles', 'tiles', 'tiles', 'tiles', 'tiles', 'finale'],
    wide: ['tiles', 'tiles', 'tiles', 'tiles', 'tiles'],
    props: [
      [P('bell', 0, 0, 1), P('tick', 0, 0, 1)],
      [P('star', 0, 0, 1), P('gear', 0, 0, 1)],
      [P('bars', 0, 0, 1), P('drop', 0, 0, 1)],
      [P('calendar', 0, 0, 1), P('clock', 0, 0, 1)],
      [P('magnifier', 0, 0, 1), P('heart', 0, 0, 1)],
      [P('lock', 0, 0, 1), P('pin', 0, 0, 1)],
      [P('flame', 0, 0, 1), P('bubble', 0, 0, 1)],
      [P('star', 0.13, 0.7, 0.22), P('heart', 0.88, 0.5, 0.2)],
    ],
    wideProps: [
      [P('bell', 0, 0, 1), P('tick', 0, 0, 1)],
      [P('star', 0, 0, 1), P('gear', 0, 0, 1)],
      [P('bars', 0, 0, 1), P('drop', 0, 0, 1)],
      [P('calendar', 0, 0, 1), P('clock', 0, 0, 1)],
      [P('magnifier', 0, 0, 1), P('heart', 0, 0, 1)],
    ],
    banner: { from: 0, up: 0, props: [P('star', 0.54, 0.74, 0.28), P('heart', 0.95, 0.24, 0.26)] },
  },
]
