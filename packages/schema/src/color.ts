export type Rgb = [number, number, number]

export const hexToRgb = (h: string): Rgb => [1, 3, 5].map((i) => Number.parseInt(h.slice(i, i + 2), 16)) as Rgb
export const rgbToHex = (c: Rgb) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`
export const mix = (a: Rgb, b: Rgb, t: number): Rgb => [0, 1, 2].map((i) => a[i]! * (1 - t) + b[i]! * t) as Rgb

export function luminance(c: Rgb) {
  const [r, g, b] = c.map((v) => {
    const s = v / 255
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  }) as Rgb
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

export function contrast(a: Rgb, b: Rgb) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number]
  return (hi + 0.05) / (lo + 0.05)
}

export const lightness = (c: Rgb) => (Math.max(...c) + Math.min(...c)) / 510

/** The same HSL hue and saturation at another lightness. */
export function withLightness(c: Rgb, l: number): Rgb {
  const from = lightness(c)
  const chroma = Math.max(...c) - Math.min(...c)
  const saturation = chroma / 255 / (1 - Math.abs(2 * from - 1) || 1)
  const to = Math.max(0, l)
  const next = saturation * (1 - Math.abs(2 * to - 1)) * 255
  const min = to * 255 - next / 2
  return c.map((v) => min + (chroma ? ((v - Math.min(...c)) / chroma) * next : 0)) as Rgb
}

/** The first of some colours that is clear on a ground, or else the clearest of them. */
export function clearest(ground: string, among: readonly string[], enough = 4.5): string {
  const on = (c: string) => contrast(hexToRgb(c), hexToRgb(ground))
  return among.find((c) => on(c) >= enough) ?? among.reduce((a, b) => (on(b) > on(a) ? b : a))
}
