// Gives every App Store template its pictures for iPhone Duo and every Play template those for foldables, on the template's
// own grounds and shapes and with its own words. The outer screen's come from the template's iPad or phone pictures, the
// inner screen's from the Chrome template of the same name, whose pictures are wide and have words.
// Run: node scripts/fold-scenes.ts
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import type { DeviceId } from '../packages/schema/src/index.ts'
import type { Layer, Scene, Template } from '../packages/templates/src/schema.ts'

const data = 'packages/templates/data'
const read = (path: string) => JSON.parse(readFileSync(path, 'utf8')) as Template
const round = (v: number) => Number(v.toFixed(4))
type Of<T extends Layer['type']> = Extract<Layer, { type: T }>
type Screen = Of<'screen'>

/** Width / height of a phone from the front, from the makers' sizes in millimetres. */
const BODY: Partial<Record<DeviceId, number>> = {
  'iphone-duo': 84.1 / 117.8,
  'iphone-duo-open': 164.6 / 117.8,
  'android-fold': 81.9 / 123.9,
  'android-fold-open': 161.4 / 123.9,
}
interface Job {
  count: number
  device: DeviceId
  /** Width / height of the new pictures, and of those the scenes were drawn for. */
  a: number
  was: number
  /** Width / height of the device in those. */
  body: number
  /** Apple's devices stand straight. */
  straight?: boolean
}
/** A spread's shapes run across two pictures, so they mean nothing on one. */
const singles = (from: Scene[]) => from.filter((s) => (s.span ?? 1) === 1)

/** Round things stay round. What runs across the whole picture, like a wave or a floor, goes with it. */
function shape(l: Of<'shape'>, f: number): Layer {
  const across = l.x <= 0.01 && l.x + l.w >= 0.99 && !/^(plate|p\d)/.test(l.id) && l.shape !== 'ellipse'
  if (l.shape === 'rect' || across || l.h === undefined) return l
  const h = l.h * f
  return { ...l, y: round(l.y + (l.h - h) / 2), h: round(h) }
}
/** Letters never get larger against the height, so the words keep to their boxes. */
const words = (l: Of<'text'>, n: number, f: number): Layer => ({
  ...l,
  text: l.text.replace(/\d+$/, String(n)),
  size: round(l.size / Math.max(1, f)),
})
/** Seen from the side, a phone that is a little closed shows what it is. */
const stand = (l: Screen, device: DeviceId): Partial<Screen> => {
  if (l.frame === 'plain') return {}
  const { yaw = 0, pitch = 0, spin = 0 } = l.pose ?? {}
  const pose = { yaw, pitch: pitch < 0 ? 6 : pitch, spin }
  return { device, pose, ...(yaw && device.endsWith('open') ? { fold: 150 } : {}) }
}
/** Which phone of a picture it is. The first one shows the picture's own screenshot, the others those before it. */
const rank = (l: Layer) => Number(/\d$/.exec(l.id)?.[0] ?? 1)
const second = (l: Layer) => rank(l) > 1
const onDesk = (l: Screen) => /laptop|monitor/.test(l.device ?? '')

