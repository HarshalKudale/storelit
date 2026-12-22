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
