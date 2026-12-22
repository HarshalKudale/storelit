export interface Sample {
  id: string
  name: string
  tagline: string
  /** Product type ids from packages/kits/data/types. */
  types: string[]
  css: string
  logo: string
  brand: { primary: string; accent: string }
  /** One set per screen shape: CSS size, pixel scale, and the HTML of each screen in slot order. */
  sets: { prefix: string; width: number; height: number; scale: number; screens: Record<string, string> }[]
  /** Headline and subline for each slot. */
  texts: [string, string][]
}
