/** Lifts a card or a button off a capture as a picture of its own, with nothing in its round corners. */
import { encodePng } from '@storelit/export'
import { drawable } from './svg'

export interface Box {
  x: number
  y: number
  w: number
  h: number
}
type Pixel = readonly [number, number, number]

/**
 * How round the corners of a box are. Its own colour begins along its upper and lower edge where the corner ends, so
 * the colour in the very corner, which is the ground behind, is followed until it stops. Two corners have to agree: at
 * one of them something else may lie behind.
 */
function roundOf(data: Uint8ClampedArray, w: number, h: number): number {
  const at = (x: number, y: number): Pixel => {
    const i = (y * w + x) * 4
    return [data[i]!, data[i + 1]!, data[i + 2]!]
  }
  const far = (a: Pixel, b: Pixel) => Math.max(...a.map((v, i) => Math.abs(v - b[i]!)))
  const most = Math.floor(Math.min(w, h) / 2)
  const corners = [
    [0, 0, 1, 1],
    [w - 1, 0, -1, 1],
    [0, h - 1, 1, -1],
    [w - 1, h - 1, -1, -1],
  ] as const
  // What the card is along its edges, where at least two of them agree: one may have a photograph, or a line of the ring.
  const sides = [at(w >> 1, 0), at(w >> 1, h - 1), at(0, h >> 1), at(w - 1, h >> 1)]
  const own = sides.filter((c) => sides.filter((other) => far(c, other) < 14).length > 1)
  const found = corners.map(([x, y, right, down]) => {
    const ground = at(x, y)
    // Straight in from the corner a circle begins after 0.293 of its radius, which is seen more exactly than along the edge.
    let n = 0
    while (n < most && far(at(x + right * n, y + down * n), ground) < 14) n++
    // A ring round the card, such as a chosen one has, lies outside its box and shows only in the corners. It ends where
    // the colour begins that the card has along its edges.
    const isOwn = (k: number) => own.some((c) => far(at(x + right * k, y + down * k), c) < 14)
    // The first two are only the soft edge that every corner has.
    let ring = 0
    while (ring < Math.max(10, most * 0.06) && n + ring < most && !isOwn(n + ring)) ring++
    if (ring > 2 && n + ring < most && isOwn(n + ring)) n += ring
    if (n >= most) return 0
    const radius = n / (1 - Math.SQRT1_2)
    // A round corner has the ground at the edge, and the card, or the line round it, a little way in. A square one that
    // only goes on in one colour for a while, such as a photograph's or a panel's, has the same in both places.
    const [near, along, into] = [0.3, 0.5, 0.25].map((part) => Math.round(radius * part)) as [number, number, number]
    const other = (a: number, b: number) => far(at(x + right * a, y + down * b), ground) >= 14
    let [above, beside] = [false, false]
    for (let k = 0; k <= into + 1; k++) {
      above ||= other(along, k)
      beside ||= other(k, along)
    }
    return above && beside && !other(near, 0) && !other(0, near) ? radius : 0
  })
  const sorted = found.sort((a, b) => a - b)
  const middle = (sorted[1]! + sorted[2]!) / 2
  return middle < 3 ? 0 : Math.min(most, middle)
}

/** `round` is in pixels of the capture, and found out when it is left out. */
export async function cutOut(file: Blob, box: Box, round?: number) {
  const image = await createImageBitmap(await drawable(file))
  const x = Math.max(0, Math.round(box.x))
  const y = Math.max(0, Math.round(box.y))
  const w = Math.min(image.width - x, Math.round(box.w))
  const h = Math.min(image.height - y, Math.round(box.h))
  if (w < 8 || h < 8)
    throw new Error(
      `There is nothing at ${box.x},${box.y},${box.w},${box.h}: the capture is ${image.width}×${image.height}.`,
    )
  const canvas = new OffscreenCanvas(w, h)
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(image, -x, -y)
  const radius = round ?? roundOf(ctx.getImageData(0, 0, w, h).data, w, h)
  if (radius) {
    ctx.clearRect(0, 0, w, h)
    ctx.beginPath()
    ctx.roundRect(0, 0, w, h, radius)
    ctx.clip()
    ctx.drawImage(image, -x, -y)
  }
  const { data } = ctx.getImageData(0, 0, w, h)
  const at = [x / image.width, y / image.height, w / image.width, h / image.height].map((v) => Number(v.toFixed(5)))
  image.close()
  return {
    png: encodePng(data, w, h, true),
    width: w,
    height: h,
    round: Math.round(radius),
    at: at as [number, number, number, number],
  }
}
