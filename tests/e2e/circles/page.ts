// Puts captures with circles on devices with the same code as the app, and measures what became of them.

import type { SceneJob } from '../../../packages/core/src/index.ts'
import { portraitOf } from '../../../packages/films/src/portrait.ts'
import { filmDrawer, type Media } from '../../../packages/render/src/film.ts'
import { loadModels } from '../../../packages/render/src/models.ts'
import { renderScene } from '../../../packages/render/src/scene.ts'
import { solidDrawer } from '../../../packages/render/src/solid.ts'
import { type Picture, paintPicture, pictureOf, placeOn } from '../../../packages/render/src/whole.ts'
import { type DeviceId, type Fit, foldingOf, screenOf, shapeOf, stripOf } from '../../../packages/schema/src/index.ts'
import { templatesFor } from '../../../packages/templates/src/index.ts'

await loadModels(async (id) => (await fetch(`/packages/render/models/${id}.glb`)).arrayBuffer())
const solid = solidDrawer()
const media = new Map<string, Media>()
const drawer = filmDrawer((key) => media.get(key))

type Size = readonly [number, number]
type Color = 'magenta' | 'cyan' | 'yellow'
/** One in the middle, and two in opposite corners, whose distance says more than their size. */
const spots = ([w, h]: Size) => {
  const unit = Math.min(w, h)
  return {
    magenta: { x: w / 2, y: h / 2, r: unit * 0.3 },
    cyan: { x: unit * 0.24, y: unit * 0.34, r: unit * 0.1 },
    yellow: { x: w - unit * 0.24, y: h - unit * 0.34, r: unit * 0.1 },
  }
}
function capture(size: Size, ground = '#33363c') {
  const c = new OffscreenCanvas(size[0], size[1])
  const ctx = c.getContext('2d')!
  ctx.fillStyle = ground
  ctx.fillRect(0, 0, c.width, c.height)
  for (const [color, { x, y, r }] of Object.entries(spots(size))) {
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fill()
  }
  return c
}
/** Light changes how bright a colour is, and hardly which one. */
const IS: Record<Color, (r: number, g: number, b: number) => boolean> = {
  magenta: (r, g, b) => r > 90 && b > 90 && g < Math.min(r, b) * 0.55,
  cyan: (r, g, b) => g > 90 && b > 90 && r < Math.min(g, b) * 0.55,
  yellow: (r, g, b) => r > 90 && g > 90 && b < Math.min(r, g) * 0.55,
}
export interface Measured {
  /** Width / height of the circle in the middle. One pixel more or less is still round. */
  round: number
  /** How much wider than high the capture is drawn, by the way from one corner's circle to the other. 1 is not at all. */
  stretched: number
  /** By how much `stretched` can be wrong, for each of the two ways is measured to about a tenth of a pixel. */
  unsure: number
  /** How large a pixel of the capture is, in parts of the picture's width. */
  scale: number
  /** Where the middle of the capture is, in parts of the picture. */
  middle: [number, number]
}
function measure(canvas: OffscreenCanvas, size: Size): Measured {
  const { width, height } = canvas
  const { data } = canvas.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, width, height)
  const found = (color: Color) => {
    let [n, x, y, x0, y0, x1, y1] = [0, 0, 0, width, height, 0, 0]
    for (let i = 0; i < data.length; i += 4) {
      if (!IS[color](data[i]!, data[i + 1]!, data[i + 2]!)) continue
      const [px, py] = [(i / 4) % width, Math.floor(i / 4 / width)]
      n++
      x += px
      y += py
      x0 = Math.min(x0, px)
      x1 = Math.max(x1, px)
      y0 = Math.min(y0, py)
      y1 = Math.max(y1, py)
    }
    return { n, x: x / n + 0.5, y: y / n + 0.5, w: x1 - x0 + 1, h: y1 - y0 + 1 }
  }
  const [big, one, two] = [found('magenta'), found('cyan'), found('yellow')]
  const own = spots(size)
  const [across, down] = [(two.x - one.x) / (own.yellow.x - own.cyan.x), (two.y - one.y) / (own.yellow.y - own.cyan.y)]
  return {
    round: Math.abs(big.w - big.h) <= 1 ? 1 : big.w / big.h,
    stretched: across / down,
    unsure: 0.12 / Math.min(Math.abs(two.x - one.x), Math.abs(two.y - one.y)),
    scale: across / width,
    middle: [(one.x + two.x) / 2 / width, (one.y + two.y) / 2 / height],
  }
}

