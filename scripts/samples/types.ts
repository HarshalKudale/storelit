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
  sets: {
    prefix: string
    width: number
    height: number
    scale: number
    /** Larger letters, where the size in pixels leaves no other whole scale. */
    zoom?: number
    screens: Record<string, string>
  }[]
  /** The same for a folding phone, whose files have a folder of their own: fixtures/folding/. */
  folding?: Sample['sets']
  /** Parts of the interface to lift off a screen: the screen, and words inside the card that is meant. */
  pieces: [string, string][]
  /** Headline and subline for each slot. */
  texts: [string, string][]
}