function screen(l: Screen, n: number, job: Job, texts: Of<'text'>[]): Layer {
  const { a, was, body } = job
  const now = BODY[job.device]!
  const { anchor, h: _h, round: _round, ...rest } = l
  const tall = (l.w * was) / body
  const top = anchor === 'bottom' ? l.y - tall : l.y
  const [cutAbove, cutBelow] = [top < 0, top + tall > 1]
  // A whole phone shows best what it is, so it stays inside where the old one ran off above or below.
  const [from, to] = [cutAbove ? 0.05 : top, cutBelow ? 0.95 : top + tall]
  const alone = l.x >= 0 && l.x + l.w <= 1
  let w = second(l) || !alone ? l.w : Math.min(0.88, ((to - from) * now) / a)
  if (a > 1) w = Math.min(w, l.w * 1.08)
  const h = (w * a) / now
  const middle = l.x + l.w / 2
  let x = alone ? Math.min(Math.max(middle - w / 2, 0.03), 0.97 - w) : l.x < 0 ? l.x + l.w - w : l.x
  let y = a > 1 ? (from + to - h) / 2 : cutAbove && !cutBelow ? to - h : from
  // A corner of what leans far reaches up to the words.
  if (a < 1 && l.rotation < -10) y += 0.07
  if (a > 1 && !second(l)) {
    const head = texts.find((t) => t.text.startsWith('head.'))!
    const above = head.w > 0.5
    // What lies turned on its back reaches further than its box.
    const gap = l.pose?.spin ? 0.07 : 0.025
    if (above && onDesk(l)) {
      const [top, foot] = [Math.max(...texts.map((t) => t.y + (t.h ?? 0))) + 0.01, 0.94]
      w = Math.min(0.62, ((foot - top) * now) / a)
      x = 0.5 - w / 2
      y = foot - (w * a) / now
    } else if (!above) {
      // Words and phone lie beside each other here, and never touch.
      const left = head.x < 0.5
      const [start, end] = left
        ? [Math.max(x, head.x + head.w + gap), alone ? Math.min(0.97, x + w) : x + w]
        : [x, Math.min(x + w, head.x - gap)]
      const room = onDesk(l) ? (left ? [head.x + head.w + 0.03, 0.96] : [0.04, head.x - 0.03]) : [start, end]
      w = room[1]! - room[0]!
      x = room[0]!
      y = (onDesk(l) ? 0.5 : (from + to) / 2) - (w * a) / now / 2
    }
  }
  return {
    ...rest,
    slot: `screen.${n - rank(l) + 1 > 0 ? n - rank(l) + 1 : n + rank(l) - 1}`,
    x: round(x),
    y: round(y),
    w: round(w),
    h: round((w * a) / now),
    ...stand(l, job.device),
    ...(job.straight ? { rotation: 0 } : {}),
  } as Layer
}
const from = (scenes: Scene[], job: Job, own?: Partial<Screen>): Scene[] =>
  Array.from({ length: job.count }, (_, i) => {
    // A laptop seen from above has no place on a plate that a phone lies on.
    const usable = singles(scenes).filter(
      (s) => !s.layers.some((l) => l.type === 'screen' && (l.pose?.pitch ?? 0) < -30),
    )
    const source = usable[i % usable.length]!
    const texts = source.layers.filter((l) => l.type === 'text')
    const f = job.a / job.was
    return {
      id: `s${i + 1}`,
      ...(source.ground ? { ground: source.ground } : {}),
      layers: source.layers.map((l) =>
        l.type === 'shape'
          ? shape(l, f)
          : l.type === 'text'
            ? words(l, i + 1, f)
            : l.type === 'screen'
              ? screen({ ...l, ...own }, i + 1, job, texts)
              : l,
      ),
    } as Scene
  })

/** How this template draws a screen: its frame, its line and its shadow. */
const looks = (scenes: Scene[]): Partial<Screen> => {
  const { frame, shadow, outline, block, body } = singles(scenes)[0]!.layers.find((l) => l.type === 'screen') as Screen
  return Object.fromEntries(Object.entries({ frame, shadow, outline, block, body }).filter(([, v]) => v !== undefined))
}
const headline = (s: Scene) => s.layers.find((l) => l.type === 'text' && l.text.startsWith('head.')) as Of<'text'>

/** Wide pictures for a template that has none under its name: words and phone beside each other, by turns. */
const beside = (scenes: Scene[], job: Job): Scene[] =>
  Array.from({ length: job.count }, (_, i) => {
    const source = singles(scenes)[i % singles(scenes).length]!
    const head = headline(source)
    const right = i % 2 === 0
    const now = BODY[job.device]!
    const w = 0.56
    const centred = singles(scenes).every((s) => headline(s).align === 'center')
    const wide = { w: centred ? 0.62 : w, h: ((centred ? 0.62 : w) * job.a) / now }
    const box = centred ? { x: 0.19, y: 0.95 - wide.h } : { x: right ? 0.41 : 0.03, y: (1 - wide.h) / 2 }
    const size = (head.upper ? 0.05 : 0.056) * (centred ? 0.82 : 1)
    return {
      id: `s${i + 1}`,
      ...(source.ground ? { ground: source.ground } : {}),
      layers: [
        {
          id: 'screen',
          type: 'screen',
          slot: `screen.${i + 1}`,
          ...looks(scenes),
          ...Object.fromEntries(Object.entries({ ...box, ...wide }).map(([k, v]) => [k, round(v)])),
          ...stand({ ...(looks(scenes) as Screen), pose: { yaw: 0, pitch: 0, spin: 0 } }, job.device),
        },
        {
          ...head,
          id: 'headline',
          text: `head.${i + 1}`,
          ...(centred
            ? { x: 0.08, y: 0.06, w: 0.84, h: 0.19, valign: 'middle', align: 'center', lines: 2 }
            : { x: right ? 0.055 : 0.625, y: 0.2, w: 0.32, h: 0.6, valign: 'middle', align: 'left', lines: 5 }),
          size,
        },
      ] as Layer[],
    } as Scene
  })

/**
 * A square picture, where Google wants no device: a plain screenshot under the words. It is the phone picture made
 * smaller, with what hung on a side still hanging there.
 */
