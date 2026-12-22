// Draws the sample files in fixtures/. They are ours, so they can be committed.
// Run: node scripts/make-fixtures.ts
import { mkdirSync, writeFileSync } from 'node:fs'
import { encodePng } from '../packages/export/src/png.ts'

function image(w: number, h: number, paint: (x: number, y: number) => number[]) {
  const data = new Uint8Array(w * h * 4)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) data.set(paint(x, y), (y * w + x) * 4)
  return data
}
mkdirSync('fixtures', { recursive: true })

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
  [40, 130, 160],
  [150, 80, 60],
  [90, 90, 100],
]
function screen(w: number, h: number, accent: number[], n: number) {
  return image(w, h, (x, y) => {
    if (y < h * 0.09) return [...accent, 255]
    if (y < h * 0.45 && y > h * 0.14 && x > w * 0.07 && x < w * 0.93)
      return [...accent.map((c) => Math.round(c + (255 - c) * 0.5)), 255]
    const row = Math.floor((y - h * 0.5) / (h * 0.07))
    if (row >= 0 && y % (h * 0.07) < h * 0.02 && x > w * 0.07 && x < w * (0.5 + ((row + n) % 4) * 0.1))
      return [190, 192, 200, 255]
    return [246, 247, 249, 255]
  })
}
accents.forEach((accent, n) => {
  writeFileSync(`fixtures/phone-${n + 1}.png`, encodePng(screen(540, 1200, accent, n), 540, 1200, false))
  if (n < 5) writeFileSync(`fixtures/desktop-${n + 1}.png`, encodePng(screen(1280, 800, accent, n), 1280, 800, false))
})
