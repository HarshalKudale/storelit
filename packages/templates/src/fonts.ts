/**
 * Fonts a template can set its headlines in. All are open source (OFL-1.1) and bundled with the app.
 * `apps/web/src/worker/fonts.ts` holds the files; a new font needs an entry in both.
 */
export interface Font {
  name: string
  /** Weights the file has. Others are moved to the nearest, or the browser would fake them. */
  weights: [number, number]
  /** Evens out how large and wide fonts look, so a layout made for one still fits the next. */
  size: number
  /** Letter spacing of heavy type, as a fraction of its size. */
  spacing: number
}
export const FONTS = {
  inter: { name: 'Inter', weights: [100, 900], size: 1, spacing: -0.022 },
  fraunces: { name: 'Fraunces', weights: [100, 900], size: 1, spacing: -0.015 },
  newsreader: { name: 'Newsreader', weights: [200, 800], size: 1.1, spacing: -0.02 },
  'big-shoulders': { name: 'Big Shoulders', weights: [100, 900], size: 1.25, spacing: 0 },
  'bricolage-grotesque': { name: 'Bricolage Grotesque', weights: [200, 800], size: 1.02, spacing: -0.02 },
  'space-grotesk': { name: 'Space Grotesk', weights: [300, 700], size: 1, spacing: -0.03 },
  unbounded: { name: 'Unbounded', weights: [200, 900], size: 0.76, spacing: -0.03 },
  nunito: { name: 'Nunito', weights: [200, 1000], size: 1.03, spacing: -0.015 },
  'jetbrains-mono': { name: 'JetBrains Mono', weights: [100, 800], size: 0.86, spacing: -0.05 },
} as const satisfies Record<string, Font>
export type FontId = keyof typeof FONTS
export const FONT_IDS = Object.keys(FONTS) as [FontId, ...FontId[]]
/** Falls back to Inter, for a project that names a font this version does not have. */
export const fontId = (id: string): FontId => (id in FONTS ? (id as FontId) : 'inter')