function square(scenes: Scene[], count: number): Scene[] {
  const above = singles(scenes).filter((s) => headline(s).y < 0.4)
  const by = 0.5625
  const side = (l: Of<'shape'>) => {
    if (l.x <= 0.01 && l.x + l.w >= 0.99) return { x: l.x, w: l.w }
    // A card or a board keeps its distance to both sides.
    if (l.w > 0.8 && l.shape !== 'ellipse') return { x: l.x * by, w: 1 - (1 - l.w) * by }
    const middle = l.x + l.w / 2
    const [left, right] = [l.x <= 0.01 || middle < 0.2, l.x + l.w >= 0.99 || middle > 0.8]
    return { x: left ? l.x * by : right ? 1 - (1 - l.x) * by : 0.5 + (l.x - 0.5) * by, w: l.w * by }
  }
  return Array.from({ length: count }, (_, i) => {
    const source = above[i % above.length]!
    const { frame: _frame, body: _body, ...look } = looks(scenes)
    const head = headline(source)
    const shapes = source.layers.flatMap((l) => (l.type === 'shape' && !/^(plate|p\d)/.test(l.id) ? [l] : []))
    /** A board behind the words, which have to stay on it. */
    const board = shapes.find(
      (l) =>
        l.shape !== 'ellipse' &&
        l.w < 0.99 &&
        l.x <= head.x &&
        l.x + l.w >= head.x + head.w &&
        l.y <= head.y &&
        l.y + (l.h ?? 0) >= head.y + 0.05 &&
        (l.h ?? 0) < 0.4,
    )
    const from = 0.05
    const to = Math.min(0.34, source.layers.reduce((v, l) => (l.type === 'screen' ? Math.min(v, l.y) : v), 1) - 0.02)
    const size = Math.min(0.92 - to, 0.68)
    const words = board ? side(board) : { x: 0.1, w: 0.8 }
    return {
      id: `s${i + 1}`,
      ...(source.ground ? { ground: source.ground } : {}),
      layers: [
        ...shapes.map((l) => ({
          ...l,
          ...Object.fromEntries(
            Object.entries({
              ...side(l),
              ...(l.stroke ? { stroke: l.stroke * by } : {}),
              ...(l.pattern ? { gap: l.gap * by } : {}),
              ...(l.soft ? { soft: l.soft * by } : {}),
            }).map(([k, v]) => [k, round(v)]),
          ),
        })),
        {
          id: 'screen',
          type: 'screen',
          slot: `screen.${i + 1}`,
          x: round(0.5 - size / 2),
          y: round(0.96 - size),
          w: round(size),
          h: round(size),
          ...look,
          frame: 'plain',
          round: 0.4,
        },
        {
          ...head,
          id: 'headline',
          text: `head.${i + 1}`,
          x: round(words.x + (board ? 0.02 : 0)),
          y: board ? round(board.y + 0.01) : from,
          w: round(words.w - (board ? 0.04 : 0)),
          h: round(board ? (board.h ?? 0.2) - 0.02 : 0.92 - size - from),
          size: round(Math.min(head.upper ? 0.056 : 0.06, head.size * by)),
          lines: 2,
          align: 'center',
          valign: 'middle',
        },
      ] as Layer[],
    } as Scene
  })
}

/** A browser's bar and a laptop are about this wide for their height. */
const WINDOW = 1.5
for (const [kit, make] of Object.entries({
  'app-store': (t: Template, chrome?: Scene[]) => {
    const pad = t.artifacts['ipad-13']!
    const outer: Job = { count: 5, device: 'iphone-duo', a: 1398 / 2034, was: 0.75, body: 0.766, straight: true }
    const inner: Job = {
      ...outer,
      device: 'iphone-duo-open',
      a: 2853 / 2007,
      was: 1.6,
      body: WINDOW,
    }
    t.artifacts['duo-outer'] = from(pad, outer)
    t.artifacts['duo-inner'] = chrome ? from(chrome, inner, looks(pad)) : beside(pad, inner)
  },
  'play-store': (t: Template, chrome?: Scene[]) => {
    const phone = t.artifacts.phone!
    const outer: Job = { count: 3, device: 'android-fold', a: 1260 / 2016, was: 0.5625, body: 0.47 }
    const inner: Job = { count: 3, device: 'android-fold-open', a: 2688 / 2016, was: 1.6, body: WINDOW }
    t.artifacts['fold-square'] = square(phone, 2)
    t.artifacts['fold-wide'] = chrome ? from(chrome, inner, looks(phone)) : beside(phone, inner)
    t.artifacts['fold-outer'] = from(phone, outer)
  },
}))
  for (const file of readdirSync(`${data}/${kit}`)) {
    const path = `${data}/${kit}/${file}`
    const namesake = `${data}/chrome-web-store/${file}`
    const template = read(path)
    make(template, existsSync(namesake) ? read(namesake).artifacts.screenshot : undefined)
    writeFileSync(path, `${JSON.stringify(template, null, 1)}\n`)
  }