const { theme } = templatesFor('mockups')[0]!
/** A picture of a device seen from the front, drawn flat or as a solid, as large as in a file or as the editor draws it. */
function scene(device: DeviceId, size: Size, as: 'flat' | 'solid', scale: number, fit?: Fit) {
  const tall = size[1] / size[0]
  const layer = {
    ...{ id: 's', type: 'screen', slot: 'screen.1', x: 0.1, y: 0.1, anchor: 'top', rotation: 0, round: 1 },
    ...{
      w: Math.min(0.8, 0.8 / tall / 1.1),
      shadow: false,
      frame: shapeOf(device) === 'desktop' ? 'window' : 'phone',
      device,
    },
    ...(as === 'solid' ? { pose: { yaw: 0, pitch: 0, spin: 0 } } : {}),
  }
  const job = {
    ...{ key: 'a/b', scene: { id: 'b', span: 1, layers: [layer] }, theme: { ...theme, ground: '#ffffff' } },
    ...{
      frame: { width: 800, height: 800 },
      texts: {},
      screens: { s: 'x' },
      hidden: [],
      inset: 0,
      transparent: false,
    },
    ...(fit ? { fits: { s: fit } } : {}),
  } as unknown as SceneJob
  const image = capture(size) as unknown as ImageBitmap
  const { canvas } = renderScene(job, { screens: { s: image } }, scale, { solid, placeholders: scale < 1 })
  return measure(canvas, size)
}
/** The device by itself in a film, turned to the camera. */
async function film(device: DeviceId, size: Size, width: number, moves: boolean, fit?: Fit) {
  const made = portraitOf(device, '#ffffff')
  const own = made.devices[0]!
  const front = {
    ...made,
    devices: [
      { ...own, ...(foldingOf(device)?.isOpen ? { fold: 180 } : {}), place: { ...own.place, yaw: 0, pitch: 0 } },
    ],
    shots: made.shots.map((s) => ({ ...s, from: { ...s.from, pitch: 0 } })),
  }
  const image = capture(size)
  const frame = {
    timestamp: 0,
    draw: (ctx: OffscreenCanvasRenderingContext2D, x: number, y: number, w: number, h: number) =>
      ctx.drawImage(image, x, y, w, h),
    close: () => {},
  }
  const key = `${size.join('x')}/${moves}`
  media.set(
    key,
    moves
      ? ({ recording: { width: size[0], height: size[1], at: async () => frame } } as unknown as Media)
      : { image: image as unknown as ImageBitmap },
  )
  const job = { film: front, slots: { [own.slot]: key }, ...(fit ? { fits: { [own.slot]: fit } } : {}) }
  const seen = measure(await drawer.draw(job, 0, { width, height: width, fine: 1 }), size)
  // What is said of how large it is, beside what is seen of it.
  return { ...seen, said: drawer.large(job, [{ width, height: width }])[0]!.by / (seen.scale * width) }
}
/** Two captures while one slides over the other, with the mark of a finger in the middle of the new one's yellow circle. */
function slide(device: DeviceId, before: Size, now: Size, part: number) {
  const aspect = screenOf(device, now[0] / now[1])
  const on = { x: 0, y: 0, w: Math.round(1000 * aspect), h: 1000 }
  const [strip, c] = [stripOf(device), new OffscreenCanvas(on.w, on.h)]
  const ctx = c.getContext('2d', { willReadFrequently: true })!
  const own = spots(now).yellow
  let touched: number[] = []
  const picture: Picture = {
    ...pictureOf(capture(now)),
    past: { picture: pictureOf(capture(before)), part },
    tap: { at: [own.x / now[0], own.y / now[1]], part: 0.5, paint: (_, x, y) => (touched = [x, y]) },
  }
  paintPicture(ctx, picture, on, strip)
  const { at } = placeOn(now[0], now[1], on, strip)
  const { x, y } = { x: at.x + (own.x / now[0]) * at.w, y: at.y + (own.y / now[1]) * at.h }
  return {
    touched,
    expected: [x, y],
    on: [...ctx.getImageData(Math.round(x + (1 - part) * on.w), Math.round(y), 1, 1).data],
  }
}

/**
 * A capture that is whole on a taller or a wider screen, with a dark mark 1.5% from each of its edges, as a clock and a
 * battery are. Says how much the strips beside it differ from the colour of its edges, at the most.
 */
function strips(on: Size, size: Size) {
  const [w, h] = size
  const capture = new OffscreenCanvas(w, h)
  const c = capture.getContext('2d')!
  c.fillStyle = '#f7f4ea'
  c.fillRect(0, 0, w, h)
  c.fillStyle = '#102030'
  const off = Math.max(w, h) * 0.015
  c.fillRect(off, off, w - off * 2, h - off * 2)
  const screen = new OffscreenCanvas(on[0], on[1])
  const ctx = screen.getContext('2d', { willReadFrequently: true })!
  const room = { x: 0, y: 0, w: on[0], h: on[1] }
  paintPicture(ctx, pictureOf(capture), room)
  const { at } = placeOn(w, h, room)
  const [left, above] = [Math.floor(at.x), Math.floor(at.y)]
  const parts: [number, number, number, number][] = above
    ? [
        [0, 0, on[0], above - 1],
        [0, on[1] - above + 1, on[0], above - 1],
      ]
    : [
        [0, 0, left - 1, on[1]],
        [on[0] - left + 1, 0, left - 1, on[1]],
      ]
  let most = 0
  for (const part of parts) {
    const { data } = ctx.getImageData(...part)
    for (let i = 0; i < data.length; i += 4)
      for (const [n, own] of [247, 244, 234].entries()) most = Math.max(most, Math.abs(data[i + n]! - own))
  }
  return { most, wide: Math.max(left, above) }
}

export const all = { scene, film, slide, strips }
Object.assign(window, all)
