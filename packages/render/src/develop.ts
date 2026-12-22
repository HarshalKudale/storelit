/** Turns measured light into a picture, as a film is developed. */

/** sRGB, 0 to 255, for a linear value from 0 to 1. */
const curve = Float32Array.from({ length: 4097 }, (_, n) => {
  const v = n / 4096
  return 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)
})
function encode(v: number) {
  const x = Math.min(1, Math.max(0, v)) * 4096
  // The curve is too steep for the table near black.
  if (x < 13) return x * (12.92 / 4096) * 255
  const n = Math.min(4095, Math.floor(x))
  return curve[n]! + (curve[n + 1]! - curve[n]!) * (x - n)
}
/** Where light starts to be squeezed, so that bright spots keep their shape. */
const SHOULDER = 0.72

/**
 * Finished pixels. Screens come from the light as it was measured, in exactly the capture's colours; the rest from what
 * the noise remover made of it, with a fixed grain finer than one step so that dark slopes show no bands.
 */
export function develop(clean: Float32Array, raw: Float32Array, own: Uint8Array) {
  const data = new Uint8ClampedArray(own.length * 4)
  const rest = 1 - SHOULDER
  for (let p = 0, i = 0; p < own.length; p++, i += 4) {
    data[i + 3] = 255
    if (own[p]) {
      for (let c = 0; c < 3; c++) data[i + c] = Math.round(encode(raw[i + c]!))
      continue
    }
    const top = Math.max(clean[i]!, clean[i + 1]!, clean[i + 2]!)
    const kept = top > SHOULDER ? 1 - (rest * rest) / (top + rest - SHOULDER) : top
    const k = top > 0 ? kept / top : 0
    // The brightest go a little towards white, as they do on film.
    const pale = 1 - 1 / (0.15 * (top - kept) + 1)
    let h = Math.imul(p ^ 0x9e3779b9, 0x85ebca6b)
    h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35)
    const grain = ((h ^ (h >>> 16)) >>> 0) / 4294967296
    for (let c = 0; c < 3; c++) data[i + c] = Math.floor(encode(clean[i + c]! * k * (1 - pale) + kept * pale) + grain)
  }
  return data
}
