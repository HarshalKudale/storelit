export interface Rect {
  x: number
  y: number
  w: number
  h: number
}
type Align = 'start' | 'center' | 'end'
const place = (free: number, a: Align) => (a === 'start' ? 0 : a === 'end' ? free : free / 2)

export const toRect = (box: readonly [number, number, number, number], parent: Rect): Rect => ({
  x: parent.x + box[0] * parent.w,
  y: parent.y + box[1] * parent.h,
  w: box[2] * parent.w,
  h: box[3] * parent.h,
})

export function contain(sw: number, sh: number, box: Rect, align: Align, valign: Align): Rect {
  const s = Math.min(box.w / sw, box.h / sh)
  const w = sw * s
  const h = sh * s
  return { x: box.x + place(box.w - w, align), y: box.y + place(box.h - h, valign), w, h }
}

/** The same, but large enough to leave nothing of the box free. */
export function cover(sw: number, sh: number, box: Rect, align: Align, valign: Align): Rect {
  const s = Math.max(box.w / sw, box.h / sh)
  const [w, h] = [sw * s, sh * s]
  return { x: box.x + place(box.w - w, align), y: box.y + place(box.h - h, valign), w, h }
}

export type Point = readonly [number, number]
/** The middle of the area within corners given in order. Their average would lean to where there are most of them. */
export function centreOf(corners: readonly Point[]): Point {
  const [x0, y0] = corners[0]!
  let [area, x, y] = [0, 0, 0]
  for (const [i, [ax, ay]] of corners.entries()) {
    const [bx, by] = corners[(i + 1) % corners.length]!
    const part = (ax - x0) * (by - y0) - (bx - x0) * (ay - y0)
    area += part
    x += part * (ax + bx - 2 * x0)
    y += part * (ay + by - 2 * y0)
  }
  // Something as thin as a line has no area to speak of.
  if (Math.abs(area) < 1e-9)
    return [0, 1].map((k) => corners.reduce((n, c) => n + c[k]!, 0) / corners.length) as unknown as Point
  return [x0 + x / area / 3, y0 + y / area / 3]
}
/** The corners round a cloud of points, in order. */
export function around(points: readonly Point[]): Point[] {
  const all = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1])
  const half = (list: Point[]) => {
    const out: Point[] = []
    for (const p of list) {
      while (out.length > 1) {
        const [a, b] = [out.at(-2)!, out.at(-1)!]
        if ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) > 0) break
        out.pop()
      }
      out.push(p)
    }
    return out.slice(0, -1)
  }
  return [...half(all), ...half(all.reverse())]
}
