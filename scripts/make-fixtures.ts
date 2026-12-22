// Draws the sample files in fixtures/. They are ours, so they can be committed.
// Run: node scripts/make-fixtures.ts
import { writeFileSync } from 'node:fs'
import { encodePng } from '../packages/export/src/png.ts'

function image(w: number, h: number, paint: (x: number, y: number) => number[]) {
  const data = new Uint8Array(w * h * 4)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) data.set(paint(x, y), (y * w + x) * 4)
  return data
}
const inRect = (x: number, y: number, rx: number, ry: number, rw: number, rh: number) =>
  x >= rx && x < rx + rw && y >= ry && y < ry + rh

const logo = image(512, 512, (x, y) => {
  const d = Math.hypot(x - 256, y - 256)
  if (d > 240) return [0, 0, 0, 0]
  return d < 100 ? [255, 255, 255, 255] : [15, 140, 120, 255]
})
writeFileSync('fixtures/logo.png', encodePng(logo, 512, 512, true))

const accents = [
  [15, 140, 120],
  [220, 110, 40],
  [70, 90, 200],
  [180, 60, 110],
  [110, 130, 40],
]
accents.forEach((accent, n) => {
  const shot = image(1280, 800, (x, y) => {
    if (y < 72) return inRect(x, y, 32, 26, 180, 20) ? [...accent, 255] : [255, 255, 255, 255]
    if (inRect(x, y, 40, 112, 260, 648))
      return inRect(x, y, 64, 140 + Math.floor((y - 140) / 56) * 56, 190, 16)
        ? [190, 190, 200, 255]
        : [255, 255, 255, 255]
    for (let i = 0; i < 3; i++) {
      const top = 112 + i * 220
      if (inRect(x, y, 340, top, 900, 196)) {
        if (inRect(x, y, 370, top + 30, 200 + ((n + i) % 3) * 90, 26)) return [40, 40, 50, 255]
        if (inRect(x, y, 370, top + 80, 640, 14) || inRect(x, y, 370, top + 112, 520, 14)) return [190, 190, 200, 255]
        if (inRect(x, y, 1070, top + 30, 140, 136) && i === n % 3) return [...accent, 255]
        return [255, 255, 255, 255]
      }
    }
    return [241, 240, 245, 255]
  })
  writeFileSync(`fixtures/desktop-${n + 1}.png`, encodePng(shot, 1280, 800, false))
})
